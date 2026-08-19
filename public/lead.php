<?php
// Приём заявок с сайта → e-mail + MAX + Telegram. Работает на хостинге с PHP (Beget).
// Сборка и рассылка уведомления — в lead-send.php рядом (её же использует chat.php).
// Секреты (токен MAX, почта) НЕ здесь, а в отдельном файле ВНЕ корня сайта:
//   <домашняя папка>/lead.config.php  — создаётся вручную в файловом менеджере.

header('Content-Type: application/json; charset=utf-8');
// Форма отправляется с того же домена — CORS-заголовки не нужны. Принимаем только POST.
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(array('ok'=>false)); exit; }

require_once __DIR__ . '/lead-send.php';
$cfg = sfera_lead_config();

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
// Порог настраивается в lead.config.php ('lead_throttle'), 0 — выключить.
$throttle = isset($cfg['lead_throttle']) ? (int)$cfg['lead_throttle'] : 15;
$ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '0';
$flag = sys_get_temp_dir() . '/lead_' . md5($ip);
if ($throttle > 0 && file_exists($flag) && (time() - filemtime($flag)) < $throttle) {
  http_response_code(429); echo json_encode(array('ok' => false, 'error' => 'too_many')); exit;
}
@touch($flag);

sfera_lead_send($cfg, $data);

echo json_encode(array('ok' => true));
