<?php
/**
 * Очередь автопубликации в MAX и Telegram.
 *
 * Зачем отдельно от content/plan: карточки плана живут в репозитории, их
 * публикует workflow раз в час и для этого нужен коммит на каждую правку.
 * Здесь задача другая — владелец раз в месяц загружает пачку постов из
 * админки, и они должны оказаться в очереди сразу, без сборки и выкладки.
 * Поэтому очередь лежит на хостинге рядом с конфигом, вне корня сайта.
 *
 * Файл очереди:   <домашняя папка>/max-queue/queue.json
 * Картинки:       <домашняя папка>/max-queue/media/
 *
 * Этот файл работает в двух ролях:
 *   - библиотека: подключается публикатором и ботом (функции sfera_q_*);
 *   - эндпоинт админки: GET/POST из /admin/max/ по куке админки.
 */

if (!function_exists('sfera_q_dir')) {

/** Папка очереди. Создаётся при первом обращении. */
function sfera_q_dir() {
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : dirname(dirname(__DIR__));
  $dir = dirname($root) . '/max-queue';
  if (!is_dir($dir)) @mkdir($dir, 0775, true);
  if (!is_dir($dir . '/media')) @mkdir($dir . '/media', 0775, true);
  return $dir;
}

function sfera_q_file() { return sfera_q_dir() . '/queue.json'; }

/** Вся очередь, отсортированная по времени выхода. */
function sfera_q_all() {
  $f = sfera_q_file();
  if (!is_readable($f)) return array();
  $j = json_decode((string)file_get_contents($f), true);
  $list = isset($j['items']) && is_array($j['items']) ? $j['items'] : array();
  usort($list, 'sfera_q_cmp');
  return $list;
}

function sfera_q_cmp($a, $b) {
  $x = isset($a['at']) ? (string)$a['at'] : '';
  $y = isset($b['at']) ? (string)$b['at'] : '';
  if ($x === $y) return 0;
  return ($x < $y) ? -1 : 1;
}

/**
 * Запись очереди целиком. Пишем через временный файл и переименование:
 * публикатор и админка могут обратиться к файлу одновременно, и читатель
 * не должен увидеть половину JSON.
 */
function sfera_q_save($list) {
  $f = sfera_q_file();
  $tmp = $f . '.' . getmypid() . '.tmp';
  $data = json_encode(array('items' => array_values($list), 'saved' => date('c')),
                      JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
  if (@file_put_contents($tmp, $data) === false) return false;
  return @rename($tmp, $f);
}

/** Новый идентификатор поста: по дате, чтобы в папке медиа был порядок. */
function sfera_q_id() {
  return 'p' . date('ymd') . '-' . substr(md5(uniqid('', true)), 0, 6);
}

/**
 * Время выхода «ДД.ММ.ГГГГ ЧЧ:ММ» по Москве → метка времени.
 * Хранить решено в человекочитаемом виде: очередь читают глазами и правят
 * руками, а разбор одной строки дешевле путаницы с часовыми поясами.
 */
function sfera_q_time($at) {
  $at = trim((string)$at);
  if ($at === '') return 0;
  if (!preg_match('/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/', $at, $m)) return 0;
  $h = isset($m[4]) ? (int)$m[4] : 10;
  $i = isset($m[5]) ? (int)$m[5] : 0;
  return gmmktime($h - 3, $i, 0, (int)$m[2], (int)$m[1], (int)$m[3]);
}

/** Обратно: метка времени → строка по Москве. */
function sfera_q_fmt($ts) {
  return $ts ? gmdate('d.m.Y H:i', $ts + 3 * 3600) : '';
}

/** Посты, которым пора выходить. */
function sfera_q_due($now = 0) {
  if (!$now) $now = time();
  $out = array();
  foreach (sfera_q_all() as $it) {
    $st = isset($it['status']) ? $it['status'] : 'waiting';
    if ($st !== 'waiting') continue;
    $t = sfera_q_time(isset($it['at']) ? $it['at'] : '');
    if ($t && $t <= $now) $out[] = $it;
  }
  return $out;
}

/** Поправить один пост по идентификатору. */
function sfera_q_patch($id, $fields) {
  $list = sfera_q_all();
  $hit = false;
  foreach ($list as $i => $it) {
    if (!isset($it['id']) || $it['id'] !== $id) continue;
    foreach ($fields as $k => $v) $list[$i][$k] = $v;
    $hit = true;
  }
  if ($hit) sfera_q_save($list);
  return $hit;
}

/** Сводка для бота и админки. */
function sfera_q_stats() {
  $s = array('waiting' => 0, 'posted' => 0, 'error' => 0, 'draft' => 0, 'next' => '', 'total' => 0);
  foreach (sfera_q_all() as $it) {
    $st = isset($it['status']) ? $it['status'] : 'waiting';
    if (!isset($s[$st])) $s[$st] = 0;
    $s[$st]++;
    $s['total']++;
    if ($st === 'waiting' && $s['next'] === '') $s['next'] = isset($it['at']) ? $it['at'] : '';
  }
  return $s;
}

/* ── каналы публикации ────────────────────────────────────────────────────
   Куда уходит пост, раньше решал конфиг: один канал MAX на всё. Так нельзя
   вести несколько каналов и нельзя посмотреть в интерфейсе, куда именно
   отправится материал. Поэтому список каналов хранится рядом с очередью
   и правится в админке.
   ─────────────────────────────────────────────────────────────────────── */

function sfera_ch_file() { return sfera_q_dir() . '/channels.json'; }

/**
 * Список каналов. Если файла ещё нет, собираем его из конфига: канал MAX
 * и канал Telegram, которые уже настроены у ботов. Так раздел открывается
 * не пустым, а с тем, что реально работает.
 */
function sfera_ch_all() {
  $f = sfera_ch_file();
  if (is_readable($f)) {
    $j = json_decode((string)file_get_contents($f), true);
    if (isset($j['items']) && is_array($j['items'])) return $j['items'];
  }
  /* Конфиг читаем сами, не надеясь на post.php: очередь подключают и без
     него — например, бот, когда показывает, что стоит в плане. */
  if (!function_exists('sfera_post_cfg')) require_once __DIR__ . '/post.php';
  $cfg = sfera_post_cfg();
  $out = array();
  if (!empty($cfg['max_chat_id'])) {
    $out[] = array('key' => 'max-main', 'title' => 'Канал в MAX', 'platform' => 'max',
                   'chat_id' => (string)$cfg['max_chat_id'], 'default' => true, 'note' => 'из конфига');
  }
  if (!empty($cfg['tg_channel'])) {
    $out[] = array('key' => 'tg-main', 'title' => 'Канал в Telegram', 'platform' => 'tg',
                   'chat_id' => (string)$cfg['tg_channel'], 'default' => false, 'note' => 'из конфига');
  }
  return $out;
}

function sfera_ch_save($items) {
  $tmp = sfera_ch_file() . '.' . getmypid() . '.tmp';
  $data = json_encode(array('items' => array_values($items), 'saved' => date('c')),
                      JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
  if (@file_put_contents($tmp, $data) === false) return false;
  return @rename($tmp, sfera_ch_file());
}

/** Канал по ключу. */
function sfera_ch_get($key) {
  foreach (sfera_ch_all() as $c) {
    if (isset($c['key']) && $c['key'] === $key) return $c;
  }
  return null;
}

/** Каналы, в которые уходит пост. Пусто в карточке — канал по умолчанию. */
function sfera_ch_for($item) {
  $keys = isset($item['channels']) && is_array($item['channels']) ? $item['channels'] : array();
  $all = sfera_ch_all();
  $out = array();
  if ($keys) {
    foreach ($all as $c) {
      if (in_array(isset($c['key']) ? $c['key'] : '', $keys, true)) $out[] = $c;
    }
    if ($out) return $out;
  }
  foreach ($all as $c) if (!empty($c['default'])) $out[] = $c;
  if (!$out && $all) $out[] = $all[0];
  return $out;
}

/** Человеческое перечисление каналов поста — для бота и уведомлений. */
function sfera_ch_names($item) {
  $names = array();
  foreach (sfera_ch_for($item) as $c) $names[] = isset($c['title']) ? $c['title'] : $c['chat_id'];
  return $names ? implode(', ', $names) : 'канал не выбран';
}

/* ─────────────────────────────────────────────────────────────────────────
   Направления и гипотезы.

   Канал без направлений превращается в ленту случайных заметок: месяц
   уходит в одну тему, а остальные не выходят вовсе. Поэтому у поста есть
   направление, у направления — своя доля в месяце и свой способ
   иллюстрации, а темы до попадания в план живут отдельным списком
   гипотез, где у каждой виден статус и результат.
   ───────────────────────────────────────────────────────────────────── */

function sfera_rub_file() { return sfera_q_dir() . '/rubrics.json'; }
function sfera_hyp_file() { return sfera_q_dir() . '/hypotheses.json'; }

/** Направления. Пустой файл — отдаём заготовку, чтобы раздел не был пустым. */
function sfera_rub_all() {
  $f = sfera_rub_file();
  if (is_readable($f)) {
    $j = json_decode((string)file_get_contents($f), true);
    if (isset($j['items']) && is_array($j['items'])) return $j['items'];
  }
  return array();
}

/** Версия схемы направлений: по ней видно, что набор слотов сменился. */
function sfera_rub_rev() {
  $f = sfera_rub_file();
  if (!is_readable($f)) return 0;
  $j = json_decode((string)file_get_contents($f), true);
  return isset($j['rev']) ? (int)$j['rev'] : 1;
}

function sfera_rub_save($items, $rev = 0) {
  if ($rev <= 0) $rev = sfera_rub_rev();
  if ($rev <= 0) $rev = 1;
  $tmp = sfera_rub_file() . '.' . getmypid() . '.tmp';
  $data = json_encode(array('items' => array_values($items), 'rev' => $rev, 'saved' => date('c')),
                      JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
  if (@file_put_contents($tmp, $data) === false) return false;
  return @rename($tmp, sfera_rub_file());
}

function sfera_rub_get($key) {
  foreach (sfera_rub_all() as $r) if (isset($r['key']) && $r['key'] === $key) return $r;
  return null;
}

/** Гипотезы — темы до того, как они стали постами. */
function sfera_hyp_all() {
  $f = sfera_hyp_file();
  if (is_readable($f)) {
    $j = json_decode((string)file_get_contents($f), true);
    if (isset($j['items']) && is_array($j['items'])) return $j['items'];
  }
  return array();
}

function sfera_hyp_save($items) {
  $tmp = sfera_hyp_file() . '.' . getmypid() . '.tmp';
  $data = json_encode(array('items' => array_values($items), 'saved' => date('c')),
                      JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
  if (@file_put_contents($tmp, $data) === false) return false;
  return @rename($tmp, sfera_hyp_file());
}

/**
 * Сколько постов каждого направления стоит в месяце и сколько должно быть
 * по доле. Нужно не ради отчётности: перекос виден только в сумме, по
 * отдельной карточке его не заметишь.
 */
function sfera_q_mix($month = '') {
  if ($month === '') $month = date('m.Y');
  $out = array();
  foreach (sfera_rub_all() as $r) {
    $out[$r['key']] = array('key' => $r['key'], 'title' => $r['title'],
                            'color' => isset($r['color']) ? $r['color'] : '#5c6374',
                            'plan' => isset($r['share']) ? (int)$r['share'] : 0, 'fact' => 0);
  }
  $out[''] = array('key' => '', 'title' => 'Без направления', 'color' => '#c3c8d6',
                   'plan' => 0, 'fact' => 0);
  foreach (sfera_q_all() as $it) {
    $at = isset($it['at']) ? (string)$it['at'] : '';
    if (strlen($at) < 10 || substr($at, 3, 7) !== $month) continue;
    $k = isset($it['rubric']) ? (string)$it['rubric'] : '';
    if (!isset($out[$k])) $k = '';
    $out[$k]['fact']++;
  }
  if ($out['']['fact'] === 0) unset($out['']);
  return array_values($out);
}

/**
 * Автоимпорт пачки из сборки.
 *
 * Контент на месяц готовится в репозитории (content/max/posts) и приезжает
 * на хостинг вместе с сайтом: public/bot/import/plan-<месяц>.json и картинки
 * рядом. Здесь пачка сама становится очередью — руками ничего переносить
 * не нужно.
 *
 * Посты кладутся ЧЕРНОВИКАМИ: публикатор берёт только те, что «ждут выхода»,
 * поэтому ничего не уедет в канал, пока владелец не просмотрит и не
 * согласует. Повторный импорт исключён журналом: каждый пост помечен своим
 * uid, и однажды принятый uid больше не добавляется — даже если пост
 * потом удалили из очереди намеренно.
 */
function sfera_q_import_log() { return sfera_q_dir() . '/imported.json'; }

function sfera_q_imported() {
  $f = sfera_q_import_log();
  if (!is_readable($f)) return array();
  $j = json_decode((string)file_get_contents($f), true);
  return isset($j['uids']) && is_array($j['uids']) ? $j['uids'] : array();
}

function sfera_q_autoimport() {
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : dirname(dirname(__DIR__));
  $dir = $root . '/bot/import';
  if (!is_dir($dir)) return array('added' => 0, 'packs' => array());

  $seen = sfera_q_imported();
  $list = sfera_q_all();
  $have = array();
  foreach ($list as $it) if (isset($it['uid']) && $it['uid'] !== '') $have[$it['uid']] = true;

  $added = 0; $packs = array(); $dropped = 0;
  $files = glob($dir . '/plan-*.json');
  sort($files);

  /* Справочник направлений и гипотезы едут тем же путём, что и посты.
     Внутри одной схемы правка в кабинете главнее: цвет и долю никто не
     должен перетирать из репозитория. Но когда схема слотов меняется
     целиком, у файла растёт rev — и тогда справочник заменяется, иначе
     посты новой пачки приедут с направлениями, которых в кабинете нет. */
  $rf = $dir . '/rubrics.json';
  if (is_readable($rf)) {
    $j = json_decode((string)file_get_contents($rf), true);
    if (isset($j['items']) && is_array($j['items'])) {
      $newRev = isset($j['rev']) ? (int)$j['rev'] : 1;
      if (!sfera_rub_all()) {
        sfera_rub_save($j['items'], $newRev);
        $packs[] = 'направления: ' . count($j['items']);
      } elseif ($newRev > sfera_rub_rev()) {
        sfera_rub_save($j['items'], $newRev);
        $packs[] = 'направления обновлены: ' . count($j['items']);
      }
    }
  }
  $hf = $dir . '/hypotheses.json';
  if (is_readable($hf)) {
    $j = json_decode((string)file_get_contents($hf), true);
    if (isset($j['items']) && is_array($j['items'])) {
      $have = array();
      foreach (sfera_hyp_all() as $h) if (isset($h['id'])) $have[$h['id']] = true;
      // своё имя переменной: $list в этой функции — очередь постов,
      // и перезапись её гипотезами стоила бы всей очереди
      $hlist = sfera_hyp_all(); $n = 0;
      foreach ($j['items'] as $h) {
        if (!isset($h['id']) || isset($have[$h['id']])) continue;
        $hlist[] = $h; $n++;
      }
      if ($n) { sfera_hyp_save($hlist); $packs[] = 'гипотезы: ' . $n; }
    }
  }

  /* Пачку убрали из сборки — значит контент забракован целиком. Снимаем
     его черновики: держать в очереди то, чего больше нет в репозитории,
     значит однажды согласовать это по ошибке. Согласованное и
     опубликованное не трогаем: решение по ним уже принято. */
  $alive = array();
  foreach ($files as $f) {
    $j = json_decode((string)file_get_contents($f), true);
    foreach ((isset($j['posts']) && is_array($j['posts']) ? $j['posts'] : array()) as $p) {
      if (isset($p['uid'])) $alive[(string)$p['uid']] = true;
    }
  }
  $keep = array();
  foreach ($list as $it) {
    $uid = isset($it['uid']) ? (string)$it['uid'] : '';
    $st = isset($it['status']) ? $it['status'] : '';
    if ($uid !== '' && $st === 'draft' && !isset($alive[$uid])) { $dropped++; continue; }
    $keep[] = $it;
  }
  if ($dropped) {
    $list = $keep;
    sfera_q_save($list);
    $packs[] = 'снято черновиков забракованной пачки: ' . $dropped;
  }

  if (!$files) {
    return array('added' => 0, 'dropped' => $dropped, 'packs' => $packs);
  }
  $noimg = array();
  $fixed = 0;          // постам дописали картинку, доехавшую позже
  foreach ($files as $f) {
    $j = json_decode((string)file_get_contents($f), true);
    if (!isset($j['posts']) || !is_array($j['posts'])) continue;
    $n = 0;
    foreach ($j['posts'] as $p) {
      $uid = isset($p['uid']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$p['uid']) : '';
      if ($uid === '') continue;
      if (in_array($uid, $seen, true) || isset($have[$uid])) {
        /* Пост уже ввезён. Но картинка могла не доехать вместе с ним:
           выкладка идёт минутами, и раздел часто открывают раньше. Тогда
           пост навсегда оставался без картинки — его uid уже в журнале,
           и второй раз он не приезжает. Дописываем картинку на месте. */
        $fix = isset($p['image']) ? basename((string)$p['image']) : '';
        if ($fix !== '' && is_readable($dir . '/media/' . $fix)) {
          $list2 = sfera_q_all();
          foreach ($list2 as $k2 => $it2) {
            if (!isset($it2['uid']) || $it2['uid'] !== $uid) continue;
            if (!empty($it2['media'])) break;
            $dest2 = 'imp-' . $fix;
            if (!is_readable(sfera_q_dir() . '/media/' . $dest2)) {
              @copy($dir . '/media/' . $fix, sfera_q_dir() . '/media/' . $dest2);
            }
            if (is_readable(sfera_q_dir() . '/media/' . $dest2)) {
              $list2[$k2]['media'] = array($dest2);
              sfera_q_save($list2);
              $fixed++;
            }
            break;
          }
        }
        continue;
      }

      /* Картинку кладём в хранилище очереди: папка сборки при следующей
         выкладке перезапишется, а пост должен остаться с картинкой. */
      $media = array();
      $img = isset($p['image']) ? basename((string)$p['image']) : '';
      if ($img !== '') {
        if (is_readable($dir . '/media/' . $img)) {
          $dest = 'imp-' . $img;
          if (!is_readable(sfera_q_dir() . '/media/' . $dest)) {
            @copy($dir . '/media/' . $img, sfera_q_dir() . '/media/' . $dest);
          }
          if (is_readable(sfera_q_dir() . '/media/' . $dest)) $media[] = $dest;
          else $noimg[] = $img . ' (не скопировалась)';
        } else {
          /* Пачка ссылается на картинку, а файла нет — обычно потому,
             что выкладка ещё идёт. Раньше пост приезжал без картинки
             молча, и понять это можно было только по пустой карточке. */
          $noimg[] = $img;
        }
      }

      /* Ставим все заведённые каналы: пачка готовится для обоих, и пустой
         выбор отправил бы её только в канал по умолчанию. Снять лишний
         канал в карточке — одно нажатие, вспомнить про забытый — нет. */
      $chans = array();
      foreach (sfera_ch_all() as $c) if (isset($c['key'])) $chans[] = $c['key'];

      /* Свой текст для канала приезжает прямо из пачки: у дайджеста тексты
         различаются только метками ссылок, и собирать их руками в карточке
         значило бы каждую пятницу переписывать одно и то же дважды. */
      $txt = (string)(isset($p['text']) ? $p['text'] : '');
      $vars = array();
      if (isset($p['variants']) && is_array($p['variants'])) {
        foreach ($p['variants'] as $vk => $vv) {
          $vk = preg_replace('/[^a-z0-9\-_]/i', '', (string)$vk);
          if ($vk === '') continue;
          $vt = is_array($vv) && isset($vv['text']) ? (string)$vv['text'] : (string)$vv;
          $vars[$vk] = array('text' => mb_substr($vt, 0, 8000), 'media' => $media);
        }
      }
      /* Метка {utm} в тексте разворачивается в свою для каждого канала:
         без неё площадка не попадёт в отчёт, а писать две версии одного
         дайджеста руками никто не станет. */
      if (!count($vars) && strpos($txt, '{utm}') !== false) {
        foreach (sfera_ch_all() as $c) {
          if (empty($c['key'])) continue;
          $src = (isset($c['platform']) && $c['platform'] === 'tg') ? 'telegram' : 'max';
          $vars[$c['key']] = array(
            'text' => sfera_q_utm($txt, $src),
            'media' => $media,
          );
        }
      }

      $list[] = array(
        'id' => sfera_q_id(),
        'uid' => $uid,
        'text' => mb_substr($txt, 0, 8000),
        'media' => $media,
        'at' => isset($p['at']) ? (string)$p['at'] : '',
        'per_channel' => count($vars) > 0,
        'variants' => $vars,
        'channels' => $chans,
        'rubric' => isset($p['rubric']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$p['rubric']) : '',
        'visual' => isset($p['visual']) ? mb_substr((string)$p['visual'], 0, 200) : '',
        'status' => 'draft',
        'created' => date('c'),
        'author' => 'пачка ' . basename($f),
        'posted_at' => '', 'mid' => '', 'error' => '',
      );
      $seen[] = $uid;
      $added++; $n++;
    }
    if ($n) $packs[] = basename($f) . ': ' . $n;
  }

  if ($added) {
    sfera_q_save($list);
    @file_put_contents(sfera_q_import_log(),
      json_encode(array('uids' => array_values($seen), 'saved' => date('c')),
                  JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
  }
  return array('added' => $added, 'dropped' => $dropped, 'packs' => $packs,
               'noimg' => array_values(array_unique($noimg)), 'fixed' => $fixed);
}

/**
 * Текст поста для конкретного канала.
 *
 * Один и тот же пост в MAX и в Telegram часто должен звучать по-разному:
 * в канале площадки свои привычки, своя длина и свой тон. Поэтому у поста
 * есть общий текст и, если включён разбор по каналам, свой текст на канал.
 * Пустой вариант — не «пустой пост», а «здесь годится общий»: иначе
 * забытая вкладка молча отправила бы в канал пустоту.
 */
/**
 * Развернуть метку {utm} под площадку.
 *
 * Метка была только в импорте пачки, и пост, написанный руками в кабинете,
 * уходил в канал с буквальным «{utm}» в ссылке: ссылка битая, площадка
 * в отчёт не попадает. Поэтому подстановка живёт здесь и зовётся обоими
 * путями. Разделитель выбирается по самой ссылке: если в ней уже есть
 * вопросительный знак, второй сломал бы адрес.
 */
function sfera_q_utm($text, $src) {
  $text = (string)$text;
  if (strpos($text, '{utm}') === false) return $text;
  $out = '';
  $rest = $text;
  while (($i = strpos($rest, '{utm}')) !== false) {
    $head = substr($rest, 0, $i);
    // Хвост текущей ссылки — от последнего пробела или перевода строки.
    $cut = max((int)strrpos($head, ' '), (int)strrpos($head, "\n"));
    $url = substr($head, $cut);
    $sep = strpos($url, '?') === false ? '?' : '&';
    $out .= $head . $sep . 'utm_source=' . $src . '&utm_medium=kanal';
    $rest = substr($rest, $i + 5);
  }
  return $out . $rest;
}

function sfera_q_text_for($it, $key) {
  $base = isset($it['text']) ? (string)$it['text'] : '';
  $out = $base;
  if (!empty($it['per_channel']) && isset($it['variants'][$key])
      && is_array($it['variants'][$key])) {
    $v = isset($it['variants'][$key]['text']) ? (string)$it['variants'][$key]['text'] : '';
    if (trim($v) !== '') $out = $v;
  }
  /* Подпись живёт отдельно от текстов: сменился телефон — правится в
     одном месте, а не в тринадцати постах пачки. Снимается галочкой
     в карточке, когда пост и так заканчивается контактами. */
  if (empty($it['nosign'])) {
    $sign = sfera_q_sign();
    if ($sign !== '') $out = rtrim($out) . "\n\n" . $sign;
  }
  if (strpos($out, '{utm}') !== false) {
    $ch = function_exists('sfera_ch_get') ? sfera_ch_get($key) : null;
    $src = ($ch && isset($ch['platform']) && $ch['platform'] === 'tg') ? 'telegram' : 'max';
    $out = sfera_q_utm($out, $src);
  }
  return $out;
}

/** Подпись под постом. Файл рядом с очередью, правится в кабинете. */
function sfera_q_sign_file() { return sfera_q_dir() . '/signature.json'; }

function sfera_q_sign_default() {
  return "ООО «СФЕРА»\n"
       . "Проектирование • Изыскания • Сопровождение\n"
       . "☎️ +7 (910) 531-95-08\n"
       . "✉️ Sfera.eng@yandex.ru\n"
       . "🌐 проектирование-под-ключ.рф";
}

function sfera_q_sign() {
  $f = sfera_q_sign_file();
  if (is_readable($f)) {
    $j = json_decode((string)file_get_contents($f), true);
    if (is_array($j) && isset($j['text'])) return trim((string)$j['text']);
  }
  return sfera_q_sign_default();
}

function sfera_q_sign_save($text) {
  $data = json_encode(array('text' => mb_substr(trim((string)$text), 0, 600), 'saved' => date('c')),
                      JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
  return @file_put_contents(sfera_q_sign_file(), $data, LOCK_EX) !== false;
}

/** Картинки поста для канала — по тому же правилу, что и текст. */
function sfera_q_media_for($it, $key) {
  if (!empty($it['per_channel']) && isset($it['variants'][$key]['media'])
      && is_array($it['variants'][$key]['media']) && $it['variants'][$key]['media']) {
    $copy = $it;
    $copy['media'] = $it['variants'][$key]['media'];
    return sfera_q_media($copy);
  }
  return sfera_q_media($it);
}

/** Картинки поста — абсолютными путями, только существующие. */
function sfera_q_media($it) {
  $out = array();
  $list = isset($it['media']) && is_array($it['media']) ? $it['media'] : array();
  foreach ($list as $name) {
    $name = basename((string)$name);
    $p = sfera_q_dir() . '/media/' . $name;
    if ($name !== '' && is_readable($p)) $out[] = $p;
  }
  return $out;
}

}

/* ─────────────────────────────────────────────────────────────────────────
   Дальше — HTTP-эндпоинт для админки. Если файл подключён как библиотека
   (require из публикатора или бота), ничего не выполняется.
   ───────────────────────────────────────────────────────────────────────── */

if (basename(__FILE__) !== basename(isset($_SERVER['SCRIPT_FILENAME']) ? $_SERVER['SCRIPT_FILENAME'] : '')) return;

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');

/* Доступ — только вошедшему в кабинет. Очередь это планы публикаций и
   каналы компании: ни читать, ни менять их постороннему незачем. */
$authLib = dirname(__DIR__) . '/admin/auth-lib.php';
if (!is_readable($authLib)) {
  http_response_code(500);
  echo json_encode(array('ok' => false, 'error' => 'нет модуля входа'), JSON_UNESCAPED_UNICODE);
  exit;
}
require_once $authLib;
$user = sfera_admin_api_guard();


$action = isset($_REQUEST['action']) ? (string)$_REQUEST['action'] : 'list';

/* Загрузка картинки идёт отдельным запросом: так пост можно править,
   не перезаливая файлы, а большая картинка не тянет за собой текст. */
if ($action === 'upload') {
  if (empty($_FILES['file']['tmp_name']) || !is_uploaded_file($_FILES['file']['tmp_name'])) {
    echo json_encode(array('ok' => false, 'error' => 'файл не пришёл'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $size = (int)$_FILES['file']['size'];
  if ($size > 12 * 1024 * 1024) {
    echo json_encode(array('ok' => false, 'error' => 'файл больше 12 МБ'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $info = @getimagesize($_FILES['file']['tmp_name']);
  $types = array(IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp', IMAGETYPE_GIF => 'gif');
  if (!$info || !isset($types[$info[2]])) {
    echo json_encode(array('ok' => false, 'error' => 'это не картинка (jpg, png, webp или gif)'),
                     JSON_UNESCAPED_UNICODE);
    exit;
  }
  $name = date('ymd') . '-' . substr(md5(uniqid('', true)), 0, 8) . '.' . $types[$info[2]];
  $dest = sfera_q_dir() . '/media/' . $name;
  if (!@move_uploaded_file($_FILES['file']['tmp_name'], $dest)) {
    echo json_encode(array('ok' => false, 'error' => 'не удалось сохранить файл'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  echo json_encode(array('ok' => true, 'name' => $name, 'w' => $info[0], 'h' => $info[1]),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

$in = json_decode((string)file_get_contents('php://input', false, null, 0, 2000000), true);
if (!is_array($in)) $in = array();

if ($action === 'list') {
  // Пачку подхватываем при открытии раздела: отдельная кнопка «проверить,
  // не приехал ли контент» — лишний шаг, о котором все забывают.
  $imp = sfera_q_autoimport();
  echo json_encode(array('ok' => true, 'items' => sfera_q_all(), 'stats' => sfera_q_stats(),
                         'channels' => sfera_ch_all(), 'imported' => $imp,
                         'rubrics' => sfera_rub_all(), 'hypotheses' => sfera_hyp_all(),
                         'mix' => sfera_q_mix(isset($_GET['month']) ? (string)$_GET['month'] : ''),
                         'sign' => sfera_q_sign(),
                         'now' => sfera_q_fmt(time()), 'user' => $user), JSON_UNESCAPED_UNICODE);
  exit;
}

/* Подпись под постами — одна на все каналы. */
if ($action === 'sign_save') {
  $ok = sfera_q_sign_save(isset($in['text']) ? $in['text'] : '');
  echo json_encode(array('ok' => $ok, 'sign' => sfera_q_sign()), JSON_UNESCAPED_UNICODE);
  exit;
}

/* Сохранение списка каналов. Ключ канала генерируется один раз и дальше
   не меняется: на него ссылаются посты в очереди. */
if ($action === 'channels_save') {
  $items = isset($in['items']) && is_array($in['items']) ? $in['items'] : array();
  $clean = array();
  $seen = array();
  $hasDefault = false;
  foreach ($items as $c) {
    if (!is_array($c)) continue;
    $chat = isset($c['chat_id']) ? trim((string)$c['chat_id']) : '';
    $title = isset($c['title']) ? mb_substr(trim((string)$c['title']), 0, 80) : '';
    if ($chat === '') continue;
    $plat = (isset($c['platform']) && $c['platform'] === 'tg') ? 'tg' : 'max';
    $key = isset($c['key']) && $c['key'] !== '' ? preg_replace('/[^a-z0-9\-]/i', '', (string)$c['key'])
         : $plat . '-' . substr(md5($chat . microtime(true)), 0, 6);
    if (isset($seen[$key])) continue;
    $seen[$key] = true;
    $def = !empty($c['default']) && !$hasDefault;
    if ($def) $hasDefault = true;
    // Число подписчиков нужно только предпросмотру: по нему видно, как
    // пост встанет в настоящей шапке канала. На публикацию не влияет.
    $subs = isset($c['subs']) ? preg_replace('/[^0-9]/', '', (string)$c['subs']) : '';
    $clean[] = array('key' => $key, 'title' => $title !== '' ? $title : $chat,
                     'platform' => $plat, 'chat_id' => $chat, 'default' => $def,
                     'subs' => mb_substr($subs, 0, 9),
                     'note' => isset($c['note']) ? mb_substr((string)$c['note'], 0, 120) : '');
  }
  // Один канал обязан быть основным: иначе пост без явного выбора
  // некуда отправлять.
  if ($clean && !$hasDefault) $clean[0]['default'] = true;
  $ok = sfera_ch_save($clean);
  echo json_encode(array('ok' => $ok, 'items' => sfera_ch_all()), JSON_UNESCAPED_UNICODE);
  exit;
}

/* Проверка канала: спрашиваем у площадки, что это за чат и видит ли его
   бот. Без этого название канала в списке — просто подпись, а ошибку
   в номере видно только при первой неудачной публикации. */
/* Подписать публикующего бота на приём событий этим сайтом.
   Не заменяя существующую подписку: у бота она может вести в чужой
   обработчик, который кому-то нужен, а MAX разрешает несколько адресов.
   Секрет приёмника заводим сами — его значение неважно, важно лишь, что
   без него приёмник ничего не принимает. */
function sfera_q_collect_secret(&$cfg) {
  if (!empty($cfg['max_collect_secret'])) return (string)$cfg['max_collect_secret'];
  $home = dirname(isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : __DIR__);
  $path = $home . '/bot.config.php';
  $cur = is_readable($path) ? include $path : array();
  if (!is_array($cur)) $cur = array();
  $new = bin2hex(openssl_random_pseudo_bytes(12));
  $cur['max_collect_secret'] = $new;
  $out = "<?php
// Секреты проекта. Файл лежит ВНЕ корня сайта и не попадает в репозиторий.
"
       . "// Последняя правка из кабинета: " . date('d.m.Y H:i') . "

return "
       . var_export($cur, true) . ";
";
  if (is_readable($path)) @copy($path, $path . '.bak-' . date('Ymd-His'));
  $tmp = $path . '.tmp-' . getmypid();
  if (@file_put_contents($tmp, $out) === false) return '';
  if (!@rename($tmp, $path)) return '';
  $cfg['max_collect_secret'] = $new;
  return $new;
}

/** Адреса подписок бота — одной строкой, чтобы сравнивать до и после. */
function sfera_q_sub_urls($tok, $cfg) {
  $r = sfera_post_req($tok, 'GET', sfera_post_max_base($cfg) . '/subscriptions');
  $out = array();
  if ($r['code'] >= 200 && $r['code'] < 400 && !empty($r['json']['subscriptions'])
      && is_array($r['json']['subscriptions'])) {
    foreach ($r['json']['subscriptions'] as $sb) {
      if (isset($sb['url'])) $out[] = (string)$sb['url'];
    }
  }
  return $out;
}

function sfera_q_seen_cmp($a, $b) {
  if ($a['last'] === $b['last']) return 0;
  return $a['last'] < $b['last'] ? 1 : -1;
}

/* Какие чаты бот видел. Списка чатов у MAX больше нет, а на экране
   «Информация о канале» числовой номер не показывают — человеку его
   попросту негде взять. Бот ловит номер из событий канала; здесь мы
   отдаём пойманное кабинету, чтобы номер вставлялся кнопкой, а не
   переписывался с экрана диагностики. */
if ($action === 'seen_chats') {
  require_once __DIR__ . '/magnets.php';
  require_once __DIR__ . '/notify.php';
  $all = sfera_state_read('max-chats.json');
  $out = array();
  foreach ($all as $k => $c) {
    if (!is_array($c)) continue;
    $id = isset($c['chat_id']) ? (string)$c['chat_id'] : (string)$k;
    if ($id === '') continue;
    $out[] = array(
      'chat_id' => $id,
      'title'   => isset($c['title']) ? (string)$c['title'] : '',
      'type'    => isset($c['type']) ? (string)$c['type'] : '',
      'last'    => isset($c['last']) ? (string)$c['last'] : ''
    );
  }
  // Свежие сверху: номер нужен тому каналу, куда бота только что добавили.
  usort($out, 'sfera_q_seen_cmp');

  /* Пустой список сам по себе ничего не объясняет: бот может быть не
     добавлен в канал, а может — добавлен, но событий не получать вовсе.
     Второе бывает чаще и чинится иначе, поэтому спрашиваем у MAX, стоит
     ли у публикующего бота подписка на события. */
  require_once __DIR__ . '/post.php';
  $cfg = sfera_post_cfg();
  $tok = sfera_post_max_token($cfg);
  $bot = array('token' => $tok !== '', 'hook' => false, 'url' => '', 'error' => '', 'name' => '');
  if ($tok !== '') {
    /* Кто мы для площадки. «Я ввёл токен нужного бота» и «публикуем от
       его имени» — разные утверждения, и пока имя не видно, спорить
       с ними нечем. */
    $me = sfera_post_req($tok, 'GET', sfera_post_max_base($cfg) . '/me');
    if ($me['code'] >= 200 && $me['code'] < 400) {
      $bot['name'] = isset($me['json']['name']) ? (string)$me['json']['name'] : '';
      if ($bot['name'] === '' && isset($me['json']['username'])) {
        $bot['name'] = '@' . (string)$me['json']['username'];
      }
    }
    $r = sfera_post_req($tok, 'GET', sfera_post_max_base($cfg) . '/subscriptions');
    /* Нулевой код — это оборванная связь, а не отрицательный ответ: при
       сетевом сбое sfera_post_req отдаёт code 0 и пустой массив, и без
       этой проверки кабинет обвинял бы подписку в том, чего не знает. */
    if ($r['code'] < 200 || $r['code'] >= 400) {
      $bot['error'] = isset($r['json']['message'])
        ? (string)$r['json']['message']
        : ($r['code'] ? 'ответ ' . $r['code'] : 'площадка не ответила');
    } elseif (!isset($r['json']['subscriptions'])) {
      $bot['error'] = 'в ответе площадки нет списка подписок';
    } else {
      $subs = is_array($r['json']['subscriptions']) ? $r['json']['subscriptions'] : array();
      $bot['hook'] = !empty($subs);
      /* Подписок может быть несколько, и показывать только первую — значит
         скрывать ровно ту, из-за которой события не доходят: бот может
         слать их в чужой обработчик, а сайт ждать их и не дождаться. */
      $bot['urls'] = array();
      foreach ($subs as $sb) {
        if (isset($sb['url'])) $bot['urls'][] = (string)$sb['url'];
      }
      if (!empty($bot['urls'])) $bot['url'] = $bot['urls'][0];
      // Доходят ли события до этого сайта: ищем свой адрес среди подписок.
      $host = isset($_SERVER['HTTP_HOST']) ? (string)$_SERVER['HTTP_HOST'] : '';
      $bot['ours'] = false;
      if ($host !== '') {
        foreach ($bot['urls'] as $u) {
          if (stripos($u, $host) !== false) { $bot['ours'] = true; break; }
        }
      }
    }
  }

  /* Если вебхука у публикующего бота нет, события ему никуда не уходят —
     они копятся у площадки, и их можно забрать запросом. Это и есть
     единственный способ узнать номер канала для бота без вебхука: добавили
     админом — пришло событие — забрали. Маркер не подтверждаем, чтобы не
     съесть события у того, кто их ждёт. */
  if ($tok !== '' && $bot['error'] === '') {
    $up = sfera_post_req($tok, 'GET', sfera_post_max_base($cfg) . '/updates?limit=100');
    if ($up['code'] >= 200 && $up['code'] < 400 && !empty($up['json']['updates'])) {
      $have = array();
      foreach ($out as $o) $have[$o['chat_id']] = true;
      foreach ($up['json']['updates'] as $u) {
        if (!is_array($u)) continue;
        $cid = null;
        foreach (array('chat_id', 'chat') as $k) {
          if (isset($u[$k]) && !is_array($u[$k])) { $cid = $u[$k]; break; }
          if (isset($u[$k]['chat_id'])) { $cid = $u[$k]['chat_id']; break; }
        }
        if ($cid === null && isset($u['message']['recipient']['chat_id'])) {
          $cid = $u['message']['recipient']['chat_id'];
        }
        if ($cid === null) continue;
        $cid = (string)$cid;
        if (isset($have[$cid])) continue;
        $have[$cid] = true;
        $out[] = array('chat_id' => $cid, 'title' => '', 'type' => '',
                       'last' => date('c'), 'fresh' => true);
      }
    }
  }

  /* У канала в событии названия часто нет, и список из «без названия»
     читается не лучше голых цифр. Спрашиваем имя у площадки — но только
     для каналов (их единицы) и не больше пяти за раз: переписок с людьми
     в списке десятки, и ради их имён дёргать MAX незачем. */
  if ($tok !== '' && $bot['error'] === '') {
    $asked = 0;
    for ($i = 0; $i < count($out); $i++) {
      if ($asked >= 5) break;
      if (substr($out[$i]['chat_id'], 0, 1) !== '-') continue;
      $asked++;
      $ri = sfera_post_req($tok, 'GET',
        sfera_post_max_base($cfg) . '/chats/' . rawurlencode($out[$i]['chat_id']));
      /* Видит ли канал тот бот, которым публикуем. Чаты в список попадают
         от бота, который ловит события, а публикует тот, чей токен задан
         для публикации, — это бывают разные боты, и тогда номер в кабинете
         есть, а пост не уходит. Пусть это будет видно до первой публикации,
         а не после неё. */
      $out[$i]['mine'] = ($ri['code'] >= 200 && $ri['code'] < 400);
      if (!$out[$i]['mine']) continue;
      if ($out[$i]['title'] === '' && !empty($ri['json']['title'])) {
        $out[$i]['title'] = (string)$ri['json']['title'];
      }
      if ($out[$i]['type'] === '' && !empty($ri['json']['type'])) {
        $out[$i]['type'] = (string)$ri['json']['type'];
      }
    }
  }

  echo json_encode(array('ok' => true, 'items' => $out, 'bot' => $bot), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'hook_add') {
  require_once __DIR__ . '/post.php';
  $cfg = sfera_post_cfg();
  $tok = sfera_post_max_token($cfg);
  if ($tok === '') {
    echo json_encode(array('ok' => false, 'error' => 'не задан токен бота MAX — шаг 1 на этой вкладке'),
                     JSON_UNESCAPED_UNICODE);
    exit;
  }
  $secret = sfera_q_collect_secret($cfg);
  if ($secret === '') {
    echo json_encode(array('ok' => false,
      'error' => 'не удалось записать секрет в bot.config.php — проверьте права на файл'),
      JSON_UNESCAPED_UNICODE);
    exit;
  }
  $host = isset($_SERVER['HTTP_HOST']) ? (string)$_SERVER['HTTP_HOST'] : '';
  if ($host === '') {
    echo json_encode(array('ok' => false, 'error' => 'не удалось определить адрес сайта'),
                     JSON_UNESCAPED_UNICODE);
    exit;
  }
  $url = isset($in['url']) && $in['url'] !== ''
       ? (string)$in['url']
       : 'https://' . $host . '/bot/max-collect.php?s=' . rawurlencode($secret);

  // Что было до нас: если площадка держит только один адрес, подписка не
  // добавится, а заменит чужую — и сторонняя интеграция умрёт молча.
  // Сравниваем до и после и говорим прямо, что получилось.
  $was = sfera_q_sub_urls($tok, $cfg);

  $r = sfera_post_req($tok, 'POST', sfera_post_max_base($cfg) . '/subscriptions',
                      array('url' => $url));
  if ($r['code'] < 200 || $r['code'] >= 400) {
    echo json_encode(array('ok' => false,
      'error' => isset($r['json']['message']) ? (string)$r['json']['message']
               : ($r['code'] ? 'ответ ' . $r['code'] : 'площадка не ответила')),
      JSON_UNESCAPED_UNICODE);
    exit;
  }

  $now = sfera_q_sub_urls($tok, $cfg);
  $lost = array();
  foreach ($was as $u) {
    if (!in_array($u, $now, true)) $lost[] = $u;
  }
  echo json_encode(array('ok' => true, 'urls' => $now, 'lost' => $lost), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'channel_probe') {
  require_once __DIR__ . '/post.php';
  $cfg = sfera_post_cfg();
  $chat = isset($in['chat_id']) ? trim((string)$in['chat_id']) : '';
  $plat = (isset($in['platform']) && $in['platform'] === 'tg') ? 'tg' : 'max';
  if ($chat === '') {
    echo json_encode(array('ok' => false, 'error' => 'не указан номер канала'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  if ($plat === 'tg') {
    $token = sfera_post_tg_token($cfg);
    if ($token === '') {
      echo json_encode(array('ok' => false, 'error' => 'не задан токен бота Telegram — шаг 1 на этой вкладке'),
                       JSON_UNESCAPED_UNICODE);
      exit;
    }
    $r = sfera_post_req('', 'POST', sfera_post_tg_base($cfg) . '/bot' . $token . '/getChat',
                        array('chat_id' => $chat));
    if (empty($r['json']['ok'])) {
      echo json_encode(array('ok' => false,
        'error' => isset($r['json']['description']) ? $r['json']['description'] : ('ответ ' . $r['code'])),
        JSON_UNESCAPED_UNICODE);
      exit;
    }
    $c = $r['json']['result'];
    echo json_encode(array('ok' => true,
      'title' => isset($c['title']) ? $c['title'] : (isset($c['username']) ? '@' . $c['username'] : $chat),
      'type' => isset($c['type']) ? $c['type'] : ''), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $token = sfera_post_max_token($cfg);
  if ($token === '') {
    echo json_encode(array('ok' => false, 'error' => 'нет токена MAX в конфиге'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $r = sfera_post_req($token, 'GET', sfera_post_max_base($cfg) . '/chats/' . rawurlencode($chat));
  if ($r['code'] >= 400 || empty($r['json'])) {
    $msg = isset($r['json']['message']) ? (string)$r['json']['message'] : ('ответ ' . $r['code']);
    /* «Chat not found» площадка отвечает и на выдуманный номер, и на
       настоящий чат, в котором бота просто нет. Второе — обычный случай
       и обычная засада: ботов в конфиге три, админом канала добавляют
       одного, а публикует тот, чей токен задан для публикации. Сообщение
       «чат не найден» об этом не говорит ни слова, и человек ищет ошибку
       в номере, которого в нём нет. */
    if ($r['code'] === 404 || stripos($msg, 'not found') !== false) {
      $msg = 'бот, которым публикуем, этот чат не видит. Либо номер не тот, либо '
           . 'в канал добавлен другой бот: админом канала должен быть именно тот, '
           . 'чей токен стоит в поле «Бот в MAX» в шаге 1.';
    }
    echo json_encode(array('ok' => false, 'error' => $msg), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $c = $r['json'];
  echo json_encode(array('ok' => true,
    'title' => isset($c['title']) ? $c['title'] : $chat,
    'type' => isset($c['type']) ? $c['type'] : '',
    'members' => isset($c['participants_count']) ? $c['participants_count'] : null), JSON_UNESCAPED_UNICODE);
  exit;
}

/* Тестовая публикация: отправить прямо сейчас в один канал.
   Нужна до того, как пост встанет в очередь: по превью видно вёрстку,
   но не видно, как площадка обойдётся с длиной, ссылками и картинкой.
   Очередь при этом не трогаем — пост остаётся запланированным. */
if ($action === 'send_test') {
  require_once __DIR__ . '/post.php';
  $cfg = sfera_post_cfg();
  $key = isset($in['channel']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$in['channel']) : '';
  $ch = $key !== '' ? sfera_ch_get($key) : null;
  if (!$ch) {
    echo json_encode(array('ok' => false, 'error' => 'канал не найден'), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $text = '';
  $files = array();
  $id = isset($in['id']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$in['id']) : '';
  if ($id !== '') {
    foreach (sfera_q_all() as $it) {
      if (isset($it['id']) && $it['id'] === $id) {
        $text = sfera_q_text_for($it, $key);
        $files = sfera_q_media_for($it, $key);
        break;
      }
    }
  }
  /* Пост может быть ещё не сохранён — тогда текст приходит прямо из формы.
     Так проверка возможна на черновике, до записи в очередь. Подпись к
     нему добавляем здесь же: кабинет шлёт текст поля, а подпись живёт на
     сервере, и без этого «Отправить сейчас» уносил пост без контактов —
     притом что предпросмотр их показывал. */
  if ($text === '' && isset($in['text'])) {
    $text = (string)$in['text'];
    if (empty($in['nosign'])) {
      $sign = sfera_q_sign();
      if ($sign !== '' && trim($text) !== '') $text = rtrim($text) . "\n\n" . $sign;
    }
  }
  if (!$files && isset($in['media']) && is_array($in['media'])) {
    foreach ($in['media'] as $m) {
      $m = basename((string)$m);
      $f = sfera_q_dir() . '/media/' . $m;
      if ($m !== '' && is_readable($f)) $files[] = $f;
    }
  }
  if (trim($text) === '' && !$files) {
    echo json_encode(array('ok' => false, 'error' => 'нечего отправлять: пустой текст'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  // Пометка по умолчанию: в боевом канале тест не должен выглядеть
  // настоящим постом. Снять её — осознанное решение, а не умолчание.
  if (!isset($in['mark']) || $in['mark']) {
    $text = "\xF0\x9F\xA7\xAA Тестовая публикация\n\n" . $text;
  }

  $chat = isset($ch['chat_id']) ? (string)$ch['chat_id'] : '';
  $r = (isset($ch['platform']) && $ch['platform'] === 'tg')
     ? sfera_post_tg($cfg, $text, $files, $chat)
     : sfera_post_max($cfg, $text, $files, $chat);
  sfera_post_log('тест в ' . (isset($ch['title']) ? $ch['title'] : $chat),
                 $r['ok'] ? 'ок' : $r['error']);
  echo json_encode(array('ok' => !empty($r['ok']), 'error' => isset($r['error']) ? $r['error'] : '',
                         'channel' => isset($ch['title']) ? $ch['title'] : $chat), JSON_UNESCAPED_UNICODE);
  exit;
}

/* Справочник направлений. Ключ генерируется один раз: на него ссылаются
   посты и гипотезы, и смена ключа оборвала бы эти связи. */
if ($action === 'rubrics_save') {
  $items = isset($in['items']) && is_array($in['items']) ? $in['items'] : array();
  $clean = array(); $seen = array();
  foreach ($items as $r) {
    if (!is_array($r)) continue;
    $title = isset($r['title']) ? mb_substr(trim((string)$r['title']), 0, 60) : '';
    if ($title === '') continue;
    $key = isset($r['key']) && $r['key'] !== ''
         ? preg_replace('/[^a-z0-9\-]/i', '', (string)$r['key'])
         : 'r' . substr(md5($title . microtime(true)), 0, 6);
    if (isset($seen[$key])) continue;
    $seen[$key] = true;
    $color = isset($r['color']) && preg_match('/^#[0-9a-f]{6}$/i', (string)$r['color'])
           ? (string)$r['color'] : '#5c6374';
    $clean[] = array(
      'key' => $key, 'title' => $title, 'color' => $color,
      'share' => max(0, min(31, (int)(isset($r['share']) ? $r['share'] : 0))),
      'visual' => isset($r['visual']) ? mb_substr((string)$r['visual'], 0, 120) : '',
      'note' => isset($r['note']) ? mb_substr((string)$r['note'], 0, 300) : '',
    );
  }
  $ok = sfera_rub_save($clean);
  echo json_encode(array('ok' => $ok, 'items' => sfera_rub_all(), 'mix' => sfera_q_mix()),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

/* Гипотезы: темы со статусом и результатом. Пока тема здесь, её можно
   переписывать сколько угодно — в канал она не уйдёт. */
if ($action === 'hyp_save') {
  $items = isset($in['items']) && is_array($in['items']) ? $in['items'] : array();
  $old = array();
  foreach (sfera_hyp_all() as $h) if (isset($h['id'])) $old[$h['id']] = $h;
  $clean = array();
  foreach ($items as $h) {
    if (!is_array($h)) continue;
    $title = isset($h['title']) ? mb_substr(trim((string)$h['title']), 0, 160) : '';
    if ($title === '') continue;
    $id = isset($h['id']) && $h['id'] !== ''
        ? preg_replace('/[^a-z0-9\-]/i', '', (string)$h['id'])
        : 'h' . substr(md5($title . microtime(true)), 0, 8);
    $st = isset($h['status']) ? (string)$h['status'] : 'idea';
    if (!in_array($st, array('idea', 'work', 'done', 'rejected'), true)) $st = 'idea';
    $clean[] = array(
      'id' => $id, 'title' => $title, 'status' => $st,
      'rubric' => isset($h['rubric']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$h['rubric']) : '',
      'note' => isset($h['note']) ? mb_substr((string)$h['note'], 0, 600) : '',
      'result' => isset($h['result']) ? mb_substr((string)$h['result'], 0, 400) : '',
      'created' => isset($old[$id]['created']) ? $old[$id]['created'] : date('c'),
    );
  }
  $ok = sfera_hyp_save($clean);
  echo json_encode(array('ok' => $ok, 'items' => sfera_hyp_all()), JSON_UNESCAPED_UNICODE);
  exit;
}

/* Снять из очереди все черновики разом. Нужно, когда пачка контента
   забракована целиком: чистить тридцать карточек по одной — работа,
   которую никто не доведёт до конца. Опубликованное не трогаем. */
if ($action === 'purge_drafts') {
  $keep = array(); $gone = 0;
  foreach (sfera_q_all() as $it) {
    if ((isset($it['status']) ? $it['status'] : '') === 'draft') { $gone++; continue; }
    $keep[] = $it;
  }
  $ok = $gone ? sfera_q_save($keep) : true;
  echo json_encode(array('ok' => $ok, 'removed' => $gone, 'stats' => sfera_q_stats()),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'save') {
  /* Сохраняем пачку целиком: админка загружает месяц постов разом, и
     отправлять их по одному значит оставлять очередь в полусобранном
     состоянии, если связь оборвётся посередине. */
  $items = isset($in['items']) && is_array($in['items']) ? $in['items'] : array();
  $old = array();
  foreach (sfera_q_all() as $it) if (isset($it['id'])) $old[$it['id']] = $it;

  $clean = array();
  foreach ($items as $it) {
    if (!is_array($it)) continue;
    $id = isset($it['id']) && $it['id'] !== '' ? preg_replace('/[^a-z0-9\-]/i', '', (string)$it['id']) : sfera_q_id();
    $text = isset($it['text']) ? trim((string)$it['text']) : '';
    $at = isset($it['at']) ? trim((string)$it['at']) : '';
    $status = isset($it['status']) ? (string)$it['status'] : 'waiting';
    if (!in_array($status, array('waiting', 'draft', 'posted', 'error'), true)) $status = 'waiting';
    $media = array();
    if (isset($it['media']) && is_array($it['media'])) {
      foreach ($it['media'] as $m) { $m = basename((string)$m); if ($m !== '') $media[] = $m; }
    }
    // Опубликованное не переписываем из админки: ссылка и время выхода —
    // это факт, а не поле формы.
    if (isset($old[$id]) && isset($old[$id]['status']) && $old[$id]['status'] === 'posted') {
      $clean[] = $old[$id];
      continue;
    }
    // Каналы поста — ключами из справочника. Пустой список означает
    // «канал по умолчанию»: так старые записи продолжают работать.
    $chans = array();
    if (isset($it['channels']) && is_array($it['channels'])) {
      foreach ($it['channels'] as $k) {
        $k = preg_replace('/[^a-z0-9\-]/i', '', (string)$k);
        if ($k !== '') $chans[] = $k;
      }
    }
    /* Свой текст на канал. Храним только для выбранных каналов: вкладка,
       которую сняли с поста, не должна оставлять за собой невидимый текст,
       который однажды уедет в канал при обратном включении. */
    $variants = array();
    $perCh = !empty($it['per_channel']);
    if ($perCh && isset($it['variants']) && is_array($it['variants'])) {
      foreach ($it['variants'] as $k => $v) {
        $k = preg_replace('/[^a-z0-9\-]/i', '', (string)$k);
        if ($k === '' || !is_array($v) || !in_array($k, $chans, true)) continue;
        $vt = isset($v['text']) ? trim((string)$v['text']) : '';
        $vm = array();
        if (isset($v['media']) && is_array($v['media'])) {
          foreach ($v['media'] as $m) { $m = basename((string)$m); if ($m !== '') $vm[] = $m; }
        }
        if ($vt === '' && !$vm) continue;
        $variants[$k] = array('text' => mb_substr($vt, 0, 8000), 'media' => array_slice($vm, 0, 4));
      }
    }

    $row = array(
      'id' => $id,
      // uid ставит автоимпорт; он держит пост привязанным к пачке,
      // чтобы тот же материал не приехал второй раз.
      'uid' => isset($old[$id]['uid']) ? $old[$id]['uid'] : '',
      'rubric' => isset($it['rubric']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$it['rubric']) : '',
      // Заметка для себя: чем иллюстрировать. В канал не уходит.
      'visual' => isset($it['visual']) ? mb_substr(trim((string)$it['visual']), 0, 200) : '',
      'text' => mb_substr($text, 0, 8000),
      'media' => array_slice($media, 0, 4),
      'at' => $at,
      'per_channel' => $perCh && $variants ? true : false,
      'variants' => $variants,
      'nosign' => !empty($it['nosign']),
      'channels' => array_slice(array_unique($chans), 0, 6),
      'status' => $status,
      'created' => isset($old[$id]['created']) ? $old[$id]['created'] : date('c'),
      'author' => isset($old[$id]['author']) ? $old[$id]['author'] : $user,
      'posted_at' => isset($old[$id]['posted_at']) ? $old[$id]['posted_at'] : '',
      'mid' => isset($old[$id]['mid']) ? $old[$id]['mid'] : '',
      'error' => isset($old[$id]['error']) ? $old[$id]['error'] : '',
    );
    $clean[] = $row;
  }
  // Картинки удалённых постов стираем: иначе папка медиа растёт вечно.
  $used = array();
  foreach ($clean as $it) {
    foreach ($it['media'] as $m) $used[$m] = true;
    $vs = isset($it['variants']) && is_array($it['variants']) ? $it['variants'] : array();
    foreach ($vs as $v) {
      $vm = isset($v['media']) && is_array($v['media']) ? $v['media'] : array();
      foreach ($vm as $m) $used[$m] = true;
    }
  }
  foreach ($old as $it) {
    $m = isset($it['media']) && is_array($it['media']) ? $it['media'] : array();
    foreach ($m as $name) {
      $name = basename((string)$name);
      if ($name !== '' && empty($used[$name])) @unlink(sfera_q_dir() . '/media/' . $name);
    }
  }
  $ok = sfera_q_save($clean);
  echo json_encode(array('ok' => $ok, 'count' => count($clean), 'stats' => sfera_q_stats()),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'media') {
  // Картинки лежат вне корня сайта, напрямую по адресу их не открыть.
  // Для предпросмотра в админке отдаём их этим же файлом, под тем же входом.
  $name = basename(isset($_GET['name']) ? (string)$_GET['name'] : '');
  $p = sfera_q_dir() . '/media/' . $name;
  if ($name === '' || !is_readable($p)) { http_response_code(404); exit; }
  $info = @getimagesize($p);
  header('Content-Type: ' . ($info && !empty($info['mime']) ? $info['mime'] : 'application/octet-stream'));
  header('Cache-Control: private, max-age=600');
  readfile($p);
  exit;
}

/* ─────────────────────────────────────────────────────────────────────────
   Витрина 5 предложенных постов с креативами (упрощённый режим /admin/max/):
   - хранение 5 карточек и правок текста/оформления вне корня сайта (proposals.json)
   - автопоиск чата «Сфера - Согласование контента» и боевого канала по всем ботам MAX
   - мгновенная отправка по 2 кнопкам: «В чат согласования» и «В боевой канал»
   ───────────────────────────────────────────────────────────────────────── */

function sfera_prop_file() { return sfera_q_dir() . '/proposals.json'; }
function sfera_prop_targets_file() { return sfera_q_dir() . '/proposal-targets.json'; }

define('SFERA_PROP_SEED_VER', 3);

function sfera_prop_seed($force = false) {
  $f = sfera_prop_file();
  if (!$force && is_readable($f)) {
    $j = json_decode((string)file_get_contents($f), true);
    $ver = isset($j['seed_version']) ? (int)$j['seed_version'] : 1;
    if ($ver >= SFERA_PROP_SEED_VER && isset($j['items']) && is_array($j['items']) && count($j['items']) > 0) {
      return $j['items'];
    }
  }
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : dirname(dirname(__DIR__));
  $srcDir = $root . '/bot/import/proposals';
  $srcJson = $srcDir . '/proposals.json';
  if (!is_readable($srcJson)) return array();
  $j = json_decode((string)file_get_contents($srcJson), true);
  $items = isset($j['items']) && is_array($j['items']) ? $j['items'] : array();
  $out = array();
  foreach ($items as $idx => $it) {
    if (!is_array($it)) continue;
    $img = isset($it['image']) ? basename((string)$it['image']) : '';
    $mediaName = '';
    if ($img !== '' && is_readable($srcDir . '/' . $img)) {
      $dest = 'prop-v' . SFERA_PROP_SEED_VER . '-' . $img;
      if ($force || !is_readable(sfera_q_dir() . '/media/' . $dest)) {
        @copy($srcDir . '/' . $img, sfera_q_dir() . '/media/' . $dest);
      }
      if (is_readable(sfera_q_dir() . '/media/' . $dest)) $mediaName = $dest;
    }
    $out[] = array(
      'id' => isset($it['id']) ? (string)$it['id'] : ('prop-' . ($idx + 1)),
      'slotLabel' => isset($it['slotLabel']) ? (string)$it['slotLabel'] : ('Предложенный пост № ' . ($idx + 1)),
      'diorama' => isset($it['diorama']) ? (string)$it['diorama'] : 'crane',
      'text' => isset($it['text']) ? (string)$it['text'] : '',
      'media' => $mediaName,
      'nosign' => !empty($it['nosign']),
      'card' => isset($it['card']) && is_array($it['card']) ? $it['card'] : array(),
      'approval_sent_at' => '',
      'live_sent_at' => '',
    );
  }
  sfera_prop_save($out);
  return $out;
}

function sfera_prop_save($items) {
  $f = sfera_prop_file();
  $tmp = $f . '.' . getmypid() . '.tmp';
  $data = json_encode(array('seed_version' => SFERA_PROP_SEED_VER, 'items' => array_values($items), 'saved' => date('c')),
                      JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
  if (@file_put_contents($tmp, $data) === false) return false;
  return @rename($tmp, $f);
}

/** Все уникальные токены ботов MAX из bot.config.php. */
function sfera_prop_max_tokens($cfg) {
  $slots = array();
  foreach (array('max_post_token', 'max_token', 'max2_token') as $k) {
    if (!empty($cfg[$k])) {
      $v = trim((string)$cfg[$k]);
      if ($v !== '' && !in_array($v, $slots, true)) $slots[$k] = $v;
    }
  }
  return $slots;
}

/** Автопоиск всех чатов и каналов MAX, которые видят боты компании. */
function sfera_prop_detect_chats() {
  require_once __DIR__ . '/post.php';
  require_once __DIR__ . '/magnets.php';
  $cfg = sfera_post_cfg();
  $tokens = sfera_prop_max_tokens($cfg);
  $base = sfera_post_max_base($cfg);

  $cids = array();
  // 1) Из сохранённых событий вебхуков
  $stateChats = function_exists('sfera_state_read') ? sfera_state_read('max-chats.json') : array();
  if (is_array($stateChats)) {
    foreach ($stateChats as $k => $c) {
      $id = is_array($c) && isset($c['chat_id']) ? (string)$c['chat_id'] : (string)$k;
      if ($id !== '' && substr($id, 0, 1) === '-') {
        $cids[$id] = array(
          'chat_id' => $id,
          'title' => is_array($c) && isset($c['title']) ? (string)$c['title'] : '',
          'type' => is_array($c) && isset($c['type']) ? (string)$c['type'] : '',
          'bot_slot' => '',
        );
      }
    }
  }
  // 2) Из channels.json и bot.config.php
  if (!empty($cfg['max_chat_id'])) {
    $id = trim((string)$cfg['max_chat_id']);
    if ($id !== '' && !isset($cids[$id])) {
      $cids[$id] = array('chat_id' => $id, 'title' => 'Боевой канал MAX', 'type' => 'channel', 'bot_slot' => '');
    }
  }
  foreach (sfera_ch_all() as $ch) {
    if (isset($ch['platform']) && $ch['platform'] === 'max' && !empty($ch['chat_id'])) {
      $id = trim((string)$ch['chat_id']);
      if (!isset($cids[$id])) {
        $cids[$id] = array('chat_id' => $id, 'title' => isset($ch['title']) ? (string)$ch['title'] : '', 'type' => '', 'bot_slot' => '');
      }
    }
  }
  // 3) Опрашиваем /chats и /updates по каждому токену бота
  foreach ($tokens as $slot => $tok) {
    $rc = sfera_post_req($tok, 'GET', $base . '/chats?count=50');
    if ($rc['code'] >= 200 && $rc['code'] < 400 && !empty($rc['json']['chats']) && is_array($rc['json']['chats'])) {
      foreach ($rc['json']['chats'] as $c) {
        $id = isset($c['chat_id']) ? (string)$c['chat_id'] : (isset($c['id']) ? (string)$c['id'] : '');
        if ($id === '' || (substr($id, 0, 1) !== '-' && (!isset($c['type']) || $c['type'] === 'dialog'))) continue;
        $cids[$id] = array(
          'chat_id' => $id,
          'title' => isset($c['title']) ? (string)$c['title'] : (isset($cids[$id]['title']) ? $cids[$id]['title'] : ''),
          'type' => isset($c['type']) ? (string)$c['type'] : '',
          'bot_slot' => $slot,
        );
      }
    }
    $up = sfera_post_req($tok, 'GET', $base . '/updates?limit=100');
    if ($up['code'] >= 200 && $up['code'] < 400 && !empty($up['json']['updates']) && is_array($up['json']['updates'])) {
      foreach ($up['json']['updates'] as $u) {
        if (!is_array($u)) continue;
        $cid = null;
        if (isset($u['chat_id']) && !is_array($u['chat_id'])) $cid = $u['chat_id'];
        elseif (isset($u['chat']['chat_id'])) $cid = $u['chat']['chat_id'];
        elseif (isset($u['message']['recipient']['chat_id'])) $cid = $u['message']['recipient']['chat_id'];
        if ($cid === null) continue;
        $cid = (string)$cid;
        if (substr($cid, 0, 1) !== '-') continue;
        if (!isset($cids[$cid])) {
          $cids[$cid] = array('chat_id' => $cid, 'title' => '', 'type' => '', 'bot_slot' => $slot);
        }
      }
    }
  }
  // 4) Уточняем название и доступность каждого чата через GET /chats/{id}
  $checked = 0;
  foreach ($cids as $id => $row) {
    if ($checked >= 15) break;
    $checked++;
    foreach ($tokens as $slot => $tok) {
      $ri = sfera_post_req($tok, 'GET', $base . '/chats/' . rawurlencode($id));
      if ($ri['code'] >= 200 && $ri['code'] < 400 && !empty($ri['json'])) {
        if (!empty($ri['json']['title'])) $cids[$id]['title'] = (string)$ri['json']['title'];
        if (!empty($ri['json']['type'])) $cids[$id]['type'] = (string)$ri['json']['type'];
        $cids[$id]['bot_slot'] = $slot;
        break;
      }
    }
  }
  return array_values($cids);
}

function sfera_prop_targets($autoDetect = false) {
  require_once __DIR__ . '/post.php';
  $cfg = sfera_post_cfg();
  $f = sfera_prop_targets_file();
  $saved = array();
  if (is_readable($f)) {
    $j = json_decode((string)file_get_contents($f), true);
    if (is_array($j)) $saved = $j;
  }
  $approvalId = isset($saved['approval_chat_id']) ? trim((string)$saved['approval_chat_id']) : '';
  $approvalTitle = isset($saved['approval_title']) ? trim((string)$saved['approval_title']) : 'Сфера - Согласование контента';
  $approvalPlatform = isset($saved['approval_platform']) && $saved['approval_platform'] === 'tg' ? 'tg' : 'max';
  $liveMaxId = isset($saved['live_max_id']) ? trim((string)$saved['live_max_id']) : '';
  $liveMaxTitle = isset($saved['live_max_title']) ? trim((string)$saved['live_max_title']) : 'Боевой канал MAX';
  $liveTgId = isset($saved['live_tg_id']) ? trim((string)$saved['live_tg_id']) : '';
  $alsoTg = !empty($saved['also_tg']);
  $approvalHeader = !empty($saved['approval_header']);

  if ($liveMaxId === '' && !empty($cfg['max_chat_id'])) {
    $liveMaxId = trim((string)$cfg['max_chat_id']);
  }
  if ($liveTgId === '' && !empty($cfg['tg_channel'])) {
    $liveTgId = trim((string)$cfg['tg_channel']);
  }
  foreach (sfera_ch_all() as $ch) {
    if ($liveMaxId === '' && isset($ch['platform']) && $ch['platform'] === 'max' && !empty($ch['chat_id'])) {
      $liveMaxId = trim((string)$ch['chat_id']);
      if (!empty($ch['title'])) $liveMaxTitle = (string)$ch['title'];
    }
    if ($liveTgId === '' && isset($ch['platform']) && $ch['platform'] === 'tg' && !empty($ch['chat_id'])) {
      $liveTgId = trim((string)$ch['chat_id']);
    }
  }

  $detected = array();
  if ($autoDetect || $approvalId === '' || $liveMaxId === '') {
    $detected = sfera_prop_detect_chats();
    foreach ($detected as $dc) {
      $tLow = mb_strtolower((string)$dc['title'], 'UTF-8');
      if ($approvalId === '' && (strpos($tLow, 'согласован') !== false || ($dc['type'] === 'chat' && $dc['chat_id'] !== $liveMaxId))) {
        if (strpos($tLow, 'согласован') !== false) {
          $approvalId = $dc['chat_id'];
          $approvalTitle = $dc['title'] !== '' ? $dc['title'] : 'Сфера - Согласование контента';
        }
      }
      if ($liveMaxId === '' && $dc['type'] === 'channel' && strpos($tLow, 'согласован') === false) {
        $liveMaxId = $dc['chat_id'];
        if ($dc['title'] !== '') $liveMaxTitle = $dc['title'];
      }
    }
  }

  return array(
    'approval_chat_id' => $approvalId,
    'approval_title' => $approvalTitle,
    'approval_platform' => $approvalPlatform,
    'approval_header' => $approvalHeader,
    'live_max_id' => $liveMaxId,
    'live_max_title' => $liveMaxTitle,
    'live_tg_id' => $liveTgId,
    'also_tg' => $alsoTg,
    'detected' => $detected,
  );
}

/** Отправка в MAX с автоподбором рабочего токена из bot.config.php (если в чате согласования другой бот). */
function sfera_prop_send_max_smart($cfg, $text, $files, $chatId) {
  $tokens = sfera_prop_max_tokens($cfg);
  if (!$tokens) return array('ok' => false, 'mid' => '', 'error' => 'Не задан токен бота MAX (вкладка Ключи / Боты)');
  $lastErr = '';
  foreach ($tokens as $slot => $tok) {
    $cfgTry = $cfg;
    $cfgTry['max_post_token'] = $tok;
    $r = sfera_post_max($cfgTry, $text, $files, $chatId);
    if (!empty($r['ok'])) return $r;
    $lastErr = isset($r['error']) ? (string)$r['error'] : 'ошибка MAX';
  }
  return array('ok' => false, 'mid' => '', 'error' => $lastErr);
}

if ($action === 'proposals_load') {
  $items = sfera_prop_seed(false);
  $targets = sfera_prop_targets(false);
  echo json_encode(array(
    'ok' => true,
    'items' => $items,
    'targets' => $targets,
    'sign' => sfera_q_sign(),
    'channels' => sfera_ch_all(),
    'now' => sfera_q_fmt(time()),
    'user' => $user,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'proposals_reset') {
  $items = sfera_prop_seed(true);
  echo json_encode(array('ok' => true, 'items' => $items), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'targets_detect') {
  $targets = sfera_prop_targets(true);
  // Если автопоиск нашёл ID — сразу сохраним, чтобы не терялось
  if ($targets['approval_chat_id'] !== '' || $targets['live_max_id'] !== '') {
    $saveData = $targets;
    unset($saveData['detected']);
    @file_put_contents(sfera_prop_targets_file(), json_encode($saveData, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX);
  }
  echo json_encode(array('ok' => true, 'targets' => $targets), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'targets_save') {
  $saveData = array(
    'approval_chat_id' => isset($in['approval_chat_id']) ? trim((string)$in['approval_chat_id']) : '',
    'approval_title' => isset($in['approval_title']) ? mb_substr(trim((string)$in['approval_title']), 0, 90) : 'Сфера - Согласование контента',
    'approval_platform' => (isset($in['approval_platform']) && $in['approval_platform'] === 'tg') ? 'tg' : 'max',
    'approval_header' => !empty($in['approval_header']),
    'live_max_id' => isset($in['live_max_id']) ? trim((string)$in['live_max_id']) : '',
    'live_max_title' => isset($in['live_max_title']) ? mb_substr(trim((string)$in['live_max_title']), 0, 90) : 'Боевой канал MAX',
    'live_tg_id' => isset($in['live_tg_id']) ? trim((string)$in['live_tg_id']) : '',
    'also_tg' => !empty($in['also_tg']),
    'saved' => date('c'),
  );
  $ok = @file_put_contents(sfera_prop_targets_file(), json_encode($saveData, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX) !== false;
  echo json_encode(array('ok' => $ok, 'targets' => sfera_prop_targets(false)), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'proposals_save') {
  $cur = sfera_prop_seed(false);
  $byId = array();
  foreach ($cur as $c) $byId[$c['id']] = $c;
  $incoming = isset($in['items']) && is_array($in['items']) ? $in['items'] : array();
  $clean = array();
  foreach ($incoming as $idx => $it) {
    if (!is_array($it)) continue;
    $id = isset($it['id']) && $it['id'] !== '' ? preg_replace('/[^a-z0-9\-]/i', '', (string)$it['id']) : ('prop-' . ($idx + 1));
    $prev = isset($byId[$id]) ? $byId[$id] : array();
    $clean[] = array(
      'id' => $id,
      'slotLabel' => isset($it['slotLabel']) ? mb_substr(trim((string)$it['slotLabel']), 0, 120) : (isset($prev['slotLabel']) ? $prev['slotLabel'] : ('Пост № ' . ($idx + 1))),
      'isoKind' => isset($it['isoKind']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$it['isoKind']) : (isset($prev['isoKind']) ? $prev['isoKind'] : 'crane'),
      'text' => isset($it['text']) ? mb_substr(trim((string)$it['text']), 0, 8000) : '',
      'media' => isset($it['media']) ? basename((string)$it['media']) : '',
      'nosign' => !empty($it['nosign']),
      'card' => isset($it['card']) && is_array($it['card']) ? $it['card'] : (isset($prev['card']) ? $prev['card'] : array()),
      'approval_sent_at' => isset($prev['approval_sent_at']) ? $prev['approval_sent_at'] : '',
      'live_sent_at' => isset($prev['live_sent_at']) ? $prev['live_sent_at'] : '',
    );
  }
  $ok = sfera_prop_save($clean);
  echo json_encode(array('ok' => $ok, 'items' => $clean), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'proposals_send') {
  require_once __DIR__ . '/post.php';
  $cfg = sfera_post_cfg();
  $dest = isset($in['dest']) && $in['dest'] === 'live' ? 'live' : 'approval';
  $id = isset($in['id']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$in['id']) : '';
  $items = sfera_prop_seed(false);
  $foundIdx = -1;
  foreach ($items as $i => $it) {
    if ($it['id'] === $id) { $foundIdx = $i; break; }
  }
  // Обновляем пост свежими правками прямо перед отправкой
  if ($foundIdx >= 0) {
    if (isset($in['text'])) $items[$foundIdx]['text'] = mb_substr(trim((string)$in['text']), 0, 8000);
    if (isset($in['media'])) $items[$foundIdx]['media'] = basename((string)$in['media']);
    if (isset($in['nosign'])) $items[$foundIdx]['nosign'] = !empty($in['nosign']);
    if (isset($in['card']) && is_array($in['card'])) $items[$foundIdx]['card'] = $in['card'];
    sfera_prop_save($items);
  }

  $rawText = $foundIdx >= 0 ? $items[$foundIdx]['text'] : (isset($in['text']) ? trim((string)$in['text']) : '');
  $nosign = $foundIdx >= 0 ? !empty($items[$foundIdx]['nosign']) : !empty($in['nosign']);
  $mediaName = $foundIdx >= 0 ? $items[$foundIdx]['media'] : (isset($in['media']) ? basename((string)$in['media']) : '');

  $files = array();
  if ($mediaName !== '') {
    $mp = sfera_q_dir() . '/media/' . basename($mediaName);
    if (is_readable($mp)) $files[] = $mp;
  }
  if (trim($rawText) === '' && !$files) {
    echo json_encode(array('ok' => false, 'error' => 'Пустой пост — добавьте текст или креатив'), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $targets = sfera_prop_targets(false);
  if ($dest === 'approval' && $targets['approval_chat_id'] === '') {
    // Попробуем автоопределить на лету!
    $targets = sfera_prop_targets(true);
    if ($targets['approval_chat_id'] !== '') {
      $sd = $targets; unset($sd['detected']);
      @file_put_contents(sfera_prop_targets_file(), json_encode($sd, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX);
    }
  }

  if ($dest === 'approval') {
    $chatId = $targets['approval_chat_id'];
    if ($chatId === '') {
      echo json_encode(array(
        'ok' => false,
        'need_target' => 'approval',
        'error' => 'Чат «Сфера - Согласование контента» ещё не привязан. Откройте «Настройка чатов» сверху: добавьте бота в чат согласования, напишите в чат любое сообщение и нажмите «Найти чат автоматически».',
      ), JSON_UNESCAPED_UNICODE);
      exit;
    }
    $plat = $targets['approval_platform'];
    $txt = sfera_q_utm($rawText, $plat === 'tg' ? 'telegram' : 'max');
    if (!$nosign) {
      $sign = sfera_q_sign();
      if ($sign !== '') $txt = rtrim($txt) . "\n\n" . $sign;
    }
    if (!empty($targets['approval_header'])) {
      $lbl = $foundIdx >= 0 ? $items[$foundIdx]['slotLabel'] : 'Пост на согласование';
      $txt = "📝 **На согласование** (" . $lbl . ")\n\n" . $txt;
    }
    $r = ($plat === 'tg')
      ? sfera_post_tg($cfg, $txt, $files, $chatId)
      : sfera_prop_send_max_smart($cfg, $txt, $files, $chatId);
    if (empty($r['ok'])) {
      echo json_encode(array('ok' => false, 'error' => isset($r['error']) ? $r['error'] : 'Не удалось отправить в чат согласования'), JSON_UNESCAPED_UNICODE);
      exit;
    }
    $stamp = sfera_q_fmt(time());
    if ($foundIdx >= 0) {
      $items[$foundIdx]['approval_sent_at'] = $stamp;
      sfera_prop_save($items);
    }
    sfera_post_log('на согласование (' . $targets['approval_title'] . ')', $id . ' ок');
    echo json_encode(array('ok' => true, 'dest' => 'approval', 'where' => $targets['approval_title'], 'sent_at' => $stamp, 'items' => $items), JSON_UNESCAPED_UNICODE);
    exit;
  }

  // dest === 'live' (Боевой канал)
  $maxChat = $targets['live_max_id'];
  $tgChat = !empty($targets['also_tg']) ? $targets['live_tg_id'] : '';
  if ($maxChat === '' && $tgChat === '') {
    echo json_encode(array(
      'ok' => false,
      'need_target' => 'live',
      'error' => 'Боевой канал не задан. Откройте «Настройка чатов» сверху и выберите боевой канал MAX / Telegram.',
    ), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $sentWhere = array();
  $errs = array();
  if ($maxChat !== '') {
    $txtMax = sfera_q_utm($rawText, 'max');
    if (!$nosign) {
      $sign = sfera_q_sign();
      if ($sign !== '') $txtMax = rtrim($txtMax) . "\n\n" . $sign;
    }
    $rm = sfera_prop_send_max_smart($cfg, $txtMax, $files, $maxChat);
    if (!empty($rm['ok'])) $sentWhere[] = $targets['live_max_title'] ?: 'MAX';
    else $errs[] = $rm['error'];
  }
  if ($tgChat !== '') {
    $txtTg = sfera_q_utm($rawText, 'telegram');
    if (!$nosign) {
      $sign = sfera_q_sign();
      if ($sign !== '') $txtTg = rtrim($txtTg) . "\n\n" . $sign;
    }
    $rt = sfera_post_tg($cfg, $txtTg, $files, $tgChat);
    if (!empty($rt['ok'])) $sentWhere[] = 'Telegram (' . $tgChat . ')';
    else $errs[] = $rt['error'];
  }

  if (!$sentWhere) {
    echo json_encode(array('ok' => false, 'error' => implode('; ', $errs)), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $stamp = sfera_q_fmt(time());
  if ($foundIdx >= 0) {
    $items[$foundIdx]['live_sent_at'] = $stamp;
    sfera_prop_save($items);
  }
  sfera_post_log('боевая публикация (' . implode(', ', $sentWhere) . ')', $id . ' ок');
  echo json_encode(array(
    'ok' => true,
    'dest' => 'live',
    'where' => implode(' + ', $sentWhere),
    'warn' => $errs ? implode('; ', $errs) : '',
    'sent_at' => $stamp,
    'items' => $items,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

/* ─────────────────────────────────────────────────────────────────────────
   Витрина 5 предложенных статей для Яндекс Дзена + очередь браузерного агента
   и нативных комментариев (хранение вне корня сайта в max-queue/):
   - dzen-proposals.json : 5 полноценных статей с обложкой 16:9 и схемой 16:9
   - dzen-comments.json  : очередь нативных экспертных комментариев (без рекламы)
   - dzen-session.json   : storageState сессии браузера dzen.ru (права 0600, вне корня)
   ───────────────────────────────────────────────────────────────────────── */

define('SFERA_DZEN_SEED_VER', 2);

function sfera_dzp_file() { return sfera_q_dir() . '/dzen-proposals.json'; }
function sfera_dzc_file() { return sfera_q_dir() . '/dzen-comments.json'; }
function sfera_dzs_file() { return sfera_q_dir() . '/dzen-session.json'; }

function sfera_dzp_save($items) {
  $f = sfera_dzp_file();
  $tmp = $f . '.' . getmypid() . '.tmp';
  $data = json_encode(array(
    'seed_version' => SFERA_DZEN_SEED_VER,
    'items' => array_values($items),
    'saved' => date('c'),
  ), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
  if (@file_put_contents($tmp, $data) === false) return false;
  return @rename($tmp, $f);
}

function sfera_dzp_seed($force = false) {
  $f = sfera_dzp_file();
  if (!$force && is_readable($f)) {
    $j = json_decode((string)file_get_contents($f), true);
    $ver = isset($j['seed_version']) ? (int)$j['seed_version'] : 0;
    if ($ver >= SFERA_DZEN_SEED_VER && !empty($j['items']) && is_array($j['items'])) {
      return $j['items'];
    }
  }
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : dirname(dirname(__DIR__));
  $srcDir = $root . '/bot/import/dzen-proposals';
  $srcJson = $srcDir . '/dzen-proposals.json';
  if (!is_readable($srcJson)) return array();
  $j = json_decode((string)file_get_contents($srcJson), true);
  $items = isset($j['items']) && is_array($j['items']) ? $j['items'] : array();
  $out = array();
  foreach ($items as $idx => $it) {
    if (!is_array($it)) continue;
    $covName = '';
    $covSrc = isset($it['coverImage']) ? basename((string)$it['coverImage']) : '';
    if ($covSrc !== '' && is_readable($srcDir . '/' . $covSrc)) {
      $dst = 'dz-v' . SFERA_DZEN_SEED_VER . '-' . $covSrc;
      if ($force || !is_readable(sfera_q_dir() . '/media/' . $dst)) {
        @copy($srcDir . '/' . $covSrc, sfera_q_dir() . '/media/' . $dst);
      }
      if (is_readable(sfera_q_dir() . '/media/' . $dst)) $covName = $dst;
    }
    $chName = '';
    $chSrc = isset($it['chartImage']) ? basename((string)$it['chartImage']) : '';
    if ($chSrc !== '' && is_readable($srcDir . '/' . $chSrc)) {
      $dst2 = 'dz-v' . SFERA_DZEN_SEED_VER . '-' . $chSrc;
      if ($force || !is_readable(sfera_q_dir() . '/media/' . $dst2)) {
        @copy($srcDir . '/' . $chSrc, sfera_q_dir() . '/media/' . $dst2);
      }
      if (is_readable(sfera_q_dir() . '/media/' . $dst2)) $chName = $dst2;
    }
    $out[] = array(
      'id' => isset($it['id']) ? (string)$it['id'] : ('dzen-' . ($idx + 1)),
      'slug' => isset($it['slug']) ? (string)$it['slug'] : ('dzen-' . ($idx + 1)),
      'slotLabel' => isset($it['slotLabel']) ? (string)$it['slotLabel'] : ('Статья Дзена № ' . ($idx + 1)),
      'rubric' => isset($it['rubric']) ? (string)$it['rubric'] : 'РАЗБОР ИНЖЕНЕРА',
      'diorama' => isset($it['diorama']) ? (string)$it['diorama'] : 'fire',
      'title' => isset($it['title']) ? (string)$it['title'] : '',
      'lead' => isset($it['lead']) ? (string)$it['lead'] : '',
      'body' => isset($it['body']) ? (string)$it['body'] : '',
      'tags' => isset($it['tags']) ? (string)$it['tags'] : '',
      'utmUrl' => isset($it['utmUrl']) ? (string)$it['utmUrl'] : '',
      'coverMedia' => $covName,
      'chartMedia' => $chName,
      'cover' => isset($it['cover']) && is_array($it['cover']) ? $it['cover'] : array(),
      'approval_sent_at' => '',
      'dzen_status' => 'draft', // draft | queued_draft | queued_publish | in_studio | published
      'dzen_updated_at' => '',
      'dzen_url' => '',
    );
  }
  sfera_dzp_save($out);

  // Инициализируем стартовый список нативных комментариев, если ещё не создан
  if ($force || !is_readable(sfera_dzc_file())) {
    $ncs = isset($j['native_comments']) && is_array($j['native_comments']) ? $j['native_comments'] : array();
    @file_put_contents(sfera_dzc_file(), json_encode(array(
      'daily_limit' => 6,
      'mode' => 'review', // review (после одобрения) | auto (по белому списку)
      'items' => $ncs,
      'saved' => date('c'),
    ), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX);
  }
  return $out;
}

function sfera_dzc_load() {
  sfera_dzp_seed(false);
  $f = sfera_dzc_file();
  if (!is_readable($f)) return array('daily_limit' => 6, 'mode' => 'review', 'items' => array());
  $j = json_decode((string)file_get_contents($f), true);
  return is_array($j) ? $j : array('daily_limit' => 6, 'mode' => 'review', 'items' => array());
}

function sfera_dzs_info() {
  $f = sfera_dzs_file();
  if (!is_readable($f)) return array('connected' => false, 'cookies_count' => 0, 'updated_at' => '');
  $j = json_decode((string)file_get_contents($f), true);
  $cnt = (is_array($j) && isset($j['cookies']) && is_array($j['cookies'])) ? count($j['cookies']) : 0;
  return array(
    'connected' => $cnt > 0,
    'cookies_count' => $cnt,
    'updated_at' => sfera_q_fmt((int)@filemtime($f)),
  );
}

if ($action === 'dzen_proposals_load') {
  echo json_encode(array(
    'ok' => true,
    'items' => sfera_dzp_seed(false),
    'comments' => sfera_dzc_load(),
    'session' => sfera_dzs_info(),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'dzen_proposals_reset') {
  $items = sfera_dzp_seed(true);
  echo json_encode(array(
    'ok' => true,
    'items' => $items,
    'comments' => sfera_dzc_load(),
    'session' => sfera_dzs_info(),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'dzen_proposals_save') {
  $cur = sfera_dzp_seed(false);
  $byId = array();
  foreach ($cur as $c) $byId[$c['id']] = $c;
  $incoming = isset($in['items']) && is_array($in['items']) ? $in['items'] : array();
  $clean = array();
  foreach ($incoming as $idx => $it) {
    if (!is_array($it)) continue;
    $id = isset($it['id']) && $it['id'] !== '' ? preg_replace('/[^a-z0-9\-]/i', '', (string)$it['id']) : ('dzen-' . ($idx + 1));
    $prev = isset($byId[$id]) ? $byId[$id] : array();
    $clean[] = array(
      'id' => $id,
      'slug' => isset($it['slug']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$it['slug']) : (isset($prev['slug']) ? $prev['slug'] : $id),
      'slotLabel' => isset($it['slotLabel']) ? mb_substr(trim((string)$it['slotLabel']), 0, 140) : ('Статья Дзена № ' . ($idx + 1)),
      'rubric' => isset($it['rubric']) ? mb_substr(trim((string)$it['rubric']), 0, 80) : 'РАЗБОР ИНЖЕНЕРА',
      'diorama' => isset($it['diorama']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$it['diorama']) : 'fire',
      'title' => isset($it['title']) ? mb_substr(trim((string)$it['title']), 0, 260) : '',
      'lead' => isset($it['lead']) ? mb_substr(trim((string)$it['lead']), 0, 1500) : '',
      'body' => isset($it['body']) ? mb_substr(trim((string)$it['body']), 0, 35000) : '',
      'tags' => isset($it['tags']) ? mb_substr(trim((string)$it['tags']), 0, 400) : '',
      'utmUrl' => isset($it['utmUrl']) ? mb_substr(trim((string)$it['utmUrl']), 0, 500) : '',
      'coverMedia' => isset($it['coverMedia']) ? basename((string)$it['coverMedia']) : (isset($prev['coverMedia']) ? $prev['coverMedia'] : ''),
      'chartMedia' => isset($it['chartMedia']) ? basename((string)$it['chartMedia']) : (isset($prev['chartMedia']) ? $prev['chartMedia'] : ''),
      'cover' => isset($it['cover']) && is_array($it['cover']) ? $it['cover'] : (isset($prev['cover']) ? $prev['cover'] : array()),
      'approval_sent_at' => isset($prev['approval_sent_at']) ? $prev['approval_sent_at'] : '',
      'dzen_status' => isset($it['dzen_status']) ? (string)$it['dzen_status'] : (isset($prev['dzen_status']) ? $prev['dzen_status'] : 'draft'),
      'dzen_updated_at' => isset($prev['dzen_updated_at']) ? $prev['dzen_updated_at'] : '',
      'dzen_url' => isset($it['dzen_url']) ? mb_substr(trim((string)$it['dzen_url']), 0, 400) : (isset($prev['dzen_url']) ? $prev['dzen_url'] : ''),
    );
  }
  $ok = sfera_dzp_save($clean);
  echo json_encode(array('ok' => $ok, 'items' => $clean), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'dzen_send_approval') {
  require_once __DIR__ . '/post.php';
  $cfg = sfera_post_cfg();
  $id = isset($in['id']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$in['id']) : '';
  $items = sfera_dzp_seed(false);
  $idx = -1;
  foreach ($items as $i => $it) { if ($it['id'] === $id) { $idx = $i; break; } }
  if ($idx < 0) {
    echo json_encode(array('ok' => false, 'error' => 'Статья не найдена'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $art = $items[$idx];
  $targets = sfera_prop_targets(false);
  if ($targets['approval_chat_id'] === '') {
    $targets = sfera_prop_targets(true);
    if ($targets['approval_chat_id'] !== '') {
      $sd = $targets; unset($sd['detected']);
      @file_put_contents(sfera_prop_targets_file(), json_encode($sd, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX);
    }
  }
  if ($targets['approval_chat_id'] === '') {
    echo json_encode(array(
      'ok' => false,
      'need_target' => 'approval',
      'error' => 'Чат «Сфера - Согласование контента» не привязан. Нажмите ⚙️ на вкладке MAX и привяжите чат согласования.',
    ), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $files = array();
  foreach (array('coverMedia', 'chartMedia') as $mk) {
    if (!empty($art[$mk])) {
      $fp = sfera_q_dir() . '/media/' . basename($art[$mk]);
      if (is_readable($fp)) $files[] = $fp;
    }
  }
  $cleanBody = str_replace('[СХЕМА]', '📊 [Здесь вставляется сравнительная схема № 2]', $art['body']);
  $msg = "📰 **Статья для Яндекс Дзена — на согласование**\n\n"
       . "**" . $art['title'] . "**\n\n"
       . "_" . $art['lead'] . "_\n\n"
       . mb_substr($cleanBody, 0, 2900)
       . (mb_strlen($cleanBody) > 2900 ? "\n\n… *(полный текст " . mb_strlen($cleanBody) . " зн. в админке /admin/max/ → вкладка Дзен)*" : "")
       . ($art['tags'] !== '' ? "\n\nТеги: " . $art['tags'] : '');

  $r = ($targets['approval_platform'] === 'tg')
    ? sfera_post_tg($cfg, $msg, $files, $targets['approval_chat_id'])
    : sfera_prop_send_max_smart($cfg, $msg, $files, $targets['approval_chat_id']);
  if (empty($r['ok'])) {
    echo json_encode(array('ok' => false, 'error' => isset($r['error']) ? $r['error'] : 'Ошибка отправки'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $stamp = sfera_q_fmt(time());
  $items[$idx]['approval_sent_at'] = $stamp;
  sfera_dzp_save($items);
  echo json_encode(array('ok' => true, 'where' => $targets['approval_title'], 'sent_at' => $stamp, 'items' => $items), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'dzen_queue_publish') {
  $id = isset($in['id']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$in['id']) : '';
  $mode = (isset($in['mode']) && $in['mode'] === 'publish') ? 'queued_publish' : 'queued_draft';
  $items = sfera_dzp_seed(false);
  $hit = false;
  foreach ($items as $i => $it) {
    if ($it['id'] === $id) {
      $items[$i]['dzen_status'] = $mode;
      $items[$i]['dzen_updated_at'] = sfera_q_fmt(time());
      $hit = true;
    }
  }
  if ($hit) sfera_dzp_save($items);
  echo json_encode(array('ok' => $hit, 'items' => $items, 'session' => sfera_dzs_info()), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'dzen_session_save') {
  $raw = isset($in['json']) ? trim((string)$in['json']) : '';
  if ($raw === '') {
    @unlink(sfera_dzs_file());
    echo json_encode(array('ok' => true, 'session' => sfera_dzs_info()), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $parsed = json_decode($raw, true);
  if (!is_array($parsed)) {
    echo json_encode(array('ok' => false, 'error' => 'Некорректный JSON. Вставьте экспорт Cookie-Editor (массив cookies) или Playwright storageState.'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  // Поддерживаем и чистый массив cookies из расширения Cookie-Editor, и полный storageState {cookies:[...], origins:[...]}
  if (isset($parsed[0]) && is_array($parsed[0]) && isset($parsed[0]['name'])) {
    $normCookies = array();
    foreach ($parsed as $ck) {
      if (empty($ck['name']) || !isset($ck['value'])) continue;
      $sameSite = 'None';
      if (!empty($ck['sameSite'])) {
        $ss = strtolower((string)$ck['sameSite']);
        if ($ss === 'lax') $sameSite = 'Lax';
        elseif ($ss === 'strict') $sameSite = 'Strict';
      }
      $normCookies[] = array(
        'name' => (string)$ck['name'],
        'value' => (string)$ck['value'],
        'domain' => isset($ck['domain']) ? (string)$ck['domain'] : '.dzen.ru',
        'path' => isset($ck['path']) ? (string)$ck['path'] : '/',
        'expires' => isset($ck['expirationDate']) ? (float)$ck['expirationDate'] : -1,
        'httpOnly' => !empty($ck['httpOnly']),
        'secure' => !isset($ck['secure']) || !empty($ck['secure']),
        'sameSite' => $sameSite,
      );
    }
    $parsed = array('cookies' => $normCookies, 'origins' => array());
  }
  if (empty($parsed['cookies']) || !is_array($parsed['cookies'])) {
    echo json_encode(array('ok' => false, 'error' => 'В JSON не найден список cookies Дзена.'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $f = sfera_dzs_file();
  $ok = @file_put_contents($f, json_encode($parsed, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX) !== false;
  @chmod($f, 0600);
  echo json_encode(array('ok' => $ok, 'session' => sfera_dzs_info()), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'dzen_comments_save') {
  $cur = sfera_dzc_load();
  $daily = isset($in['daily_limit']) ? max(1, min(12, (int)$in['daily_limit'])) : (int)$cur['daily_limit'];
  $mode = (isset($in['mode']) && $in['mode'] === 'auto') ? 'auto' : 'review';
  $items = isset($in['items']) && is_array($in['items']) ? $in['items'] : $cur['items'];
  $clean = array();
  foreach ($items as $idx => $c) {
    if (!is_array($c)) continue;
    $clean[] = array(
      'id' => isset($c['id']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$c['id']) : ('nc-' . ($idx + 1)),
      'niche' => isset($c['niche']) ? mb_substr(trim((string)$c['niche']), 0, 120) : '',
      'searchQuery' => isset($c['searchQuery']) ? mb_substr(trim((string)$c['searchQuery']), 0, 160) : '',
      'targetUrl' => isset($c['targetUrl']) ? mb_substr(trim((string)$c['targetUrl']), 0, 400) : '',
      'targetHint' => isset($c['targetHint']) ? mb_substr(trim((string)$c['targetHint']), 0, 200) : '',
      'status' => isset($c['status']) ? preg_replace('/[^a-z_]/i', '', (string)$c['status']) : 'ready',
      'comment' => isset($c['comment']) ? mb_substr(trim((string)$c['comment']), 0, 1500) : '',
      'posted_at' => isset($c['posted_at']) ? (string)$c['posted_at'] : '',
    );
  }
  $payload = array('daily_limit' => $daily, 'mode' => $mode, 'items' => $clean, 'saved' => date('c'));
  $ok = @file_put_contents(sfera_dzc_file(), json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX) !== false;
  echo json_encode(array('ok' => $ok, 'comments' => $payload), JSON_UNESCAPED_UNICODE);
  exit;
}

/* ═══════════════════════════════════════════════════════════════════════════
   РАЗДЕЛ 3: VC.ru — 5 уникальных черновиков от лица ГИПа + антибан + автопубликация
   ═══════════════════════════════════════════════════════════════════════════ */
define('SFERA_VC_SEED_VER', 1);

function sfera_vcp_file() { return sfera_q_dir() . '/vc-proposals.json'; }
function sfera_vcs_file() { return sfera_q_dir() . '/vc-session.json'; }

function sfera_vcp_save($items) {
  $data = array(
    'seed_version' => SFERA_VC_SEED_VER,
    'saved' => date('c'),
    'items' => array_values($items),
  );
  return @file_put_contents(
    sfera_vcp_file(),
    json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT),
    LOCK_EX
  ) !== false;
}

function sfera_vcp_seed($force = false) {
  $f = sfera_vcp_file();
  if (!$force && is_readable($f)) {
    $j = json_decode((string)file_get_contents($f), true);
    $ver = isset($j['seed_version']) ? (int)$j['seed_version'] : 0;
    if ($ver >= SFERA_VC_SEED_VER && !empty($j['items']) && is_array($j['items'])) {
      return $j['items'];
    }
  }
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : dirname(dirname(__DIR__));
  $srcDir = $root . '/bot/import/vc-proposals';
  $srcJson = $srcDir . '/vc-proposals.json';
  if (!is_readable($srcJson)) return array();
  $j = json_decode((string)file_get_contents($srcJson), true);
  $items = isset($j['items']) && is_array($j['items']) ? $j['items'] : array();
  $out = array();
  foreach ($items as $idx => $it) {
    if (!is_array($it)) continue;
    $covName = '';
    $covSrc = isset($it['coverImage']) ? basename((string)$it['coverImage']) : '';
    if ($covSrc !== '' && is_readable($srcDir . '/' . $covSrc)) {
      $dst = 'vc-v' . SFERA_VC_SEED_VER . '-' . $covSrc;
      if ($force || !is_readable(sfera_q_dir() . '/media/' . $dst)) {
        @copy($srcDir . '/' . $covSrc, sfera_q_dir() . '/media/' . $dst);
      }
      if (is_readable(sfera_q_dir() . '/media/' . $dst)) $covName = $dst;
    }
    $chName = '';
    $chSrc = isset($it['chartImage']) ? basename((string)$it['chartImage']) : '';
    if ($chSrc !== '' && is_readable($srcDir . '/' . $chSrc)) {
      $dst2 = 'vc-v' . SFERA_VC_SEED_VER . '-' . $chSrc;
      if ($force || !is_readable(sfera_q_dir() . '/media/' . $dst2)) {
        @copy($srcDir . '/' . $chSrc, sfera_q_dir() . '/media/' . $dst2);
      }
      if (is_readable(sfera_q_dir() . '/media/' . $dst2)) $chName = $dst2;
    }
    $out[] = array(
      'id' => isset($it['id']) ? (string)$it['id'] : ('vc-' . ($idx + 1)),
      'slug' => isset($it['slug']) ? (string)$it['slug'] : ('vc-' . ($idx + 1)),
      'slotLabel' => isset($it['slotLabel']) ? (string)$it['slotLabel'] : ('Черновик VC № ' . ($idx + 1)),
      'subsiteId' => isset($it['subsiteId']) ? (int)$it['subsiteId'] : 0,
      'subsiteLabel' => isset($it['subsiteLabel']) ? (string)$it['subsiteLabel'] : 'Личный блог',
      'diorama' => isset($it['diorama']) ? (string)$it['diorama'] : 'crane',
      'title' => isset($it['title']) ? (string)$it['title'] : '',
      'lead' => isset($it['lead']) ? (string)$it['lead'] : '',
      'body' => isset($it['body']) ? (string)$it['body'] : '',
      'refUrl' => isset($it['refUrl']) ? (string)$it['refUrl'] : '',
      'coverMedia' => $covName,
      'chartMedia' => $chName,
      'cover' => isset($it['cover']) && is_array($it['cover']) ? $it['cover'] : array(),
      'approval_sent_at' => '',
      'vc_status' => 'draft', // draft | queued_draft | queued_publish | in_vc_draft | published
      'vc_updated_at' => '',
      'vc_url' => '',
      'vc_entry_id' => 0,
    );
  }
  sfera_vcp_save($out);
  return $out;
}

function sfera_vcs_load_raw() {
  $f = sfera_vcs_file();
  if (!is_readable($f)) return array();
  $j = json_decode((string)file_get_contents($f), true);
  return is_array($j) ? $j : array();
}

function sfera_vcs_info() {
  $j = sfera_vcs_load_raw();
  $f = sfera_vcs_file();
  if (empty($j)) {
    return array('connected' => false, 'has_token' => false, 'cookies_count' => 0, 'account_name' => '', 'updated_at' => '');
  }
  $cnt = (isset($j['cookies']) && is_array($j['cookies'])) ? count($j['cookies']) : 0;
  $hasTok = !empty($j['token']);
  return array(
    'connected' => ($hasTok || $cnt > 0),
    'has_token' => $hasTok,
    'cookies_count' => $cnt,
    'account_name' => isset($j['account_name']) ? (string)$j['account_name'] : '',
    'account_id' => isset($j['account_id']) ? (int)$j['account_id'] : 0,
    'updated_at' => is_readable($f) ? sfera_q_fmt((int)@filemtime($f)) : '',
  );
}

// Антибан-проверка правил VC.ru (защита от коммерческого тарифа)
function sfera_vcp_validate($art) {
  $full = (isset($art['title']) ? $art['title'] : '') . "\n"
        . (isset($art['lead']) ? $art['lead'] : '') . "\n"
        . (isset($art['body']) ? $art['body'] : '');
  $ref = isset($art['refUrl']) ? (string)$art['refUrl'] : '';
  if (preg_match('/utm_/iu', $full) || preg_match('/utm_/iu', $ref)) {
    return 'Нарушение правил VC.ru: обнаружена UTM-метка (utm_). Уберите метки — переходы учитываются по рефереру vc.ru.';
  }
  if (preg_match('/\bсфера\b|ооо\s*[«"]?сфера|sfera/iu', $full)) {
    return 'Нарушение правил VC.ru: обнаружено упоминание бренда «Сфера». На VC пишем строго от лица частного ГИПа («я»).';
  }
  if (preg_match('/обращайтесь|закажите у нас|посчитаем бесплатно|пришлите кадастровый|звоните нам/iu', $full)) {
    return 'Нарушение правил VC.ru: в тексте есть прямой рекламный призыв. Завершите статью открытым вопросом к читателям.';
  }
  if (preg_match('/\+7\s*\(?\d{3}\)?[\s\-]*\d{3}/u', $full)) {
    return 'Нарушение правил VC.ru: в тексте обнаружен номер телефона.';
  }
  preg_match_all('/https?:\/\/[^\s\)]+/iu', $full, $m);
  $cnt = isset($m[0]) ? count($m[0]) : 0;
  if ($cnt > 1) {
    return 'Нарушение правил VC.ru: в тексте найдено ссылок: ' . $cnt . ' (допустима максимум 1 справочная ссылка на /articles/...).';
  }
  return '';
}

function sfera_vc_api_headers($sess) {
  $h = array(
    'Accept: application/json',
    'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Origin: https://vc.ru',
    'Referer: https://vc.ru/writing',
  );
  if (!empty($sess['token'])) {
    $h[] = 'X-Device-Token: ' . $sess['token'];
  }
  if (!empty($sess['cookies']) && is_array($sess['cookies'])) {
    $pairs = array();
    foreach ($sess['cookies'] as $ck) {
      if (!empty($ck['name']) && isset($ck['value'])) {
        $pairs[] = $ck['name'] . '=' . $ck['value'];
      }
    }
    if (!empty($pairs)) $h[] = 'Cookie: ' . implode('; ', $pairs);
  } elseif (!empty($sess['token'])) {
    $h[] = 'Cookie: osnova-remember=' . $sess['token'];
  }
  return $h;
}

function sfera_vc_api_upload_image($sess, $filePath) {
  if (!is_readable($filePath) || !function_exists('curl_init')) return null;
  $ch = curl_init('https://api.vc.ru/v2.31/uploader/upload');
  $cfile = new CURLFile($filePath, 'image/jpeg', basename($filePath));
  curl_setopt_array($ch, array(
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => array('file' => $cfile),
    CURLOPT_HTTPHEADER => sfera_vc_api_headers($sess),
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 25,
  ));
  $raw = (string)curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
  curl_close($ch);
  if ($code < 200 || $code >= 300) return null;
  $j = json_decode($raw, true);
  if (is_array($j) && isset($j['result'][0]['data']['uuid'])) {
    return $j['result'][0];
  }
  return null;
}

function sfera_vc_md_inline_to_html($text) {
  $safe = htmlspecialchars((string)$text, ENT_NOQUOTES, 'UTF-8');
  $safe = preg_replace('/\*\*(.+?)\*\*/su', '<b>$1</b>', $safe);
  $safe = preg_replace('/\[(.+?)\]\((https?:\/\/[^\s\)]+)\)/u', '<a href="$2">$1</a>', $safe);
  return str_replace("\n", '<br>', $safe);
}

function sfera_vc_build_entry_blocks($art, $covUploaded, $chartUploaded) {
  $blocks = array();
  if (is_array($covUploaded)) {
    $blocks[] = array(
      'type' => 'media',
      'cover' => true,
      'data' => array(
        'items' => array(array('title' => '', 'image' => $covUploaded)),
        'with_background' => false,
        'with_border' => false,
      ),
    );
  }
  if (!empty($art['lead'])) {
    $blocks[] = array(
      'type' => 'text',
      'cover' => empty($covUploaded),
      'data' => array('text' => sfera_vc_md_inline_to_html($art['lead']), 'format' => 'html'),
    );
  }
  $parts = preg_split('/\n{2,}/u', (string)$art['body']);
  foreach ($parts as $rawBlk) {
    $t = trim((string)$rawBlk);
    if ($t === '') continue;
    if ($t === '[СХЕМА]') {
      if (is_array($chartUploaded)) {
        $blocks[] = array(
          'type' => 'media',
          'cover' => false,
          'data' => array(
            'items' => array(array('title' => '', 'image' => $chartUploaded)),
            'with_background' => false,
            'with_border' => false,
          ),
        );
      }
      continue;
    }
    if (preg_match('/^#{2,3}\s+(.*)$/u', $t, $hm)) {
      $blocks[] = array(
        'type' => 'header',
        'cover' => false,
        'data' => array('text' => trim($hm[1]), 'style' => 'h2'),
      );
      continue;
    }
    if (preg_match('/^>\s*/u', $t)) {
      $ql = preg_replace('/^>\s*/mu', '', $t);
      $blocks[] = array(
        'type' => 'quote',
        'cover' => false,
        'data' => array(
          'text' => sfera_vc_md_inline_to_html($ql),
          'subline1' => '',
          'subline2' => '',
          'type' => 'default',
          'text_size' => 'medium',
        ),
      );
      continue;
    }
    $blocks[] = array(
      'type' => 'text',
      'cover' => false,
      'data' => array('text' => sfera_vc_md_inline_to_html($t), 'format' => 'html'),
    );
  }
  return $blocks;
}

if ($action === 'vc_proposals_load') {
  echo json_encode(array(
    'ok' => true,
    'items' => sfera_vcp_seed(false),
    'session' => sfera_vcs_info(),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'vc_proposals_reset') {
  echo json_encode(array(
    'ok' => true,
    'items' => sfera_vcp_seed(true),
    'session' => sfera_vcs_info(),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'vc_proposals_save') {
  $cur = sfera_vcp_seed(false);
  $byId = array();
  foreach ($cur as $c) $byId[$c['id']] = $c;
  $incoming = isset($in['items']) && is_array($in['items']) ? $in['items'] : array();
  $clean = array();
  foreach ($incoming as $idx => $it) {
    if (!is_array($it)) continue;
    $id = isset($it['id']) && $it['id'] !== '' ? preg_replace('/[^a-z0-9\-]/i', '', (string)$it['id']) : ('vc-' . ($idx + 1));
    $prev = isset($byId[$id]) ? $byId[$id] : array();
    $clean[] = array(
      'id' => $id,
      'slug' => isset($it['slug']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$it['slug']) : (isset($prev['slug']) ? $prev['slug'] : $id),
      'slotLabel' => isset($it['slotLabel']) ? mb_substr(trim((string)$it['slotLabel']), 0, 140) : ('Черновик VC № ' . ($idx + 1)),
      'subsiteId' => isset($it['subsiteId']) ? (int)$it['subsiteId'] : 0,
      'subsiteLabel' => isset($it['subsiteLabel']) ? mb_substr(trim((string)$it['subsiteLabel']), 0, 80) : 'Личный блог',
      'diorama' => isset($it['diorama']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$it['diorama']) : 'crane',
      'title' => isset($it['title']) ? mb_substr(trim((string)$it['title']), 0, 260) : '',
      'lead' => isset($it['lead']) ? mb_substr(trim((string)$it['lead']), 0, 1500) : '',
      'body' => isset($it['body']) ? mb_substr(trim((string)$it['body']), 0, 35000) : '',
      'refUrl' => isset($it['refUrl']) ? mb_substr(trim((string)$it['refUrl']), 0, 500) : '',
      'coverMedia' => isset($it['coverMedia']) ? basename((string)$it['coverMedia']) : (isset($prev['coverMedia']) ? $prev['coverMedia'] : ''),
      'chartMedia' => isset($it['chartMedia']) ? basename((string)$it['chartMedia']) : (isset($prev['chartMedia']) ? $prev['chartMedia'] : ''),
      'cover' => isset($it['cover']) && is_array($it['cover']) ? $it['cover'] : (isset($prev['cover']) ? $prev['cover'] : array()),
      'approval_sent_at' => isset($prev['approval_sent_at']) ? $prev['approval_sent_at'] : '',
      'vc_status' => isset($it['vc_status']) ? (string)$it['vc_status'] : (isset($prev['vc_status']) ? $prev['vc_status'] : 'draft'),
      'vc_updated_at' => isset($prev['vc_updated_at']) ? $prev['vc_updated_at'] : '',
      'vc_url' => isset($it['vc_url']) ? mb_substr(trim((string)$it['vc_url']), 0, 400) : (isset($prev['vc_url']) ? $prev['vc_url'] : ''),
      'vc_entry_id' => isset($prev['vc_entry_id']) ? (int)$prev['vc_entry_id'] : 0,
    );
  }
  $ok = sfera_vcp_save($clean);
  echo json_encode(array('ok' => $ok, 'items' => $clean), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'vc_send_approval') {
  require_once __DIR__ . '/post.php';
  $cfg = sfera_post_cfg();
  $id = isset($in['id']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$in['id']) : '';
  $items = sfera_vcp_seed(false);
  $idx = -1;
  foreach ($items as $i => $it) { if ($it['id'] === $id) { $idx = $i; break; } }
  if ($idx < 0) {
    echo json_encode(array('ok' => false, 'error' => 'Черновик VC не найден'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $art = $items[$idx];
  $vErr = sfera_vcp_validate($art);
  if ($vErr !== '') {
    echo json_encode(array('ok' => false, 'error' => $vErr), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $targets = sfera_prop_targets(false);
  if ($targets['approval_chat_id'] === '') {
    $targets = sfera_prop_targets(true);
    if ($targets['approval_chat_id'] !== '') {
      $sd = $targets; unset($sd['detected']);
      @file_put_contents(sfera_prop_targets_file(), json_encode($sd, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX);
    }
  }
  if ($targets['approval_chat_id'] === '') {
    echo json_encode(array(
      'ok' => false,
      'need_target' => 'approval',
      'error' => 'Чат «Сфера - Согласование контента» не привязан. Нажмите ⚙️ на вкладке MAX и привяжите чат согласования.',
    ), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $files = array();
  foreach (array('coverMedia', 'chartMedia') as $mk) {
    if (!empty($art[$mk])) {
      $fp = sfera_q_dir() . '/media/' . basename($art[$mk]);
      if (is_readable($fp)) $files[] = $fp;
    }
  }
  $cleanBody = str_replace('[СХЕМА]', '📊 [Здесь вставляется инженерная схема № 2]', $art['body']);
  $msg = "📝 **Статья для личной колонки на VC.ru — на согласование**\n"
       . "*(0 бренда · 0 UTM · голос от 1-го лица ГИПа)*\n\n"
       . "**" . $art['title'] . "**\n\n"
       . "_" . $art['lead'] . "_\n\n"
       . mb_substr($cleanBody, 0, 2900)
       . (mb_strlen($cleanBody) > 2900 ? "\n\n… *(полный текст " . mb_strlen($cleanBody) . " зн. в админке /admin/max/ → вкладка VC)*" : "");

  $r = ($targets['approval_platform'] === 'tg')
    ? sfera_post_tg($cfg, $msg, $files, $targets['approval_chat_id'])
    : sfera_prop_send_max_smart($cfg, $msg, $files, $targets['approval_chat_id']);
  if (empty($r['ok'])) {
    echo json_encode(array('ok' => false, 'error' => isset($r['error']) ? $r['error'] : 'Ошибка отправки'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $stamp = sfera_q_fmt(time());
  $items[$idx]['approval_sent_at'] = $stamp;
  sfera_vcp_save($items);
  echo json_encode(array('ok' => true, 'where' => $targets['approval_title'], 'sent_at' => $stamp, 'items' => $items), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'vc_session_save') {
  $raw = isset($in['raw']) ? trim((string)$in['raw']) : '';
  if ($raw === '') {
    @unlink(sfera_vcs_file());
    echo json_encode(array('ok' => true, 'session' => sfera_vcs_info()), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $token = '';
  $normCookies = array();

  $parsed = json_decode($raw, true);
  if (is_array($parsed)) {
    // 1. Массив cookies из Cookie-Editor
    $rawList = isset($parsed[0]) ? $parsed : (isset($parsed['cookies']) && is_array($parsed['cookies']) ? $parsed['cookies'] : array());
    foreach ($rawList as $ck) {
      if (!is_array($ck) || empty($ck['name']) || !isset($ck['value'])) continue;
      $nm = (string)$ck['name'];
      $vl = (string)$ck['value'];
      if ($nm === 'osnova-remember' && $vl !== '') $token = $vl;
      $sameSite = 'Lax';
      if (!empty($ck['sameSite'])) {
        $ss = strtolower((string)$ck['sameSite']);
        if ($ss === 'none') $sameSite = 'None';
        elseif ($ss === 'strict') $sameSite = 'Strict';
      }
      $normCookies[] = array(
        'name' => $nm,
        'value' => $vl,
        'domain' => isset($ck['domain']) ? (string)$ck['domain'] : '.vc.ru',
        'path' => isset($ck['path']) ? (string)$ck['path'] : '/',
        'expires' => isset($ck['expirationDate']) ? (float)$ck['expirationDate'] : (isset($ck['expires']) ? (float)$ck['expires'] : -1),
        'httpOnly' => !empty($ck['httpOnly']),
        'secure' => !isset($ck['secure']) || !empty($ck['secure']),
        'sameSite' => $sameSite,
      );
    }
    if (!empty($parsed['token'])) $token = (string)$parsed['token'];
  } else {
    // 2. Прямая вставка токена X-Device-Token / значения osnova-remember
    if (preg_match('/osnova-remember=([^\s;]+)/', $raw, $mm)) {
      $token = trim($mm[1]);
    } elseif (strlen($raw) >= 24 && !preg_match('/\s/', $raw)) {
      $token = $raw;
    }
    if ($token !== '') {
      $normCookies[] = array(
        'name' => 'osnova-remember',
        'value' => $token,
        'domain' => '.vc.ru',
        'path' => '/',
        'expires' => -1,
        'httpOnly' => true,
        'secure' => true,
        'sameSite' => 'Lax',
      );
    }
  }

  if ($token === '' && empty($normCookies)) {
    echo json_encode(array('ok' => false, 'error' => 'Не распознан токен или JSON cookies VC.ru. Вставьте экспорт Cookie-Editor с vc.ru или значение X-Device-Token / osnova-remember.'), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $sess = array(
    'token' => $token,
    'cookies' => $normCookies,
    'origins' => array(),
    'account_name' => '',
    'account_id' => 0,
  );

  // Пробуем сразу проверить авторизацию через api.vc.ru/v2.31/subsite/me
  if (function_exists('curl_init')) {
    $ch = curl_init('https://api.vc.ru/v2.31/subsite/me');
    curl_setopt_array($ch, array(
      CURLOPT_HTTPHEADER => sfera_vc_api_headers($sess),
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => 12,
    ));
    $resp = (string)curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($code >= 200 && $code < 300) {
      $me = json_decode($resp, true);
      if (is_array($me) && isset($me['result']['subsite']['id'])) {
        $sess['account_id'] = (int)$me['result']['subsite']['id'];
        $sess['account_name'] = isset($me['result']['subsite']['name']) ? (string)$me['result']['subsite']['name'] : '';
      }
    }
  }

  $f = sfera_vcs_file();
  $ok = @file_put_contents($f, json_encode($sess, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX) !== false;
  @chmod($f, 0600);
  echo json_encode(array('ok' => $ok, 'session' => sfera_vcs_info()), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'vc_publish') {
  $id = isset($in['id']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$in['id']) : '';
  $goLive = !empty($in['publish']);
  $items = sfera_vcp_seed(false);
  $idx = -1;
  foreach ($items as $i => $it) { if ($it['id'] === $id) { $idx = $i; break; } }
  if ($idx < 0) {
    echo json_encode(array('ok' => false, 'error' => 'Черновик VC не найден'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $art = $items[$idx];
  $vErr = sfera_vcp_validate($art);
  if ($vErr !== '') {
    echo json_encode(array('ok' => false, 'error' => $vErr), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $sess = sfera_vcs_load_raw();
  $directOk = false;
  $vcUrl = '';
  $vcEntryId = 0;
  $apiNote = '';

  // Прямая попытка через API Osnova (api.vc.ru/v2.31), если сессия/токен подключены
  if ((!empty($sess['token']) || !empty($sess['cookies'])) && function_exists('curl_init')) {
    $covUp = null;
    if (!empty($art['coverMedia'])) {
      $covUp = sfera_vc_api_upload_image($sess, sfera_q_dir() . '/media/' . basename($art['coverMedia']));
    }
    $chUp = null;
    if (!empty($art['chartMedia'])) {
      $chUp = sfera_vc_api_upload_image($sess, sfera_q_dir() . '/media/' . basename($art['chartMedia']));
    }
    $targetSubsite = !empty($art['subsiteId']) ? (int)$art['subsiteId'] : (!empty($sess['account_id']) ? (int)$sess['account_id'] : 0);
    $entryPayload = array(
      'entry' => array(
        'title' => $art['title'],
        'blocks' => sfera_vc_build_entry_blocks($art, $covUp, $chUp),
      ),
      'is_published' => $goLive,
    );
    if ($targetSubsite > 0) $entryPayload['subsite_id'] = $targetSubsite;
    if (!empty($art['vc_entry_id'])) $entryPayload['id'] = (int)$art['vc_entry_id'];

    $headers = sfera_vc_api_headers($sess);
    $headers[] = 'Content-Type: application/json';
    $ch = curl_init('https://api.vc.ru/v2.31/editor');
    curl_setopt_array($ch, array(
      CURLOPT_POST => true,
      CURLOPT_POSTFIELDS => json_encode($entryPayload, JSON_UNESCAPED_UNICODE),
      CURLOPT_HTTPHEADER => $headers,
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => 25,
    ));
    $resp = (string)curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $rj = json_decode($resp, true);
    if ($code >= 200 && $code < 300 && is_array($rj) && isset($rj['result']['entry']['id'])) {
      $directOk = true;
      $vcEntryId = (int)$rj['result']['entry']['id'];
      $vcUrl = isset($rj['result']['entry']['url']) ? (string)$rj['result']['entry']['url'] : ('https://vc.ru/' . $vcEntryId);
    } else {
      $apiNote = isset($rj['message']) ? (string)$rj['message'] : ('HTTP ' . $code);
    }
  }

  $stamp = sfera_q_fmt(time());
  if ($directOk) {
    $items[$idx]['vc_status'] = $goLive ? 'published' : 'in_vc_draft';
    $items[$idx]['vc_updated_at'] = $stamp;
    $items[$idx]['vc_url'] = $vcUrl;
    $items[$idx]['vc_entry_id'] = $vcEntryId;
    sfera_vcp_save($items);
    echo json_encode(array(
      'ok' => true,
      'direct' => true,
      'mode' => $goLive ? 'published' : 'in_vc_draft',
      'url' => $vcUrl,
      'entry_id' => $vcEntryId,
      'items' => $items,
    ), JSON_UNESCAPED_UNICODE);
    exit;
  }

  // Если сессия ещё не привязана или Qrator просит браузерный контекст — ставим в очередь браузерного агента vc-agent.mjs
  $items[$idx]['vc_status'] = $goLive ? 'queued_publish' : 'queued_draft';
  $items[$idx]['vc_updated_at'] = $stamp;
  sfera_vcp_save($items);
  echo json_encode(array(
    'ok' => true,
    'direct' => false,
    'queued' => true,
    'api_note' => $apiNote,
    'mode' => $goLive ? 'queued_publish' : 'queued_draft',
    'items' => $items,
    'session' => sfera_vcs_info(),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

/* ═══════════════════════════════════════════════════════════════════════════
   РАЗДЕЛ 4: ЗАМЕНА НЕПОДХОДЯЩЕГО ПОСТА / СТАТЬИ («🔄 Заменить» — резерв + ИИ)
   ═══════════════════════════════════════════════════════════════════════════ */
define('SFERA_RESERVE_VER', 1);

function sfera_res_file($plat) {
  $p = in_array($plat, array('mt', 'dzen', 'vc'), true) ? $plat : 'mt';
  return sfera_q_dir() . '/reserve-' . $p . '.json';
}

function sfera_res_save($plat, $items) {
  $f = sfera_res_file($plat);
  return @file_put_contents($f, json_encode(array(
    'seed_version' => SFERA_RESERVE_VER,
    'saved' => date('c'),
    'items' => array_values($items),
  ), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX) !== false;
}

function sfera_res_seed($plat, $force = false) {
  $p = in_array($plat, array('mt', 'dzen', 'vc'), true) ? $plat : 'mt';
  $f = sfera_res_file($p);
  if (!$force && is_readable($f)) {
    $j = json_decode((string)file_get_contents($f), true);
    $ver = isset($j['seed_version']) ? (int)$j['seed_version'] : 0;
    if ($ver >= SFERA_RESERVE_VER && isset($j['items']) && is_array($j['items'])) {
      return $j['items'];
    }
  }
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : dirname(dirname(__DIR__));
  if ($p === 'mt') {
    $srcDir = $root . '/bot/import/proposals';
    $srcJson = $srcDir . '/reserve-proposals.json';
  } elseif ($p === 'dzen') {
    $srcDir = $root . '/bot/import/dzen-proposals';
    $srcJson = $srcDir . '/reserve-dzen.json';
  } else {
    $srcDir = $root . '/bot/import/vc-proposals';
    $srcJson = $srcDir . '/reserve-vc.json';
  }
  if (!is_readable($srcJson)) return array();
  $j = json_decode((string)file_get_contents($srcJson), true);
  $rawItems = isset($j['items']) && is_array($j['items']) ? $j['items'] : array();
  $out = array();
  foreach ($rawItems as $idx => $it) {
    if (!is_array($it)) continue;
    if ($p === 'mt') {
      $img = isset($it['image']) ? basename((string)$it['image']) : '';
      $mediaName = '';
      if ($img !== '' && is_readable($srcDir . '/' . $img)) {
        $dst = 'res-mt-v' . SFERA_RESERVE_VER . '-' . $img;
        if ($force || !is_readable(sfera_q_dir() . '/media/' . $dst)) {
          @copy($srcDir . '/' . $img, sfera_q_dir() . '/media/' . $dst);
        }
        if (is_readable(sfera_q_dir() . '/media/' . $dst)) $mediaName = $dst;
      }
      $out[] = array(
        'id' => isset($it['id']) ? (string)$it['id'] : ('prop-r' . ($idx + 1)),
        'slotLabel' => isset($it['slotLabel']) ? (string)$it['slotLabel'] : ('Резервный пост № ' . ($idx + 1)),
        'diorama' => isset($it['diorama']) ? (string)$it['diorama'] : 'crane',
        'text' => isset($it['text']) ? (string)$it['text'] : '',
        'media' => $mediaName,
        'nosign' => !empty($it['nosign']),
        'card' => isset($it['card']) && is_array($it['card']) ? $it['card'] : array(),
        'approval_sent_at' => '',
        'live_sent_at' => '',
      );
    } else {
      $covName = '';
      $covSrc = isset($it['coverImage']) ? basename((string)$it['coverImage']) : '';
      if ($covSrc !== '' && is_readable($srcDir . '/' . $covSrc)) {
        $dst = 'res-' . $p . '-v' . SFERA_RESERVE_VER . '-' . $covSrc;
        if ($force || !is_readable(sfera_q_dir() . '/media/' . $dst)) {
          @copy($srcDir . '/' . $covSrc, sfera_q_dir() . '/media/' . $dst);
        }
        if (is_readable(sfera_q_dir() . '/media/' . $dst)) $covName = $dst;
      }
      $chName = '';
      $chSrc = isset($it['chartImage']) ? basename((string)$it['chartImage']) : '';
      if ($chSrc !== '' && is_readable($srcDir . '/' . $chSrc)) {
        $dst2 = 'res-' . $p . '-v' . SFERA_RESERVE_VER . '-' . $chSrc;
        if ($force || !is_readable(sfera_q_dir() . '/media/' . $dst2)) {
          @copy($srcDir . '/' . $chSrc, sfera_q_dir() . '/media/' . $dst2);
        }
        if (is_readable(sfera_q_dir() . '/media/' . $dst2)) $chName = $dst2;
      }
      if ($p === 'dzen') {
        $out[] = array(
          'id' => isset($it['id']) ? (string)$it['id'] : ('dzen-r' . ($idx + 1)),
          'slug' => isset($it['slug']) ? (string)$it['slug'] : ('dzen-r' . ($idx + 1)),
          'slotLabel' => isset($it['slotLabel']) ? (string)$it['slotLabel'] : '',
          'rubric' => isset($it['rubric']) ? (string)$it['rubric'] : 'РАЗБОР ИНЖЕНЕРА',
          'diorama' => isset($it['diorama']) ? (string)$it['diorama'] : 'fire',
          'title' => isset($it['title']) ? (string)$it['title'] : '',
          'lead' => isset($it['lead']) ? (string)$it['lead'] : '',
          'body' => isset($it['body']) ? (string)$it['body'] : '',
          'tags' => isset($it['tags']) ? (string)$it['tags'] : '',
          'utmUrl' => isset($it['utmUrl']) ? (string)$it['utmUrl'] : '',
          'coverMedia' => $covName,
          'chartMedia' => $chName,
          'cover' => isset($it['cover']) && is_array($it['cover']) ? $it['cover'] : array(),
          'approval_sent_at' => '',
          'dzen_status' => 'draft',
          'dzen_updated_at' => '',
          'dzen_url' => '',
        );
      } else {
        $out[] = array(
          'id' => isset($it['id']) ? (string)$it['id'] : ('vc-r' . ($idx + 1)),
          'slug' => isset($it['slug']) ? (string)$it['slug'] : ('vc-r' . ($idx + 1)),
          'slotLabel' => isset($it['slotLabel']) ? (string)$it['slotLabel'] : '',
          'subsiteId' => isset($it['subsiteId']) ? (int)$it['subsiteId'] : 0,
          'subsiteLabel' => isset($it['subsiteLabel']) ? (string)$it['subsiteLabel'] : 'Личный блог',
          'diorama' => isset($it['diorama']) ? (string)$it['diorama'] : 'crane',
          'title' => isset($it['title']) ? (string)$it['title'] : '',
          'lead' => isset($it['lead']) ? (string)$it['lead'] : '',
          'body' => isset($it['body']) ? (string)$it['body'] : '',
          'refUrl' => isset($it['refUrl']) ? (string)$it['refUrl'] : '',
          'coverMedia' => $covName,
          'chartMedia' => $chName,
          'cover' => isset($it['cover']) && is_array($it['cover']) ? $it['cover'] : array(),
          'approval_sent_at' => '',
          'vc_status' => 'draft',
          'vc_updated_at' => '',
          'vc_url' => '',
          'vc_entry_id' => 0,
        );
      }
    }
  }
  sfera_res_save($p, $out);
  return $out;
}

if ($action === 'content_reserve_list') {
  $plat = isset($in['plat']) ? (string)$in['plat'] : 'mt';
  $res = sfera_res_seed($plat, false);
  $brief = array();
  foreach ($res as $it) {
    $title = isset($it['title']) && $it['title'] !== ''
      ? $it['title']
      : preg_replace('/^[#*>\s\p{So}]+/u', '', strtok((string)(isset($it['text']) ? $it['text'] : ''), "\n"));
    $chars = isset($it['text'])
      ? mb_strlen((string)$it['text'])
      : (mb_strlen((string)(isset($it['title']) ? $it['title'] : '')) + mb_strlen((string)(isset($it['lead']) ? $it['lead'] : '')) + mb_strlen((string)(isset($it['body']) ? $it['body'] : '')));
    $brief[] = array(
      'id' => $it['id'],
      'slotLabel' => isset($it['slotLabel']) ? $it['slotLabel'] : $title,
      'title' => mb_substr(str_replace('**', '', $title), 0, 140),
      'chars' => $chars,
    );
  }
  echo json_encode(array('ok' => true, 'plat' => $plat, 'reserve' => $brief), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'content_replace_reserve') {
  $plat = isset($in['plat']) && in_array($in['plat'], array('mt', 'dzen', 'vc'), true) ? (string)$in['plat'] : 'mt';
  $targetId = isset($in['id']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$in['id']) : '';
  $resId = isset($in['reserve_id']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$in['reserve_id']) : '';

  $active = ($plat === 'mt') ? sfera_prop_seed(false) : (($plat === 'dzen') ? sfera_dzp_seed(false) : sfera_vcp_seed(false));
  $reserve = sfera_res_seed($plat, false);
  if (empty($reserve)) {
    $reserve = sfera_res_seed($plat, true);
  }
  if (empty($reserve)) {
    echo json_encode(array('ok' => false, 'error' => 'Резервный банк пуст.'), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $aIdx = -1;
  foreach ($active as $i => $it) { if ($it['id'] === $targetId) { $aIdx = $i; break; } }
  if ($aIdx < 0) {
    echo json_encode(array('ok' => false, 'error' => 'Карточка для замены не найдена.'), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $rIdx = 0;
  if ($resId !== '') {
    foreach ($reserve as $ri => $rit) { if ($rit['id'] === $resId) { $rIdx = $ri; break; } }
  }

  $oldItem = $active[$aIdx];
  $newItem = $reserve[$rIdx];
  array_splice($reserve, $rIdx, 1);
  // Возвращаем заменённый материал в конец резерва — ничего не теряется!
  $reserve[] = $oldItem;
  $active[$aIdx] = $newItem;

  if ($plat === 'mt') sfera_prop_save($active);
  elseif ($plat === 'dzen') sfera_dzp_save($active);
  else sfera_vcp_save($active);
  sfera_res_save($plat, $reserve);

  echo json_encode(array(
    'ok' => true,
    'plat' => $plat,
    'new_id' => $newItem['id'],
    'items' => $active,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'content_replace_ai') {
  $plat = isset($in['plat']) && in_array($in['plat'], array('mt', 'dzen', 'vc'), true) ? (string)$in['plat'] : 'mt';
  $targetId = isset($in['id']) ? preg_replace('/[^a-z0-9\-]/i', '', (string)$in['id']) : '';
  $topic = isset($in['topic']) ? mb_substr(trim((string)$in['topic']), 0, 350) : '';
  if ($topic === '') {
    echo json_encode(array('ok' => false, 'error' => 'Укажите тему или выберите готовую статью из резерва выше.'), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $leadLib = dirname(__DIR__) . '/lead-send.php';
  $aiLib = __DIR__ . '/ai.php';
  if (!is_readable($leadLib) || !is_readable($aiLib)) {
    echo json_encode(array('ok' => false, 'error' => 'Модуль ИИ не найден на сервере.'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  require_once $leadLib;
  require_once $aiLib;
  $lcfg = sfera_lead_config();
  if (empty($lcfg['yagpt_key']) || empty($lcfg['yagpt_folder'])) {
    echo json_encode(array('ok' => false, 'error' => 'Ключ YandexGPT не задан в lead.config.php — используйте мгновенную замену из готового резерва выше.'), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $active = ($plat === 'mt') ? sfera_prop_seed(false) : (($plat === 'dzen') ? sfera_dzp_seed(false) : sfera_vcp_seed(false));
  $aIdx = -1;
  foreach ($active as $i => $it) { if ($it['id'] === $targetId) { $aIdx = $i; break; } }
  if ($aIdx < 0) {
    echo json_encode(array('ok' => false, 'error' => 'Карточка не найдена.'), JSON_UNESCAPED_UNICODE);
    exit;
  }

  // Подтягиваем проверенные факты из базы знаний сайта chat-kb.json
  $kbHits = bot_kb_find($topic, 4);
  $kbRef = '';
  foreach ($kbHits as $i => $fh) {
    $kbRef .= "\n[" . ($i + 1) . "] " . $fh['it']['q'] . "\n" . mb_substr($fh['it']['a'], 0, 750) . "\n";
  }

  $url = !empty($lcfg['yagpt_url']) ? $lcfg['yagpt_url'] : 'https://llm.api.cloud.yandex.net/foundationModels/v1/completion';
  // Для больших статей берём полную модель yandexgpt
  $model = ($plat === 'mt' && !empty($lcfg['yagpt_model'])) ? $lcfg['yagpt_model'] : 'yandexgpt';

  if ($plat === 'mt') {
    $sys = "Ты главный инженер и редактор канала проектной компании «Сфера» (проектирование складов, магазинов, цехов, СТО и получение РнС в Москве, МО и Твери). "
         . "Напиши новый экспертный пост в канал MAX/Telegram по заданной теме строго от 680 до 860 знаков: конкретная боль застройщика, норма закона (ГрК РФ / ПП РФ / СП), последствия ошибки, шпаргалка из 2 пунктов через «> • » и в конце ссылка вида [Текст](https://проектирование-под-ключ.рф/kalkulyator-proektirovaniya/?{utm}). Не выдумывай номера чужих разрешений.\n"
         . "Верни СТРОГО валидный JSON без обёрток markdown:\n"
         . "{\"slotLabel\":\"краткое название темы\",\"diorama\":\"crane|bti|szz|fire|stages\",\"text\":\"текст поста\",\"badge\":\"РУБРИКА ДО 34 ЗН\",\"h1\":\"СТРОКА 1 ЗАГОЛОВКА ДО 22 ЗН\",\"h2\":\"СТРОКА 2 ОРАНЖЕВАЯ ДО 24 ЗН\",\"sub\":\"подзаголовок до 62 зн\",\"pill\":\"ТЕКСТ ПИЛЮЛИ ДО 44 ЗН\",\"c1t\":\"Узел 1 (до 22 зн)\",\"c1s\":\"подпись 1 (до 30 зн)\",\"c2t\":\"Узел 2\",\"c2s\":\"подпись 2\",\"c3t\":\"Узел 3\",\"c3s\":\"подпись 3\",\"c4t\":\"Узел 4\",\"c4s\":\"подпись 4\"}"
         . ($kbRef !== '' ? "\n\nСПРАВКА БАЗЫ ЗНАНИЙ СФЕРЫ:" . $kbRef : '');
  } elseif ($plat === 'dzen') {
    $sys = "Ты инженер-практик блога проектной компании «Сфера» в Яндекс Дзене (проектирование коммерческих зданий и РнС в Москве и МО). "
         . "Напиши 100% уникальную развёрнутую статью (3200–4200 знаков) по теме пользователя без воды и штампов. "
         . "Структура body: 2 вступительных абзаца, строка [СХЕМА], затем 3 раздела с подзаголовками «## 1. ...», практическая памятка через «> • ...», 1 нативная ссылка [анкор](https://проектирование-под-ключ.рф/kalkulyator-proektirovaniya/?utm_source=dzen&utm_medium=article&utm_campaign=custom) и вовлекающий вопрос к читателям в конце.\n"
         . "Верни СТРОГО валидный JSON без markdown-блоков:\n"
         . "{\"title\":\"Заголовок с болью и цифрой 60-95 зн\",\"lead\":\"Лид 220-340 зн\",\"body\":\"полный текст со строкой [СХЕМА]\",\"tags\":\"5 тегов через запятую\",\"diorama\":\"crane|bti|szz|fire|stages\",\"badge\":\"РУБРИКА ДО 32 ЗН\",\"h1\":\"СТРОКА 1 ДО 19 ЗН\",\"h2\":\"СТРОКА 2 ДО 19 ЗН\",\"h3\":\"СТРОКА 3 АКЦЕНТ ДО 22 ЗН\",\"sub\":\"подзаголовок обложки до 58 зн\",\"chip1t\":\"Тезис 1 до 38 зн\",\"chip1s\":\"пояснение 1 до 52 зн\",\"chip2t\":\"Тезис 2 до 38 зн\",\"chip2s\":\"пояснение 2 до 52 зн\",\"chartTitle\":\"Заголовок схемы до 56 зн\",\"leftHead\":\"Сценарий ошибки до 34 зн\",\"rightHead\":\"Грамотный расчёт в ПД до 34 зн\",\"r1l\":\"Параметр 1\",\"r1bad\":\"ошибка 1 до 38 зн\",\"r1ok\":\"решение 1 до 38 зн\",\"r2l\":\"Параметр 2\",\"r2bad\":\"ошибка 2\",\"r2ok\":\"решение 2\",\"r3l\":\"Параметр 3\",\"r3bad\":\"ошибка 3\",\"r3ok\":\"решение 3\",\"badRes\":\"Итог ошибки до 38 зн\",\"okRes\":\"Итог по проекту до 38 зн\"}"
         . ($kbRef !== '' ? "\n\nСПРАВКА БАЗЫ ЗНАНИЙ:" . $kbRef : '');
  } else {
    $sys = "Ты практикующий главный инженер проекта (ГИП), ведущий личную колонку на VC.ru про экономику и градостроительные риски коммерческой стройки (склады, магазины, цеха, земля в Москве и МО). "
         . "ЖЁСТКИЕ ПРАВИЛА VC.RU: пиши СТРОГО от первого лица («я», «в моей практике»), НОЛЬ упоминаний компании «Сфера», НОЛЬ UTM-меток, НОЛЬ продаж («обращайтесь», телефонов), ровно 1 справочная ссылка вида [справочном разборе](https://проектирование-под-ключ.рф/articles/analiz-zemelnogo-uchastka/) внутри текста и дискуссионный вопрос предпринимателям в конце. Объём body: 3500–4500 знаков, обязательно вставь строку [СХЕМА], подзаголовки «## 1. ...» и выводы через «> • ».\n"
         . "Верни СТРОГО валидный JSON без markdown-блоков:\n"
         . "{\"title\":\"Заголовок VC с экономикой/вилкой 65-100 зн\",\"lead\":\"Лид от 1-го лица ГИПа 220-350 зн\",\"body\":\"полный текст со строкой [СХЕМА] без слова Сфера и без utm\",\"diorama\":\"crane|bti|szz|fire|stages\",\"badge\":\"ИНЖЕНЕРНЫЙ РАЗБОР · МО\",\"h1\":\"СТРОКА 1 ДО 19 ЗН\",\"h2\":\"СТРОКА 2 ДО 19 ЗН\",\"h3\":\"СТРОКА 3 АКЦЕНТ ДО 22 ЗН\",\"sub\":\"подзаголовок до 58 зн\",\"chip1t\":\"Цифра 1 до 38 зн\",\"chip1s\":\"пояснение 1 до 52 зн\",\"chip2t\":\"Цифра 2 до 38 зн\",\"chip2s\":\"пояснение 2 до 52 зн\",\"chartTitle\":\"Заголовок схемы до 56 зн\",\"leftHead\":\"Типовая ошибка до 34 зн\",\"rightHead\":\"Инженерный расчёт до 34 зн\",\"r1l\":\"Узел 1\",\"r1bad\":\"риск 1 до 38 зн\",\"r1ok\":\"решение 1 до 38 зн\",\"r2l\":\"Узел 2\",\"r2bad\":\"риск 2\",\"r2ok\":\"решение 2\",\"r3l\":\"Узел 3\",\"r3bad\":\"риск 3\",\"r3ok\":\"решение 3\",\"badRes\":\"Потеря бюджета/срока до 38 зн\",\"okRes\":\"Экономический итог до 38 зн\"}"
         . ($kbRef !== '' ? "\n\nСПРАВКА ФАКТОВ:" . $kbRef : '');
  }

  $reqBody = array(
    'modelUri' => 'gpt://' . $lcfg['yagpt_folder'] . '/' . $model . '/latest',
    'completionOptions' => array('stream' => false, 'temperature' => 0.35, 'maxTokens' => '3500'),
    'messages' => array(
      array('role' => 'system', 'text' => $sys),
      array('role' => 'user', 'text' => 'Тема нового материала: ' . $topic),
    ),
  );
  $ch = curl_init($url);
  curl_setopt_array($ch, array(
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 45,
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => array(
      'Content-Type: application/json',
      'Authorization: Api-Key ' . $lcfg['yagpt_key'],
      'x-folder-id: ' . $lcfg['yagpt_folder'],
    ),
    CURLOPT_POSTFIELDS => json_encode($reqBody, JSON_UNESCAPED_UNICODE),
  ));
  $rawRes = (string)curl_exec($ch);
  $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
  curl_close($ch);

  if ($httpCode >= 400 || $rawRes === '') {
    echo json_encode(array('ok' => false, 'error' => 'ИИ не ответил (HTTP ' . $httpCode . '). Выберите готовую тему из резерва выше.'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $respJ = json_decode($rawRes, true);
  $aiTxt = isset($respJ['result']['alternatives'][0]['message']['text']) ? trim((string)$respJ['result']['alternatives'][0]['message']['text']) : '';
  $gen = null;
  if (preg_match('/\{.*\}/su', $aiTxt, $jm)) {
    $gen = json_decode($jm[0], true);
  }
  if (!is_array($gen)) {
    echo json_encode(array('ok' => false, 'error' => 'Не удалось разобрать ответ ИИ — попробуйте уточнить тему или выберите готовый материал из резерва.'), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $dio = (isset($gen['diorama']) && in_array($gen['diorama'], array('crane', 'bti', 'szz', 'fire', 'stages'), true)) ? $gen['diorama'] : 'crane';
  $newId = $plat . '-ai-' . substr(md5(uniqid('', true)), 0, 6);

  // Сохраняем старую карточку в резерв перед заменой
  $reserve = sfera_res_seed($plat, false);
  $reserve[] = $active[$aIdx];
  sfera_res_save($plat, $reserve);

  $chartSpec = null;
  if ($plat === 'mt') {
    $newItem = array(
      'id' => $newId,
      'slotLabel' => isset($gen['slotLabel']) ? (string)$gen['slotLabel'] : ('ИИ-пост · ' . $topic),
      'diorama' => $dio,
      'text' => isset($gen['text']) ? (string)$gen['text'] : '',
      'media' => '',
      'nosign' => false,
      'card' => array(
        'theme' => 'graphite',
        'accent' => '#FF5A1F',
        'diorama' => $dio,
        'badge' => isset($gen['badge']) ? (string)$gen['badge'] : 'ПРАКТИКА РНС / ПОДМОСКОВЬЕ',
        'h1Accent' => isset($gen['h1']) ? (string)$gen['h1'] : 'РАЗБОР РИСКА:',
        'h1Rest' => '',
        'h2' => isset($gen['h2']) ? (string)$gen['h2'] : 'В МОСКОВСКОЙ ОБЛАСТИ',
        'sub' => isset($gen['sub']) ? (string)$gen['sub'] : $topic,
        'pill' => isset($gen['pill']) ? (string)$gen['pill'] : 'КАК ЗАКРЫТЬ РИСКИ ДО СТАРТА — В ПОСТЕ',
        'footerLeft' => 'ООО «СФЕРА» — проектирование и разрешение на строительство',
        'callouts' => array(
          array('title' => isset($gen['c1t']) ? (string)$gen['c1t'] : 'Узел проверки № 1', 'sub' => isset($gen['c1s']) ? (string)$gen['c1s'] : 'требование ГрК РФ', 'pinX' => 480, 'pinY' => 540),
          array('title' => isset($gen['c2t']) ? (string)$gen['c2t'] : 'Узел проверки № 2', 'sub' => isset($gen['c2s']) ? (string)$gen['c2s'] : 'регламент МО', 'pinX' => 590, 'pinY' => 610),
          array('title' => isset($gen['c3t']) ? (string)$gen['c3t'] : 'Узел проверки № 3', 'sub' => isset($gen['c3s']) ? (string)$gen['c3s'] : 'сети и ГПЗУ', 'pinX' => 450, 'pinY' => 800),
          array('title' => isset($gen['c4t']) ? (string)$gen['c4t'] : 'Итог по срокам', 'sub' => isset($gen['c4s']) ? (string)$gen['c4s'] : 'проверка до ПД', 'pinX' => 830, 'pinY' => 975),
        ),
      ),
      'approval_sent_at' => '',
      'live_sent_at' => '',
    );
    $active[$aIdx] = $newItem;
    sfera_prop_save($active);
  } else {
    $bodyTxt = isset($gen['body']) ? (string)$gen['body'] : '';
    if (strpos($bodyTxt, '[СХЕМА]') === false) {
      $bodyTxt = "[СХЕМА]\n\n" . $bodyTxt;
    }
    if ($plat === 'vc') {
      // Гарантированная зачистка под антибан VC.ru
      $bodyTxt = preg_replace('/\?utm_[^\s\)]+/iu', '', $bodyTxt);
      $bodyTxt = preg_replace('/ооо\s*[«"]?сфера[»"]?|\bсфера\b/iu', 'моя практика', $bodyTxt);
    }
    $covObj = array(
      'accent' => $plat === 'vc' ? '#E14B1A' : '#FF5A1F',
      'diorama' => $dio,
      'badge' => isset($gen['badge']) ? (string)$gen['badge'] : 'ИНЖЕНЕРНЫЙ РАЗБОР · МО',
      'h1' => isset($gen['h1']) ? (string)$gen['h1'] : 'РАЗБОР ОБЪЕКТА',
      'h2' => isset($gen['h2']) ? (string)$gen['h2'] : 'В ПОДМОСКОВЬЕ:',
      'h3' => isset($gen['h3']) ? (string)$gen['h3'] : 'КЛЮЧЕВЫЕ РИСКИ И ЦИФРЫ',
      'sub' => isset($gen['sub']) ? (string)$gen['sub'] : $topic,
      'chips' => array(
        array('title' => isset($gen['chip1t']) ? (string)$gen['chip1t'] : 'Ключевой фактор № 1', 'sub' => isset($gen['chip1s']) ? (string)$gen['chip1s'] : 'проверка по ГПЗУ и ГрК РФ'),
        array('title' => isset($gen['chip2t']) ? (string)$gen['chip2t'] : 'Ключевой фактор № 2', 'sub' => isset($gen['chip2s']) ? (string)$gen['chip2s'] : 'защита бюджета и графика до старта СМР'),
      ),
    );
    $chartSpec = array(
      'title' => isset($gen['chartTitle']) ? (string)$gen['chartTitle'] : ('Сравнение подходов: ' . mb_substr($topic, 0, 42)),
      'subtitle' => 'Практика коммерческих объектов в Москве и Московской области',
      'leftHead' => isset($gen['leftHead']) ? (string)$gen['leftHead'] : 'Без предпроектной сверки',
      'rightHead' => isset($gen['rightHead']) ? (string)$gen['rightHead'] : 'Инженерный расчёт до старта',
      'rows' => array(
        array('label' => isset($gen['r1l']) ? (string)$gen['r1l'] : 'Узел проверки 1', 'left' => isset($gen['r1bad']) ? (string)$gen['r1bad'] : 'Риск отказа на РПГУ', 'right' => isset($gen['r1ok']) ? (string)$gen['r1ok'] : 'Закрыто на этапе ТЗ и ГПЗУ'),
        array('label' => isset($gen['r2l']) ? (string)$gen['r2l'] : 'Узел проверки 2', 'left' => isset($gen['r2bad']) ? (string)$gen['r2bad'] : 'Потеря времени на переделку', 'right' => isset($gen['r2ok']) ? (string)$gen['r2ok'] : 'Сквозная увязка разделов ПД'),
        array('label' => isset($gen['r3l']) ? (string)$gen['r3l'] : 'Узел проверки 3', 'left' => isset($gen['r3bad']) ? (string)$gen['r3bad'] : 'Непредвиденные расходы на СМР', 'right' => isset($gen['r3ok']) ? (string)$gen['r3ok'] : 'Прозрачная смета и ввод'),
      ),
      'leftResult' => isset($gen['badRes']) ? (string)$gen['badRes'] : 'Срыв сроков и переплата на стройке',
      'rightResult' => isset($gen['okRes']) ? (string)$gen['okRes'] : 'Предсказуемое получение РнС и ввод',
    );

    if ($plat === 'dzen') {
      $newItem = array(
        'id' => $newId,
        'slug' => $newId,
        'slotLabel' => 'Статья Дзена (ИИ) · ' . mb_substr($topic, 0, 70),
        'rubric' => 'РАЗБОР ИНЖЕНЕРА',
        'diorama' => $dio,
        'title' => isset($gen['title']) ? (string)$gen['title'] : $topic,
        'lead' => isset($gen['lead']) ? (string)$gen['lead'] : '',
        'body' => $bodyTxt,
        'tags' => isset($gen['tags']) ? (string)$gen['tags'] : 'проектирование, разрешение на строительство, склад, ГПЗУ, Подмосковье',
        'utmUrl' => 'https://проектирование-под-ключ.рф/kalkulyator-proektirovaniya/?utm_source=dzen&utm_medium=article&utm_campaign=' . $newId,
        'coverMedia' => '',
        'chartMedia' => '',
        'cover' => $covObj,
        'approval_sent_at' => '',
        'dzen_status' => 'draft',
        'dzen_updated_at' => '',
        'dzen_url' => '',
      );
      $active[$aIdx] = $newItem;
      sfera_dzp_save($active);
    } else {
      $newItem = array(
        'id' => $newId,
        'slug' => $newId,
        'slotLabel' => 'Черновик VC (ИИ) · ' . mb_substr($topic, 0, 70),
        'subsiteId' => 0,
        'subsiteLabel' => 'Личный блог специалиста',
        'diorama' => $dio,
        'title' => isset($gen['title']) ? (string)$gen['title'] : $topic,
        'lead' => isset($gen['lead']) ? (string)$gen['lead'] : '',
        'body' => $bodyTxt,
        'refUrl' => 'https://проектирование-под-ключ.рф/articles/analiz-zemelnogo-uchastka/',
        'coverMedia' => '',
        'chartMedia' => '',
        'cover' => $covObj,
        'approval_sent_at' => '',
        'vc_status' => 'draft',
        'vc_updated_at' => '',
        'vc_url' => '',
        'vc_entry_id' => 0,
      );
      $active[$aIdx] = $newItem;
      sfera_vcp_save($active);
    }
  }

  echo json_encode(array(
    'ok' => true,
    'plat' => $plat,
    'new_id' => $newId,
    'render_canvas' => true,
    'chart_spec' => $chartSpec,
    'items' => $active,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

http_response_code(400);
echo json_encode(array('ok' => false, 'error' => 'неизвестное действие'), JSON_UNESCAPED_UNICODE);
