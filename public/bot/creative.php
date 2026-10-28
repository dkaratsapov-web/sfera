<?php
/**
 * Креативы к постам каналов через Higgsfield.
 *
 * Зачем отдельно от очереди: картинка стоит денег и генерируется минуты,
 * поэтому решение «рисуем» принимает человек на согласовании поста, а не
 * скрипт на весь месяц разом. Кнопка в карточке поста — единственный вход.
 *
 * Как устроено. Higgsfield принимает задание и сразу отвечает номером
 * запроса; картинка приходит позже. Поэтому здесь два шага: start ставит
 * задание, poll спрашивает, готово ли, и при готовности забирает файл в
 * ту же папку, куда кладутся загруженные вручную картинки. Привязка к
 * посту — отдельным действием: сгенерированное сначала показывается, и
 * только потом человек решает, ставить его в пост или просить ещё раз.
 *
 * Журнал заданий:  <домашняя папка>/max-queue/creatives.json
 * Картинки:        <домашняя папка>/max-queue/media/
 *
 * Ключи доступа лежат в bot.config.php вне корня сайта:
 *   'higgs_key_id'     — идентификатор ключа из консоли Higgsfield
 *   'higgs_key_secret' — секрет того же ключа
 *   'higgs_model'      — путь модели, по умолчанию soul v2 standard
 */

require_once __DIR__ . '/queue.php';   // подключается библиотекой: sfera_q_*
require_once __DIR__ . '/post.php';    // sfera_post_cfg()

if (!function_exists('sfera_cr_base')) {

/** Адрес API. В конфиге меняется, если Higgsfield переедет. */
function sfera_cr_base() {
  $cfg = sfera_post_cfg();
  $b = isset($cfg['higgs_api_base']) ? trim((string)$cfg['higgs_api_base']) : '';
  return $b !== '' ? rtrim($b, '/') : 'https://api.higgsfield.ai';
}

/** Путь модели изображения. */
function sfera_cr_model() {
  $cfg = sfera_post_cfg();
  $m = isset($cfg['higgs_model']) ? trim((string)$cfg['higgs_model']) : '';
  if ($m === '') $m = 'higgsfield-ai/soul/v2/standard';
  return trim($m, '/');
}

/** Заголовок авторизации или пустая строка, если ключи не заданы. */
function sfera_cr_auth() {
  $cfg = sfera_post_cfg();
  $id = isset($cfg['higgs_key_id']) ? trim((string)$cfg['higgs_key_id']) : '';
  $sec = isset($cfg['higgs_key_secret']) ? trim((string)$cfg['higgs_key_secret']) : '';
  if ($id === '' || $sec === '') return '';
  return 'Authorization: Key ' . $id . ':' . $sec;
}

/** Журнал заданий: что заказывали, сколько ждали и чем кончилось. */
function sfera_cr_file() { return sfera_q_dir() . '/creatives.json'; }

function sfera_cr_all() {
  $f = sfera_cr_file();
  if (!is_readable($f)) return array();
  $d = json_decode((string)file_get_contents($f), true);
  if (!is_array($d) || empty($d['items']) || !is_array($d['items'])) return array();
  return $d['items'];
}

function sfera_cr_save($items) {
  // Журнал нужен для расхода и разбора неудач, но расти бесконечно ему незачем.
  if (count($items) > 200) $items = array_slice($items, -200);
  $out = array('items' => array_values($items), 'saved' => date('c'));
  @file_put_contents(sfera_cr_file(), json_encode($out, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX);
}

/** Запрос к Higgsfield. Возвращает array(код, тело, ошибка связи). */
function sfera_cr_http($method, $url, $body = null, $extra = array(), $tmo = 40) {
  $auth = sfera_cr_auth();
  $h = array('Accept: application/json');
  if ($auth !== '') $h[] = $auth;
  if ($body !== null) $h[] = 'Content-Type: application/json';
  foreach ($extra as $one) $h[] = $one;

  $ch = curl_init($url);
  curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
  curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
  curl_setopt($ch, CURLOPT_HTTPHEADER, $h);
  curl_setopt($ch, CURLOPT_TIMEOUT, $tmo);
  curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 15);
  if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
  $res = curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
  $err = curl_error($ch);
  curl_close($ch);
  return array($code, (string)$res, $err);
}

/** Понятная строка об отказе: без неё в интерфейсе видно только «не вышло». */
function sfera_cr_why($code, $raw) {
  $d = json_decode($raw, true);
  $msg = '';
  if (is_array($d)) {
    foreach (array('detail', 'message', 'error') as $k) {
      if (!empty($d[$k]) && is_string($d[$k])) { $msg = $d[$k]; break; }
    }
  }
  if ($msg === '') $msg = trim(mb_substr(strip_tags($raw), 0, 160));
  if ($code === 401 || $code === 403) {
    return 'Higgsfield не принял ключ (' . $code . '). Проверьте пару ключей в разделе «Ключи».';
  }
  if ($code === 402) return 'На счёте Higgsfield не хватает средств.';
  if ($code === 404) return 'Higgsfield не знает такой модели (' . sfera_cr_model() . '). Путь задаётся полем higgs_model.';
  if ($code === 429) return 'Higgsfield просит подождать: слишком часто.';
  return 'Higgsfield ответил ' . $code . ($msg !== '' ? ': ' . $msg : '');
}

/** Скачать готовую картинку в папку медиа. Возвращает имя файла или ''. */
function sfera_cr_fetch($url) {
  $tmp = tempnam(sys_get_temp_dir(), 'hf');
  $fh = @fopen($tmp, 'wb');
  if (!$fh) return '';
  $ch = curl_init($url);
  curl_setopt($ch, CURLOPT_FILE, $fh);
  curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
  curl_setopt($ch, CURLOPT_TIMEOUT, 90);
  curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
  curl_close($ch);
  fclose($fh);
  if ($code !== 200) { @unlink($tmp); return ''; }

  $info = @getimagesize($tmp);
  $types = array(IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp');
  if (!$info || !isset($types[$info[2]])) { @unlink($tmp); return ''; }
  $name = 'hf' . date('ymd') . '-' . substr(md5(uniqid('', true)), 0, 8) . '.' . $types[$info[2]];
  $dest = sfera_q_dir() . '/media/' . $name;
  if (!@rename($tmp, $dest)) {
    if (!@copy($tmp, $dest)) { @unlink($tmp); return ''; }
    @unlink($tmp);
  }
  @chmod($dest, 0664);
  return $name;
}

}

/* ─────────────────────────────────────────────────────────────────────────
   Дальше — HTTP-эндпоинт админки.
   ───────────────────────────────────────────────────────────────────────── */

if (basename(__FILE__) !== basename(isset($_SERVER['SCRIPT_FILENAME']) ? $_SERVER['SCRIPT_FILENAME'] : '')) return;

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');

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

$action = isset($_REQUEST['action']) ? (string)$_REQUEST['action'] : 'state';

// Генерация стоит денег, поэтому без настроенного входа закрыта целиком:
// состояние посмотреть можно, заказывать картинки — нет.
if ($action !== 'state' && $user === 'без входа') {
  http_response_code(403);
  echo json_encode(array('ok' => false,
    'error' => 'Генерация закрыта, пока не настроен вход в кабинет — иначе '
             . 'рисовать за ваш счёт сможет любой, кто знает адрес.'),
    JSON_UNESCAPED_UNICODE);
  exit;
}
$in = json_decode((string)file_get_contents('php://input', false, null, 0, 200000), true);
if (!is_array($in)) $in = array();

/* Состояние: настроены ли ключи и что генерировали раньше. Интерфейс по
   нему решает, показывать кнопку или объяснение, почему она не работает. */
if ($action === 'state') {
  $log = sfera_cr_all();
  echo json_encode(array(
    'ok' => true,
    'ready' => sfera_cr_auth() !== '',
    'model' => sfera_cr_model(),
    'recent' => array_slice($log, -12),
    'spent' => count($log),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'start') {
  if (sfera_cr_auth() === '') {
    echo json_encode(array('ok' => false, 'error' => 'не заданы ключи Higgsfield — раздел «Ключи»'),
                     JSON_UNESCAPED_UNICODE);
    exit;
  }
  $prompt = isset($in['prompt']) ? trim((string)$in['prompt']) : '';
  if (mb_strlen($prompt) < 10) {
    echo json_encode(array('ok' => false, 'error' => 'опишите картинку подробнее'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $ar = isset($in['aspect']) ? (string)$in['aspect'] : '4:5';
  $allowed = array('1:1', '4:5', '5:4', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3');
  if (!in_array($ar, $allowed, true)) $ar = '4:5';
  $n = isset($in['n']) ? (int)$in['n'] : 1;
  if ($n < 1) $n = 1;
  if ($n > 4) $n = 4;

  $body = array('prompt' => $prompt, 'aspect_ratio' => $ar, 'num_images' => $n, 'resolution' => '2K');
  $idem = sprintf('%s-%s', date('ymdHis'), substr(md5(uniqid('', true)), 0, 12));
  list($code, $raw, $err) = sfera_cr_http('POST', sfera_cr_base() . '/' . sfera_cr_model(), $body,
                                          array('Idempotency-Key: ' . $idem), 60);
  if ($err !== '') {
    echo json_encode(array('ok' => false, 'error' => 'нет связи с Higgsfield: ' . $err), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $d = json_decode($raw, true);
  if ($code < 200 || $code > 299 || !is_array($d) || empty($d['request_id'])) {
    echo json_encode(array('ok' => false, 'error' => sfera_cr_why($code, $raw)), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $log = sfera_cr_all();
  $log[] = array(
    'request_id' => (string)$d['request_id'],
    'post' => isset($in['post']) ? (string)$in['post'] : '',
    'prompt' => $prompt,
    'aspect' => $ar, 'n' => $n,
    'status' => 'queued',
    'user' => $user,
    'started' => date('c'),
    'files' => array(),
  );
  sfera_cr_save($log);

  echo json_encode(array('ok' => true, 'request_id' => (string)$d['request_id'], 'status' => 'queued'),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'poll') {
  $rid = isset($in['request_id']) ? (string)$in['request_id'] : '';
  if ($rid === '' || !preg_match('~^[A-Za-z0-9\-]{8,64}$~', $rid)) {
    echo json_encode(array('ok' => false, 'error' => 'не указан номер запроса'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  list($code, $raw, $err) = sfera_cr_http('GET', sfera_cr_base() . '/requests/' . $rid . '/status', null, array(), 30);
  if ($err !== '') {
    echo json_encode(array('ok' => true, 'status' => 'queued', 'note' => 'связь прервалась, пробуем дальше'),
                     JSON_UNESCAPED_UNICODE);
    exit;
  }
  $d = json_decode($raw, true);
  if ($code < 200 || $code > 299 || !is_array($d)) {
    echo json_encode(array('ok' => false, 'error' => sfera_cr_why($code, $raw)), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $st = isset($d['status']) ? (string)$d['status'] : 'queued';

  $files = array();
  if ($st === 'completed' && !empty($d['images']) && is_array($d['images'])) {
    foreach ($d['images'] as $img) {
      $u = '';
      if (is_array($img) && !empty($img['url'])) $u = (string)$img['url'];
      if (is_string($img)) $u = $img;
      if ($u === '') continue;
      $name = sfera_cr_fetch($u);
      if ($name !== '') $files[] = $name;
    }
    if (!count($files)) {
      echo json_encode(array('ok' => false, 'error' => 'картинка сделана, но не скачалась'),
                       JSON_UNESCAPED_UNICODE);
      exit;
    }
  }

  // Журнал закрываем только на терминальном статусе: промежуточные опросы
  // переписывать нечем, а файл при каждом опросе трогать незачем.
  if (in_array($st, array('completed', 'failed', 'nsfw', 'canceled'), true)) {
    $log = sfera_cr_all();
    for ($i = count($log) - 1; $i >= 0; $i--) {
      if (!isset($log[$i]['request_id']) || $log[$i]['request_id'] !== $rid) continue;
      $log[$i]['status'] = $st;
      $log[$i]['finished'] = date('c');
      if (count($files)) $log[$i]['files'] = $files;
      break;
    }
    sfera_cr_save($log);
  }

  $why = '';
  if ($st === 'failed') $why = 'Higgsfield не справился с этим описанием — попробуйте проще.';
  if ($st === 'nsfw') $why = 'Запрос отклонён фильтром площадки.';
  if ($st === 'canceled') $why = 'Запрос отменён.';

  echo json_encode(array('ok' => true, 'status' => $st, 'files' => $files, 'why' => $why),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

/* Привязка к посту — отдельным шагом. Человек сначала смотрит, что
   получилось, и только потом ставит картинку в пост; неудачный вариант
   просто остаётся в папке и никуда не уходит. */
if ($action === 'attach') {
  $id = isset($in['post']) ? (string)$in['post'] : '';
  $name = isset($in['name']) ? basename((string)$in['name']) : '';
  $key = isset($in['channel']) ? (string)$in['channel'] : '';
  if ($id === '' || $name === '') {
    echo json_encode(array('ok' => false, 'error' => 'не указан пост или файл'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  if (!is_readable(sfera_q_dir() . '/media/' . $name)) {
    echo json_encode(array('ok' => false, 'error' => 'файла нет в папке медиа'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $list = sfera_q_all();
  $done = false;
  foreach ($list as $i => $it) {
    if (!isset($it['id']) || $it['id'] !== $id) continue;
    if (!empty($it['per_channel']) && $key !== '') {
      if (empty($list[$i]['variants']) || !is_array($list[$i]['variants'])) $list[$i]['variants'] = array();
      if (empty($list[$i]['variants'][$key]) || !is_array($list[$i]['variants'][$key])) {
        $list[$i]['variants'][$key] = array('text' => '', 'media' => array());
      }
      $m = isset($list[$i]['variants'][$key]['media']) ? (array)$list[$i]['variants'][$key]['media'] : array();
      $m[] = $name;
      $list[$i]['variants'][$key]['media'] = array_slice($m, 0, 4);
    } else {
      $m = isset($list[$i]['media']) ? (array)$list[$i]['media'] : array();
      $m[] = $name;
      $list[$i]['media'] = array_slice($m, 0, 4);
    }
    $done = true;
    break;
  }
  if (!$done) {
    echo json_encode(array('ok' => false, 'error' => 'пост не найден — сохраните очередь и повторите'),
                     JSON_UNESCAPED_UNICODE);
    exit;
  }
  sfera_q_save($list);
  echo json_encode(array('ok' => true, 'name' => $name), JSON_UNESCAPED_UNICODE);
  exit;
}

echo json_encode(array('ok' => false, 'error' => 'неизвестное действие'), JSON_UNESCAPED_UNICODE);
