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

/* Доступ — тот же, что у страниц админки: вход через Яндекс, если он
   настроен. Если не настроен, пускаем так же, как пускает сама админка:
   иначе раздел открывался бы, а очередь в нём не читалась. */
$authLib = dirname(__DIR__) . '/admin/auth-lib.php';
$user = '';
if (is_readable($authLib)) {
  require_once $authLib;
  $user = sfera_admin_user();
  if ($user === '' && !sfera_admin_enabled()) $user = 'без входа';
}
if ($user === '') {
  http_response_code(403);
  echo json_encode(array('ok' => false, 'error' => 'нужен вход в админку'), JSON_UNESCAPED_UNICODE);
  exit;
}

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
  echo json_encode(array('ok' => true, 'items' => sfera_q_all(), 'stats' => sfera_q_stats(),
                         'now' => sfera_q_fmt(time()), 'user' => $user), JSON_UNESCAPED_UNICODE);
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
    $row = array(
      'id' => $id,
      'text' => mb_substr($text, 0, 8000),
      'media' => array_slice($media, 0, 4),
      'at' => $at,
      'channel' => isset($it['channel']) ? trim((string)$it['channel']) : '',
      'target' => isset($it['target']) ? trim((string)$it['target']) : '',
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
  foreach ($clean as $it) foreach ($it['media'] as $m) $used[$m] = true;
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

http_response_code(400);
echo json_encode(array('ok' => false, 'error' => 'неизвестное действие'), JSON_UNESCAPED_UNICODE);
