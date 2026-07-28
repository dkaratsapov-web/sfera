<?php
// Приём заявок с сайта → e-mail + MAX + Telegram. Работает на хостинге с PHP (Beget).
// Секреты (токен MAX, почта) НЕ здесь, а в отдельном файле ВНЕ корня сайта:
//   <домашняя папка>/lead.config.php  — создаётся вручную в файловом менеджере.

header('Content-Type: application/json; charset=utf-8');
// Форма отправляется с того же домена — CORS-заголовки не нужны. Принимаем только POST.
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(array('ok'=>false)); exit; }

$cfgPath = dirname($_SERVER['DOCUMENT_ROOT']) . '/lead.config.php';
$cfg = file_exists($cfgPath) ? (include $cfgPath) : array();

// Значения по умолчанию для почты (не секретны). Заявки на почту работают сразу.
if (empty($cfg['mail_to']))   $cfg['mail_to']   = 'sfera-vitamin@yandex.ru';
if (empty($cfg['mail_from'])) $cfg['mail_from'] = 'zayavka@xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai';
if (empty($cfg['tg_chat_id'])) $cfg['tg_chat_id'] = '-5596867756';
// ТОКЕН Telegram-бота в коде НЕ хранится (безопасность). Берётся ТОЛЬКО из
// lead.config.php ВНЕ корня сайта: <домашняя папка>/lead.config.php → 'tg_token' => '...'.
// Если токена нет — заявки в Telegram просто не отправляются, почта продолжает работать.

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

date_default_timezone_set('Europe/Moscow');

// Обрезка длины полей и удаление переводов строк (защита от инъекций).
$clean = function ($v) {
  $v = is_scalar($v) ? (string)$v : json_encode($v, JSON_UNESCAPED_UNICODE);
  $v = str_replace(array("\r", "\n"), ' ', $v);
  return mb_substr(trim($v), 0, 500);
};
$esc = function ($s) { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); };

// Человекочитаемые названия форм
$formNames = array(
  'hero'     => 'Быстрая заявка (главный экран)',
  'lead'     => 'Заявка — кнопка «Оставить заявку»',
  'services' => 'Заявка из блока «Услуги»',
  'types'    => 'Заявка из блока «Типы объектов»',
  'audit'    => 'Бесплатный анализ участка',
  'final'    => 'Заявка на расчёт проекта',
  'quiz'     => 'Заявка после квиза',
  'case'     => 'Запрос по проекту (портфолио)',
  'lead-catcher' => '🎯 Ловец лидов (авто-консультация, 90 сек)',
  'klin-hero'  => 'Клин · Бесплатная консультация (первый экран)',
  'klin-types' => 'Клин · Заявка из блока «Типы объектов»',
  'klin-final' => 'Клин · Заявка на расчёт',
);
$formKey  = isset($data['form']) ? (string)$data['form'] : '';
$formName = isset($formNames[$formKey]) ? $formNames[$formKey] : ($formKey ? $formKey : 'Заявка');

// Основные поля (иконка, подпись, значение)
$fields = array();
$fmap = array(
  'name'   => array('👤', 'Имя'),
  'phone'  => array('📞', 'Телефон'),
  'object' => array('🏗', 'Объект'),
  'area'   => array('📐', 'Площадь'),
  'egrn'   => array('📄', 'Выписка ЕГРН'),
  'time'   => array('⏰', 'Удобное время'),
);
foreach ($fmap as $k => $m) { if (!empty($data[$k])) $fields[] = array($m[0], $m[1], $clean($data[$k])); }
if (!empty($data['answers'])) $fields[] = array('📝', 'Ответы квиза', mb_substr(json_encode($data['answers'], JSON_UNESCAPED_UNICODE), 0, 1000));

// Доп. данные (форма, страница, источник, UTM, дата)
$page = !empty($data['page']) ? $clean($data['page']) : '/';
$meta = array();
$meta[] = array('📋', 'Форма', $formName);
$meta[] = array('🔗', 'Страница', 'https://проектирование-под-ключ.рф' . $page);
if (!empty($data['referrer'])) $meta[] = array('↩️', 'Источник перехода', $clean($data['referrer']));
foreach (array('utm_source','utm_medium','utm_campaign','utm_content','utm_term') as $u) {
  if (!empty($data[$u])) $meta[] = array('🎯', $u, $clean($data[$u]));
}
$meta[] = array('🕐', 'Дата', date('d.m.Y H:i'));

//Плоский текст (e-mail + лог)
$plain = array('Новая заявка с сайта', '');
foreach ($fields as $f) $plain[] = $f[1] . ': ' . $f[2];
$plain[] = '';
foreach ($meta as $m) $plain[] = $m[1] . ': ' . $m[2];
$text = implode("\n", $plain);

// HTML-версия для Telegram
$html = "🔔 <b>Новая заявка с сайта</b>\n";
foreach ($fields as $f) $html .= "\n" . $f[0] . ' <b>' . $esc($f[1]) . ':</b> ' . $esc($f[2]);
$html .= "\n";
foreach ($meta as $m) $html .= "\n" . $m[0] . ' <b>' . $esc($m[1]) . ':</b> ' . $esc($m[2]);

// Safety-net: пишем заявку в лог ВНЕ корня сайта (на случай сбоя почты/мессенджеров).
@file_put_contents(dirname($_SERVER['DOCUMENT_ROOT']) . '/leads.log',
  '[' . date('Y-m-d H:i:s') . '] ' . str_replace("\n", ' | ', $text) . "\n", FILE_APPEND | LOCK_EX);

// 1) E-mail
if (!empty($cfg['mail_to'])) {
  $subject = '=?UTF-8?B?' . base64_encode('Новая заявка с сайта — ' . $formName) . '?=';
  $from = !empty($cfg['mail_from']) ? $cfg['mail_from'] : ('zayavka@' . (isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : 'localhost'));
  $headers  = "MIME-Version: 1.0\r\n";
  $headers .= "Content-Type: text/plain; charset=UTF-8\r\n";
  $headers .= 'From: =?UTF-8?B?' . base64_encode('Сайт «Сфера»') . '?= <' . $from . ">\r\n";
  $headers .= 'Reply-To: ' . $from . "\r\n";
  // -f (envelope sender) резко повышает доставляемость на Яндекс/Mail с хостинга Beget.
  @mail($cfg['mail_to'], $subject, $text, $headers, '-f' . $from);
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
    'text' => $html,
    'parse_mode' => 'HTML',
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
