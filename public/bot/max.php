<?php
/**
 * MAX-бот «подписной гейт»: проверяет подписку на канал в MAX и выдаёт PDF
 * «Пошаговый план получения РНС». Вебхук на PHP (Beget).
 *
 * MAX Bot API — наследник TamTam Bot API. Базовый принцип:
 *   - авторизация: параметр ?access_token=<TOKEN> в каждом запросе;
 *   - вебхук получает POST с полем update_type (message_created / message_callback);
 *   - отправка сообщения: POST {base}/messages?access_token=..&user_id=..
 *   - проверка участника: GET {base}/chats/{chatId}/members?access_token=..&user_ids=..
 *   - файл: POST {base}/uploads?type=file → url → загрузка файла → token → attachment.
 *
 * ⚠️ Эндпоинты/поля MAX могут отличаться — сверьте с актуальной докой dev.max.ru.
 *    Места, которые стоит проверить, помечены [ПРОВЕРИТЬ].
 *
 * Секреты — в bot.config.php ВНЕ корня сайта (см. bot.config.sample.php).
 * Установка вебхука (пример):
 *   POST {base}/subscriptions?access_token=<TOKEN>  body: {"url":"https://ВАШ_ДОМЕН/bot/max.php"}
 */

$cfgPath = dirname($_SERVER['DOCUMENT_ROOT']) . '/bot.config.php';
$cfg = file_exists($cfgPath) ? (include $cfgPath) : array();

$TOKEN    = isset($cfg['max_token'])       ? $cfg['max_token']       : '';
$CHAT_ID  = isset($cfg['max_chat_id'])     ? $cfg['max_chat_id']     : '';           // id канала в MAX (число)
$CH_URL   = isset($cfg['max_channel_url']) ? $cfg['max_channel_url'] : 'https://max.ru/join/j13ka_jgcGihHoYc5Y40kgrVJoskLXqreTKbJA2M5J4';
$PDF      = isset($cfg['pdf_path'])        ? $cfg['pdf_path']        : (dirname($_SERVER['DOCUMENT_ROOT']) . '/lead-magnets/plan-rns.pdf');
$PDF_URL  = isset($cfg['pdf_url'])         ? $cfg['pdf_url']         : '';            // запасной способ — ссылкой
$BASE     = isset($cfg['max_api_base'])    ? rtrim($cfg['max_api_base'], '/') : 'https://botapi.max.ru';
$DELIVERY = isset($cfg['max_delivery'])    ? $cfg['max_delivery']    : 'file';        // 'file' | 'link'
$SECRET   = isset($cfg['max_webhook_secret']) ? $cfg['max_webhook_secret'] : '';

$T = array(
  'welcome'   => "Здравствуйте! 👋\n\nЗаберите бесплатный «Пошаговый план получения разрешения на строительство» — 10 шагов от участка до РНС + чек-лист.\n\n1) Подпишитесь на канал\n2) Нажмите «Проверить подписку»",
  'btn_sub'   => "Подписаться на канал",
  'btn_check' => "Проверить подписку и забрать файл",
  'not_sub'   => "Пока не вижу подписку. Подпишитесь и нажмите кнопку ещё раз.",
  'sent'      => "Готово! Ваш «Пошаговый план получения РНС» — во вложении. Вопросы по объекту: +7 (958) 295-01-62 · проектирование-под-ключ.рф",
  'sent_link' => "Готово! Скачайте «Пошаговый план получения РНС»: %s",
  'err_file'  => "Файл временно недоступен. Напишите нам: +7 (958) 295-01-62.",
);
if (!empty($cfg['max_texts']) && is_array($cfg['max_texts'])) $T = array_merge($T, $cfg['max_texts']);

$DIAG_KEY = isset($cfg['max_diag_key']) ? (string)$cfg['max_diag_key'] : '';
$LOG      = dirname($_SERVER['DOCUMENT_ROOT']) . '/max-bot.log';
$DEBUG    = !empty($cfg['max_debug']);

/**
 * Журнал бота: без него отладка вслепую. Пишем рядом с конфигом, вне корня
 * сайта, и держим файл небольшим — он нужен для разбора последних событий,
 * а не для вечного хранения.
 */
function max_log($label, $data = null) {
  global $LOG;
  $line = '[' . date('Y-m-d H:i:s') . '] ' . $label;
  if ($data !== null) {
    $line .= ' ' . (is_string($data) ? $data : json_encode($data, JSON_UNESCAPED_UNICODE));
  }
  if (@filesize($LOG) > 300000) @file_put_contents($LOG, '');
  @file_put_contents($LOG, mb_substr($line, 0, 2000) . "\n", FILE_APPEND | LOCK_EX);
}

// Диагностика идёт до всех прочих проверок: именно ею выясняется, почему
// бот молчит. Открывается в браузере и защищена отдельным ключом.
if (isset($_GET['diag'])) {
  require __DIR__ . '/max-diag.php';
  exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(array('ok'=>false)); exit; }
header('Content-Type: application/json; charset=utf-8');
if ($SECRET !== '') {
  // Если задали секрет в URL вебхука (?s=...), проверяем его.
  if ((isset($_GET['s']) ? $_GET['s'] : '') !== $SECRET) { http_response_code(403); echo json_encode(array('ok'=>false)); exit; }
}
if ($TOKEN === '') { http_response_code(500); echo json_encode(array('ok'=>false,'error'=>'no_token')); exit; }

$raw = file_get_contents('php://input', false, null, 0, 100000);
$update = json_decode($raw, true);
max_log('апдейт', mb_substr((string)$raw, 0, 1200));
if (!is_array($update)) { echo json_encode(array('ok'=>true)); exit; }

// --- HTTP-хелперы -------------------------------------------------------------
function max_req($method, $path, $query = array(), $body = null, $multipart = false, $absUrl = null) {
  global $BASE, $TOKEN;
  // Токен передаётся заголовком: параметр access_token в адресе MAX больше
  // не принимает — отвечает 401 «use Authorization header».
  $url = ($absUrl !== null ? $absUrl : ($BASE . $path));
  if (!empty($query)) $url .= (strpos($url, '?') === false ? '?' : '&') . http_build_query($query);
  $headers = array('Authorization: ' . $TOKEN);
  $ch = curl_init($url);
  curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
  curl_setopt($ch, CURLOPT_TIMEOUT, 25);
  curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
  if ($body !== null) {
    if ($multipart) {
      curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    } else {
      $headers[] = 'Content-Type: application/json';
      curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    }
  }
  curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
  $res = curl_exec($ch);
  $code = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  $err = curl_error($ch);
  curl_close($ch);
  global $DEBUG;
  if ($DEBUG || $code >= 400 || $err !== '') {
    max_log($method . ' ' . ($absUrl !== null ? $absUrl : $path) . ' → ' . $code . ($err ? ' ошибка: ' . $err : ''),
            is_string($res) ? mb_substr($res, 0, 600) : null);
  }
  return json_decode($res, true);
}

// Клавиатура-вложение MAX (inline_keyboard)
function max_keyboard() {
  global $CH_URL, $T;
  return array('type' => 'inline_keyboard', 'payload' => array('buttons' => array(
    array(array('type' => 'link',     'text' => $T['btn_sub'],   'url' => $CH_URL)),
    array(array('type' => 'callback', 'text' => $T['btn_check'], 'payload' => 'check')),
  )));
}

// Отправка текста (+ опц. вложения) пользователю
function max_send($user_id, $text, $attachments = array()) {
  $body = array('text' => $text);
  if (!empty($attachments)) $body['attachments'] = $attachments;
  return max_req('POST', '/messages', array('user_id' => $user_id), $body); // [ПРОВЕРИТЬ] user_id vs chat_id
}

/**
 * Канал бота. Если id не задан в конфиге, спрашиваем у API: у бота почти
 * всегда один канал, и заставлять человека переписывать число руками незачем.
 * Находку кладём рядом с конфигом, чтобы не ходить за ней каждый раз.
 */
function max_channel_file() {
  return dirname($_SERVER['DOCUMENT_ROOT']) . '/max-channel.txt';
}

/**
 * Канал бота. Спросить у API нельзя: метод со списком чатов MAX отключил
 * в июне 2026 года. Поэтому номер канала мы ловим из событий — когда бота
 * добавляют в канал или когда там что-то происходит, MAX присылает chat_id.
 * Один раз поймали, запомнили и дальше пользуемся.
 */
function max_channel_id() {
  global $CHAT_ID;
  if ($CHAT_ID !== '') return $CHAT_ID;
  $f = max_channel_file();
  if (file_exists($f)) {
    $id = trim((string)file_get_contents($f));
    if ($id !== '') return $id;
  }
  return '';
}

/** Запоминаем номер канала, если он попался в событии. */
function max_remember_channel($update) {
  $chat = null;
  foreach (array('chat', 'message') as $k) {
    if (isset($update[$k]['chat_id'])) { $chat = $update[$k]['chat_id']; break; }
    if (isset($update[$k]['recipient']['chat_id'])) { $chat = $update[$k]['recipient']['chat_id']; break; }
  }
  if ($chat === null && isset($update['chat_id'])) $chat = $update['chat_id'];
  if ($chat === null) return;
  $type = isset($update['chat']['type']) ? $update['chat']['type']
        : (isset($update['message']['recipient']['chat_type']) ? $update['message']['recipient']['chat_type'] : '');
  // Личная переписка с ботом — не канал, её запоминать не нужно.
  if ($type === 'dialog') return;
  $f = max_channel_file();
  $known = file_exists($f) ? trim((string)file_get_contents($f)) : '';
  if ($known === (string)$chat) return;
  @file_put_contents($f, (string)$chat, LOCK_EX);
  max_log('запомнили канал из события', array('chat_id' => $chat, 'type' => $type));
}

// Проверка подписки: бот должен быть админом канала
function max_is_subscribed($user_id) {
  $CHAT_ID = max_channel_id();
  if ($CHAT_ID === '') return false;
  $r = max_req('GET', '/chats/' . rawurlencode($CHAT_ID) . '/members', array('user_ids' => $user_id)); // [ПРОВЕРИТЬ]
  if (!is_array($r)) return false;
  if (!empty($r['members']) && is_array($r['members'])) return count($r['members']) > 0;
  return false;
}

// Загрузка PDF в MAX и получение attachment-токена (3 шага)
function max_upload_pdf() {
  global $PDF;
  if (!is_file($PDF)) return null;
  // 1) получить URL для загрузки
  $u = max_req('POST', '/uploads', array('type' => 'file')); // [ПРОВЕРИТЬ]
  if (empty($u['url'])) return null;
  // 2) залить файл на выданный URL
  $up = max_req('POST', '', array(), array('data' => new CURLFile($PDF, 'application/pdf', 'plan-polucheniya-RNS.pdf')), true, $u['url']);
  // 3) достать токен (в разных версиях API поле называется token/fileId) [ПРОВЕРИТЬ]
  $token = null;
  if (is_array($up)) {
    if (!empty($up['token'])) $token = $up['token'];
    elseif (!empty($up['fileId'])) $token = $up['fileId'];
    elseif (!empty($up['file_id'])) $token = $up['file_id'];
  }
  if (!$token) return null;
  return array('type' => 'file', 'payload' => array('token' => $token));
}

function max_deliver($user_id) {
  global $DELIVERY, $PDF_URL, $T;
  if ($DELIVERY === 'link' && $PDF_URL !== '') {
    max_send($user_id, sprintf($T['sent_link'], $PDF_URL));
    return;
  }
  $att = max_upload_pdf();
  if ($att) {
    max_send($user_id, $T['sent'], array($att));
  } elseif ($PDF_URL !== '') {                 // мягкий фолбэк на ссылку
    max_send($user_id, sprintf($T['sent_link'], $PDF_URL));
  } else {
    max_send($user_id, $T['err_file']);
  }
}

// --- Роутинг апдейтов ---------------------------------------------------------
$type = isset($update['update_type']) ? $update['update_type'] : '';
max_remember_channel($update);

if ($type === 'message_created') {
  $uid = null;
  if (isset($update['message']['sender']['user_id'])) $uid = $update['message']['sender']['user_id'];
  if ($uid !== null) {
    // В режиме отладки бот сразу называет служебные номера: иначе их
    // приходится выискивать в журнале, а это лишний круг.
    if ($DEBUG) {
      max_send($uid, 'Отладка: ваш user_id ' . $uid
        . ', канал бота ' . (max_channel_id() ?: 'не найден')
        . ', подписка ' . (max_is_subscribed($uid) ? 'видна' : 'не видна') . '.');
    }
    max_send($uid, $T['welcome'], array(max_keyboard()));
  }
}
elseif ($type === 'message_callback') {
  $cb  = isset($update['callback']) ? $update['callback'] : array();
  $uid = isset($cb['user']['user_id']) ? $cb['user']['user_id'] : null;
  $payload = isset($cb['payload']) ? $cb['payload'] : '';
  if ($uid !== null && $payload === 'check') {
    if (max_is_subscribed($uid)) {
      max_deliver($uid);
    } else {
      max_send($uid, $T['not_sub'], array(max_keyboard()));
    }
  }
}

echo json_encode(array('ok' => true));
