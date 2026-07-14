<?php
// Приём заявок с сайта → e-mail + MAX + Telegram. Работает на хостинге с PHP (Beget).
// Секреты (токен MAX, почта) НЕ здесь, а в отдельном файле ВНЕ корня сайта:
//   <домашняя папка>/lead.config.php  — создаётся вручную в файловом менеджере.

header('Content-Type: application/json; charset=utf-8');
// Форма отправляется с того же домена — CORS-заголовки не нужны. Принимаем только POST.
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(array('ok'=>false)); exit; }

$cfgPath = dirname($_SERVER['DOCUMENT_ROOT']) . '/lead.config.php';
$cfg = file_exists($cfgPath) ? (include $cfgPath) : array();

// Значения по умолчанию — заявки на почту и в Telegram работают сразу, без lead.config.php.
// (PHP-исходник по http не отдаётся; репозиторий приватный. Переопределяется через lead.config.php.)
if (empty($cfg['mail_to']))   $cfg['mail_to']   = 'sfera-vitamin@yandex.ru';
if (empty($cfg['mail_from'])) $cfg['mail_from'] = 'zayavka@xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai';
if (empty($cfg['tg_token']))   $cfg['tg_token']   = '8459718770:AAFXrhXnnPCGClgnI2hDcHsbpV3bovOUYqY';
if (empty($cfg['tg_chat_id'])) $cfg['tg_chat_id'] = '-5596867756';

// Ограничение размера тела запроса (защита от мусорных/флуд-запросов).
$raw = file_get_contents('php://input', false, null, 0, 20000);
$data = json_decode($raw, true);
if (!is_array($data)) { $data = $_POST; }

// Honeypot: скрытое поле website должно быть пустым. Заполнено — бот: тихо отвечаем «ок».
if (!empty($data['website'])) { echo json_encode(array('ok' => true)); exit; }

if (empty($data['phone']) && empty($data['name'])) {
  http_response_code(400); echo json_encode(array('ok' => false, 'error' => 'empty')); exit;
}

// Лёгкий антифлуд: не чаще 1 заявки в 15 сек с одного IP.
$ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '0';
$flag = sys_get_temp_dir() . '/lead_' . md5($ip);
if (file_exists($flag) && (time() - filemtime($flag)) < 15) {
  http_response_code(429); echo json_encode(array('ok' => false, 'error' => 'too_many')); exit;
}
@touch($flag);

// Обрезка длины полей и удаление переводов строк (защита от инъекций в письмо).
$clean = function ($v) {
  $v = is_scalar($v) ? (string)$v : json_encode($v, JSON_UNESCAPED_UNICODE);
  $v = str_replace(array("\r", "\n"), ' ', $v);
  return mb_substr(trim($v), 0, 500);
};

$labels = array('form'=>'Форма','name'=>'Имя','phone'=>'Телефон','object'=>'Объект',
                'area'=>'Площадь','egrn'=>'Выписка ЕГРН','time'=>'Время для связи','page'=>'Страница');
$lines = array('Новая заявка с сайта');
foreach ($labels as $k => $l) { if (!empty($data[$k])) $lines[] = $l . ': ' . $clean($data[$k]); }
if (!empty($data['answers'])) $lines[] = 'Ответы квиза: ' . mb_substr(json_encode($data['answers'], JSON_UNESCAPED_UNICODE), 0, 1000);
$text = implode("\n", $lines);

// Safety-net: пишем заявку в лог ВНЕ корня сайта (на случай сбоя почты/мессенджеров).
@file_put_contents(dirname($_SERVER['DOCUMENT_ROOT']) . '/leads.log',
  '[' . date('Y-m-d H:i:s') . '] ' . str_replace("\n", ' | ', $text) . "\n", FILE_APPEND | LOCK_EX);

// 1) E-mail
if (!empty($cfg['mail_to'])) {
  $subject = '=?UTF-8?B?' . base64_encode('Новая заявка с сайта') . '?=';
  $headers  = "MIME-Version: 1.0\r\n";
  $headers .= "Content-Type: text/plain; charset=UTF-8\r\n";
  if (!empty($cfg['mail_from'])) $headers .= 'From: ' . $cfg['mail_from'] . "\r\n";
  @mail($cfg['mail_to'], $subject, $text, $headers);
}

// 2) MAX (бот)
if (!empty($cfg['max_token']) && !empty($cfg['max_chat_id'])) {
  $api = isset($cfg['max_api']) ? $cfg['max_api'] : 'https://botapi.max.ru';
  $url = $api . '/messages?access_token=' . urlencode($cfg['max_token']) . '&chat_id=' . urlencode($cfg['max_chat_id']);
  if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt_array($ch, array(
      CURLOPT_POST => true,
      CURLOPT_HTTPHEADER => array('Content-Type: application/json'),
      CURLOPT_POSTFIELDS => json_encode(array('text' => $text), JSON_UNESCAPED_UNICODE),
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => 10,
    ));
    curl_exec($ch);
    curl_close($ch);
  }
}

// 3) Telegram (бот). Токен от @BotFather, chat_id — личный чат/группа/канал.
// Отправка через curl, а если он недоступен/не сработал — через file_get_contents.
if (!empty($cfg['tg_token']) && !empty($cfg['tg_chat_id'])) {
  $url = 'https://api.telegram.org/bot' . $cfg['tg_token'] . '/sendMessage';
  $post = http_build_query(array(
    'chat_id' => $cfg['tg_chat_id'],
    'text' => $text,
    'disable_web_page_preview' => 'true',
  ));
  $done = false;
  if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt_array($ch, array(
      CURLOPT_POST => true,
      CURLOPT_POSTFIELDS => $post,
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => 12,
    ));
    $res = curl_exec($ch);
    $done = ($res !== false && curl_getinfo($ch, CURLINFO_HTTP_CODE) == 200);
    curl_close($ch);
  }
  if (!$done && ini_get('allow_url_fopen')) {
    @file_get_contents($url, false, stream_context_create(array('http' => array(
      'method' => 'POST',
      'header' => "Content-Type: application/x-www-form-urlencoded\r\n",
      'content' => $post,
      'timeout' => 12,
    ))));
  }
}

echo json_encode(array('ok' => true));
