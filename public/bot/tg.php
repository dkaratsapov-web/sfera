<?php
/**
 * Telegram-бот «подписной гейт»: проверяет подписку на канал и выдаёт PDF
 * «Пошаговый план получения РНС».
 *
 * Работает как ВЕБХУК на PHP-хостинге (Beget) — постоянно запущенный процесс не нужен,
 * Telegram сам присылает апдейты POST-запросом на этот файл.
 *
 * Секреты (токен бота, id канала, путь к PDF) — НЕ здесь, а в файле ВНЕ корня сайта:
 *   <домашняя папка>/bot.config.php   (см. bot.config.sample.php)
 *
 * Установка (кратко, полная инструкция — в BOT-SETUP.md):
 *   1. Создать бота у @BotFather, получить токен.
 *   2. Добавить бота АДМИНОМ в канал (право «просмотр участников»).
 *   3. Положить bot.config.php вне корня сайта и PDF — тоже вне корня.
 *   4. Задать вебхук:
 *      https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://ВАШ_ДОМЕН/bot/tg.php&secret_token=<SECRET>
 */

header('Content-Type: application/json; charset=utf-8');

// --- Загрузка конфига вне webroot -------------------------------------------
$cfgPath = dirname($_SERVER['DOCUMENT_ROOT']) . '/bot.config.php';
$cfg = file_exists($cfgPath) ? (include $cfgPath) : array();
require_once __DIR__ . '/magnets.php';

$TOKEN   = isset($cfg['tg_token'])       ? $cfg['tg_token']       : '';
$CHANNEL = isset($cfg['tg_channel'])     ? $cfg['tg_channel']     : '@ProektSfera';   // @username или -100...
$CH_URL  = isset($cfg['tg_channel_url']) ? $cfg['tg_channel_url'] : 'https://t.me/ProektSfera';
$PDF     = isset($cfg['pdf_path'])       ? $cfg['pdf_path']       : (dirname($_SERVER['DOCUMENT_ROOT']) . '/lead-magnets/plan-rns.pdf');
$SECRET  = isset($cfg['tg_webhook_secret']) ? $cfg['tg_webhook_secret'] : '';

// Тексты (можно переопределить в конфиге -> 'tg_texts')
$T = array(
  'welcome'   => "Здравствуйте! 👋\n\nВаш файл <b>«%s»</b> готов к отправке.\n\nЧтобы получить:\n1️⃣ Подпишитесь на наш канал\n2️⃣ Нажмите «Проверить подписку»",
  'pick'      => "Здравствуйте! 👋\n\nВыберите, что прислать — файл уйдёт сразу после подписки на канал.",
  'sent_calc' => "Готово! 🎁 «%s» — по кнопке ниже.\n\nЦифры подставляете свои: площадь, тип объекта, регион. В конце расчёт можно сохранить или прислать нам на проверку.",
  'btn_sub'   => "📢 Подписаться на канал",
  'btn_check' => "✅ Проверить подписку и забрать файл",
  'not_sub'   => "Пока не вижу вашу подписку 🙈 Подпишитесь на канал и нажмите кнопку ещё раз.",
  'sent'      => "Готово! 🎁 «%s» — во вложении.\n\nОстались вопросы по вашему объекту? Бесплатно проверим участок: +7 (958) 295-01-62 · проектирование-под-ключ.рф",
  'err_file'  => "Файл временно недоступен, мы уже чиним. Напишите нам: +7 (958) 295-01-62.",
);
if (!empty($cfg['tg_texts']) && is_array($cfg['tg_texts'])) $T = array_merge($T, $cfg['tg_texts']);

// --- Только POST + проверка секрета вебхука ----------------------------------
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(array('ok'=>false)); exit; }
/* Пустой секрет означал «проверять не будем» — то есть вебхук принимал
   события от кого угодно. Теперь наоборот: нет секрета — нет приёма.
   Если бот замолчал после обновления, задайте секрет в разделе «Ключи»
   и переустановите вебхук тем же адресом. */
$got = isset($_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN']) ? $_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN'] : '';
if ($SECRET === '' || !hash_equals((string)$SECRET, $got)) {
  http_response_code(403);
  echo json_encode(array('ok' => false, 'error' => 'вебхук закрыт: не задан tg_webhook_secret'),
                   JSON_UNESCAPED_UNICODE);
  exit;
}
if ($TOKEN === '') { http_response_code(500); echo json_encode(array('ok'=>false,'error'=>'no_token')); exit; }

$update = json_decode(file_get_contents('php://input', false, null, 0, 100000), true);
if (!is_array($update)) { echo json_encode(array('ok'=>true)); exit; }

$API = 'https://api.telegram.org/bot' . $TOKEN . '/';

// --- Хелперы -----------------------------------------------------------------
function tg_call($method, $params, $multipart = false) {
  global $API;
  $ch = curl_init($API . $method);
  curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
  curl_setopt($ch, CURLOPT_TIMEOUT, 25);
  curl_setopt($ch, CURLOPT_POST, true);
  if ($multipart) {
    curl_setopt($ch, CURLOPT_POSTFIELDS, $params); // массив с CURLFile
  } else {
    curl_setopt($ch, CURLOPT_HTTPHEADER, array('Content-Type: application/json'));
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($params));
  }
  $res = curl_exec($ch); curl_close($ch);
  return json_decode($res, true);
}

function kb_subscribe() {
  global $CH_URL, $T;
  return array('inline_keyboard' => array(
    array(array('text' => $T['btn_sub'],   'url' => $CH_URL)),
    array(array('text' => $T['btn_check'], 'callback_data' => 'check')),
  ));
}

/**
 * Что прислать этому человеку: код из ссылки, прошлый выбор, магнит
 * по умолчанию. Угадывать нельзя — пришлём не то, и это хуже вопроса.
 */
function tg_magnet_for($uid) {
  global $cfg;
  $u = sfera_user_get('tg', $uid);
  $key = isset($u['magnet']) ? $u['magnet'] : '';
  $all = sfera_magnets($cfg);
  // Пришёл по ссылке за конкретным файлом, а файла нет — не подменяем
  // молчком: пост обещал одно, прислать другое значит обмануть.
  if ($key !== '') {
    return (isset($all[$key]) && !empty($all[$key]['ready'])) ? $key : '';
  }
  $def = sfera_magnet_default($cfg);
  if (isset($all[$def]) && !empty($all[$def]['ready'])) return $def;
  return '';
}

/** Кнопки выбора: только магниты, чей файл действительно лежит на сервере. */
function kb_pick() {
  global $cfg;
  $rows = array();
  foreach (sfera_magnets($cfg) as $k => $m) {
    if (empty($m['ready'])) continue;
    $rows[] = array(array('text' => mb_substr($m['title'], 0, 60), 'callback_data' => 'pick_' . $k));
  }
  return $rows ? array('inline_keyboard' => $rows) : null;
}

function send_welcome($chat_id, $uid) {
  global $T, $cfg;
  $key = tg_magnet_for($uid);
  if ($key === '') {
    $kb = kb_pick();
    if (!$kb) { tg_call('sendMessage', array('chat_id' => $chat_id, 'text' => $T['err_file'])); return; }
    tg_call('sendMessage', array('chat_id' => $chat_id, 'text' => $T['pick'],
      'parse_mode' => 'HTML', 'reply_markup' => $kb));
    return;
  }
  $all = sfera_magnets($cfg);
  tg_call('sendMessage', array(
    'chat_id' => $chat_id, 'text' => sprintf($T['welcome'], $all[$key]['title']),
    'parse_mode' => 'HTML', 'disable_web_page_preview' => true,
    'reply_markup' => kb_subscribe(),
  ));
}

/** Запоминаем, за чем пришёл человек и из какого канала посева. */
function tg_remember_start($uid, $code) {
  global $cfg;
  $c = sfera_code_parse($code);
  $all = sfera_magnets($cfg);
  $fields = array();
  if ($c['magnet'] !== '' && isset($all[$c['magnet']])) $fields['magnet'] = $c['magnet'];
  if ($c['source'] !== '') $fields['source'] = $c['source'];
  if ($fields) sfera_user_set('tg', $uid, $fields);
  sfera_seed_hit('tg', $c['source'], isset($fields['magnet']) ? $fields['magnet'] : '', 'start', $uid);
}

function is_subscribed($user_id) {
  global $CHANNEL;
  $r = tg_call('getChatMember', array('chat_id' => $CHANNEL, 'user_id' => $user_id));
  if (empty($r['ok'])) return false;
  $status = isset($r['result']['status']) ? $r['result']['status'] : '';
  return in_array($status, array('creator', 'administrator', 'member'), true);
}

function send_pdf($chat_id, $uid) {
  global $T, $cfg;
  $key = tg_magnet_for($uid);
  $all = sfera_magnets($cfg);
  if ($key === '' || !isset($all[$key]) || empty($all[$key]['ready'])) {
    tg_call('sendMessage', array('chat_id' => $chat_id, 'text' => $T['err_file']));
    return;
  }
  $m = $all[$key];
  $u = sfera_user_get('tg', $uid);
  $src = isset($u['source']) ? $u['source'] : '';

  // Расчёт отдаём ссылкой на калькулятор: считать в нём удобнее, чем
  // вписывать цифры в PDF, а метки в адресе донесут канал посева до заявки.
  if ($m['kind'] === 'link') {
    $link = sfera_magnet_url($cfg, $m, 'tg', $src);
    if ($link !== '') {
      tg_call('sendMessage', array(
        'chat_id' => $chat_id, 'text' => sprintf($T['sent_calc'], $m['title']),
        'parse_mode' => 'HTML', 'disable_web_page_preview' => true,
        'reply_markup' => array('inline_keyboard' => array(
          array(array('text' => $m['btn'], 'url' => $link)),
        )),
      ));
      sfera_seed_hit('tg', $src, $key, 'sent');
      return;
    }
  }
  tg_call('sendDocument', array(
    'chat_id'  => $chat_id,
    'document' => new CURLFile($m['path'], 'application/pdf', $m['as']),
    'caption'  => sprintf($T['sent'], $m['title']),
    'parse_mode' => 'HTML',
  ), true);
  sfera_seed_hit('tg', $src, $key, 'sent');
}

// --- Роутинг апдейтов ---------------------------------------------------------
if (isset($update['message'])) {
  $chat_id = $update['message']['chat']['id'];
  $uid = isset($update['message']['from']['id']) ? $update['message']['from']['id'] : $chat_id;
  // «/start budget_dirclub» из поста посева: код говорит, за каким файлом
  // пришли и из какого канала.
  $txt = isset($update['message']['text']) ? trim($update['message']['text']) : '';
  if (preg_match('/^\/start\s+(\S+)/u', $txt, $m)) tg_remember_start($uid, $m[1]);
  send_welcome($chat_id, $uid);
}
elseif (isset($update['callback_query'])) {
  $cq      = $update['callback_query'];
  $chat_id = $cq['message']['chat']['id'];
  $user_id = $cq['from']['id'];
  $cq_id   = $cq['id'];

  $data = isset($cq['data']) ? $cq['data'] : '';
  if (strpos($data, 'pick_') === 0) {
    $key = substr($data, 5);
    $all = sfera_magnets($cfg);
    if (isset($all[$key])) sfera_user_set('tg', $user_id, array('magnet' => $key));
    tg_call('answerCallbackQuery', array('callback_query_id' => $cq_id));
    send_welcome($chat_id, $user_id);
  }
  elseif ($data === 'check') {
    if (is_subscribed($user_id)) {
      tg_call('answerCallbackQuery', array('callback_query_id' => $cq_id, 'text' => 'Подписка есть ✅ Отправляю файл…'));
      send_pdf($chat_id, $user_id);
    } else {
      tg_call('answerCallbackQuery', array('callback_query_id' => $cq_id, 'text' => $T['not_sub'], 'show_alert' => true));
    }
  } else {
    tg_call('answerCallbackQuery', array('callback_query_id' => $cq_id));
  }
}

echo json_encode(array('ok' => true));
