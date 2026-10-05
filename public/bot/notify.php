<?php
/**
 * Уведомления о новых людях в боте.
 *
 * Зачем. Посев даёт цифры «пришли / забрали», но этого мало: менеджеру
 * нужно видеть живого человека сразу — кто пришёл, из какого канала и за
 * чем. Иначе разговор начинается через сутки, когда интерес уже остыл.
 *
 * Куда шлём: в чат MAX (max_notify_chat_id) и/или в Telegram
 * (tg_notify_chat). Оба поля необязательные: пусто — просто не шлём.
 * Телефонов здесь нет и быть не может — мессенджер их боту не отдаёт.
 * Телефон приходит отдельно, когда человек сам оставляет его в расчёте,
 * и попадает в общий журнал заявок с меткой канала.
 */

/** Отправка в чат MAX. Авторизация заголовком, как и везде в MAX. */
function sfera_notify_max($cfg, $text) {
  $chat = isset($cfg['max_notify_chat_id']) ? trim((string)$cfg['max_notify_chat_id']) : '';
  $token = isset($cfg['max_token']) ? (string)$cfg['max_token'] : '';
  if ($chat === '' || $token === '') return false;
  $base = !empty($cfg['max_api_base']) ? rtrim($cfg['max_api_base'], '/') : 'https://botapi.max.ru';
  $ch = curl_init($base . '/messages?chat_id=' . rawurlencode($chat));
  curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
  curl_setopt($ch, CURLOPT_TIMEOUT, 15);
  curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'POST');
  curl_setopt($ch, CURLOPT_HTTPHEADER, array('Authorization: ' . $token,
                                             'Content-Type: application/json'));
  curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode(array('text' => $text), JSON_UNESCAPED_UNICODE));
  $res = curl_exec($ch);
  $code = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  curl_close($ch);
  if (function_exists('max_log') && $code >= 400) {
    max_log('уведомление в MAX не ушло → ' . $code, mb_substr((string)$res, 0, 300));
  }
  return $code < 400;
}

/**
 * Куда уже ходят заявки с сайта. Менеджер сидит в том же чате, и заводить
 * ради бота второй — лишняя настройка, которую однажды забудут сделать.
 * Поэтому по умолчанию берём адрес оттуда же, из lead.config.php.
 */
function sfera_lead_tg() {
  $f = dirname($_SERVER['DOCUMENT_ROOT']) . '/lead.config.php';
  $c = file_exists($f) ? (include $f) : array();
  if (!is_array($c)) $c = array();
  return array(
    'token' => isset($c['tg_token']) ? (string)$c['tg_token'] : '',
    'chat'  => !empty($c['tg_chat_id']) ? (string)$c['tg_chat_id'] : '-5596867756',
  );
}

/** Отправка в Telegram: менеджер и так сидит там, дублировать удобно. */
function sfera_notify_tg($cfg, $text) {
  $chat = isset($cfg['tg_notify_chat']) ? trim((string)$cfg['tg_notify_chat']) : '';
  $token = isset($cfg['tg_token']) ? (string)$cfg['tg_token'] : '';
  // Не задано в конфиге ботов — идём туда, куда уже падают заявки с сайта.
  if ($chat === '' || $token === '') {
    $lead = sfera_lead_tg();
    if ($chat === '') $chat = $lead['chat'];
    if ($token === '') $token = $lead['token'];
  }
  if ($chat === '' || $token === '') return false;
  $ch = curl_init('https://api.telegram.org/bot' . $token . '/sendMessage');
  curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
  curl_setopt($ch, CURLOPT_TIMEOUT, 15);
  curl_setopt($ch, CURLOPT_POST, true);
  curl_setopt($ch, CURLOPT_HTTPHEADER, array('Content-Type: application/json'));
  curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode(array(
    'chat_id' => $chat, 'text' => $text, 'disable_web_page_preview' => true,
  ), JSON_UNESCAPED_UNICODE));
  $res = curl_exec($ch);
  $code = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  curl_close($ch);
  return $code < 400;
}

/** Шлём туда, куда настроено. Молчание — не ошибка: поля необязательные. */
function sfera_notify($cfg, $text) {
  $a = sfera_notify_max($cfg, $text);
  $b = sfera_notify_tg($cfg, $text);
  return $a || $b;
}

/**
 * Карточка человека. Имя у MAX приходит по-разному — собираем из того,
 * что есть, и не выдумываем недостающее.
 */
function sfera_person($update) {
  $src = null;
  foreach (array('sender', 'user', 'from') as $k) {
    if (isset($update['message'][$k]) && is_array($update['message'][$k])) { $src = $update['message'][$k]; break; }
    if (isset($update[$k]) && is_array($update[$k])) { $src = $update[$k]; break; }
  }
  if ($src === null) return array('id' => '', 'name' => '', 'username' => '');
  $name = '';
  if (!empty($src['name'])) $name = $src['name'];
  else {
    $name = trim((isset($src['first_name']) ? $src['first_name'] : '') . ' '
                 . (isset($src['last_name']) ? $src['last_name'] : ''));
  }
  return array(
    'id' => isset($src['user_id']) ? $src['user_id'] : '',
    'name' => $name,
    'username' => isset($src['username']) ? $src['username'] : '',
  );
}

/**
 * Телефон из события. Мессенджер отдаёт его только тогда, когда человек
 * сам поделился контактом, и кладёт в разных местах: то отдельным полем,
 * то строкой TEL внутри визитки. Ищем по всему событию — поля сверить
 * с живой докой из разработки нечем.
 */
function sfera_phone_from($node, $depth = 0) {
  if ($depth > 6) return '';
  if (is_string($node)) {
    // Строка визитки: ...TEL;...:+79105319508...
    if (preg_match('/TEL[^:]*:\s*(\+?[0-9][0-9 ()\-]{9,})/i', $node, $m)) {
      return sfera_phone_clean($m[1]);
    }
    return '';
  }
  if (!is_array($node)) return '';
  foreach ($node as $k => $v) {
    $kk = strtolower((string)$k);
    if (($kk === 'phone' || $kk === 'phone_number' || $kk === 'tel') && is_scalar($v)) {
      $p = sfera_phone_clean((string)$v);
      if ($p !== '') return $p;
    }
    $deep = sfera_phone_from($v, $depth + 1);
    if ($deep !== '') return $deep;
  }
  return '';
}

/** Телефон как есть, если в нём достаточно цифр. Иначе — пусто. */
function sfera_phone_clean($raw) {
  $d = preg_replace('/\D+/', '', (string)$raw);
  if (strlen($d) < 10 || strlen($d) > 15) return '';
  if (strlen($d) === 11 && ($d[0] === '8' || $d[0] === '7')) {
    return '+7' . substr($d, 1);
  }
  if (strlen($d) === 10) return '+7' . $d;
  return '+' . $d;
}

/**
 * Заявка в общий журнал. Телефон из бота — такая же заявка, как с сайта,
 * и должна попасть туда же: в почту, в Telegram и в журнал, по которому
 * считается отдача каналов. Отдельная труба для бота означала бы, что
 * половина заявок не видна в отчёте.
 */
function sfera_bot_lead($cfg, $fields) {
  $lead = dirname($_SERVER['DOCUMENT_ROOT']) . '/public_html/lead-send.php';
  if (!is_file($lead)) $lead = $_SERVER['DOCUMENT_ROOT'] . '/lead-send.php';
  if (!is_file($lead)) return false;
  require_once $lead;
  if (!function_exists('sfera_lead_send')) return false;
  $lcfg = sfera_lead_config();
  return sfera_lead_send($lcfg, $fields);
}

/**
 * Чаты, которые бот видел. Списка чатов у API больше нет, а номер чата
 * для уведомлений откуда-то взять надо: записываем всё, что проходит
 * мимо, и показываем на экране диагностики — оттуда и копируется.
 */
function sfera_seen_chat($update) {
  $chat = null;
  foreach (array('chat', 'message') as $k) {
    if (isset($update[$k]['chat_id'])) { $chat = $update[$k]['chat_id']; break; }
    if (isset($update[$k]['recipient']['chat_id'])) { $chat = $update[$k]['recipient']['chat_id']; break; }
  }
  if ($chat === null && isset($update['chat_id'])) $chat = $update['chat_id'];
  if ($chat === null) return;
  $type = '';
  foreach (array(
    isset($update['chat']['type']) ? $update['chat']['type'] : null,
    isset($update['message']['recipient']['chat_type']) ? $update['message']['recipient']['chat_type'] : null,
  ) as $t) {
    if (is_string($t) && $t !== '') { $type = $t; break; }
  }
  $title = isset($update['chat']['title']) ? $update['chat']['title'] : '';
  $all = sfera_state_read('max-chats.json');
  $k = (string)$chat;
  $all[$k] = array('chat_id' => $chat, 'type' => $type !== '' ? $type : (isset($all[$k]['type']) ? $all[$k]['type'] : ''),
                   'title' => $title !== '' ? $title : (isset($all[$k]['title']) ? $all[$k]['title'] : ''),
                   'last' => date('c'));
  if (count($all) > 30) $all = array_slice($all, -30, null, true);
  sfera_state_write('max-chats.json', $all);
}
