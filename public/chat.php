<?php
// Чат-ассистент сайта: первичные ответы по базе знаний + приём контакта.
// Схема: браузер → chat.php → YandexGPT (ключ только на сервере) → браузер.
// База знаний — chat-kb.json рядом, собирается scripts/gen-chat-kb.py из
// content/voprosy.json, статей и content/chat-assistant.json.
// Ключ YandexGPT и остальные секреты — в <домашняя папка>/lead.config.php ВНЕ корня сайта:
//   'yagpt_key' => 'AQVN...', 'yagpt_folder' => 'b1g...'
// Без ключа ассистент продолжает работать в режиме базы знаний (без ИИ).

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(array('ok'=>false)); exit; }

require_once __DIR__ . '/lead-send.php';
$cfg = sfera_lead_config();

$raw  = file_get_contents('php://input', false, null, 0, 30000);
$data = json_decode($raw, true);
if (!is_array($data)) $data = $_POST;
$action = isset($data['action']) ? (string)$data['action'] : 'ask';

$KB_FILE = __DIR__ . '/chat-kb.json';
$kb = file_exists($KB_FILE) ? json_decode(file_get_contents($KB_FILE), true) : null;
if (!is_array($kb)) { http_response_code(500); echo json_encode(array('ok'=>false,'error'=>'kb')); exit; }

$ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '0';

/* ── Лимиты: и от флуда, и от лишних трат на API ─────────────────────────── */
function chat_limit($ip, $maxDay) {
  $f = sys_get_temp_dir() . '/chat_' . md5($ip) . '.json';
  $st = file_exists($f) ? json_decode(@file_get_contents($f), true) : null;
  if (!is_array($st) || empty($st['day']) || $st['day'] !== date('Y-m-d')) $st = array('day'=>date('Y-m-d'),'n'=>0,'t'=>0);
  $now = time();
  if ($now - (int)$st['t'] < 2) return 'fast';
  if ((int)$st['n'] >= $maxDay)  return 'day';
  $st['n']++; $st['t'] = $now;
  @file_put_contents($f, json_encode($st), LOCK_EX);
  return '';
}

/* ── Диалоги: хранение, вызов менеджера, отправка итога ──────────────────── */
// Живой чат без базы данных: каждый диалог — файл вне корня сайта. Менеджер
// подключается из Telegram (отвечает reply на карточку диалога), его реплики
// попадают сюда вебхуком и забираются виджетом опросом раз в несколько секунд.
function chat_dir() {
  $d = dirname($_SERVER['DOCUMENT_ROOT']) . '/chat-dialogs';
  if (!is_dir($d)) @mkdir($d, 0700, true);
  return $d;
}
function chat_sid_ok($sid) { return is_string($sid) && preg_match('/^[a-z0-9]{8,40}$/', $sid); }
function chat_load($sid) {
  if (!chat_sid_ok($sid)) return null;
  $f = chat_dir() . '/' . $sid . '.json';
  if (!file_exists($f)) return null;
  $d = json_decode((string)@file_get_contents($f), true);
  return is_array($d) ? $d : null;
}
function chat_save($d) {
  if (empty($d['sid']) || !chat_sid_ok($d['sid'])) return;
  @file_put_contents(chat_dir() . '/' . $d['sid'] . '.json', json_encode($d, JSON_UNESCAPED_UNICODE), LOCK_EX);
}
function chat_new($sid, $data) {
  return array(
    'sid' => $sid, 'started' => time(), 'last' => time(),
    'page' => isset($data['page']) ? mb_substr((string)$data['page'], 0, 200) : '',
    'utm' => isset($data['utm']) && is_array($data['utm']) ? array_map('strval', array_slice($data['utm'], 0, 6)) : array(),
    'messages' => array(), 'contact' => array(),
    'manager' => array('requested' => 0, 'joined' => 0, 'msg_id' => 0),
    'sent' => 0,
  );
}
function chat_add($sid, $role, $text, $data) {
  if (!chat_sid_ok($sid)) return null;
  $d = chat_load($sid);
  if (!$d) $d = chat_new($sid, $data);
  $d['messages'][] = array('role' => $role, 'text' => mb_substr((string)$text, 0, 2000), 'ts' => time());
  if (count($d['messages']) > 60) $d['messages'] = array_slice($d['messages'], -60);
  $d['last'] = time();
  chat_save($d);
  return $d;
}

// Расшифровка диалога для Telegram и для заявки
function chat_transcript($d, $limit = 24) {
  $names = array('user' => 'Клиент', 'bot' => 'Ассистент', 'manager' => 'Менеджер');
  $out = array();
  foreach (array_slice($d['messages'], -$limit) as $m) {
    $who = isset($names[$m['role']]) ? $names[$m['role']] : $m['role'];
    $out[] = $who . ': ' . preg_replace('/\s+/u', ' ', $m['text']);
  }
  return implode("\n", $out);
}

// Индекс «сообщение в Telegram → диалог»: по нему вебхук понимает, кому
// адресован ответ менеджера.
function chat_index_set($msgId, $sid) {
  $f = chat_dir() . '/_index.json';
  $ix = file_exists($f) ? json_decode((string)@file_get_contents($f), true) : array();
  if (!is_array($ix)) $ix = array();
  $ix[(string)$msgId] = $sid;
  if (count($ix) > 500) $ix = array_slice($ix, -500, null, true);
  @file_put_contents($f, json_encode($ix), LOCK_EX);
}
function chat_index_get($msgId) {
  $f = chat_dir() . '/_index.json';
  $ix = file_exists($f) ? json_decode((string)@file_get_contents($f), true) : array();
  return is_array($ix) && isset($ix[(string)$msgId]) ? $ix[(string)$msgId] : null;
}

// Отправка в Telegram с возвратом id сообщения — он нужен, чтобы связать
// ответ менеджера с диалогом.
function chat_tg_send($cfg, $text) {
  if (empty($cfg['tg_token']) || empty($cfg['tg_chat_id'])) return 0;
  $api = !empty($cfg['tg_api']) ? rtrim($cfg['tg_api'], '/') : 'https://api.telegram.org';
  $url = $api . '/bot' . $cfg['tg_token'] . '/sendMessage';
  $post = http_build_query(array(
    'chat_id' => $cfg['tg_chat_id'], 'text' => $text,
    'parse_mode' => 'HTML', 'disable_web_page_preview' => 'true',
  ));
  $res = false;
  if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt_array($ch, array(CURLOPT_POST => true, CURLOPT_POSTFIELDS => $post,
                                 CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12));
    $res = curl_exec($ch);
    curl_close($ch);
  }
  if ($res === false && ini_get('allow_url_fopen')) {
    $res = @file_get_contents($url, false, stream_context_create(array('http' => array(
      'method' => 'POST', 'header' => "Content-Type: application/x-www-form-urlencoded\r\n",
      'content' => $post, 'timeout' => 12, 'ignore_errors' => true))));
  }
  $j = json_decode((string)$res, true);
  return isset($j['result']['message_id']) ? (int)$j['result']['message_id'] : 0;
}

// Итог диалога уходит как обычная заявка — даже если контакт не оставили:
// в переписке видно, что человек искал и на чём остановился.
function chat_finish($cfg, $d, $reason) {
  if (!empty($d['sent'])) return;
  // Заявка на отправку берётся атомарно. Виджет закрывает диалог по двум
  // событиям сразу (pagehide и visibilitychange), и два параллельных запроса
  // успевали прочитать sent=0 до того, как первый его записал, — в Telegram
  // прилетали два одинаковых итога. fopen с 'x' создаёт файл только если его
  // ещё нет, поэтому право на отправку получает ровно один запрос.
  if (empty($d['sid']) || !chat_sid_ok($d['sid'])) return;
  $lock = chat_dir() . '/' . $d['sid'] . '.sent';
  $fh = @fopen($lock, 'x');
  if ($fh === false) return;
  fclose($fh);

  $userMsgs = 0;
  foreach ($d['messages'] as $m) if ($m['role'] === 'user') $userMsgs++;
  if ($userMsgs < 1) { $d['sent'] = 1; chat_save($d); return; }   // молчаливые открытия не шлём

  $c = isset($d['contact']) ? $d['contact'] : array();
  $started = isset($d['started']) ? (int)$d['started'] : time();
  $mins = max(1, (int)round((time() - $started) / 60));
  $summary = "Итог диалога (" . $reason . "), вопросов: " . $userMsgs
           . ", длительность: ~" . $mins . " мин"
           . (empty($c['phone']) ? ", контакт не оставлен" : "");

  $lead = array(
    'form' => 'chat-dialog',
    'name' => isset($c['name']) ? $c['name'] : '',
    'phone' => isset($c['phone']) ? $c['phone'] : '',
    'page' => isset($d['page']) ? $d['page'] : '',
    'dialog' => $summary,
    // Сама переписка уходит вложенным файлом: в чате остаётся одна карточка,
    // а полный текст открывается по клику и не режется по длине.
    'dialog_file' => chat_dialog_file($d, $summary),
    'dialog_name' => 'dialog-' . date('Ymd-Hi', $started) . '.txt',
  );
  foreach ((isset($d['utm']) ? $d['utm'] : array()) as $k => $v) $lead[$k] = $v;
  sfera_lead_send($cfg, $lead);
  $d['sent'] = 1;
  chat_save($d);
}

// Итоговый диалог одним файлом: шапка со сведениями о визите и вся переписка
// с временем реплик. Лимит сообщений выше, чем у врезки в карточку, — здесь
// длина не мешает.
function chat_dialog_file($d, $summary) {
  date_default_timezone_set('Europe/Moscow');   // карточка заявки считает время так же
  $names = array('user' => 'Клиент', 'bot' => 'Ассистент', 'manager' => 'Менеджер');
  $c = isset($d['contact']) ? $d['contact'] : array();
  $out = array('ДИАЛОГ С АССИСТЕНТОМ НА САЙТЕ', str_repeat('=', 60), '');
  $out[] = $summary;
  $out[] = 'Начат: ' . date('d.m.Y H:i', isset($d['started']) ? (int)$d['started'] : time());
  $out[] = 'Закрыт: ' . date('d.m.Y H:i');
  $out[] = 'Страница: https://проектирование-под-ключ.рф' . (isset($d['page']) ? $d['page'] : '/');
  if (!empty($c['name']))  $out[] = 'Имя: ' . $c['name'];
  if (!empty($c['phone'])) $out[] = 'Телефон: ' . $c['phone'];
  foreach ((isset($d['utm']) ? $d['utm'] : array()) as $k => $v) $out[] = $k . ': ' . $v;
  if (!empty($d['manager']['joined'])) $out[] = 'К диалогу подключался менеджер.';
  $out[] = '';
  $out[] = str_repeat('-', 60);
  $out[] = 'ПЕРЕПИСКА';
  $out[] = str_repeat('-', 60);
  $out[] = '';
  foreach ($d['messages'] as $m) {
    $who = isset($names[$m['role']]) ? $names[$m['role']] : $m['role'];
    $out[] = '[' . date('H:i', (int)$m['ts']) . '] ' . $who . ':';
    $out[] = trim(preg_replace('/\n{3,}/u', "\n\n", (string)$m['text']));
    $out[] = '';
  }
  return implode("\r\n", $out);
}

// Ленивая уборка: диалоги, в которых 20 минут тишины, закрываем и отправляем.
// Отдельного крона не нужно — проверка идёт на обычных запросах.
function chat_sweep($cfg) {
  $dir = chat_dir();
  $files = @glob($dir . '/*.json');
  if (!$files) return;
  $now = time();
  $n = 0;
  foreach ($files as $f) {
    if (basename($f) === '_index.json') continue;
    if ($now - (int)@filemtime($f) < 1200) continue;              // ещё живой
    if ($now - (int)@filemtime($f) > 86400 * 7) {
      @unlink($f);
      @unlink(preg_replace('/\.json$/', '.sent', $f));            // и файл-замок
      continue;
    }
    $d = json_decode((string)@file_get_contents($f), true);
    if (!is_array($d)) { @unlink($f); continue; }
    if (empty($d['sent'])) { chat_finish($cfg, $d, 'посетитель ушёл'); }
    if (++$n >= 5) break;                                          // не больше пяти за запрос
  }
}

/* ── Вебхук Telegram: ответ менеджера возвращается в виджет ──────────────── */
if ($action === 'tg' || isset($_GET['tg'])) {
  $secret = isset($cfg['tg_hook_secret']) ? (string)$cfg['tg_hook_secret'] : '';
  $got = isset($_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN']) ? $_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN'] : '';
  if ($secret === '' || !hash_equals($secret, $got)) { http_response_code(403); echo json_encode(array('ok'=>false)); exit; }

  $msg = isset($data['message']) ? $data['message'] : null;
  $text = $msg && isset($msg['text']) ? trim((string)$msg['text']) : '';
  $replyTo = $msg && isset($msg['reply_to_message']['message_id']) ? (int)$msg['reply_to_message']['message_id'] : 0;
  if ($text === '' || !$replyTo) { echo json_encode(array('ok'=>true)); exit; }

  $sid = chat_index_get($replyTo);
  if (!$sid) { echo json_encode(array('ok'=>true)); exit; }
  $d = chat_load($sid);
  if (!$d) { echo json_encode(array('ok'=>true)); exit; }
  $d['manager']['joined'] = 1;
  $d['messages'][] = array('role' => 'manager', 'text' => mb_substr($text, 0, 2000), 'ts' => time());
  $d['last'] = time();
  chat_save($d);
  echo json_encode(array('ok'=>true));
  exit;
}

/* ── Позвать менеджера ───────────────────────────────────────────────────── */
if ($action === 'manager') {
  $sid = isset($data['sid']) ? (string)$data['sid'] : '';
  if (!chat_sid_ok($sid)) { http_response_code(400); echo json_encode(array('ok'=>false,'error'=>'sid')); exit; }
  $d = chat_load($sid);
  if (!$d) $d = chat_new($sid, $data);
  if (!empty($d['manager']['requested']) && time() - $d['manager']['requested'] < 300) {
    echo json_encode(array('ok'=>true, 'text'=>'Инженер уже приглашён в диалог — он ответит здесь же.'));
    exit;
  }
  $esc = function ($x) { return htmlspecialchars((string)$x, ENT_QUOTES, 'UTF-8'); };
  $c = isset($d['contact']) ? $d['contact'] : array();
  $head = "💬 <b>Клиент зовёт менеджера в чат</b>\n"
        . "🔗 Страница: https://проектирование-под-ключ.рф" . $esc(isset($d['page']) ? $d['page'] : '/') . "\n"
        . (!empty($c['phone']) ? "📞 Телефон: " . $esc($c['phone']) . "\n" : "📞 Контакт не оставлен\n")
        . "\n<b>Переписка:</b>\n" . $esc(chat_transcript($d, 20))
        . "\n\n<i>Ответьте на это сообщение (reply) — текст уйдёт клиенту в чат на сайте.</i>";
  $msgId = chat_tg_send($cfg, $head);
  if ($msgId) chat_index_set($msgId, $sid);
  $d['manager']['requested'] = time();
  $d['manager']['msg_id'] = $msgId;
  chat_save($d);
  echo json_encode(array('ok'=>true, 'sent'=>(bool)$msgId,
    'text'=>$msgId ? 'Позвали инженера — он подключится прямо сюда в ближайшее время. Пока ждём, можете написать параметры объекта или кадастровый номер.'
                   : 'Не удалось подключить инженера онлайн. Оставьте телефон — перезвоним в рабочее время.'));
  exit;
}

/* ── Опрос: пришёл ли ответ менеджера ────────────────────────────────────── */
if ($action === 'poll') {
  $sid = isset($data['sid']) ? (string)$data['sid'] : '';
  $since = isset($data['since']) ? (int)$data['since'] : 0;
  $d = chat_load($sid);
  if (!$d) { echo json_encode(array('ok'=>true, 'messages'=>array())); exit; }
  $out = array();
  foreach ($d['messages'] as $m) {
    if ($m['role'] === 'manager' && (int)$m['ts'] > $since) $out[] = array('text'=>$m['text'], 'ts'=>(int)$m['ts']);
  }
  echo json_encode(array('ok'=>true, 'messages'=>$out,
                         'joined'=>!empty($d['manager']['joined'])), JSON_UNESCAPED_UNICODE);
  exit;
}

/* ── Закрытие диалога: виджет сообщает об уходе ──────────────────────────── */
if ($action === 'close') {
  $sid = isset($data['sid']) ? (string)$data['sid'] : '';
  $d = chat_load($sid);
  if ($d) chat_finish($cfg, $d, 'диалог закрыт');
  echo json_encode(array('ok'=>true));
  exit;
}

/* ── Приём контакта ──────────────────────────────────────────────────────── */
if ($action === 'lead') {
  require_once __DIR__ . '/lead-guard.php';
  if (empty($data['phone']) && empty($data['name']) && empty($data['website'])) {
    http_response_code(400); echo json_encode(array('ok'=>false,'error'=>'empty')); exit;
  }
  if (empty($data['website']) && !empty($data['phone']) && !sfera_validate_ru_phone($data['phone'])) {
    http_response_code(400); echo json_encode(array('ok'=>false,'error'=>'invalid_phone')); exit;
  }
  $data['form'] = 'chat';
  $eval = sfera_score_lead($data, array('ip' => $ip));
  if ($eval['is_spam']) {
    sfera_record_lead($data, $eval, array('ip' => $ip));
    echo json_encode(array('ok'=>true, 'tracked'=>false, 'text'=>$kb['leadDone']));
    exit;
  }
  $flag = sys_get_temp_dir() . '/lead_' . md5($ip);
  if (file_exists($flag) && (time() - filemtime($flag)) < 15) { http_response_code(429); echo json_encode(array('ok'=>false,'error'=>'too_many')); exit; }
  @touch($flag);
  $sid = isset($data['sid']) ? (string)$data['sid'] : '';
  if (chat_sid_ok($sid)) {
    $d = chat_load($sid);
    if (!$d) $d = chat_new($sid, $data);
    $d['contact'] = array('name' => isset($data['name']) ? (string)$data['name'] : '',
                          'phone' => isset($data['phone']) ? (string)$data['phone'] : '');
    $d['last'] = time();
    chat_save($d);
  }
  sfera_record_lead($data, $eval, array('ip' => $ip));
  sfera_lead_send($cfg, $data);
  echo json_encode(array('ok'=>true, 'tracked'=>true, 'text'=>$kb['leadDone']));
  exit;
}

/* ── Приветствие и быстрые вопросы ───────────────────────────────────────── */
if ($action === 'init') {
  echo json_encode(array(
    'ok' => true,
    'bot' => $kb['bot'],
    'greeting' => $kb['greeting'],
    'quick' => $kb['quick'],
    'disclaimer' => $kb['disclaimer'],
    'ai' => !empty($cfg['yagpt_key']) && !empty($cfg['yagpt_folder']),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

/* ── Самопроверка подключения к YandexGPT ─────────────────────────────────
   Открыть в браузере нельзя (нужен POST) — проверяется командой:
   curl -X POST https://проектирование-под-ключ.рф/chat.php -d '{"action":"selftest"}'
   Ключи в ответ не попадают: только статус и код ошибки от API.            */
if ($action === 'selftest') {
  $has = !empty($cfg['yagpt_key']) && !empty($cfg['yagpt_folder']);
  $r = array('ok' => true, 'kb' => count($kb['items']), 'key' => !empty($cfg['yagpt_key']),
             'folder' => !empty($cfg['yagpt_folder']),
             'model' => !empty($cfg['yagpt_model']) ? $cfg['yagpt_model'] : 'yandexgpt-lite');
  if (!$has) {
    $r['mode'] = 'kb';
    $r['hint'] = 'Ассистент отвечает по базе знаний. Чтобы включить ИИ, добавьте yagpt_key и yagpt_folder в lead.config.php вне корня сайта.';
  } else {
    $t = chat_yagpt($cfg, 'Ответь одним словом: тест.', array(array('role' => 'user', 'text' => 'Скажи «работает».')));
    $r['mode'] = $t !== '' ? 'ai' : 'kb';
    $r['answer'] = mb_substr($t, 0, 120);
    if ($t === '') $r['hint'] = 'Ключ есть, но API не ответил. Причина записана в chat-errors.log рядом с lead.config.php.';
  }
  echo json_encode($r, JSON_UNESCAPED_UNICODE);
  exit;
}

/* ── Поиск по базе знаний ────────────────────────────────────────────────── */
$STOP = array('и','в','во','не','он','на','я','с','со','а','то','все','она','так','его','но','да','ты','к','у','же','вы','за','бы','по','ее','мне','было','вот','от','меня','еще','нет','о','из','ему','теперь','даже','ну','вдруг','ли','если','уже','или','ни','быть','был','него','до','вас','нибудь','опять','уж','вам','ведь','там','потом','себя','ничего','ей','может','они','тут','есть','надо','ней','для','мы','тебя','их','была','сам','чтоб','без','будто','чего','раз','тоже','себе','под','будет','ж','тогда','этот','того','потому','этого','какой','совсем','ним','здесь','этом','один','почти','мой','тем','чтобы','нее','были','куда','всех','никогда','можно','при','наконец','два','об','другой','хоть','после','над','больше','тот','через','эти','нас','про','всего','них','какая','много','разве','эту','моя','впрочем','хорошо','свою','этой','перед','иногда','лучше','чуть','том','нельзя','такой','им','более','всегда','конечно','всю','между');

/** Сокращения из отрасли: без них «как получить РНС» не находит нужный кусок. */
$SYN = array(
  'рнс' => array('разрешение', 'строительство'),
  'гпзу' => array('градостроительный', 'план', 'участка'),
  'ту' => array('технические', 'условия'),
  'пд' => array('проектная', 'документация'),
  'рд' => array('рабочая', 'документация'),
  'окс' => array('объект', 'капитального', 'строительства'),
  'ври' => array('вид', 'разрешенного', 'использования'),
  'сзз' => array('санитарно', 'защитная', 'зона'),
  'егрн' => array('выписка', 'реестра'),
  'смр' => array('строительно', 'монтажные', 'работы'),
  'кс' => array('капитальное', 'строительство'),
);

function chat_tokens($s) {
  global $STOP, $SYN;
  $s = mb_strtolower($s, 'UTF-8');
  $s = str_replace('ё', 'е', $s);
  $s = preg_replace('/[^a-zа-я0-9 ]+/u', ' ', $s);
  $out = array();
  foreach (preg_split('/\s+/u', $s, -1, PREG_SPLIT_NO_EMPTY) as $w) {
    if (isset($SYN[$w])) {                       // аббревиатуру разворачиваем в слова
      $out[] = $w;
      foreach ($SYN[$w] as $x) $out[] = mb_substr($x, 0, 5, 'UTF-8');
      continue;
    }
    if (mb_strlen($w) < 3 || in_array($w, $STOP, true)) continue;
    $out[] = mb_substr($w, 0, 5, 'UTF-8');       // грубая нормализация окончаний
  }
  return array_values(array_unique($out));
}

/** Совпадение слова со списком: 1 — точное, 0.5 — по первым четырём буквам. */
function chat_hit($w, $list) {
  if (in_array($w, $list, true)) return 1.0;
  $p = mb_substr($w, 0, 4, 'UTF-8');
  foreach ($list as $t) if (mb_substr($t, 0, 4, 'UTF-8') === $p) return 0.5;
  return 0.0;
}

/**
 * Разбор базы знаний один раз за запрос: токены каждого фрагмента и то, в
 * скольких фрагментах встречается слово. Частые слова («проект», «получить»)
 * весят меньше редких («экспертиза», «отказ») — иначе побеждает любой длинный
 * фрагмент, где случайно совпало общее слово.
 */
function chat_index($kb) {
  static $idx = null;
  if ($idx !== null) return $idx;
  $items = array();
  $df = array();
  foreach ($kb['items'] as $it) {
    $tq = chat_tokens($it['q']);
    $ta = chat_tokens($it['a']);
    $items[] = array('tq' => $tq, 'ta' => $ta, 'it' => $it);
    foreach (array_unique(array_merge($tq, $ta)) as $w) {
      $df[$w] = isset($df[$w]) ? $df[$w] + 1 : 1;
    }
  }
  $idx = array('items' => $items, 'df' => $df, 'n' => max(1, count($items)));
  return $idx;
}

function chat_idf($idx, $w) {
  $df = isset($idx['df'][$w]) ? $idx['df'][$w] : 0;
  return log(1 + $idx['n'] / (1 + $df));
}

/**
 * Ищет фрагменты базы знаний под вопрос.
 * s   — доля «веса» вопроса, которую фрагмент закрыл (0…1);
 * cov — какая доля слов вопроса вообще нашлась: защита от случайных попаданий.
 */
function chat_search($kb, $query, $limit) {
  $q = chat_tokens($query);
  if (!$q) return array();
  $idx = chat_index($kb);

  $idf = array();
  $total = 0;
  foreach ($q as $w) {
    $idf[$w] = chat_idf($idx, $w);
    $total += 3 * $idf[$w];
  }
  if ($total <= 0) return array();

  $res = array();
  foreach ($idx['items'] as $row) {
    $it = $row['it'];
    $s = 0; $hit = 0; $matched = array();
    foreach ($q as $w) {
      $h = chat_hit($w, $row['tq']);
      if ($h > 0) { $s += 3 * $h * $idf[$w]; $hit++; $matched[] = $w; continue; }
      $h = chat_hit($w, $row['ta']);
      if ($h > 0) { $s += $h * $idf[$w]; $hit++; $matched[] = $w; }
    }
    if ($s <= 0) continue;
    // Соседние слова вопроса, попавшие в заголовок фрагмента, — сильный сигнал.
    if (count($matched) >= 2) {
      $line = ' ' . implode(' ', $row['tq']) . ' ';
      for ($i = 0; $i + 1 < count($q); $i++) {
        if (mb_strpos($line, ' ' . $q[$i] . ' ' . $q[$i + 1] . ' ') !== false) { $s *= 1.25; break; }
      }
    }
    // Факты о компании и вопросы отвечают точнее, чем описание статьи целиком.
    $w = $it['src'] === 'О компании' ? 1.25 : ($it['src'] === 'Вопросы' ? 1.15 : 1.0);
    $cov = $hit / count($q);
    // Фрагмент, закрывший все слова вопроса, важнее того, где совпало два из трёх.
    $res[] = array('s' => $w * (0.6 + 0.4 * $cov) * $s / $total, 'cov' => $cov, 'it' => $it);
  }
  usort($res, function ($a, $b) { return $b['s'] == $a['s'] ? 0 : ($b['s'] < $a['s'] ? -1 : 1); });
  return array_slice($res, 0, $limit);
}

/* ── Вопрос к ассистенту ─────────────────────────────────────────────────── */
$msgs = isset($data['messages']) && is_array($data['messages']) ? $data['messages'] : array();
$msgs = array_slice($msgs, -8);
$question = '';
$prevQ = '';
for ($i = count($msgs) - 1; $i >= 0; $i--) {
  if (!isset($msgs[$i]['role']) || $msgs[$i]['role'] !== 'user') continue;
  if ($question === '') { $question = (string)$msgs[$i]['text']; continue; }
  $prevQ = (string)$msgs[$i]['text'];   // «а сколько это стоит» ищется вместе с прошлым вопросом
  break;
}
$question = mb_substr(trim(preg_replace('/\s+/u', ' ', $question)), 0, 600);
$searchQ = trim($question . ' ' . mb_substr(trim(preg_replace('/\s+/u', ' ', $prevQ)), 0, 300));
if ($question === '') { http_response_code(400); echo json_encode(array('ok'=>false,'error'=>'empty')); exit; }

$sid = isset($data['sid']) ? (string)$data['sid'] : '';
if (chat_sid_ok($sid)) chat_add($sid, 'user', $question, $data);
if (mt_rand(1, 6) === 1) chat_sweep($cfg);   // уборка изредка, чтобы не тормозить ответ

$limitErr = chat_limit($ip, isset($cfg['chat_daily_limit']) ? (int)$cfg['chat_daily_limit'] : 25);
if ($limitErr === 'fast') { http_response_code(429); echo json_encode(array('ok'=>false,'error'=>'fast'), JSON_UNESCAPED_UNICODE); exit; }
if ($limitErr === 'day')  { echo json_encode(array('ok'=>true,'mode'=>'limit','ask_contact'=>true,
  'text'=>'На сегодня лимит ответов в чате исчерпан. Оставьте телефон — инженер ответит на все вопросы голосом, это быстрее.'), JSON_UNESCAPED_UNICODE); exit; }

// Телефон прямо в сообщении — это заявка, а не вопрос.
$digits = preg_replace('/\D+/', '', $question);
if (mb_strlen($digits) >= 10 && preg_match('/[\d][\d\s\-()+]{9,}/u', $question)) {
  $flag = sys_get_temp_dir() . '/lead_' . md5($ip);
  if (!file_exists($flag) || (time() - filemtime($flag)) >= 15) {
    @touch($flag);
    sfera_lead_send($cfg, array(
      'form' => 'chat', 'phone' => $question,
      'page' => isset($data['page']) ? $data['page'] : '/',
      'referrer' => isset($data['referrer']) ? $data['referrer'] : '',
      'dialog' => isset($data['dialog']) ? $data['dialog'] : '',
    ));
  }
  echo json_encode(array('ok'=>true,'mode'=>'lead','text'=>$kb['leadDone'],'ask_contact'=>false), JSON_UNESCAPED_UNICODE);
  exit;
}

/* ── Умный расчёт стоимости по модели калькулятора (1-в-1 с project-price.js) ── */
function chat_round10k($v) {
  return (int)(round(($v + 1e-7) / 10000) * 10000);
}
function chat_rub($v) {
  return number_format((int)$v, 0, ',', ' ') . ' ₽';
}
function chat_calc_price($in) {
  $types = array('warehouse'=>1.0,'shop'=>1.1,'cafe'=>1.15,'services'=>1.15,'autoservice'=>1.15,'production'=>1.2,'accommodation'=>1.0,'gas'=>1.0);
  $regions = array('capitals'=>1.2,'mo'=>1.0,'lo'=>1.0,'other'=>0.75);
  $area = (float)$in['area'];
  $floors = (int)$in['floors'];
  $type = $in['type'];
  $region = $in['region'];
  if ($area <= 0 || $floors < 0 || !isset($types[$type]) || !isset($regions[$region])) return null;
  $recon = !empty($in['reconstruction']);
  $zone = !empty($in['outsideZone']) && ($type === 'production' || $type === 'gas');
  $fso = !empty($in['fso']);
  $reasons = array();
  if ($area > 1500) $reasons[] = 'площадь больше 1 500 м²';
  if ($floors > 2) $reasons[] = 'больше 2 надземных этажей';
  if ($type === 'accommodation') $reasons[] = 'объект для проживания';
  if ($zone) $reasons[] = 'СЗЗ выходит за границы участка';
  $expert = count($reasons) > 0;
  $regRate = $regions[$region];
  $typeRate = $expert ? 1.0 : ($recon ? 1.15 : $types[$type]);
  $base = $expert
    ? 1600000 + 400 * min($area, 5000) + 300 * max($area - 5000, 0)
    : 400000 + 800 * min($area, 500) + 400 * max($area - 500, 0);
  $survey = $expert ? 650000 : 330000;
  $project = chat_round10k($base * $typeRate * $regRate);
  $surveys = chat_round10k($survey * $regRate);
  $expertise = $expert ? 450000 : 0;
  $inspection = $recon ? ($area > 1500 ? 350000 : 150000) : 0;
  $sanitary = $zone ? 1200000 : 0;
  $security = $fso ? 250000 : 0;
  $permit = $project + $surveys + $expertise + $inspection + $sanitary + $security;
  $commissioning = chat_round10k(($expert ? 1350000 : 450000) * $regRate);
  $months = ($expert ? 6 : 5) + ($recon ? 1 : 0);
  return array(
    'expert'=>$expert,'reasons'=>$reasons,'project'=>$project,'surveys'=>$surveys,
    'expertise'=>$expertise,'inspection'=>$inspection,'sanitary'=>$sanitary,'security'=>$security,
    'permit'=>$permit,'commissioning'=>$commissioning,'total'=>$permit+$commissioning,'months'=>$months
  );
}

function chat_parse_calc_params($text) {
  $low = mb_strtolower($text, 'UTF-8');
  $low = str_replace('ё', 'е', $low);
  $area = 0;
  if (preg_match('/(\d+(?:[.,]\d+)?)\s*(?:тыс\.?\s*)(?:м2|м²|кв)/u', $low, $m)) {
    $area = (float)str_replace(',', '.', $m[1]) * 1000;
  } elseif (preg_match('/(\d[\d\s]{1,6}(?:[.,]\d+)?)\s*(?:м2|м²|кв\.?\s*м|квадрат)/u', $low, $m)) {
    $area = (float)str_replace(array(' ', ','), array('', '.'), $m[1]);
  }
  if ($area < 20 || $area > 200000) $area = 0;

  $floors = 1;
  $hasFloors = false;
  if (preg_match('/(\d{1,2})\s*(?:-?\s*х?\s*)?(?:этаж|эт\b)/u', $low, $m)) {
    $floors = max(1, min(30, (int)$m[1]));
    $hasFloors = true;
  } elseif (preg_match('/одноэтаж/u', $low)) { $floors = 1; $hasFloors = true; }
  elseif (preg_match('/двухэтаж/u', $low)) { $floors = 2; $hasFloors = true; }
  elseif (preg_match('/трехэтаж/u', $low)) { $floors = 3; $hasFloors = true; }

  $type = '';
  $typeLabel = 'Коммерческий объект';
  $typeMap = array(
    'warehouse' => array('склад|ангар|логист|хранен', 'Склад / ангар'),
    'shop' => array('магазин|торгов|ритейл|супермаркет|тц\b', 'Магазин / торговое здание'),
    'production' => array('производств|цех\b|завод|фабрик|промздан', 'Производство / цех'),
    'autoservice' => array('автосервис|автомойк|мойк|сто\b|шиномонтаж|детейлинг', 'Автосервис / СТО'),
    'cafe' => array('кафе|ресторан|общепит|столов|пекарн', 'Кафе / общепит'),
    'accommodation' => array('гостиниц|отел|мотел|хостел|апарт', 'Гостиница / отель'),
    'gas' => array('азс\b|заправк', 'АЗС'),
    'services' => array('бытов|офис|администрат|абк\b|медцентр|клиник|спорт|фок\b', 'Бытовое / деловое здание'),
  );
  foreach ($typeMap as $k => $pair) {
    if (preg_match('/(' . $pair[0] . ')/u', $low)) { $type = $k; $typeLabel = $pair[1]; break; }
  }

  $region = 'mo';
  $regionLabel = 'Московская область';
  if (preg_match('/(в\s+москве|\bмосква\b|мск\b|санкт-петербург|спб\b|питер)/u', $low) && !preg_match('/московск\w*\s+област|подмосков/u', $low)) {
    $region = 'capitals'; $regionLabel = 'Москва / СПб';
  } elseif (preg_match('/(ленинградск|\bло\b)/u', $low)) {
    $region = 'lo'; $regionLabel = 'Ленинградская область';
  } elseif (preg_match('/(твер|кашин|ржев|конаков|тул|калуг|рязан|ярослав|владимир|смоленск|другой\s+регион)/u', $low)) {
    $region = 'other'; $regionLabel = 'Регионы РФ';
  }

  $recon = (bool)preg_match('/реконструкц|надстройк|пристройк|перестрой/u', $low);
  $fso = (bool)preg_match('/\bфсо\b/u', $low);
  $outsideZone = (bool)preg_match('/сзз\s+выход|за\s+границ\w*\s+участк/u', $low);

  return array(
    'area'=>$area,'floors'=>$floors,'hasFloors'=>$hasFloors,'type'=>$type,'typeLabel'=>$typeLabel,
    'region'=>$region,'regionLabel'=>$regionLabel,'reconstruction'=>$recon,'fso'=>$fso,'outsideZone'=>$outsideZone
  );
}

// 1) Кадастровый номер прямо в сообщении — фиксируем и предлагаем бесплатный разбор
if (preg_match('/\b(\d{2}:\d{2}:\d{6,7}:\d{1,6})\b/', $question, $cm)) {
  $cad = $cm[1];
  $ans = "Принял кадастровый номер " . $cad . ".\n\n"
       . "По нему инженер бесплатно за 1 рабочий день проверит ВРИ, ПЗЗ, охранные зоны (ЗОУИТ, аэродромы, сети, красные линии), предельное пятно застройки и скажет, дадут ли РНС.\n\n"
       . "Оставьте номер телефона ниже — пришлём разбор участка и сориентируем по срокам и бюджету.";
  if (chat_sid_ok($sid)) chat_add($sid, 'bot', $ans, $data);
  echo json_encode(array(
    'ok'=>true,'mode'=>'cadastral','text'=>$ans,'ask_contact'=>true,
    'links'=>array(array('url'=>'/uslugi/gpzu/','title'=>'Получение ГПЗУ и проверка участка'))
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

// 2) Автоматический точный расчёт, если клиент указал площадь (в текущем или соседнем сообщении)
$calcContext = $question . ' ' . $prevQ;
$isCalcIntent = (bool)preg_match('/(скольк|стоимост|цен|смет|бюджет|посчита|расчет|расчёт|ориентир|экспертиз|м2|м²|кв\.?\s*м|квадрат)/u', mb_strtolower($calcContext, 'UTF-8'));
$parsed = chat_parse_calc_params($calcContext);
if ($parsed['area'] > 0 && ($isCalcIntent || $parsed['type'] !== '')) {
  if ($parsed['type'] === '') { $parsed['type'] = 'warehouse'; $parsed['typeLabel'] = 'Коммерческий объект (базовая ставка)'; }
  $est = chat_calc_price($parsed);
  if ($est !== null) {
    $lines = array();
    $lines[] = "Предварительный расчёт (" . $parsed['typeLabel'] . ", " . number_format($parsed['area'], 0, ',', ' ') . " м², " . $parsed['floors'] . " эт., " . $parsed['regionLabel'] . ($parsed['reconstruction'] ? ', реконструкция' : '') . "):";
    $lines[] = "";
    $lines[] = "• Проект и сопровождение РНС: " . chat_rub($est['project']);
    $lines[] = "• Инженерные изыскания: " . chat_rub($est['surveys']);
    if ($est['expertise'] > 0) $lines[] = "• Негосударственная экспертиза: " . chat_rub($est['expertise']);
    if ($est['inspection'] > 0) $lines[] = "• Обследование и обмеры: " . chat_rub($est['inspection']);
    if ($est['sanitary'] > 0) $lines[] = "• Проект СЗЗ: " . chat_rub($est['sanitary']);
    if ($est['security'] > 0) $lines[] = "• Согласование ФСО: " . chat_rub($est['security']);
    $lines[] = "Итого до получения РНС: " . chat_rub($est['permit']) . " (без НДС)";
    $lines[] = "Отдельно ввод в эксплуатацию после стройки: " . chat_rub($est['commissioning']);
    $lines[] = "Ориентир срока до подачи/получения РНС: ~" . $est['months'] . " мес.";
    if ($est['expert']) {
      $lines[] = "По параметрам потребуется экспертиза ПД (" . implode(', ', $est['reasons']) . ").";
    } else {
      $lines[] = "По базовым параметрам экспертиза ПД не требуется (уточняется по ГПЗУ).";
    }
    $lines[] = "";
    $lines[] = "Оставьте телефон или кадастровый номер — инженер проверит ограничения участка и подготовит точную смету по этапам.";
    $ans = implode("\n", $lines);
    $calcUrl = '/kalkulyator-proektirovaniya/?area=' . (int)$parsed['area'] . '&floors=' . (int)$parsed['floors'] . '&type=' . urlencode($parsed['type']) . '&region=' . urlencode($parsed['region']);
    if (chat_sid_ok($sid)) chat_add($sid, 'bot', $ans, $data);
    echo json_encode(array(
      'ok'=>true,'mode'=>'calc','text'=>$ans,'ask_contact'=>true,
      'links'=>array(
        array('url'=>$calcUrl,'title'=>'Открыть этот расчёт в калькуляторе'),
        array('url'=>'/kalkulyator-byudzheta/','title'=>'Прикинуть бюджет строительства')
      )
    ), JSON_UNESCAPED_UNICODE);
    exit;
  }
}

// 3) Если клиент нажал «Рассчитать стоимость проекта» или спросил цену без указания площади
if (preg_match('/^(рассчитать стоимость проекта|сколько стоит проект\??|какая цена|сколько стоит рнс\??)$/ui', trim($question))) {
  $ans = "Посчитаю ориентир стоимости проекта, изысканий и РНС прямо здесь за 10 секунд.\n\n"
       . "Напишите 3 параметра: тип объекта (склад, магазин, производство, автосервис, офис, гостиница), примерную площадь в м² и регион (Москва, МО или другой).\n\n"
       . "Например: «склад 1200 м², 1 этаж, МО» — или сразу скиньте кадастровый номер участка.";
  if (chat_sid_ok($sid)) chat_add($sid, 'bot', $ans, $data);
  echo json_encode(array(
    'ok'=>true,'mode'=>'calc_prompt','text'=>$ans,'ask_contact'=>false,
    'links'=>array(array('url'=>'/kalkulyator-proektirovaniya/','title'=>'Калькулятор проектирования и РНС'))
  ), JSON_UNESCAPED_UNICODE);
  exit;
}


$found = chat_search($kb, $searchQ, 5);
$links = array();
foreach ($found as $f) {
  if (!empty($f['it']['url']) && $f['s'] >= 0.22 && $f['cov'] >= 0.5 && count($links) < 3) {
    $u = $f['it']['url'];
    $dup = false;
    foreach ($links as $l) if ($l['url'] === $u) $dup = true;
    // Заголовок режем по границе слова: обрыв на середине («…и не п»)
    // выглядит как ошибка вёрстки.
    if (!$dup) {
      $t = trim((string)$f['it']['q']);
      if (mb_strlen($t) > 64) {
        $cut = mb_substr($t, 0, 64);
        $sp = mb_strrpos($cut, ' ');
        if ($sp !== false && $sp > 30) $cut = mb_substr($cut, 0, $sp);
        $t = rtrim($cut, " ,.;:—-") . '…';
      }
      $links[] = array('url' => $u, 'title' => $t);
    }
  }
}

$userCount = 0;
foreach ($msgs as $m) if (isset($m['role']) && $m['role'] === 'user') $userCount++;
$askContact = ($userCount >= 2);

/* ── YandexGPT ───────────────────────────────────────────────────────────── */
/** Короткая запись об ошибке рядом с конфигом — вне корня сайта. */
function chat_log($msg) {
  $msg = trim(preg_replace('/\s+/u', ' ', strip_tags((string)$msg)));
  @file_put_contents(dirname($_SERVER['DOCUMENT_ROOT']) . '/chat-errors.log',
    '[' . date('Y-m-d H:i:s') . '] ' . mb_substr($msg, 0, 300) . "\n", FILE_APPEND | LOCK_EX);
}

function chat_yagpt($cfg, $system, $msgs) {
  $url   = !empty($cfg['yagpt_url']) ? $cfg['yagpt_url'] : 'https://llm.api.cloud.yandex.net/foundationModels/v1/completion';
  $model = !empty($cfg['yagpt_model']) ? $cfg['yagpt_model'] : 'yandexgpt-lite';
  $body = array(
    'modelUri' => 'gpt://' . $cfg['yagpt_folder'] . '/' . $model . '/latest',
    'completionOptions' => array('stream' => false, 'temperature' => 0.2, 'maxTokens' => '350'),
    'messages' => array_merge(array(array('role' => 'system', 'text' => $system)), $msgs),
  );
  $payload = json_encode($body, JSON_UNESCAPED_UNICODE);
  $headers = array(
    'Content-Type: application/json',
    'Authorization: Api-Key ' . $cfg['yagpt_key'],
    'x-folder-id: ' . $cfg['yagpt_folder'],
  );
  $res = false;
  if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt_array($ch, array(
      CURLOPT_POST => true,
      CURLOPT_HTTPHEADER => $headers,
      CURLOPT_POSTFIELDS => $payload,
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => 25,
    ));
    $res = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    if ($code != 200) {
      chat_log('HTTP ' . $code . ' ' . mb_substr((string)$res, 0, 300));
      $res = false;
    }
    curl_close($ch);
  }
  if ($res === false && ini_get('allow_url_fopen')) {
    $res = @file_get_contents($url, false, stream_context_create(array('http' => array(
      'method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $payload,
      'timeout' => 25, 'ignore_errors' => true,
    ))));
  }
  if (!$res) { chat_log('нет ответа от API (сеть, таймаут или отказ по ключу)'); return ''; }
  $j = json_decode($res, true);
  if (isset($j['error'])) {
    $e = $j['error'];
    chat_log('API: ' . (isset($e['message']) ? $e['message'] : json_encode($e, JSON_UNESCAPED_UNICODE)));
    return '';
  }
  $t = isset($j['result']['alternatives'][0]['message']['text']) ? $j['result']['alternatives'][0]['message']['text'] : '';
  return trim((string)$t);
}

$answer = '';
$mode = 'kb';

if (!empty($cfg['yagpt_key']) && !empty($cfg['yagpt_folder']) && $found) {
  $ref = '';
  foreach ($found as $i => $f) {
    $ref .= "\n[" . ($i + 1) . "] " . $f['it']['q'] . "\n" . mb_substr($f['it']['a'], 0, 900);
    if (!empty($f['it']['url'])) $ref .= "\nСтраница: " . $f['it']['url'];
    $ref .= "\n";
  }
  $system =
    "Ты — первичный консультант проектной компании «Сфера» на его сайте. Проектная компания проектирует объекты коммерческой недвижимости и получает разрешения на строительство в Москве, Московской и Тверской областях.\n" .
    "ПРАВИЛА:\n" .
    "1. Отвечай ТОЛЬКО по справке ниже. Если в справке нет ответа — честно скажи, что этот вопрос уточняет инженер, и предложи оставить телефон. Ничего не додумывай.\n" .
    "2. Никогда не называй конкретную стоимость, точные сроки по объекту, номера разрешений, законы и номера СП, которых нет в справке.\n" .
    "3. Не давай юридических гарантий и не обещай результат согласования.\n" .
    "4. Пиши по-русски, на «вы», 2–4 коротких предложения, без списков, без markdown и без эмодзи.\n" .
    "5. Ссылки в тексте не вставляй — их подставит сайт сам.\n" .
    "6. Если человек спрашивает про цену или сроки без указания площади — попроси написать тип объекта, площадь в м² и регион, чтобы посчитать ориентир прямо в чате, или предложи бесплатную проверку по кадастровому номеру.\n" .
    "СПРАВКА:" . $ref;

  $api = array();
  foreach ($msgs as $m) {
    $t = mb_substr(trim((string)$m['text']), 0, 600);
    if ($t === '') continue;
    $api[] = array('role' => (isset($m['role']) && $m['role'] === 'user') ? 'user' : 'assistant', 'text' => $t);
  }
  $answer = chat_yagpt($cfg, $system, $api);
  if ($answer !== '') $mode = 'ai';
}

// Резерв: ключа нет или API не ответил — отдаём готовый фрагмент базы знаний.
if ($answer === '') {
  // Без ИИ отвечаем самым близким готовым фрагментом базы знаний.
  $best = null;
  foreach ($found as $f) if ($f['cov'] >= 0.5) { $best = $f; break; }
  if ($best !== null && $best['s'] >= 0.30) {
    $answer = $best['it']['a'];
    if (mb_strlen($answer) > 700) $answer = mb_substr($answer, 0, 700) . '…';
  } else {
    $answer = 'Такого ответа у меня в материалах сайта нет — не буду угадывать. Этот вопрос быстрее решит инженер: оставьте телефон, и он перезвонит и разберёт вашу ситуацию.';
    $askContact = true;
    $links = array();
  }
}

if (chat_sid_ok($sid)) chat_add($sid, 'bot', $answer, $data);

echo json_encode(array(
  'ok' => true,
  'mode' => $mode,
  'text' => $answer,
  'links' => $links,
  'ask_contact' => $askContact,
), JSON_UNESCAPED_UNICODE);
