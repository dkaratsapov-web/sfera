<?php
// Приём заявок с сайта → антиспам-скоринг → журнал вне корня + e-mail + MAX + Telegram.
// Секреты (токены, почта) живут в <домашняя папка>/lead.config.php ВНЕ корня сайта.

header('Content-Type: application/json; charset=utf-8');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(array('ok' => false)); exit; }

require_once __DIR__ . '/lead-send.php';
require_once __DIR__ . '/lead-guard.php';
$cfg = sfera_lead_config();

// Ограничение размера тела запроса (защита от мусорных/флуд-запросов).
$raw = file_get_contents('php://input', false, null, 0, 20000);
$data = json_decode($raw, true);
if (!is_array($data)) { $data = $_POST; }

if (empty($data['phone']) && empty($data['name']) && empty($data['website'])) {
  http_response_code(400); echo json_encode(array('ok' => false, 'error' => 'empty')); exit;
}

// Серверная проверка телефона РФ (если поле передано и не сработал honeypot)
if (empty($data['website']) && !empty($data['phone']) && !sfera_validate_ru_phone($data['phone'])) {
  http_response_code(400);
  echo json_encode(array('ok' => false, 'error' => 'invalid_phone'));
  exit;
}

$ip = sfera_client_ip();

// Антиспам-скоринг (карантин при score >= 70, без 4xx и без отправки в Telegram/почту)
$eval = sfera_score_lead($data, array('ip' => $ip));
if ($eval['is_spam']) {
  sfera_record_lead($data, $eval, array('ip' => $ip));
  echo json_encode(array('ok' => true, 'tracked' => false));
  exit;
}

// Лёгкий антифлуд для неспам-заявок: не чаще 1 заявки в 15 сек с одного IP.
$throttle = isset($cfg['lead_throttle']) ? (int)$cfg['lead_throttle'] : 15;
$flag = sys_get_temp_dir() . '/lead_' . md5($ip);
if ($throttle > 0 && file_exists($flag) && (time() - filemtime($flag)) < $throttle) {
  http_response_code(429); echo json_encode(array('ok' => false, 'error' => 'too_many')); exit;
}
@touch($flag);

sfera_record_lead($data, $eval, array('ip' => $ip));
sfera_lead_send($cfg, $data);

echo json_encode(array('ok' => true, 'tracked' => true));
