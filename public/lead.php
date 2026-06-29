<?php
// Приём заявок с сайта → e-mail + MAX. Работает на хостинге с PHP (Beget).
// Секреты (токен MAX, почта) НЕ здесь, а в отдельном файле ВНЕ корня сайта:
//   <домашняя папка>/lead.config.php  — создаётся вручную в файловом менеджере.

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Content-Type: application/json; charset=utf-8');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

$cfgPath = dirname($_SERVER['DOCUMENT_ROOT']) . '/lead.config.php';
$cfg = file_exists($cfgPath) ? (include $cfgPath) : array();

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if (!is_array($data)) { $data = $_POST; }
if (empty($data['phone']) && empty($data['name'])) {
  http_response_code(400); echo json_encode(array('ok' => false, 'error' => 'empty')); exit;
}

$labels = array('form'=>'Форма','name'=>'Имя','phone'=>'Телефон','object'=>'Объект',
                'area'=>'Площадь','egrn'=>'Выписка ЕГРН','time'=>'Время для связи','page'=>'Страница');
$lines = array('Новая заявка с сайта');
foreach ($labels as $k => $l) { if (!empty($data[$k])) $lines[] = $l . ': ' . $data[$k]; }
if (!empty($data['answers'])) $lines[] = 'Ответы квиза: ' . json_encode($data['answers'], JSON_UNESCAPED_UNICODE);
$text = implode("\n", $lines);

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

echo json_encode(array('ok' => true));
