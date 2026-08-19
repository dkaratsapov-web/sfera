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

/* ── Приём контакта ──────────────────────────────────────────────────────── */
if ($action === 'lead') {
  if (!empty($data['website'])) { echo json_encode(array('ok'=>true)); exit; }   // honeypot
  if (empty($data['phone']) && empty($data['name'])) { http_response_code(400); echo json_encode(array('ok'=>false,'error'=>'empty')); exit; }
  $flag = sys_get_temp_dir() . '/lead_' . md5($ip);
  if (file_exists($flag) && (time() - filemtime($flag)) < 15) { http_response_code(429); echo json_encode(array('ok'=>false,'error'=>'too_many')); exit; }
  @touch($flag);
  $data['form'] = 'chat';
  sfera_lead_send($cfg, $data);
  echo json_encode(array('ok'=>true, 'text'=>$kb['leadDone']));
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

$limitErr = chat_limit($ip, isset($cfg['chat_daily_limit']) ? (int)$cfg['chat_daily_limit'] : 60);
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

$found = chat_search($kb, $searchQ, 5);
$links = array();
foreach ($found as $f) {
  if (!empty($f['it']['url']) && $f['s'] >= 0.22 && $f['cov'] >= 0.5 && count($links) < 3) {
    $u = $f['it']['url'];
    $dup = false;
    foreach ($links as $l) if ($l['url'] === $u) $dup = true;
    if (!$dup) $links[] = array('url' => $u, 'title' => mb_substr($f['it']['q'], 0, 80));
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
    'completionOptions' => array('stream' => false, 'temperature' => 0.2, 'maxTokens' => '450'),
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
    "6. Если человек спрашивает про цену или сроки своего объекта — объясни, от чего это зависит, и предложи бесплатный расчёт по телефону.\n" .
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

echo json_encode(array(
  'ok' => true,
  'mode' => $mode,
  'text' => $answer,
  'links' => $links,
  'ask_contact' => $askContact,
), JSON_UNESCAPED_UNICODE);
