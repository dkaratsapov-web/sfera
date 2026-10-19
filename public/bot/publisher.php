<?php
/**
 * Публикатор очереди: выкладывает посты, которым пришло время.
 *
 * Вызывается по расписанию — из GitHub Actions (как догоняющая проверка
 * первого бота) или задачей cron на хостинге:
 *   https://ДОМЕН/bot/publisher.php?run=<ключ>
 *
 * Почему на стороне сайта, а не в workflow, как content/plan: там каждая
 * публикация требует коммита в репозиторий, здесь очередь живёт на
 * хостинге и правится из админки мгновенно. Конвейер репозитория никуда
 * не делся — он по-прежнему ведёт статьи и посты, которые проходят
 * согласование. Эта очередь — для пачки, загруженной на месяц вперёд.
 *
 * Ничего не публикуется без наступившей даты: пост со статусом «черновик»
 * лежит сколько угодно, а «ждёт» выходит ровно в своё время.
 */

require_once __DIR__ . '/queue.php';
require_once __DIR__ . '/post.php';
require_once __DIR__ . '/notify.php';

header('Content-Type: text/plain; charset=utf-8');
header('X-Robots-Tag: noindex');

$cfg = sfera_post_cfg();

/* Ключ запуска. Отдельный от ключа диагностики, но при его отсутствии
   берём диагностический — чтобы расписание можно было включить сразу,
   не правя конфиг дважды. */
$KEY = '';
foreach (array('max_publish_key', 'max_catchup_key', 'max_diag_key') as $k) {
  if (!empty($cfg[$k])) { $KEY = (string)$cfg[$k]; break; }
}
$given = isset($_GET['run']) ? (string)$_GET['run'] : (isset($_GET['dry']) ? (string)$_GET['dry'] : '');
$DRY = isset($_GET['dry']);

if ($KEY === '' || $given === '' || !hash_equals($KEY, $given)) {
  http_response_code(403);
  echo "нет доступа\n";
  exit;
}

$stats = sfera_q_stats();
$due = sfera_q_due();

echo 'очередь: всего ' . $stats['total']
   . ', ждёт ' . $stats['waiting']
   . ', опубликовано ' . $stats['posted']
   . ', с ошибкой ' . $stats['error']
   . ', черновиков ' . $stats['draft'] . "\n";
echo 'время сейчас: ' . sfera_q_fmt(time()) . " МСК\n";
echo 'пора выходить: ' . count($due) . "\n";

if ($DRY) {
  foreach ($due as $it) {
    echo "\n— " . $it['at'] . '  → ' . sfera_ch_names($it) . "\n   "
       . mb_substr(str_replace("\n", ' ', $it['text']), 0, 90) . '…'
       . '  картинок: ' . count(sfera_q_media($it)) . "\n";
  }
  echo "\nсухой прогон: ничего не отправлено\n";
  exit;
}

if (!$due) { echo "публиковать нечего\n"; exit; }

/* Замок: расписание может дёрнуть публикатор дважды подряд, а два
   одновременных прогона выложат один пост дважды. */
$lock = @fopen(sfera_q_dir() . '/publisher.lock', 'c');
if ($lock && !flock($lock, LOCK_EX | LOCK_NB)) {
  echo "уже идёт другой прогон\n";
  exit;
}

$ok = 0; $fail = 0; $lines = array();
foreach ($due as $it) {
  // Перечитываем состояние поста: пока шла предыдущая отправка, его могли
  // снять с публикации из админки.
  $fresh = null;
  foreach (sfera_q_all() as $x) if (isset($x['id']) && $x['id'] === $it['id']) $fresh = $x;
  if (!$fresh || (isset($fresh['status']) && $fresh['status'] !== 'waiting')) continue;

  /* Куда уходит пост, решает список каналов из справочника. Пост может
     идти сразу в несколько: например, в канал MAX и в Telegram. Успехом
     считаем доставку хотя бы в один — остальные ошибки пишем в карточку,
     чтобы владелец видел, где не прошло. Текст берём для каждого канала
     свой: у поста может быть разбор по каналам. */
  $targets = sfera_ch_for($fresh);
  $res = array('ok' => false, 'mid' => '', 'error' => 'канал не выбран и нет канала по умолчанию');
  if ($targets) {
    $okAny = false; $mid = ''; $errs = array();
    foreach ($targets as $ch) {
      $chat = isset($ch['chat_id']) ? (string)$ch['chat_id'] : '';
      $name = isset($ch['title']) ? $ch['title'] : $chat;
      $key = isset($ch['key']) ? (string)$ch['key'] : '';
      $text = sfera_q_text_for($fresh, $key);
      $files = sfera_q_media_for($fresh, $key);
      $one = (isset($ch['platform']) && $ch['platform'] === 'tg')
           ? sfera_post_tg($cfg, $text, $files, $chat)
           : sfera_post_max($cfg, $text, $files, $chat);
      if ($one['ok']) {
        $okAny = true;
        if ($mid === '') $mid = $one['mid'];
      } else {
        $errs[] = $name . ': ' . $one['error'];
      }
    }
    $res = array('ok' => $okAny, 'mid' => $mid, 'error' => implode('; ', $errs));
  }

  if ($res['ok']) {
    sfera_q_patch($fresh['id'], array('status' => 'posted', 'posted_at' => sfera_q_fmt(time()),
                                      'mid' => $res['mid'], 'error' => $res['error']));
    $ok++;
    $lines[] = 'вышло в ' . sfera_ch_names($fresh) . ': '
             . mb_substr(str_replace("\n", ' ', $fresh['text']), 0, 50);
    sfera_post_log('опубликовано', $fresh['id'] . ' ' . $fresh['at']);
  } else {
    /* Ошибку не прячем и пост не теряем: статус «error» выводит его
       в админке наверх, и владелец решает — поправить и вернуть в очередь
       или снять. Молча повторять попытки каждый час нельзя: если причина
       в тексте, канал получит десяток одинаковых неудач. */
    sfera_q_patch($fresh['id'], array('status' => 'error', 'error' => $res['error']));
    $fail++;
    $lines[] = 'ошибка: ' . $res['error'];
    sfera_post_log('ошибка публикации', $fresh['id'] . ' ' . $res['error']);
  }
}

if ($lock) { flock($lock, LOCK_UN); fclose($lock); }

echo 'опубликовано: ' . $ok . ', с ошибкой: ' . $fail . "\n";
foreach ($lines as $l) echo '  ' . $l . "\n";

/* Итог — владельцу: публикация идёт без его участия, и он должен узнать
   о ней из уведомления, а не из ленты канала. Молчим только когда ничего
   не происходило. */
if ($ok || $fail) {
  $left = sfera_q_stats();
  sfera_notify($cfg, "Автопубликация в MAX\n"
    . 'Вышло: ' . $ok . ($fail ? ', с ошибкой: ' . $fail : '') . "\n"
    . 'В очереди осталось: ' . $left['waiting']
    . ($left['next'] !== '' ? "\nСледующий: " . $left['next'] : '')
    . ($fail ? "\n\n" . implode("\n", array_slice($lines, 0, 5)) : ''));
}
