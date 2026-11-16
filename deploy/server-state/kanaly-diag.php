<?php
/**
 * Состояние механизма публикации в каналы. Только смотрит.
 *
 * Отвечает на один вопрос: что мешает посту из репозитория выйти в
 * канал. Цепочка длинная — пачка, очередь, токены, каналы, расписание, —
 * и ломается она молча: прогон публикации зелёный и когда публиковать
 * нечего, и когда публиковать некуда.
 */

$root  = '/var/www/sfera/public_html';
$home  = '/var/www/sfera';
$queue = $home . '/max-queue';

function val($cfg, $k) {
  if (empty($cfg[$k])) return 'пусто';
  $v = (string)$cfg[$k];
  return 'есть, ' . strlen($v) . ' зн.';
}

echo "=== 1. Файлы бота на сервере ===\n";
foreach (array('publisher.php','post.php','queue.php','max.php','max2.php') as $f) {
  $p = $root . '/bot/' . $f;
  printf("  %-16s %s\n", $f, is_file($p) ? 'есть' : 'НЕТ');
}

echo "\n=== 2. Пачка постов, привезённая выкладкой ===\n";
$imports = glob($root . '/bot/import/plan-*.json');
if (!$imports) {
  echo "  пачек нет\n";
} else {
  foreach ($imports as $p) {
    $j = json_decode((string)file_get_contents($p), true);
    $n = is_array($j) ? count(isset($j['posts']) ? $j['posts'] : $j) : 0;
    printf("  %-22s постов: %-3d обновлена %s\n", basename($p), $n, date('d.m.Y H:i', filemtime($p)));
  }
}

echo "\n=== 3. Очередь публикаций ===\n";
if (!is_dir($queue)) {
  echo "  каталога $queue нет — очередь ни разу не создавалась\n";
} else {
  $qf = $queue . '/queue.json';
  if (!is_file($qf)) {
    echo "  queue.json нет: пачку ещё не импортировали в кабинете\n";
  } else {
    $q = json_decode((string)file_get_contents($qf), true);
    $items = is_array($q) ? (isset($q['items']) ? $q['items'] : $q) : array();
    $by = array();
    foreach ($items as $it) {
      $s = isset($it['status']) ? $it['status'] : '?';
      $by[$s] = (isset($by[$s]) ? $by[$s] : 0) + 1;
    }
    echo "  всего в очереди: " . count($items) . "\n";
    foreach ($by as $s => $n) printf("    %-12s %d\n", $s, $n);
    // Ближайшие по времени — видно, ждёт ли что-то выхода прямо сейчас.
    $soon = array();
    foreach ($items as $it) {
      if (!empty($it['at'])) $soon[] = array($it['at'], isset($it['status']) ? $it['status'] : '?');
    }
    sort($soon);
    echo "  ближайшие:\n";
    foreach (array_slice($soon, 0, 5) as $s) printf("    %-18s %s\n", $s[0], $s[1]);
  }
  $sig = $queue . '/signature.json';
  echo "  подпись компании: " . (is_file($sig) ? 'есть' : 'НЕТ — посты уйдут без контактов') . "\n";
  $media = $queue . '/media';
  echo "  картинок в очереди: " . (is_dir($media) ? count(glob($media . '/*')) : 0) . "\n";
}

echo "\n=== 4. Токены каналов (bot.config.php) ===\n";
$bot = is_readable($home . '/bot.config.php') ? include $home . '/bot.config.php' : array();
foreach (array('max_post_token' => 'бот, публикующий в MAX',
               'max_chat_id'    => 'номер канала MAX',
               'sfera_post_tg_token' => 'бот, публикующий в Telegram',
               'tg_channel'     => 'канал Telegram',
               'max_publish_key'=> 'ключ запуска публикации',
               'max2_token'     => 'бот-консультант MAX') as $k => $why) {
  printf("  %-22s %-14s %s\n", $k, val($bot, $k), $why);
}
$lead = is_readable($home . '/lead.config.php') ? include $home . '/lead.config.php' : array();
printf("  %-22s %-14s %s\n", 'tg_token (lead)', val($lead, 'tg_token'), 'запасной токен для Telegram');

echo "\n=== 5. Куда сайт может достучаться ===\n";
foreach (array('botapi.max.ru' => 'MAX', 'api.telegram.org' => 'Telegram напрямую') as $h => $name) {
  $t0 = microtime(true);
  $fp = @fsockopen('ssl://' . $h, 443, $e, $es, 5);
  printf("  %-20s %s (%.1f c)\n", $name, $fp ? 'доступен' : 'ЗАКРЫТ', microtime(true) - $t0);
  if ($fp) fclose($fp);
}
$api = !empty($lead['tg_api']) ? $lead['tg_api'] : '';
echo "  пересылка Telegram: " . ($api !== '' ? 'настроена' : 'не настроена') . "\n";
