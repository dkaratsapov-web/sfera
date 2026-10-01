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

$TOKEN   = isset($cfg['tg_token'])       ? $cfg['tg_token']       : '';
$CHANNEL = isset($cfg['tg_channel'])     ? $cfg['tg_channel']     : '@ProektSfera';   // @username или -100...
$CH_URL  = isset($cfg['tg_channel_url']) ? $cfg['tg_channel_url'] : 'https://t.me/ProektSfera';
$PDF     = isset($cfg['pdf_path'])       ? $cfg['pdf_path']       : (dirname($_SERVER['DOCUMENT_ROOT']) . '/lead-magnets/plan-rns.pdf');
$SECRET  = isset($cfg['tg_webhook_secret']) ? $cfg['tg_webhook_secret'] : '';

// Тексты (можно переопределить в конфиге -> 'tg_texts')
$T = array(
  'welcome'   => "Здравствуйте! 👋\n\nЗаберите бесплатный <b>«Пошаговый план получения разрешения на строительство»</b> — 10 шагов от участка до РНС + чек-лист готовности к подаче.\n\nЧтобы получить файл:\n1️⃣ Подпишитесь на наш канал\n2️⃣ Нажмите «Проверить подписку»",
  'btn_sub'   => "📢 Подписаться на канал",
  'btn_check' => "✅ Проверить подписку и забрать файл",
  'not_sub'   => "Пока не вижу вашу подписку 🙈 Подпишитесь на канал и нажмите кнопку ещё раз.",
  'sent'      => "Готово! 🎁 Ваш «Пошаговый план получения РНС» — во вложении.\n\nОстались вопросы по вашему объекту? Бесплатно проверим участок: +7 (958) 295-01-62 · проектирование-под-ключ.рф",
  'err_file'  => "Файл временно недоступен, мы уже чиним. Напишите нам: +7 (958) 295-01-62.",
);
if (!empty($cfg['tg_texts']) && is_array($cfg['tg_texts'])) $T = array_merge($T, $cfg['tg_texts']);

// --- Только POST + проверка секрета вебхука ----------------------------------
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(array('ok'=>false)); exit; }
if ($SECRET !== '') {
  $got = isset($_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN']) ? $_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN'] : '';
  if (!hash_equals($SECRET, $got)) { http_response_code(403); echo json_encode(array('ok'=>false)); exit; }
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

function send_welcome($chat_id) {
  global $T;
  tg_call('sendMessage', array(
    'chat_id' => $chat_id, 'text' => $T['welcome'],
    'parse_mode' => 'HTML', 'disable_web_page_preview' => true,
    'reply_markup' => kb_subscribe(),
  ));
}

function is_subscribed($user_id) {
  global $CHANNEL;
  $r = tg_call('getChatMember', array('chat_id' => $CHANNEL, 'user_id' => $user_id));
  if (empty($r['ok'])) return false;
  $status = isset($r['result']['status']) ? $r['result']['status'] : '';
  return in_array($status, array('creator', 'administrator', 'member'), true);
}

function send_pdf($chat_id) {
  global $PDF, $T;
  if (!is_file($PDF)) { tg_call('sendMessage', array('chat_id'=>$chat_id,'text'=>$T['err_file'])); return; }
  tg_call('sendDocument', array(
    'chat_id'  => $chat_id,
    'document' => new CURLFile($PDF, 'application/pdf', 'plan-polucheniya-RNS.pdf'),
    'caption'  => $T['sent'],
    'parse_mode' => 'HTML',
  ), true);
}

// --- Роутинг апдейтов ---------------------------------------------------------
if (isset($update['message'])) {
  $chat_id = $update['message']['chat']['id'];
  // Любое сообщение/‑/start → показываем приветствие с кнопками.
  send_welcome($chat_id);
}
elseif (isset($update['callback_query'])) {
  $cq      = $update['callback_query'];
  $chat_id = $cq['message']['chat']['id'];
  $user_id = $cq['from']['id'];
  $cq_id   = $cq['id'];

  if ((isset($cq['data']) ? $cq['data'] : '') === 'check') {
    if (is_subscribed($user_id)) {
      tg_call('answerCallbackQuery', array('callback_query_id' => $cq_id, 'text' => 'Подписка есть ✅ Отправляю файл…'));
      send_pdf($chat_id);
    } else {
      tg_call('answerCallbackQuery', array('callback_query_id' => $cq_id, 'text' => $T['not_sub'], 'show_alert' => true));
    }
  } else {
    tg_call('answerCallbackQuery', array('callback_query_id' => $cq_id));
  }
}

echo json_encode(array('ok' => true));
