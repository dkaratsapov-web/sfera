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
require_once __DIR__ . '/magnets.php';
require_once __DIR__ . '/notify.php';
require_once __DIR__ . '/ai.php';

$TOKEN    = isset($cfg['max_token'])       ? $cfg['max_token']       : '';
$CHAT_ID  = isset($cfg['max_chat_id'])     ? $cfg['max_chat_id']     : '';           // id канала в MAX (число)
$CH_URL   = isset($cfg['max_channel_url']) ? $cfg['max_channel_url'] : 'https://max.ru/join/j13ka_jgcGihHoYc5Y40kgrVJoskLXqreTKbJA2M5J4';
$PDF      = isset($cfg['pdf_path'])        ? $cfg['pdf_path']        : (dirname($_SERVER['DOCUMENT_ROOT']) . '/lead-magnets/plan-rns.pdf');
$PDF_URL  = isset($cfg['pdf_url'])         ? $cfg['pdf_url']         : '';            // запасной способ — ссылкой
$BASE     = isset($cfg['max_api_base'])    ? rtrim($cfg['max_api_base'], '/') : 'https://botapi.max.ru';
$DELIVERY = isset($cfg['max_delivery'])    ? $cfg['max_delivery']    : 'file';        // 'file' | 'link'
$SECRET   = isset($cfg['max_webhook_secret']) ? $cfg['max_webhook_secret'] : '';

$T = array(
  /* Про «напишите готово» сказано вскользь и последней строкой: это
     запасной путь, а не шаг. Основной — расчёт приходит сам. Делать из
     подпорки пункт инструкции значит показывать человеку нашу поломку. */
  'welcome'   => "Здравствуйте! 👋\n\n«%s» — считает склад, магазин или производство по статьям затрат: коробка, пол под нагрузку, площадка, сети, документы. В конце расчёт сохраняется в PDF.\n\nОн бесплатный, в обмен на подписку: нажмите кнопку ниже, подпишитесь — и расчёт придёт сюда сам.\n\nНа канале разбираем отказы, сроки и состав документации по реальным объектам.\n\nЕсли вдруг не придёт за пару минут — напишите мне «готово», пришлю сразу.",
  'btn_sub'   => "Подписаться на канал",
  'btn_check' => "Я подписался — дайте калькулятор",
  'not_sub'   => "Пока не вижу вашу подписку. Подпишитесь на канал и нажмите кнопку ещё раз — или просто напишите сюда любое сообщение, я проверю сам.",
  'sent'      => "Готово! «%s» — во вложении. Вопросы по объекту: +7 (958) 295-01-62 · проектирование-под-ключ.рф",
  'sent_link' => "Готово! Скачайте «%s»: %s",
  'err_file'  => "Файл временно недоступен. Напишите нам: +7 (958) 295-01-62.",
  // Когда человек пришёл без кода — например, нашёл бота сам, — спрашиваем,
  // что прислать. Угадывать нельзя: пришлём не то, и это хуже вопроса.
  'pick'      => "Здравствуйте! 👋\n\nВыберите, что прислать — файл уйдёт сразу после подписки на канал.",
  // Расчёт отдаётся ссылкой, а не файлом: считать в живом калькуляторе
  // удобнее, чем вписывать цифры в PDF.
  // Мини-приложение к боту не подключено намеренно: кнопка «Открыть» внизу
  // чата видна всем и всегда, минуя проверку подписки. Поэтому расчёт
  // открывается ссылкой из этого сообщения — а оно приходит только тому,
  // чья подписка подтверждена.
  'sent_calc' => "Готово! «%s» — по кнопке ниже.\n\nЦифры подставляете свои: площадь, тип объекта, регион. В конце расчёт можно сохранить или прислать нам на проверку.",
);
if (!empty($cfg['max_texts']) && is_array($cfg['max_texts'])) $T = array_merge($T, $cfg['max_texts']);

$DIAG_KEY = isset($cfg['max_diag_key']) ? (string)$cfg['max_diag_key'] : '';
$LOG      = dirname($_SERVER['DOCUMENT_ROOT']) . '/max-bot.log';
$DEBUG    = !empty($cfg['max_debug']);
// Кому можно показывать служебные строки. Пусто — никому: отладка уходит
// в журнал и на экран диагностики, а человек видит только приветствие.
$ADMIN    = isset($cfg['max_admin_id']) ? (string)$cfg['max_admin_id'] : '';
/* Насколько строго держать подписку.
   strict — только подтверждённая API;
   soft   — плюс по слову человека: сказал «подписался» и API молчит — отдаём;
   off    — отдаём всем.
   По умолчанию soft: проверка подписки в MAX оказалась ненадёжной, а человек,
   которому обещали расчёт в оплаченном посте, не должен уходить ни с чем
   из-за чужого API. Выдача по слову помечается в журнале и в карточке
   менеджеру — видно, сколько их и не злоупотребляют ли. */
$GATE     = isset($cfg['max_gate']) ? (string)$cfg['max_gate'] : 'soft';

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

/**
 * Догоняющая проверка.
 *
 * Расчёт должен приходить сам, как только человек подписался. Событие
 * о вступлении в канал MAX боту не присылает — проверено на живом боте,
 * человек подписывался и оставался ни с чем. Поэтому мы обходим тех, кто
 * ждёт, и спрашиваем у API сами.
 *
 * Запускается по расписанию снаружи, ключом из конфига. Берём только тех,
 * кто пришёл за последние трое суток: дальше интерес остывает, а дёргать
 * API ради них — зря жечь квоту.
 */
if (isset($_GET['catchup'])) {
  header('Content-Type: text/plain; charset=utf-8');
  $key = isset($cfg['max_catchup_key']) ? (string)$cfg['max_catchup_key'] : $DIAG_KEY;
  if ($key === '' || !hash_equals($key, (string)$_GET['catchup'])) {
    http_response_code(403);
    echo 'Нужен ключ: ?catchup=<max_catchup_key или max_diag_key>';
    exit;
  }
  $all = sfera_state_read('bot-users.json');
  $sent = 0; $checked = 0; $waiting = 0;
  $edge = date('c', time() - 3 * 86400);
  foreach ($all as $k => $u) {
    if (strpos($k, 'max:') !== 0) continue;
    $uid = substr($k, 4);
    $want = isset($u['magnet']) ? $u['magnet'] : '';
    if ($want === '') continue;
    if (isset($u['sent']) && $u['sent'] === $want) continue;
    if (isset($u['at']) && $u['at'] < $edge) continue;
    $waiting++;
    $checked++;
    if (!max_is_subscribed($uid)) continue;
    max_deliver($uid, $want);
    $sent++;
  }
  /* Число участников в ответе — не украшение. Когда «отдали 0», только по
     нему видно, в чём дело: список пуст — не читается канал; список полный,
     а выдачи нет — люди правда не подписаны. Без этой цифры разбор идёт
     вслепую, а журнал бота виден не всегда. */
  $members = max_members();
  /* Что это за чат — в тот же ответ. Когда выдача стоит, это первое, что
     надо знать: проверка может быть верной, но смотреть не в тот чат.
     Через журнал бота это видно не всегда, а ответ прогона читается
     откуда угодно. */
  $chatId = max_channel_id();
  $info = $chatId !== '' ? max_req('GET', '/chats/' . rawurlencode($chatId)) : null;
  $title = is_array($info) && isset($info['title']) ? $info['title'] : '';
  $ctype = is_array($info) && isset($info['type']) ? $info['type'] : '';
  $pcount = is_array($info) && isset($info['participants_count']) ? (int)$info['participants_count'] : null;
  max_log('догоняющая проверка', array('ждали' => $waiting, 'спросили' => $checked,
                                       'отдали' => $sent, 'в канале' => count($members),
                                       'чат' => $title, 'участников' => $pcount));
  /* Порядок важен: пометку прогона площадка обрезает, и первым должно
     идти то, ради чего её читают, — сколько подписчиков у канала против
     того, сколько видит бот. */
  /* Админов считаем отдельно: владельца канала в составе участников нет,
     и без этой цифры непонятно, работает ли запасной путь для него. */
  $adm = $chatId !== '' ? max_req('GET', '/chats/' . rawurlencode($chatId) . '/admins') : null;
  $admN = is_array($adm) && isset($adm['admins']) ? count($adm['admins']) : null;
  echo 'подписчиков по MAX: ' . ($pcount === null ? 'не сказали' : $pcount)
     . '; админов: ' . ($admN === null ? 'метод молчит' : $admN)
     . '; бот видит: ' . count($members)
     . '; ждали ' . $waiting . ', отдали ' . $sent
     . '; чат ' . $chatId . ' «' . mb_substr($title !== '' ? $title : 'без названия', 0, 30) . '»';
  if ($waiting && !$sent && $members) {
    $peek = array_slice($members, 0, 3);
    echo '; примеры из канала: ' . implode(',', $peek);
    $w = array();
    foreach ($all as $k => $u) {
      if (strpos($k, 'max:') !== 0) continue;
      if (count($w) >= 3) break;
      $w[] = substr($k, 4);
    }
    echo '; примеры ждущих: ' . implode(',', $w);
  }
  echo "\n";
  exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(array('ok'=>false)); exit; }
header('Content-Type: application/json; charset=utf-8');
/* Пустой секрет означал «проверять не будем» — то есть вебхук принимал
   события от кого угодно. Теперь наоборот: нет секрета — нет приёма.
   Если бот замолчал после обновления, задайте секрет в разделе «Ключи»
   и переустановите вебхук тем же адресом. */
$got = isset($_GET['s']) ? (string)$_GET['s'] : '';
if ($SECRET === '' || !hash_equals((string)$SECRET, $got)) {
  http_response_code(403);
  echo json_encode(array('ok' => false, 'error' => 'вебхук закрыт: не задан max_webhook_secret'),
                   JSON_UNESCAPED_UNICODE);
  exit;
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
      // Пустой Expect: иначе curl ждёт «100-continue», которого от
      // загрузочного адреса может не прийти, и файл уходит в таймаут.
      $headers[] = 'Expect:';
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
/**
 * Клавиатура приветствия: одна кнопка.
 *
 * Она ведёт на подписку, но называется по тому, за чем человек пришёл, —
 * «Открыть калькулятор». Подписка здесь не цель, а шаг по дороге, и
 * называть кнопку шагом значит просить плату вперёд.
 *
 * Второй кнопки нет: расчёт уходит сам, как только бот видит вступление
 * в канал. Если событие не дойдёт, страховка — любое сообщение боту:
 * он проверит подписку и отдаст обещанное.
 */
/**
 * Клавиатура приветствия.
 *
 * Первая кнопка названа тем, за чем человек пришёл, и ведёт на подписку:
 * подписка здесь шаг по дороге, а не цель.
 *
 * Вторая вернулась не для красоты. Расчёт должен был уходить сам, как
 * только MAX сообщит о вступлении в канал, — но такого события от него
 * не приходит, проверено на живом боте. Без кнопки человек подписывался
 * и оставался ни с чем. Поэтому ручной путь есть всегда, а автоматика
 * работает рядом: событие о вступлении, любое сообщение боту и
 * догоняющая проверка по расписанию.
 */
/**
 * Клавиатура приветствия: расчёт и канал.
 *
 * Расчёт отдаётся сразу, без условий. Проверить подписку в MAX надёжно
 * не выходит: нажатие кнопки-ссылки боту не приходит вовсе, событие
 * о вступлении в канал площадка не шлёт, а список участников не
 * показывает даже владельца канала. Держать на этом гейт значит не
 * выдавать расчёт никому — что и происходило: сорок один человек из
 * оплаченных постов ушёл ни с чем.
 *
 * Поэтому обмен теперь честный и в другую сторону: человек получает
 * обещанное сразу, подписка предлагается рядом. Строгий режим никуда
 * не делся — max_gate = strict возвращает его, когда проверка починится.
 */
/**
 * Клавиатура приветствия: одна кнопка — на канал.
 *
 * Вторую убрали: человек пришёл за расчётом, и выбор из двух кнопок ему
 * не нужен. Расчёт придёт следующим сообщением, когда он вернётся.
 *
 * Возврат держится не на событии площадки, а на просьбе написать «готово»:
 * нажатие кнопки-ссылки боту не приходит, о вступлении в канал MAX не
 * сообщает, а список участников не показывает даже владельца. Единственное,
 * что MAX передаёт боту надёжно, — сообщение человека. На нём и строим.
 */
function max_keyboard() {
  global $CH_URL, $T;
  return array('type' => 'inline_keyboard', 'payload' => array('buttons' => array(
    array(array('type' => 'link', 'text' => $T['btn_sub'], 'url' => $CH_URL)),
  )));
}

/**
 * Выбор магнита. Показываем только те, чей файл реально лежит на сервере:
 * кнопка, по которой приходит «файл временно недоступен», хуже отсутствия
 * кнопки.
 */
function max_pick_keyboard() {
  global $cfg;
  $rows = array();
  foreach (sfera_magnets($cfg) as $k => $m) {
    if (empty($m['ready'])) continue;
    $rows[] = array(array('type' => 'callback',
                          'text' => mb_substr($m['title'], 0, 60),
                          'payload' => 'pick_' . $k));
  }
  if (!$rows) return null;
  return array('type' => 'inline_keyboard', 'payload' => array('buttons' => $rows));
}

/**
 * Что прислать этому человеку: код из ссылки, прошлый выбор, магнит
 * по умолчанию.
 *
 * Подмена молчком запрещена. Если человек пришёл по ссылке за конкретным
 * файлом, а файла на сервере нет, бот не присылает вместо него другой:
 * пост обещал одно, прислать другое — обмануть на первом же касании.
 * В таком случае возвращаем пустое, а max_greet объясняет, что случилось.
 */
function max_magnet_for($uid) {
  global $cfg;
  $u = sfera_user_get('max', $uid);
  $key = isset($u['magnet']) ? $u['magnet'] : '';
  $all = sfera_magnets($cfg);
  if ($key !== '') {
    return (isset($all[$key]) && !empty($all[$key]['ready'])) ? $key : '';
  }
  $def = sfera_magnet_default($cfg);
  if (isset($all[$def]) && !empty($all[$def]['ready'])) return $def;
  return '';
}

/** Обещанный, но недоступный файл — чтобы сказать о нём прямо. */
function max_magnet_missing($uid) {
  global $cfg;
  $u = sfera_user_get('max', $uid);
  $key = isset($u['magnet']) ? $u['magnet'] : '';
  if ($key === '') return '';
  $all = sfera_magnets($cfg);
  if (isset($all[$key]) && empty($all[$key]['ready'])) return $all[$key]['title'];
  return '';
}

/**
 * Карточка нового человека в чат менеджеру. Один раз на человека: цифры
 * в таблице посевов показывают масштаб, а живой человек нужен сразу —
 * иначе разговор начинается через сутки, когда интерес остыл.
 *
 * Телефона здесь нет и быть не может: мессенджер его боту не отдаёт.
 * Он приходит отдельно, когда человек оставляет его в расчёте.
 */
function max_notify_new($uid, $update, $magnet, $source) {
  global $cfg;
  $u = sfera_user_get('max', $uid);
  if (!empty($u['notified'])) return;

  $p = sfera_person($update);
  $all = sfera_magnets($cfg);
  $what = ($magnet !== '' && isset($all[$magnet])) ? $all[$magnet]['title'] : 'не указано';
  $text = "Новый человек в боте\n"
    . 'Имя: ' . ($p['name'] !== '' ? $p['name'] : 'не указано') . "\n"
    . 'Номер в MAX: ' . $uid . ($p['username'] !== '' ? ' · @' . $p['username'] : '') . "\n"
    . 'Пришёл за: ' . $what . "\n"
    . 'Канал посева: ' . ($source !== '' ? $source : 'без кода — пришёл не из посева') . "\n"
    . 'Подписка: ' . (max_is_subscribed($uid) ? 'есть' : 'пока нет');
  if (sfera_notify($cfg, $text)) sfera_user_set('max', $uid, array('notified' => date('c')));
}

/**
 * Запоминаем, за чем пришёл человек и из какого канала. Источник пишем
 * только когда он действительно был в ссылке: пустой источник — это
 * «неизвестно», и записывать его в конкретный канал нельзя.
 */
function max_remember_start($uid, $code) {
  global $cfg;
  $c = sfera_code_parse($code);
  $all = sfera_magnets($cfg);
  $fields = array();
  if ($c['magnet'] !== '' && isset($all[$c['magnet']])) $fields['magnet'] = $c['magnet'];
  if ($c['source'] !== '') $fields['source'] = $c['source'];
  if ($fields) sfera_user_set('max', $uid, $fields);
  sfera_seed_hit('max', $c['source'], isset($fields['magnet']) ? $fields['magnet'] : '', 'start', $uid);
  max_log('старт', array('user' => $uid, 'код' => $code, 'разобрано' => $c));
  return isset($fields['magnet']) ? $fields['magnet'] : '';
}

// Отправка текста (+ опц. вложения) пользователю
function max_send($user_id, $text, $attachments = array()) {
  $body = array('text' => $text);
  if (!empty($attachments)) $body['attachments'] = $attachments;
  return max_req('POST', '/messages', array('user_id' => $user_id), $body); // [ПРОВЕРИТЬ] user_id vs chat_id
}

/**
 * Кнопка, открывающая мини-приложение. Каким типом MAX открывает приложение
 * внутри мессенджера, из сессии не проверить — доку закрывает прокси.
 * Поэтому пробуем типы по очереди и запоминаем сработавший: со второго раза
 * лишних запросов не будет. Обычная ссылка в конце очереди работает всегда,
 * так что человек получит расчёт в любом случае.
 */
function max_button_file() {
  return dirname($_SERVER['DOCUMENT_ROOT']) . '/max-button.txt';
}

/**
 * Кандидаты в тип кнопки, открывающей приложение внутри MAX.
 *
 * Проверено 05.10.2026 на живом боте: MAX отклонил все пять — open_app,
 * app, web_app, mini_app, open_mini_app. Прошла только обычная ссылка.
 * То есть открыть мини-приложение кнопкой внутри сообщения нельзя, вход
 * у него один — кнопка «Открыть» внизу чата.
 *
 * Список оставлен, но пустой: если MAX однажды добавит такой тип, его
 * достаточно вписать сюда или в max_app_button, и перебор снова заработает.
 * Гонять пять заведомо отказных запросов на каждую выдачу незачем.
 */
function max_app_button_types() {
  return array();
}

/**
 * Собрать кнопку заданного типа. Обычная ссылка живёт в поле url,
 * приложение в разных API кладут то в url, то отдельным объектом —
 * шлём оба, лишнее поле сервер игнорирует.
 */
function max_app_button($type, $text, $url) {
  $btn = array('type' => $type, 'text' => $text, 'url' => $url);
  if ($type !== 'link') $btn['web_app'] = array('url' => $url);
  return array('type' => 'inline_keyboard',
               'payload' => array('buttons' => array(array($btn))));
}

function max_send_open($uid, $text, $btnText, $url) {
  global $cfg;
  $known = file_exists(max_button_file()) ? trim((string)file_get_contents(max_button_file())) : '';
  $order = array();
  if (!empty($cfg['max_app_button'])) $order[] = (string)$cfg['max_app_button'];
  if ($known !== '') $order[] = $known;
  foreach (max_app_button_types() as $t) $order[] = $t;
  $order[] = 'link';   // работает всегда, поэтому стоит последней

  $tried = array();
  foreach ($order as $t) {
    if (in_array($t, $tried, true)) continue;
    $tried[] = $t;
    $r = max_send($uid, $text, array(max_app_button($t, $btnText, $url)));
    // Отказ считаем только по явному признаку ошибки: если ответ непонятен,
    // считаем, что ушло, — второе сообщение человеку хуже молчания.
    $bad = !is_array($r) || isset($r['code']) || isset($r['error']);
    if (!$bad) {
      /* Запоминаем только удачный тип приложения. Запасную ссылку не
         запоминаем никогда: иначе один отказ в самом начале навсегда
         запирает бота на внешнем браузере — ровно это и случилось. */
      if ($t !== 'link' && $known !== $t) @file_put_contents(max_button_file(), $t, LOCK_EX);
      max_log('кнопка приложения: тип ' . $t);
      return true;
    }
    max_log('кнопка типа ' . $t . ' не прошла', $r);
  }
  return false;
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

/**
 * Запоминаем номер канала, если он попался в событии.
 *
 * Запоминаем только то, что точно является каналом или групповым чатом.
 * Раньше условие было обратным — пропускали лишь явный «dialog», — и любое
 * событие без указания типа перезаписывало номер канала номером личной
 * переписки с ботом. После этого бот спрашивал у API, состоит ли человек
 * в диалоге с самим собой, и отвечал «не вижу подписку» тому, кто подписан.
 *
 * Если номер канала задан в конфиге, не трогаем ничего: заданное руками
 * всегда весомее пойманного из события.
 */
function max_remember_channel($update) {
  global $CHAT_ID;
  if ($CHAT_ID !== '') return;

  $type = '';
  foreach (array(
    isset($update['chat']['type']) ? $update['chat']['type'] : null,
    isset($update['message']['recipient']['chat_type']) ? $update['message']['recipient']['chat_type'] : null,
    isset($update['chat_type']) ? $update['chat_type'] : null,
  ) as $t) {
    if (is_string($t) && $t !== '') { $type = strtolower($t); break; }
  }
  // Белый список: канал и групповой чат. Всё остальное, включая событие
  // без типа, не запоминаем — ошибиться здесь стоит дороже, чем не узнать.
  if ($type !== 'channel' && $type !== 'chat' && $type !== 'group') return;

  $chat = null;
  foreach (array('chat', 'message') as $k) {
    if (isset($update[$k]['chat_id'])) { $chat = $update[$k]['chat_id']; break; }
    if (isset($update[$k]['recipient']['chat_id'])) { $chat = $update[$k]['recipient']['chat_id']; break; }
  }
  if ($chat === null && isset($update['chat_id'])) $chat = $update['chat_id'];
  if ($chat === null) return;

  $f = max_channel_file();
  $known = file_exists($f) ? trim((string)file_get_contents($f)) : '';
  if ($known === (string)$chat) return;
  @file_put_contents($f, (string)$chat, LOCK_EX);
  max_log('запомнили канал из события', array('chat_id' => $chat, 'type' => $type,
                                              'было' => $known));
}

// Проверка подписки: бот должен быть админом канала
/**
 * Проверка подписки. Пишем в журнал каждый ответ: когда бот говорит
 * «не вижу подписку» подписанному человеку, без этой строки причину
 * искать негде — видно ли, какой канал спрашивали и что ответил API.
 */
/**
 * Все участники канала одним списком, с запасом в несколько минут.
 *
 * Зачем список, если есть запрос про одного. Запрос с фильтром user_ids
 * на живом боте сорок раз подряд ответил «не состоит» про сорок человек,
 * включая заведомо подписанных, — значит фильтр там работает не так, как
 * мы думаем. А список участников без фильтра отдаётся верно, это видно
 * на экране диагностики. Поэтому истина берётся из списка.
 *
 * Список кэшируется: догоняющая проверка обходит десятки человек за раз,
 * и тянуть страницы заново для каждого — зря жечь квоту.
 */
function max_members($force = false) {
  $f = dirname($_SERVER['DOCUMENT_ROOT']) . '/max-members.json';
  $ttl = 300;
  if (!$force && is_readable($f)) {
    $c = json_decode((string)@file_get_contents($f), true);
    if (is_array($c) && isset($c['at']) && (time() - $c['at']) < $ttl && isset($c['ids'])) {
      return $c['ids'];
    }
  }
  $CHAT_ID = max_channel_id();
  if ($CHAT_ID === '') return array();

  $ids = array();
  $marker = null;
  // Предел страниц — защита от бесконечного цикла, если marker вдруг
  // перестанет меняться: лучше неполный список, чем вставший вебхук.
  for ($page = 0; $page < 60; $page++) {
    $q = array('count' => 100);
    if ($marker !== null) $q['marker'] = $marker;
    $r = max_req('GET', '/chats/' . rawurlencode($CHAT_ID) . '/members', $q);
    if (!is_array($r) || empty($r['members'])) break;
    foreach ($r['members'] as $m) {
      if (isset($m['user_id'])) $ids[] = (string)$m['user_id'];
    }
    if (empty($r['marker'])) break;
    if ($marker !== null && (string)$r['marker'] === (string)$marker) break;
    $marker = $r['marker'];
  }
  @file_put_contents($f, json_encode(array('at' => time(), 'ids' => $ids)), LOCK_EX);
  max_log('список участников обновлён', array('канал' => $CHAT_ID, 'человек' => count($ids)));
  return $ids;
}

function max_is_subscribed($user_id) {
  $CHAT_ID = max_channel_id();
  if ($CHAT_ID === '') { max_log('подписка: номер канала неизвестен'); return false; }

  // Сначала дешёвый путь — вдруг фильтр всё-таки работает.
  $r = max_req('GET', '/chats/' . rawurlencode($CHAT_ID) . '/members', array('user_ids' => $user_id));
  if (is_array($r) && !empty($r['members']) && count($r['members']) === 1
      && isset($r['members'][0]['user_id'])
      && (string)$r['members'][0]['user_id'] === (string)$user_id) {
    max_log('подписка', array('user' => $user_id, 'виден' => 'да', 'как' => 'по фильтру'));
    return true;
  }

  /* Владельцы и администраторы канала в списке участников не возвращаются:
     номер владельца канала в нём отсутствовал, хотя подписка у него есть.
     Поэтому админов спрашиваем отдельно — иначе бот отказывает тем, кто
     канал и ведёт, и первая же проверка «на себе» выглядит поломкой. */
  $adm = max_req('GET', '/chats/' . rawurlencode($CHAT_ID) . '/admins');
  if (is_array($adm) && !empty($adm['admins'])) {
    foreach ($adm['admins'] as $a) {
      if (isset($a['user_id']) && (string)$a['user_id'] === (string)$user_id) {
        max_log('подписка', array('user' => $user_id, 'виден' => 'да', 'как' => 'администратор канала'));
        return true;
      }
    }
  }

  // Основной — по списку участников.
  $ids = max_members();
  $ok = in_array((string)$user_id, $ids, true);
  // Пусто могло быть и потому, что список не собрался: тогда ответ «нет»
  // был бы ложью. Пробуем один раз обновить принудительно.
  if (!$ok && !$ids) {
    $ids = max_members(true);
    $ok = in_array((string)$user_id, $ids, true);
  }
  max_log('подписка', array('канал' => $CHAT_ID, 'user' => $user_id,
                            'виден' => $ok ? 'да' : 'нет',
                            'как' => 'по списку', 'в списке' => count($ids)));
  return $ok;
}

// Загрузка PDF в MAX и получение attachment-токена (3 шага)
function max_upload_pdf($PDF, $as) {
  if (!is_file($PDF)) return null;
  // 1) получить URL для загрузки
  $u = max_req('POST', '/uploads', array('type' => 'file')); // [ПРОВЕРИТЬ]
  if (empty($u['url'])) return null;
  // 2) залить файл на выданный URL
  $up = max_req('POST', '', array(), array('data' => new CURLFile($PDF, 'application/pdf', $as)), true, $u['url']);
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

function max_deliver($user_id, $key) {
  global $DELIVERY, $PDF_URL, $T, $cfg;
  sfera_user_set('max', $user_id, array('sent' => $key, 'sent_at' => date('c')));
  $uu = sfera_user_get('max', $user_id);
  $all0 = sfera_magnets($cfg);
  sfera_notify($cfg, 'Забрал: ' . (isset($all0[$key]) ? $all0[$key]['title'] : $key)
    . "\nНомер в MAX: " . $user_id
    . "\nКанал посева: " . (isset($uu['source']) && $uu['source'] !== '' ? $uu['source'] : 'без кода'));
  $all = sfera_magnets($cfg);
  if ($key === '' || !isset($all[$key])) { max_send($user_id, $T['err_file']); return; }
  $m = $all[$key];
  $u = sfera_user_get('max', $user_id);
  $src = isset($u['source']) ? $u['source'] : '';

  /* Магнит-ссылка: отдаём кнопкой. Метки в адресе те же, что ловит сайт,
     поэтому заявка из расчёта приходит с названием канала посева. */
  if ($m['kind'] === 'link') {
    $link = sfera_magnet_url($cfg, $m, 'max', $src);
    if ($link !== '' && max_send_open($user_id, sprintf($T['sent_calc'], $m['title']),
                                      $m['btn'], $link)) {
      sfera_seed_hit('max', $src, $key, 'sent');
      return;
    }
    // Не открылось ни приложением, ни ссылкой — отдаём тем, что есть,
    // вместо извинений: у расчёта рядом лежит тот же лист в PDF.
  }

  // Ссылкой отдаём только то, что задано в конфиге отдельно: общая ссылка
  // на один файл для семи магнитов не годится.
  $url = '';
  if (!empty($m['url'])) $url = $m['url'];
  elseif ($key === sfera_magnet_default($cfg) && $PDF_URL !== '') $url = $PDF_URL;

  if ($DELIVERY === 'link' && $url !== '') {
    max_send($user_id, sprintf($T['sent_link'], $m['title'], $url));
    sfera_seed_hit('max', $src, $key, 'sent');
    return;
  }
  $att = max_upload_pdf($m['path'], $m['as']);
  if ($att) {
    max_send($user_id, sprintf($T['sent'], $m['title']), array($att));
    sfera_seed_hit('max', $src, $key, 'sent');
  } elseif ($url !== '') {                     // мягкий фолбэк на ссылку
    max_send($user_id, sprintf($T['sent_link'], $m['title'], $url));
    sfera_seed_hit('max', $src, $key, 'sent');
  } else {
    max_log('файл не ушёл', array('магнит' => $key, 'путь' => $m['path'],
                                  'есть' => is_file($m['path']) ? 'да' : 'нет'));
    max_send($user_id, $T['err_file']);
  }
}

/**
 * Приветствие: называем файл, за которым пришли. Если не знаем — спрашиваем.
 */
function max_greet($uid) {
  global $T, $cfg;
  $key = max_magnet_for($uid);
  /* Подписан уже сейчас — расчёт уходит сразу, без просьбы куда-то идти.
     В открытом режиме выдаём всем: он на крайний случай. */
  global $GATE;
  if ($key !== '') {
    $u = sfera_user_get('max', $uid);
    $gotten = isset($u['sent']) ? $u['sent'] : '';
    if ($gotten !== $key && ($GATE === 'off' || max_is_subscribed($uid))) {
      max_deliver($uid, $key);
      return;
    }
  }
  if ($key === '') {
    $miss = max_magnet_missing($uid);
    $kb = max_pick_keyboard();
    if ($kb) {
      $text = $miss !== ''
        ? 'Здравствуйте! 👋' . "\n\n" . 'Файл «' . $miss . '» сейчас недоступен — '
          . 'мы уже готовим его. Чтобы вы не ушли с пустыми руками, выберите, '
          . 'что прислать взамен:'
        : $T['pick'];
      max_send($uid, $text, array($kb));
      return;
    }
    max_send($uid, $T['err_file']);
    return;
  }
  $all = sfera_magnets($cfg);
  max_send($uid, sprintf($T['welcome'], $all[$key]['title']), array(max_keyboard()));
}

// --- Роутинг апдейтов ---------------------------------------------------------
$type = isset($update['update_type']) ? $update['update_type'] : '';
max_remember_channel($update);
sfera_seen_chat($update);

/**
 * Текст сообщения. В MAX он приходит то в body, то рядом — поля сверять
 * с живой докой из сессии нечем, поэтому читаем все известные места.
 */
function max_text($update) {
  foreach (array(
    isset($update['message']['body']['text']) ? $update['message']['body']['text'] : null,
    isset($update['message']['text']) ? $update['message']['text'] : null,
    isset($update['text']) ? $update['text'] : null,
  ) as $t) {
    if (is_string($t) && $t !== '') return $t;
  }
  return '';
}

/** Пользователь события — тоже в разных местах у разных типов апдейтов. */
function max_user($update) {
  foreach (array(
    isset($update['message']['sender']['user_id']) ? $update['message']['sender']['user_id'] : null,
    isset($update['user']['user_id']) ? $update['user']['user_id'] : null,
    isset($update['callback']['user']['user_id']) ? $update['callback']['user']['user_id'] : null,
    isset($update['user_id']) ? $update['user_id'] : null,
  ) as $u) {
    if ($u !== null && $u !== '') return $u;
  }
  return null;
}

/* Переход по ссылке с кодом. MAX присылает такое отдельным событием
   bot_started с полем payload, но тот же код может прийти и обычным
   сообщением «/start budget_dirclub» — разбираем оба случая, потому что
   проверить живую доку из сессии нечем. */
if ($type === 'bot_started') {
  $uid = max_user($update);
  $code = isset($update['payload']) ? $update['payload'] : '';
  if ($code === '' && isset($update['start_payload'])) $code = $update['start_payload'];
  if ($uid !== null) {
    $mg = max_remember_start($uid, $code);
    $uu = sfera_user_get('max', $uid);
    max_notify_new($uid, $update, $mg, isset($uu['source']) ? $uu['source'] : '');
    max_greet($uid);
  }
}
elseif ($type === 'message_created') {
  $uid = max_user($update);
  if ($uid !== null) {
    $txt = trim(max_text($update));
    if (preg_match('/^\/start\s+(\S+)/u', $txt, $m)) max_remember_start($uid, $m[1]);
    /* Служебные номера нужны при настройке, но посетителю их показывать
       нельзя: он пришёл за файлом, а не за user_id. Пишем в журнал всегда,
       а сообщением шлём только тому, кто назван в конфиге админом. */
    if ($DEBUG) {
      $info = 'user_id ' . $uid
        . ', канал ' . (max_channel_id() !== '' ? max_channel_id() : 'не найден')
        . ', подписка ' . (max_is_subscribed($uid) ? 'видна' : 'не видна')
        . ', магнит ' . (max_magnet_for($uid) !== '' ? max_magnet_for($uid) : 'не выбран');
      max_log('отладка', $info);
      if ($ADMIN !== '' && (string)$uid === $ADMIN) max_send($uid, 'Отладка: ' . $info . '.');
    }
    $uu = sfera_user_get('max', $uid);
    max_notify_new($uid, $update, isset($uu['magnet']) ? $uu['magnet'] : '',
                   isset($uu['source']) ? $uu['source'] : '');

    $want = max_magnet_for($uid);
    $gotten = isset($uu['sent']) ? $uu['sent'] : '';

    /* Что человек вообще написал. Раньше любое сообщение означало одно и
       то же, и на вопрос про цену приходило приветствие. Теперь просьбу
       выдать обещанное отличаем от вопроса по делу. */
    $ai = array('intent' => 'other', 'reply' => '', 'how' => '');
    if ($txt !== '' && strpos($txt, '/start') !== 0) {
      $ai = bot_ai_understand($cfg, $txt);
      max_log('ИИ разобрал', array('user' => $uid, 'намерение' => $ai['intent'], 'как' => $ai['how']));
    }

    if ($want !== '' && $gotten !== $want) {
      $subbed = max_is_subscribed($uid);
      // Сказал, что подписался, а API молчит — верим человеку, но помечаем.
      $trust = !$subbed && $ai['intent'] === 'give' && $GATE !== 'strict';
      if ($subbed || $trust || $GATE === 'off') {
        if ($trust) {
          sfera_user_set('max', $uid, array('trusted' => date('c')));
          max_log('выдано по слову человека', array('user' => $uid, 'магнит' => $want));
          sfera_notify($cfg, "Расчёт выдан по слову человека\nНомер в MAX: " . $uid
            . "\nПодписку API не подтвердил — проверьте канал, если таких много.");
        }
        max_deliver($uid, $want);
        echo json_encode(array('ok' => true));
        exit;
      }
    }

    // Вопрос по делу — отвечаем на него, а не приветствием.
    if ($ai['intent'] === 'ask' && $ai['reply'] !== '') {
      $kb = ($want !== '' && $gotten !== $want) ? array(max_keyboard()) : array();
      max_send($uid, $ai['reply'], $kb);
      echo json_encode(array('ok' => true));
      exit;
    }

    max_greet($uid);
  }
}
/* Вступление в канал. Человек из посева уходит подписываться и легко
   не возвращается: кнопка «Проверить подписку» осталась в другом окне.
   Поэтому, если мы помним, за каким файлом он приходил, отдаём сами —
   возвращаться никуда не нужно.

   Каким событием MAX сообщает о вступлении, из сессии не проверить, поэтому
   реагируем на все похожие типы и на всякий случай ещё раз спрашиваем API,
   видна ли подписка: без этого можно отдать файл тому, кто не подписывался. */
elseif ($type === 'user_added' || $type === 'chat_member_updated'
        || $type === 'chat_members_added' || $type === 'user_joined') {
  $uid = max_user($update);
  if ($uid === null && isset($update['user']['user_id'])) $uid = $update['user']['user_id'];
  $u = $uid !== null ? sfera_user_get('max', $uid) : array();
  $key = isset($u['magnet']) ? $u['magnet'] : '';
  $already = isset($u['sent']) ? $u['sent'] : '';
  max_log('вступление', array('тип' => $type, 'user' => $uid, 'ждал' => $key, 'уже' => $already));
  if ($uid !== null && $key !== '' && $already !== $key && max_is_subscribed($uid)) {
    max_deliver($uid, $key);
  }
}
elseif ($type === 'message_callback') {
  $cb  = isset($update['callback']) ? $update['callback'] : array();
  $uid = isset($cb['user']['user_id']) ? $cb['user']['user_id'] : null;
  $payload = isset($cb['payload']) ? $cb['payload'] : '';
  if ($uid !== null && strpos($payload, 'pick_') === 0) {
    $key = substr($payload, 5);
    $all = sfera_magnets($cfg);
    if (isset($all[$key])) sfera_user_set('max', $uid, array('magnet' => $key));
    max_greet($uid);
  }
  elseif ($uid !== null && $payload === 'check') {
    if (max_is_subscribed($uid)) {
      max_deliver($uid, max_magnet_for($uid));
    } else {
      max_send($uid, $T['not_sub'], array(max_keyboard()));
    }
  }
}

echo json_encode(array('ok' => true));
