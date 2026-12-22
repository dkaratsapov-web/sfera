<?php
// Сбор аналитики: Яндекс.Директ, Метрика, Вебмастер и заявки сайта → снапшоты вне корня.
// На публичные страницы сайта не влияет никак: сюда ходит только cron и админка.
//
// Режимы (POST, JSON):
//   {"action":"collect","key":"..."}  — забрать свежие данные (запускает cron)
//   {"action":"data","key":"..."}     — отдать сводку для страницы /admin/analytics/
//   {"action":"status","key":"..."}   — что настроено, что нет
//
// Ключи и токены — в <домашняя папка>/lead.config.php ВНЕ корня сайта:
//   'analytics_key'    => '...'   пароль для доступа к этим данным
//   'metrika_token'    => '...'   OAuth Яндекса с правом чтения Метрики
//   'metrika_counter'  => '110089691'
//   'direct_token'     => '...'   OAuth Яндекса с доступом к API Директа
//   'direct_login'     => '...'   логин рекламодателя (для агентского доступа)
//   'webmaster_token'  => '...'   OAuth Яндекса с правом чтения Вебмастера
// Данные складываются в <домашняя папка>/analytics/*.json — наружу не отдаются.

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(array('ok'=>false)); exit; }

// Снапшоты подросли вместе с числом срезов, а разбор JSON в массив PHP
// занимает в несколько раз больше места, чем сам файл.
if (function_exists('ini_set')) @ini_set('memory_limit', '512M');

// Фатальную ошибку PHP браузер видит как пустой пятисотый ответ, и понять
// по нему нечего. Отдаём её тем же JSON, что и всё остальное. Подробности —
// только когда ключ уже проверен: посторонним внутренности ни к чему.
$AUTHED = false;
// Подушка: когда память кончилась, её не хватает и на то, чтобы собрать
// сообщение об ошибке, — поэтому кусок держим занятым заранее и отпускаем
// в обработчике. Без этого ответ уходит пустым, как оно и было.
$FATAL_RESERVE = str_repeat('x', 262144);
register_shutdown_function(function () {
  global $AUTHED, $FATAL_RESERVE;
  $FATAL_RESERVE = null;
  $e = error_get_last();
  if (!$e || !in_array($e['type'], array(E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR), true)) return;
  if (!headers_sent()) { http_response_code(500); header('Content-Type: application/json; charset=utf-8'); }
  $msg = $AUTHED
    ? $e['message'] . ' — ' . basename($e['file']) . ':' . $e['line']
    : 'server error';
  echo '{"ok":false,"error":' . json_encode($msg, JSON_UNESCAPED_UNICODE) . '}';
});

require_once __DIR__ . '/lead-send.php';
$cfg = sfera_lead_config();

$raw  = file_get_contents('php://input', false, null, 0, 20000);
$data = json_decode($raw, true);
if (!is_array($data)) $data = $_POST;
$action = isset($data['action']) ? (string)$data['action'] : '';

$HOME = dirname($_SERVER['DOCUMENT_ROOT']);
$DIR  = $HOME . '/analytics';

/* ── доступ ──────────────────────────────────────────────────────────────── */
// Пускаем двумя путями: по входу через Яндекс (та же подписанная кука, что
// у страниц админки) либо по ключу из конфига — он остаётся запасной дверью
// и нужен сбору по расписанию, который никуда не «входит».
$key = isset($cfg['analytics_key']) ? (string)$cfg['analytics_key'] : '';
$byKey = $key !== '' && isset($data['key']) && hash_equals($key, (string)$data['key']);
$byUser = '';
$authLib = __DIR__ . '/admin/auth-lib.php';
if (!$byKey && is_readable($authLib)) {
  require_once $authLib;
  $byUser = sfera_admin_user();
}
if (!$byKey && $byUser === '') {
  http_response_code(403);
  echo json_encode(array('ok'=>false,'error'=>'forbidden'), JSON_UNESCAPED_UNICODE);
  exit;
}
$AUTHED = true;

/* ── вспомогательное ─────────────────────────────────────────────────────── */
function a_log($msg) {
  global $HOME;
  $msg = trim(preg_replace('/\s+/u', ' ', strip_tags((string)$msg)));
  @file_put_contents($HOME . '/analytics-errors.log',
    '[' . date('Y-m-d H:i:s') . '] ' . mb_substr($msg, 0, 400) . "\n", FILE_APPEND | LOCK_EX);
}

function a_read($name, $def = array()) {
  global $DIR;
  $f = $DIR . '/' . $name . '.json';
  if (!file_exists($f)) return $def;
  $d = json_decode(file_get_contents($f), true);
  return is_array($d) ? $d : $def;
}

function a_write($name, $data) {
  global $DIR;
  if (!is_dir($DIR)) @mkdir($DIR, 0750, true);
  @file_put_contents($DIR . '/' . $name . '.json',
    json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX);
  // Крупные хранилища сопровождаем счётчиком: узнать их размер потом можно
  // будет, не разбирая сам файл.
  if (in_array($name, array('history', 'daily', 'wordstat'), true) && is_array($data)) {
    $c = a_read('counts', array());
    $c[$name] = count($data);
    @file_put_contents($DIR . '/counts.json', json_encode($c), LOCK_EX);
  }
}

/**
 * Чтение с потолком по размеру. История нужна только для сравнения с прошлым
 * сбором, и если она успела разрастись сверх разумного, лучше начать её
 * заново, чем уронить сбор нехваткой памяти.
 */
function a_read_capped($name, $maxMb, $def = array()) {
  global $DIR;
  $f = $DIR . '/' . $name . '.json';
  if (file_exists($f) && filesize($f) > $maxMb * 1048576) {
    a_log('Хранилище ' . $name . ' разрослось до ' . round(filesize($f) / 1048576) . ' МБ — начинаем заново');
    return $def;
  }
  return a_read($name, $def);
}

/** Сколько записей в хранилище — по счётчику, без чтения самого файла. */
function a_count($name) {
  global $DIR;
  $c = a_read('counts', array());
  if (isset($c[$name])) return (int)$c[$name];
  $f = $DIR . '/' . $name . '.json';
  if (!file_exists($f)) return 0;
  return null; // счётчика ещё нет — появится после ближайшего сбора
}

/** HTTP-запрос с таймаутом. Возвращает array(код, тело). */
function a_http($url, $opts = array()) {
  $method  = isset($opts['method']) ? $opts['method'] : 'GET';
  $headers = isset($opts['headers']) ? $opts['headers'] : array();
  $body    = isset($opts['body']) ? $opts['body'] : null;
  // Минуты хватает почти всем, но у Вебмастера история запросов за три
  // месяца считается на его стороне дольше — ему нужен свой запас.
  $tmo     = isset($opts['timeout']) ? (int)$opts['timeout'] : 60;
  if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt_array($ch, array(
      CURLOPT_CUSTOMREQUEST => $method,
      CURLOPT_HTTPHEADER => $headers,
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => $tmo,
      CURLOPT_ENCODING => '',
    ));
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    $res = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    /* «HTTP 0» означает, что ответа не было вообще: не разрешилось имя,
       не поднялось соединение, истёк таймаут. Без текста ошибки это
       сообщение бесполезно — его невозможно отличить от проблемы
       с токеном, поэтому причину запоминаем и показываем наверху. */
    if ($res === false || $code === 0) {
      $err = curl_error($ch);
      if ($err === '') $err = 'ответа нет';
      a_http_error($err . ' (' . parse_url($url, PHP_URL_HOST) . ')');
      a_log('curl: ' . $err . ' ' . $url);
    } else {
      a_http_error('');
    }
    curl_close($ch);
    return array($code, $res === false ? '' : $res);
  }
  $ctx = stream_context_create(array('http' => array(
    'method' => $method, 'header' => implode("\r\n", $headers),
    'content' => $body, 'timeout' => $tmo, 'ignore_errors' => true,
  )));
  $res = @file_get_contents($url, false, $ctx);
  $code = 0;
  if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) $code = (int)$m[1];
  return array($code, $res === false ? '' : $res);
}

function a_days($n) {
  $out = array();
  for ($i = $n; $i >= 1; $i--) $out[] = date('Y-m-d', strtotime('-' . $i . ' day'));
  return $out;
}

/* ── Расшифровка ответа с ошибкой: код + что именно сказал Яндекс ────────── */
// Без этого в логе оставалось «запрос не прошёл», и приходилось лезть на
// сервер за analytics-errors.log. Токены сюда не попадают: разбирается только
// тело ответа API.
/** Последняя сетевая ошибка: записывается в a_http, читается в a_why. */
function a_http_error($set = null) {
  static $last = '';
  if ($set !== null) { $last = (string)$set; return $last; }
  return $last;
}

function a_why($prefix, $body) {
  // Код 0 — это не ответ сервера, а его отсутствие: причину знает только curl.
  if (strpos($prefix, 'HTTP 0') !== false) {
    $e = a_http_error();
    if ($e !== '') return $prefix . ' — соединение не состоялось: ' . $e;
  }
  $j = json_decode((string)$body, true);
  $msg = '';
  if (is_array($j)) {
    foreach (array('message', 'error_message', 'error_description', 'error') as $k) {
      if (!empty($j[$k]) && is_string($j[$k])) { $msg = $j[$k]; break; }
    }
    if ($msg === '' && !empty($j['error']['error_string'])) $msg = $j['error']['error_string'];
    if ($msg === '' && !empty($j['error']['error_detail'])) $msg = $j['error']['error_detail'];
  }
  if ($msg === '') $msg = trim(preg_replace('/\s+/u', ' ', strip_tags((string)$body)));
  $msg = mb_substr($msg, 0, 160);
  return $msg === '' ? $prefix : $prefix . ' — ' . $msg;
}

/* ── Яндекс.Директ: отчёты по кампаниям и по ключевым фразам ─────────────── */
// Один запрос — один тип отчёта. Кампании нужны для сводки и графиков,
// фразы — чтобы видеть, на что именно уходит бюджет внутри кампании.
/* ── Правки в Директе ──────────────────────────────────────────────────────
   Агент работает полуавтоматом: предлагает, вы соглашаетесь, он идёт
   и меняет. Поэтому здесь не «любое действие по API», а короткий список
   операций с проверками: деньги легко потерять одной опечаткой в нуле.

   Правила, которые нельзя обойти:
     - только операции из белого списка, остальное отклоняется;
     - бюджет не ниже 300 ₽ и не больше чем вдвое от текущего за раз;
     - ставка не выше 3000 ₽;
     - прежнее значение сохраняется, чтобы можно было вернуть как было.
*/

function a_direct_api($cfg, $service, $method, $params) {
  if (empty($cfg['direct_token'])) return array('ok' => false, 'error' => 'нет direct_token');
  $url = 'https://api.direct.yandex.com/json/v5/' . $service;
  $headers = array(
    'Authorization: Bearer ' . $cfg['direct_token'],
    'Accept-Language: ru',
    'Content-Type: application/json; charset=utf-8',
  );
  if (!empty($cfg['direct_login'])) $headers[] = 'Client-Login: ' . $cfg['direct_login'];
  list($code, $body) = a_http($url, array(
    'method' => 'POST', 'headers' => $headers,
    'body' => json_encode(array('method' => $method, 'params' => $params), JSON_UNESCAPED_UNICODE),
  ));
  $j = json_decode((string)$body, true);
  if ($code !== 200 || !is_array($j)) {
    a_log('Директ/запись HTTP ' . $code . ' ' . mb_substr((string)$body, 0, 200));
    return array('ok' => false, 'error' => 'HTTP ' . $code);
  }
  if (isset($j['error'])) {
    $e = $j['error'];
    $msg = (isset($e['error_string']) ? $e['error_string'] : '')
         . (isset($e['error_detail']) ? ': ' . $e['error_detail'] : '');
    a_log('Директ/запись отказ: ' . $msg);
    return array('ok' => false, 'error' => $msg !== '' ? $msg : 'отказ API');
  }
  return array('ok' => true, 'result' => isset($j['result']) ? $j['result'] : array());
}

/* Поиск объекта по названию: сначала точное совпадение, потом по вхождению.
   Агент называет кампании и группы словами из отчётов и может слегка
   переписать название — на этом месте нельзя быть буквоедом. Но если
   названия не дано вовсе, подставляем объект только когда он единственный:
   угадывать, какую из пяти групп правим, недопустимо. */
function a_direct_pick($list, $field, $want) {
  $want = mb_strtolower(trim((string)$want));
  if ($want === '') return count($list) === 1 ? $list[0] : null;
  foreach ($list as $x) {
    if (isset($x[$field]) && mb_strtolower($x[$field]) === $want) return $x;
  }
  foreach ($list as $x) {
    if (isset($x[$field]) && mb_strpos(mb_strtolower($x[$field]), $want) !== false) return $x;
  }
  return null;
}

/** Строковый аргумент команды: имя может быть по-русски или по-английски. */
function a_direct_arg($a, $keys) {
  foreach ($keys as $k) if (isset($a[$k]) && $a[$k] !== '') return (string)$a[$k];
  return '';
}

/** Числовой аргумент: агент пишет «1 500» и «1500,5» — оба варианта наши. */
function a_direct_num($a, $keys) {
  foreach ($keys as $k) {
    if (isset($a[$k]) && $a[$k] !== '') {
      return (float)str_replace(array(' ', ' ', ','), array('', '', '.'), $a[$k]);
    }
  }
  return null;
}

/* Пределы правок. Согласие владельца снимает запрет на саму операцию,
   но не отменяет границ: опечатка в нуле стоит денег, а согласие даётся
   на смысл правки, не на конкретное число внутри неё. */
function a_direct_limits($cfg) {
  return array(
    'bid_max'    => !empty($cfg['direct_max_bid'])    ? (float)$cfg['direct_max_bid']    : 3000,
    'budget_min' => !empty($cfg['direct_min_budget']) ? (float)$cfg['direct_min_budget'] : 300,
    'ops_day'    => !empty($cfg['direct_max_ops'])    ? (int)$cfg['direct_max_ops']      : 20,
  );
}

/** Кампания по названию: агент оперирует именами, а API — номерами. */
function a_direct_campaign($cfg, $name) {
  $r = a_direct_api($cfg, 'campaigns', 'get', array(
    'SelectionCriteria' => array('States' => array('ON', 'OFF', 'SUSPENDED')),
    'FieldNames' => array('Id', 'Name', 'State', 'Status', 'DailyBudget', 'NegativeKeywords'),
  ));
  if (empty($r['ok'])) return $r;
  $list = isset($r['result']['Campaigns']) ? $r['result']['Campaigns'] : array();
  $c = a_direct_pick($list, 'Name', $name);
  if ($c === null) return array('ok' => false, 'error' => 'кампания «' . $name . '» не найдена');
  return array('ok' => true, 'campaign' => $c);
}

/** Группа внутри кампании. */
function a_direct_group($cfg, $campaign, $group) {
  $c = a_direct_campaign($cfg, $campaign);
  if (empty($c['ok'])) return $c;
  $r = a_direct_api($cfg, 'adgroups', 'get', array(
    'SelectionCriteria' => array('CampaignIds' => array($c['campaign']['Id'])),
    'FieldNames' => array('Id', 'Name', 'CampaignId', 'RegionIds', 'NegativeKeywords', 'Status', 'Type'),
  ));
  if (empty($r['ok'])) return $r;
  $list = isset($r['result']['AdGroups']) ? $r['result']['AdGroups'] : array();
  $g = a_direct_pick($list, 'Name', $group);
  if ($g === null) {
    return array('ok' => false, 'error' => 'группа «' . $group . '» в кампании «'
                 . $c['campaign']['Name'] . '» не найдена');
  }
  return array('ok' => true, 'campaign' => $c['campaign'], 'group' => $g);
}

/** Фраза: по номеру либо по тексту внутри кампании (и группы, если названа). */
function a_direct_keyword($cfg, $campaign, $phrase, $group, $id) {
  $fields = array('Id', 'Keyword', 'AdGroupId', 'CampaignId', 'State', 'Status',
                  'Bid', 'ContextBid', 'StrategyPriority');
  if ((int)$id > 0) {
    $r = a_direct_api($cfg, 'keywords', 'get', array(
      'SelectionCriteria' => array('Ids' => array((int)$id)), 'FieldNames' => $fields,
    ));
    if (empty($r['ok'])) return $r;
    if (empty($r['result']['Keywords'][0])) {
      return array('ok' => false, 'error' => 'фраза № ' . (int)$id . ' не найдена');
    }
    return array('ok' => true, 'keyword' => $r['result']['Keywords'][0]);
  }
  $c = a_direct_campaign($cfg, $campaign);
  if (empty($c['ok'])) return $c;
  $crit = array('CampaignIds' => array($c['campaign']['Id']));
  if ($group !== '') {
    $g = a_direct_group($cfg, $campaign, $group);
    if (empty($g['ok'])) return $g;
    $crit = array('AdGroupIds' => array($g['group']['Id']));
  }
  // Аккаунт небольшой, страницу не листаем: если фраз станет больше предела,
  // Директ скажет об этом в LimitedBy, и это будет видно в журнале.
  $r = a_direct_api($cfg, 'keywords', 'get', array('SelectionCriteria' => $crit,
                                                   'FieldNames' => $fields));
  if (empty($r['ok'])) return $r;
  $list = isset($r['result']['Keywords']) ? $r['result']['Keywords'] : array();
  $k = a_direct_pick($list, 'Keyword', $phrase);
  if ($k === null) {
    return array('ok' => false, 'error' => 'фраза «' . $phrase . '» в кампании «'
                 . $c['campaign']['Name'] . '» не найдена');
  }
  return array('ok' => true, 'keyword' => $k, 'campaign' => $c['campaign']);
}

/** Объявление: по номеру либо единственное в названной группе. */
function a_direct_ad($cfg, $a) {
  $fields = array('Id', 'AdGroupId', 'CampaignId', 'State', 'Status', 'Type');
  $textFields = array('Title', 'Title2', 'Text', 'Href', 'Mobile', 'DisplayUrlPath');
  $id = (int)a_direct_num($a, array('объявление', 'ad', 'id'));
  if ($id > 0) {
    $r = a_direct_api($cfg, 'ads', 'get', array(
      'SelectionCriteria' => array('Ids' => array($id)),
      'FieldNames' => $fields, 'TextAdFieldNames' => $textFields,
    ));
    if (empty($r['ok'])) return $r;
    if (empty($r['result']['Ads'][0])) {
      return array('ok' => false, 'error' => 'объявление № ' . $id . ' не найдено');
    }
    return array('ok' => true, 'ad' => $r['result']['Ads'][0]);
  }
  $camp = a_direct_arg($a, array('кампания', 'campaign'));
  $grp  = a_direct_arg($a, array('группа', 'group'));
  if ($camp === '') return array('ok' => false, 'error' => 'нужен номер объявления или кампания с группой');
  $g = a_direct_group($cfg, $camp, $grp);
  if (empty($g['ok'])) return $g;
  $r = a_direct_api($cfg, 'ads', 'get', array(
    'SelectionCriteria' => array('AdGroupIds' => array($g['group']['Id']),
                                 'States' => array('ON', 'OFF', 'SUSPENDED')),
    'FieldNames' => $fields, 'TextAdFieldNames' => $textFields,
  ));
  if (empty($r['ok'])) return $r;
  $list = isset($r['result']['Ads']) ? $r['result']['Ads'] : array();
  if (count($list) !== 1) {
    return array('ok' => false, 'error' => 'в группе «' . $g['group']['Name'] . '» объявлений '
                 . count($list) . ' — укажите объявление номером');
  }
  return array('ok' => true, 'ad' => $list[0], 'group' => $g['group']);
}

/**
 * Ставка на фразе. Основной путь — keywords.update. Если Директ ответит, что
 * так это поле не меняется, пробуем службу bids и пишем об этом в журнал:
 * молча подменять метод нельзя, иначе потом не понять, что происходило.
 */
function a_direct_bid_set($cfg, $id, $bid, $ctx) {
  $kw = array('Id' => (int)$id);
  if ($bid !== null) $kw['Bid'] = (int)round($bid * 1000000);
  if ($ctx !== null) $kw['ContextBid'] = (int)round($ctx * 1000000);
  $r = a_direct_api($cfg, 'keywords', 'update', array('Keywords' => array($kw)));
  if (!empty($r['ok'])) return $r;
  $first = $r['error'];
  $b = array('KeywordId' => (int)$id);
  if ($bid !== null) $b['Bid'] = (int)round($bid * 1000000);
  if ($ctx !== null) $b['ContextBid'] = (int)round($ctx * 1000000);
  a_log('Директ: ставка через keywords.update не прошла (' . $first . '), пробуем bids.set');
  $r2 = a_direct_api($cfg, 'bids', 'set', array('Bids' => array($b)));
  if (empty($r2['ok'])) return array('ok' => false, 'error' => $first . '; bids.set: ' . $r2['error']);
  return $r2;
}

/** Разбор команды агента: «budget_set кампания=... значение=...». */
function a_direct_parse($line) {
  $line = trim($line);
  if (!preg_match('/^([a-z_]+)\s*(.*)$/u', $line, $m)) return null;
  $cmd = array('op' => $m[1], 'args' => array());
  if (preg_match_all('/([a-zA-Zа-яё_0-9]+)\s*=\s*(?:"([^"]*)"|«([^»]*)»|(\S+))/u', $m[2], $mm, PREG_SET_ORDER)) {
    foreach ($mm as $x) {
      $val = $x[2] !== '' ? $x[2] : ($x[3] !== '' ? $x[3] : $x[4]);
      $cmd['args'][mb_strtolower($x[1])] = $val;
    }
  }
  return $cmd;
}

/**
 * Исполнение команды. Возвращает, что именно сделано, как было до того и
 * команду возврата — без этого откат невозможен, а значит и доверять
 * такому агенту нельзя.
 *
 * Разрешено всё, что перечислено ниже, и только оно: опечатка в названии
 * операции не должна превращаться в неизвестно что. Границы (минимальный
 * бюджет, максимальная ставка, длина текстов) остаются и после согласия
 * владельца: он соглашается со смыслом правки, а не с числом внутри неё.
 */
function a_direct_apply($cfg, $cmd) {
  $op = isset($cmd['op']) ? $cmd['op'] : '';
  $a = isset($cmd['args']) ? $cmd['args'] : array();
  $lim = a_direct_limits($cfg);
  $name = a_direct_arg($a, array('кампания', 'campaign'));
  $grp  = a_direct_arg($a, array('группа', 'group'));
  $phr  = a_direct_arg($a, array('фраза', 'keyword', 'phrase'));
  $kid  = (int)a_direct_num($a, array('фраза_id', 'keyword_id'));

  /* ── кампании ───────────────────────────────────────────────────────── */

  if ($op === 'budget_set') {
    $value = a_direct_num($a, array('значение', 'value', 'бюджет', 'budget'));
    if ($name === '') return array('ok' => false, 'error' => 'не указана кампания');
    if ($value === null) return array('ok' => false, 'error' => 'не указано значение');
    if ($value < $lim['budget_min']) {
      return array('ok' => false, 'error' => 'дневной бюджет ниже ' . round($lim['budget_min'])
                   . ' ₽ — отклонено');
    }
    $c = a_direct_campaign($cfg, $name);
    if (empty($c['ok'])) return $c;
    $was = isset($c['campaign']['DailyBudget']['Amount'])
         ? $c['campaign']['DailyBudget']['Amount'] / 1000000 : null;
    if ($was !== null && $value > $was * 2) {
      return array('ok' => false, 'error' => 'больше чем вдвое от нынешних ' . round($was)
                   . ' ₽ — такие скачки делаем руками');
    }
    $r = a_direct_api($cfg, 'campaigns', 'update', array('Campaigns' => array(array(
      'Id' => $c['campaign']['Id'],
      'DailyBudget' => array('Amount' => (int)round($value * 1000000), 'Mode' => 'STANDARD'),
    ))));
    if (empty($r['ok'])) return $r;
    return array('ok' => true,
      'done' => 'дневной бюджет кампании «' . $c['campaign']['Name'] . '» — ' . round($value) . ' ₽',
      'was' => $was === null ? '' : round($was) . ' ₽',
      'undo' => $was === null ? null : array('op' => 'budget_set',
                                             'args' => array('кампания' => $c['campaign']['Name'],
                                                             'значение' => (string)round($was))));
  }

  if ($op === 'campaign_pause' || $op === 'campaign_resume') {
    if ($name === '') return array('ok' => false, 'error' => 'не указана кампания');
    $c = a_direct_campaign($cfg, $name);
    if (empty($c['ok'])) return $c;
    $method = $op === 'campaign_pause' ? 'suspend' : 'resume';
    $r = a_direct_api($cfg, 'campaigns', $method,
                      array('SelectionCriteria' => array('Ids' => array($c['campaign']['Id']))));
    if (empty($r['ok'])) return $r;
    return array('ok' => true,
      'done' => ($op === 'campaign_pause' ? 'остановлена' : 'запущена')
                . ' кампания «' . $c['campaign']['Name'] . '»',
      'was' => isset($c['campaign']['State']) ? $c['campaign']['State'] : '',
      'undo' => array('op' => $op === 'campaign_pause' ? 'campaign_resume' : 'campaign_pause',
                      'args' => array('кампания' => $c['campaign']['Name'])));
  }

  if ($op === 'negative_add' || $op === 'negative_set') {
    $words = a_direct_arg($a, array('слова', 'words'));
    if ($name === '') return array('ok' => false, 'error' => 'не указана кампания');
    if ($op === 'negative_add' && $words === '') return array('ok' => false, 'error' => 'не указаны слова');
    $c = a_direct_campaign($cfg, $name);
    if (empty($c['ok'])) return $c;
    $had = isset($c['campaign']['NegativeKeywords']['Items'])
         ? $c['campaign']['NegativeKeywords']['Items'] : array();
    $res = a_direct_words($had, $words, $op);
    if (!empty($res['error'])) return array('ok' => false, 'error' => $res['error']);
    $r = a_direct_api($cfg, 'campaigns', 'update', array('Campaigns' => array(array(
      'Id' => $c['campaign']['Id'],
      'NegativeKeywords' => array('Items' => $res['full']),
    ))));
    if (empty($r['ok'])) return $r;
    return array('ok' => true,
      'done' => $op === 'negative_add'
              ? 'минус-слова в кампанию «' . $c['campaign']['Name'] . '»: ' . implode(', ', $res['added'])
              : 'список минус-слов кампании «' . $c['campaign']['Name'] . '» — ' . count($res['full']) . ' шт.',
      'was' => count($had) . ' шт.',
      'undo' => array('op' => 'negative_set',
                      'args' => array('кампания' => $c['campaign']['Name'],
                                      'слова' => implode('; ', $had))));
  }

  /* ── группы ─────────────────────────────────────────────────────────── */

  if ($op === 'group_negative_add' || $op === 'group_negative_set') {
    $words = a_direct_arg($a, array('слова', 'words'));
    if ($name === '' || $grp === '') return array('ok' => false, 'error' => 'нужны кампания и группа');
    $g = a_direct_group($cfg, $name, $grp);
    if (empty($g['ok'])) return $g;
    $had = isset($g['group']['NegativeKeywords']['Items'])
         ? $g['group']['NegativeKeywords']['Items'] : array();
    $res = a_direct_words($had, $words, $op === 'group_negative_add' ? 'negative_add' : 'negative_set');
    if (!empty($res['error'])) return array('ok' => false, 'error' => $res['error']);
    $r = a_direct_api($cfg, 'adgroups', 'update', array('AdGroups' => array(array(
      'Id' => $g['group']['Id'],
      'NegativeKeywords' => array('Items' => $res['full']),
    ))));
    if (empty($r['ok'])) return $r;
    return array('ok' => true,
      'done' => 'минус-слова в группу «' . $g['group']['Name'] . '» кампании «'
                . $g['campaign']['Name'] . '»: ' . implode(', ', $res['added']),
      'was' => count($had) . ' шт.',
      'undo' => array('op' => 'group_negative_set',
                      'args' => array('кампания' => $g['campaign']['Name'],
                                      'группа' => $g['group']['Name'],
                                      'слова' => implode('; ', $had))));
  }

  if ($op === 'group_regions_set') {
    $regions = a_direct_arg($a, array('регионы', 'regions'));
    if ($name === '' || $grp === '') return array('ok' => false, 'error' => 'нужны кампания и группа');
    $ids = array();
    foreach (preg_split('/[^0-9-]+/', $regions) as $x) {
      if ($x !== '' && $x !== '-') $ids[] = (int)$x;
    }
    if (!$ids) return array('ok' => false, 'error' => 'регионы задаются номерами Директа, через запятую');
    $g = a_direct_group($cfg, $name, $grp);
    if (empty($g['ok'])) return $g;
    $had = isset($g['group']['RegionIds']) ? $g['group']['RegionIds'] : array();
    $r = a_direct_api($cfg, 'adgroups', 'update', array('AdGroups' => array(array(
      'Id' => $g['group']['Id'], 'RegionIds' => $ids,
    ))));
    if (empty($r['ok'])) return $r;
    return array('ok' => true,
      'done' => 'регионы группы «' . $g['group']['Name'] . '» — ' . implode(', ', $ids),
      'was' => implode(', ', $had),
      'undo' => $had ? array('op' => 'group_regions_set',
                             'args' => array('кампания' => $g['campaign']['Name'],
                                             'группа' => $g['group']['Name'],
                                             'регионы' => implode(',', $had))) : null);
  }

  /* ── фразы ──────────────────────────────────────────────────────────── */

  if ($op === 'bid_set' || $op === 'bid_context_set') {
    $value = a_direct_num($a, array('ставка', 'bid', 'значение', 'value'));
    if ($value === null) return array('ok' => false, 'error' => 'не указана ставка');
    if ($value < 1) return array('ok' => false, 'error' => 'ставка ниже рубля — отклонено');
    if ($value > $lim['bid_max']) {
      return array('ok' => false, 'error' => 'ставка выше ' . round($lim['bid_max'])
                   . ' ₽ — такие ставки ставим руками');
    }
    if ($phr === '' && $kid <= 0) return array('ok' => false, 'error' => 'не указана фраза');
    $k = a_direct_keyword($cfg, $name, $phr, $grp, $kid);
    if (empty($k['ok'])) return $k;
    $kw = $k['keyword'];
    $search = $op === 'bid_set';
    $wasRaw = $search
            ? (isset($kw['Bid']) ? $kw['Bid'] / 1000000 : null)
            : (isset($kw['ContextBid']) ? $kw['ContextBid'] / 1000000 : null);
    if ($wasRaw !== null && $wasRaw > 0 && $value > $wasRaw * 3) {
      return array('ok' => false, 'error' => 'больше чем втрое от нынешних ' . round($wasRaw, 2)
                   . ' ₽ — такой скачок делаем руками');
    }
    $r = a_direct_bid_set($cfg, $kw['Id'], $search ? $value : null, $search ? null : $value);
    if (empty($r['ok'])) return $r;
    return array('ok' => true,
      'done' => ($search ? 'ставка на поиске' : 'ставка в сетях') . ' по фразе «' . $kw['Keyword']
                . '» — ' . round($value, 2) . ' ₽',
      'was' => $wasRaw === null ? '' : round($wasRaw, 2) . ' ₽',
      'undo' => $wasRaw === null ? null : array('op' => $op,
                                                'args' => array('фраза_id' => (string)$kw['Id'],
                                                                'ставка' => (string)round($wasRaw, 2))));
  }

  if ($op === 'keyword_pause' || $op === 'keyword_resume') {
    if ($phr === '' && $kid <= 0) return array('ok' => false, 'error' => 'не указана фраза');
    $k = a_direct_keyword($cfg, $name, $phr, $grp, $kid);
    if (empty($k['ok'])) return $k;
    $method = $op === 'keyword_pause' ? 'suspend' : 'resume';
    $r = a_direct_api($cfg, 'keywords', $method,
                      array('SelectionCriteria' => array('Ids' => array($k['keyword']['Id']))));
    if (empty($r['ok'])) return $r;
    return array('ok' => true,
      'done' => ($op === 'keyword_pause' ? 'остановлена' : 'запущена')
                . ' фраза «' . $k['keyword']['Keyword'] . '»',
      'was' => isset($k['keyword']['State']) ? $k['keyword']['State'] : '',
      'undo' => array('op' => $op === 'keyword_pause' ? 'keyword_resume' : 'keyword_pause',
                      'args' => array('фраза_id' => (string)$k['keyword']['Id'])));
  }

  if ($op === 'keyword_add') {
    $gid = (int)a_direct_num($a, array('группа_id', 'group_id'));
    if ($phr === '') return array('ok' => false, 'error' => 'не указана фраза');
    $gname = '';
    if ($gid <= 0) {
      if ($name === '' || $grp === '') return array('ok' => false, 'error' => 'нужны кампания и группа');
      $g = a_direct_group($cfg, $name, $grp);
      if (empty($g['ok'])) return $g;
      $gid = $g['group']['Id'];
      $gname = $g['group']['Name'];
    }
    $add = array('AdGroupId' => $gid, 'Keyword' => $phr);
    $bid = a_direct_num($a, array('ставка', 'bid'));
    if ($bid !== null) {
      if ($bid < 1 || $bid > $lim['bid_max']) return array('ok' => false, 'error' => 'ставка вне границ');
      $add['Bid'] = (int)round($bid * 1000000);
    }
    $r = a_direct_api($cfg, 'keywords', 'add', array('Keywords' => array($add)));
    if (empty($r['ok'])) return $r;
    $newId = isset($r['result']['AddResults'][0]['Id']) ? $r['result']['AddResults'][0]['Id'] : 0;
    return array('ok' => true,
      'done' => 'добавлена фраза «' . $phr . '»' . ($gname !== '' ? ' в группу «' . $gname . '»' : ''),
      'was' => 'фразы не было',
      'undo' => $newId ? array('op' => 'keyword_delete',
                               'args' => array('фраза_id' => (string)$newId)) : null);
  }

  if ($op === 'keyword_delete') {
    if ($phr === '' && $kid <= 0) return array('ok' => false, 'error' => 'не указана фраза');
    $k = a_direct_keyword($cfg, $name, $phr, $grp, $kid);
    if (empty($k['ok'])) return $k;
    $kw = $k['keyword'];
    $r = a_direct_api($cfg, 'keywords', 'delete',
                      array('SelectionCriteria' => array('Ids' => array($kw['Id']))));
    if (empty($r['ok'])) return $r;
    $back = array('группа_id' => (string)$kw['AdGroupId'], 'фраза' => $kw['Keyword']);
    if (isset($kw['Bid'])) $back['ставка'] = (string)round($kw['Bid'] / 1000000, 2);
    return array('ok' => true,
      'done' => 'удалена фраза «' . $kw['Keyword'] . '»',
      'was' => 'ставка ' . (isset($kw['Bid']) ? round($kw['Bid'] / 1000000, 2) . ' ₽' : '—'),
      'undo' => array('op' => 'keyword_add', 'args' => $back));
  }

  /* ── объявления ─────────────────────────────────────────────────────── */

  if ($op === 'ad_text_set') {
    $r0 = a_direct_ad($cfg, $a);
    if (empty($r0['ok'])) return $r0;
    $ad = $r0['ad'];
    if (empty($ad['TextAd'])) {
      return array('ok' => false, 'error' => 'это не текстово-графическое объявление — правим руками');
    }
    $old = $ad['TextAd'];
    $set = array();
    $map = array(
      'Title'  => array('заголовок', 'title', 'заголовок1'),
      'Title2' => array('заголовок2', 'title2'),
      'Text'   => array('текст', 'text'),
      'Href'   => array('ссылка', 'href'),
    );
    // Пределы Директа на длину: заголовок 56, второй 30, текст 81.
    $max = array('Title' => 56, 'Title2' => 30, 'Text' => 81);
    foreach ($map as $field => $keys) {
      $v = a_direct_arg($a, $keys);
      if ($v === '') continue;
      if (isset($max[$field]) && mb_strlen($v) > $max[$field]) {
        return array('ok' => false, 'error' => $field . ': ' . mb_strlen($v) . ' знаков, предел '
                     . $max[$field]);
      }
      $set[$field] = $v;
    }
    if (!$set) return array('ok' => false, 'error' => 'не указано, что менять в объявлении');
    $r = a_direct_api($cfg, 'ads', 'update', array('Ads' => array(array(
      'Id' => $ad['Id'], 'TextAd' => $set,
    ))));
    if (empty($r['ok'])) return $r;
    $backArgs = array('объявление' => (string)$ad['Id']);
    $rus = array('Title' => 'заголовок', 'Title2' => 'заголовок2', 'Text' => 'текст', 'Href' => 'ссылка');
    $parts = array();
    foreach ($set as $field => $v) {
      $parts[] = $rus[$field] . ': ' . $v;
      if (isset($old[$field])) $backArgs[$rus[$field]] = $old[$field];
    }
    $wasParts = array();
    foreach ($set as $field => $v) {
      $wasParts[] = $rus[$field] . ': ' . (isset($old[$field]) ? $old[$field] : '—');
    }
    return array('ok' => true,
      'done' => 'объявление № ' . $ad['Id'] . ' — ' . implode('; ', $parts)
                . '. Правка уходит на модерацию Яндекса: пока её не пройдут, показы идут по старому тексту.',
      'was' => implode('; ', $wasParts),
      'undo' => count($backArgs) > 1 ? array('op' => 'ad_text_set', 'args' => $backArgs) : null);
  }

  if ($op === 'ad_pause' || $op === 'ad_resume') {
    $r0 = a_direct_ad($cfg, $a);
    if (empty($r0['ok'])) return $r0;
    $ad = $r0['ad'];
    $method = $op === 'ad_pause' ? 'suspend' : 'resume';
    $r = a_direct_api($cfg, 'ads', $method,
                      array('SelectionCriteria' => array('Ids' => array($ad['Id']))));
    if (empty($r['ok'])) return $r;
    return array('ok' => true,
      'done' => ($op === 'ad_pause' ? 'остановлено' : 'запущено') . ' объявление № ' . $ad['Id'],
      'was' => isset($ad['State']) ? $ad['State'] : '',
      'undo' => array('op' => $op === 'ad_pause' ? 'ad_resume' : 'ad_pause',
                      'args' => array('объявление' => (string)$ad['Id'])));
  }

  return array('ok' => false, 'error' => 'операция «' . $op . '» не входит в список разрешённых');
}

/**
 * Сборка списка минус-слов. Директ принимает только полный набор: отправить
 * одни новые — значит стереть все прежние. Поэтому дополнение и замена
 * считаются здесь, в одном месте, а не в каждой операции по-своему.
 */
function a_direct_words($had, $words, $mode) {
  $list = array_values(array_filter(array_map('trim', preg_split('/[,;\n]+/u', (string)$words))));
  if ($mode === 'negative_set') {
    return array('full' => $list, 'added' => $list, 'error' => '');
  }
  if (!$list) return array('error' => 'список слов пуст');
  if (count($list) > 30) return array('error' => 'больше тридцати слов за раз — разбейте');
  $full = $had;
  $added = array();
  foreach ($list as $w) {
    $dup = false;
    foreach ($full as $h) if (mb_strtolower($h) === mb_strtolower($w)) { $dup = true; break; }
    if (!$dup) { $full[] = $w; $added[] = $w; }
  }
  if (!$added) return array('error' => 'эти слова уже в минусах');
  if (count($full) > 1000) return array('error' => 'минус-слов и так под предел');
  return array('full' => $full, 'added' => $added, 'error' => '');
}

/**
 * Кусок промпта про исполнимые команды. Держим его в одном месте: синтаксис
 * разбирает a_direct_parse, и если здесь написать иначе, агент начнёт
 * выдавать строки, которые отклоняются на подходе.
 */
function a_direct_ops_help() {
  return "В конце каждого блока добавь строку КОМАНДА. Если шаг выполняется одной из операций "
    . "ниже — запиши её ровно в этом виде, одной строкой. Если нет — напиши «КОМАНДА: руками».\n"
    . "Кампания:\n"
    . "budget_set кампания=\"точное название\" значение=1500 — дневной бюджет, в рублях;\n"
    . "campaign_pause кампания=\"...\" — остановить; campaign_resume кампания=\"...\" — запустить;\n"
    . "negative_add кампания=\"...\" слова=\"слово; другое\" — минус-слова к уже имеющимся.\n"
    . "Группа:\n"
    . "group_negative_add кампания=\"...\" группа=\"...\" слова=\"...\" — минус-слова группы;\n"
    . "group_regions_set кампания=\"...\" группа=\"...\" регионы=\"213,1\" — регионы показа номерами.\n"
    . "Фраза:\n"
    . "bid_set кампания=\"...\" фраза=\"точный текст фразы\" ставка=35 — ставка на поиске;\n"
    . "bid_context_set кампания=\"...\" фраза=\"...\" ставка=12 — ставка в сетях;\n"
    . "keyword_pause кампания=\"...\" фраза=\"...\" — остановить фразу; keyword_resume — вернуть;\n"
    . "keyword_add кампания=\"...\" группа=\"...\" фраза=\"новая фраза\" ставка=20 — добавить;\n"
    . "keyword_delete кампания=\"...\" фраза=\"...\" — удалить фразу.\n"
    . "Объявление:\n"
    . "ad_text_set объявление=12345 заголовок=\"...\" заголовок2=\"...\" текст=\"...\" — правка текста "
    . "(заголовок до 56 знаков, второй до 30, текст до 81; номер объявления бери из данных, "
    . "а если его там нет — вместо номера укажи кампания=\"...\" группа=\"...\", это сработает, "
    . "только когда в группе одно объявление);\n"
    . "ad_pause объявление=12345 — остановить объявление; ad_resume — вернуть.\n"
    . "Других операций нет: любая иная строка в КОМАНДА будет отклонена. Названия кампаний, групп "
    . "и фраз бери дословно из данных, не сокращай и не переводи. Границы: бюджет не ниже 300 ₽ и не "
    . "больше чем вдвое за раз, ставка не выше 3000 ₽ и не больше чем втрое за раз, не более "
    . "тридцати минус-слов за одну команду. Не предлагай того, что в эти границы не влезает.";
}

function a_direct_report($cfg, $from, $to, $type, $fields) {
  if (empty($cfg['direct_token'])) return array('ok' => false, 'error' => 'нет direct_token');
  $url = !empty($cfg['direct_api']) ? $cfg['direct_api'] : 'https://api.direct.yandex.com/json/v5/reports';
  $req = array('params' => array(
    'SelectionCriteria' => array('DateFrom' => $from, 'DateTo' => $to),
    'FieldNames' => $fields,
    'ReportName' => 'sfera-' . strtolower($type) . '-' . $from . '-' . $to,
    'ReportType' => $type,
    'DateRangeType' => 'CUSTOM_DATE',
    'Format' => 'TSV',
    'IncludeVAT' => 'YES',
    'IncludeDiscount' => 'NO',
  ));
  $headers = array(
    'Authorization: Bearer ' . $cfg['direct_token'],
    'Accept-Language: ru',
    'processingMode: auto',
    'returnMoneyInMicros: false',
    'skipReportHeader: true',
    'skipColumnHeader: false',
    'skipReportSummary: true',
    'Content-Type: application/json; charset=utf-8',
  );
  if (!empty($cfg['direct_login'])) $headers[] = 'Client-Login: ' . $cfg['direct_login'];

  // Директ на тяжёлые отчёты отвечает 201/202 «встал в очередь» и просит
  // повторить тот же запрос. Имя отчёта постоянное, поэтому повтор забирает
  // уже готовый результат, а не плодит новые задания.
  $payload = json_encode($req, JSON_UNESCAPED_UNICODE);
  $tries = 0; $code = 0; $body = ''; $limited = 0;
  while ($tries < 6) {
    list($code, $body) = a_http($url, array('method' => 'POST', 'headers' => $headers, 'body' => $payload));
    /* «Превышен лимит запросов метода» — не отказ, а просьба подождать.
       Сбор идёт четырьмя отчётами подряд, и Директ не всегда успевает их
       развести по времени; без паузы часть срезов просто не доезжает, и в
       кабинете оказываются неполные цифры. */
    if ($code === 400 && $limited < 3
        && (strpos((string)$body, 'лимит запросов') !== false
            || strpos((string)$body, 'Request limit') !== false)) {
      $limited++;
      a_log('Директ ' . $type . ': лимит запросов, пауза ' . ($limited * 10) . ' с');
      sleep($limited * 10);
      continue;
    }
    if ($code !== 201 && $code !== 202) break;
    $tries++;
    sleep($tries < 3 ? 3 : 6);
  }
  if ($code === 201 || $code === 202) {
    a_log('Директ ' . $type . ': отчёт всё ещё в очереди после ' . $tries . ' попыток');
    return array('ok' => false, 'error' => 'отчёт готовится на стороне Директа, придёт со следующим сбором');
  }
  if ($code !== 200) { a_log('Директ ' . $type . ' HTTP ' . $code . ' ' . mb_substr($body, 0, 200)); return array('ok' => false, 'error' => a_why('HTTP ' . $code, $body)); }

  $rows = array();
  $lines = preg_split('/\r?\n/', trim($body));
  $head = array_map('trim', explode("\t", array_shift($lines)));
  $idx = array_flip($head);
  foreach ($lines as $l) {
    if ($l === '') continue;
    $c = explode("\t", $l);
    $g = function ($k) use ($c, $idx) { return isset($idx[$k], $c[$idx[$k]]) ? $c[$idx[$k]] : ''; };
    $row = array();
    foreach ($fields as $f) $row[$f] = $g($f);
    $row['_num'] = array(
      'impressions' => (int)$g('Impressions'),
      'clicks' => (int)$g('Clicks'),
      'cost' => (float)str_replace(',', '.', $g('Cost')),
      'conversions' => (int)$g('Conversions'),
    );
    $rows[] = $row;
  }
  return array('ok' => true, 'rows' => $rows);
}

function a_direct($cfg, $from, $to) {
  $r = a_direct_report($cfg, $from, $to, 'CAMPAIGN_PERFORMANCE_REPORT',
    array('Date', 'CampaignId', 'CampaignName', 'Impressions', 'Clicks', 'Cost', 'Conversions'));
  if (empty($r['ok'])) return $r;
  $rows = array();
  foreach ($r['rows'] as $x) {
    $rows[] = array_merge(array(
      'date' => $x['Date'],
      'campaign_id' => $x['CampaignId'],
      'campaign' => $x['CampaignName'],
    ), $x['_num']);
  }
  return array('ok' => true, 'rows' => $rows);
}

// Ключевые фразы и группы объявлений. Отдельный отчёт: он тяжелее и нужен
// только для среза внутри кампании, поэтому ошибки здесь не роняют сбор.
function a_direct_criteria($cfg, $from, $to) {
  $r = a_direct_report($cfg, $from, $to, 'CRITERIA_PERFORMANCE_REPORT',
    array('Date', 'CampaignName', 'AdGroupName', 'Criterion', 'Impressions', 'Clicks', 'Cost', 'Conversions'));
  if (empty($r['ok'])) return $r;
  $rows = array();
  foreach ($r['rows'] as $x) {
    $rows[] = array_merge(array(
      'date' => $x['Date'],
      'campaign' => $x['CampaignName'],
      'group' => $x['AdGroupName'],
      'phrase' => $x['Criterion'],
    ), $x['_num']);
  }
  return array('ok' => true, 'rows' => $rows);
}

// Площадки РСЯ. Именно здесь утекает бюджет: показы идут на сайтах, которые
// к теме отношения не имеют, и увидеть это можно только отдельным отчётом —
// в разрезе кампаний площадка не видна.
function a_direct_placements($cfg, $from, $to) {
  /* Тип отчёта — CUSTOM_REPORT. Отдельного «отчёта по площадкам» в API
     Директа нет: допустимые типы — ACCOUNT, CAMPAIGN, ADGROUP, AD,
     CRITERIA, CUSTOM и SEARCH_QUERY. Поле Placement разрешено только
     в CUSTOM_REPORT (в CRITERIA его нет вовсе). Раньше здесь стоял
     выдуманный PLACEMENT_PERFORMANCE_REPORT, и запрос падал — а падал
     он молча, поэтому таблица площадок просто всегда была пустой. */
  $r = a_direct_report($cfg, $from, $to, 'CUSTOM_REPORT',
    array('Date', 'CampaignName', 'Placement', 'AdNetworkType',
          'Impressions', 'Clicks', 'Cost', 'Conversions'));
  if (empty($r['ok'])) return $r;
  $rows = array();
  foreach ($r['rows'] as $x) {
    $rows[] = array_merge(array(
      'date' => $x['Date'],
      'campaign' => $x['CampaignName'],
      'placement' => $x['Placement'],
      'network' => $x['AdNetworkType'],
    ), $x['_num']);
  }
  return array('ok' => true, 'rows' => $rows);
}

/* ── Модель атрибуции ─────────────────────────────────────────────────────
   Метрика считает источник визита по выбранной модели: кому засчитать
   человека, который пришёл по рекламе, а заявку оставил через неделю с
   прямого захода. В интерфейсе Метрики по умолчанию стоит автоматическая
   модель, и кабинет обязан считать так же — иначе цифры здесь и там
   расходятся, а доверия к отчёту нет.

   Беда в том, что набор моделей у Метрики менялся: старые «первый переход»,
   «последний значимый» и «последний переход из Директа» выведены, запросы
   по ним отдают ближайшие аналоги. Поэтому имя модели не зашито: кабинет
   один раз спрашивает у самой Метрики, какие из них она принимает, и
   запоминает первую подошедшую. Если автоматическая недоступна, сбор не
   падает — он откатывается на следующую по списку и честно пишет, по какой
   модели посчитано.
   ───────────────────────────────────────────────────────────────────────── */

/** Кандидаты по убыванию желаемости: первый принятый и станет рабочим. */
function a_attr_candidates() {
  return array(
    array('code' => 'automatic',                  'title' => 'автоматическая'),
    array('code' => 'cross_device_last_significant', 'dim' => 'crossDeviceLastSignificant',
          'title' => 'последний значимый, кросс-девайс'),
    array('code' => 'lastsign', 'dim' => 'lastsign', 'title' => 'последний значимый переход'),
  );
}

function a_attr_file() { global $DIR; return $DIR . '/attribution.json'; }

/** Префикс имени группировки для модели: ym:s:<префикс>TrafficSource. */
function a_attr_dim_prefix($code) {
  foreach (a_attr_candidates() as $c) {
    if ($c['code'] === $code) return isset($c['dim']) ? $c['dim'] : $c['code'];
  }
  return $code;
}

/** Имя группировки с атрибуцией: a_dim('TrafficSource') → ym:s:automaticTrafficSource. */
function a_dim($suffix, $cfg = null) {
  $code = a_attr_code($cfg);
  return 'ym:s:' . a_attr_dim_prefix($code) . $suffix;
}

/** Параметры запроса, задающие модель. Отдельно от имени: метрики целей
    (ym:s:goalXreaches) модель в имени не несут, им нужен параметр. */
function a_attr_param($cfg = null) {
  return array('attribution' => a_attr_code($cfg));
}

/**
 * Какая модель используется. Проверка идёт не чаще раза в неделю: ответ
 * площадки не меняется от запроса к запросу, а лишние обращения съедают
 * лимит метода.
 */
function a_attr_code($cfg = null, $force = false) {
  static $code = null;
  if ($code !== null && !$force) return $code;

  $f = a_attr_file();
  if (!$force && is_readable($f)) {
    $j = json_decode((string)file_get_contents($f), true);
    if (isset($j['code']) && isset($j['checked'])
        && strtotime($j['checked']) > time() - 7 * 86400) {
      $code = $j['code'];
      return $code;
    }
  }
  if ($cfg === null || empty($cfg['metrika_token'])) {
    // Без токена проверить нечего: отдаём то, что сохранено, иначе последний
    // кандидат — он поддерживается дольше всех.
    $saved = is_readable($f) ? json_decode((string)file_get_contents($f), true) : null;
    $code = isset($saved['code']) ? $saved['code'] : 'lastsign';
    return $code;
  }
  $probe = a_attr_probe($cfg);
  $code = $probe['code'];
  return $code;
}

/** Спросить у Метрики, какую модель она принимает. */
function a_attr_probe($cfg) {
  $counter = !empty($cfg['metrika_counter']) ? $cfg['metrika_counter'] : '110089691';
  $base = !empty($cfg['metrika_api']) ? $cfg['metrika_api'] : 'https://api-metrika.yandex.net/stat/v1/data';
  $day = date('Y-m-d', time() - 86400);
  $tried = array();
  $chosen = null;

  // Если модель задана в конфиге — проверяем только её: это осознанный выбор
  // владельца, и подменять его молча нельзя.
  $list = a_attr_candidates();
  if (!empty($cfg['metrika_attribution'])) {
    $want = (string)$cfg['metrika_attribution'];
    $only = array();
    foreach ($list as $c) if ($c['code'] === $want) $only[] = $c;
    if (!$only) $only[] = array('code' => $want, 'title' => $want);
    $list = array_merge($only, $list);
  }

  foreach ($list as $c) {
    if (isset($tried[$c['code']])) continue;
    $q = array(
      'ids' => $counter, 'date1' => $day, 'date2' => $day, 'limit' => 1, 'lang' => 'ru',
      'dimensions' => 'ym:s:' . (isset($c['dim']) ? $c['dim'] : $c['code']) . 'TrafficSource',
      'metrics' => 'ym:s:visits',
      'attribution' => $c['code'],
    );
    list($code, $body) = a_http($base . '?' . http_build_query($q),
      array('headers' => array('Authorization: OAuth ' . $cfg['metrika_token'])));
    $tried[$c['code']] = $code === 200 ? 'принята' : ('HTTP ' . $code . ' ' . mb_substr(a_why('', $body), 0, 90));
    if ($code === 200) { $chosen = $c; break; }
    a_log('Атрибуция ' . $c['code'] . ': ' . $tried[$c['code']]);
  }
  if (!$chosen) {
    $all = a_attr_candidates();
    $chosen = $all[count($all) - 1];
  }
  /* Если модель сменилась, уже собранные дни посчитаны по прежней. Молчать
     об этом нельзя: половина истории в одной логике, половина в другой — и
     сравнение периодов начнёт врать. */
  $prev = a_read('attribution', array());
  $was = isset($prev['code']) ? $prev['code'] : '';
  $data = array('code' => $chosen['code'], 'title' => $chosen['title'],
                'checked' => date('c'), 'tried' => $tried);
  if ($was !== '' && $was !== $chosen['code']) {
    $data['changed_from'] = $was;
    $data['changed_at'] = date('c');
    a_log('Атрибуция сменилась: ' . $was . ' → ' . $chosen['code']);
  }
  a_write('attribution', $data);
  a_log('Атрибуция: ' . $chosen['code']);
  return $data;
}

/** Что показать в интерфейсе: код, название и когда проверяли. */
function a_attr_info($cfg = null) {
  $code = a_attr_code($cfg);
  $f = a_attr_file();
  $j = is_readable($f) ? json_decode((string)file_get_contents($f), true) : null;
  if (!is_array($j)) $j = array();
  $title = isset($j['title']) ? $j['title'] : '';
  if ($title === '') {
    foreach (a_attr_candidates() as $c) if ($c['code'] === $code) $title = $c['title'];
  }
  return array('code' => $code, 'title' => $title !== '' ? $title : $code,
               'checked' => isset($j['checked']) ? $j['checked'] : '',
               'changed_from' => isset($j['changed_from']) ? $j['changed_from'] : '',
               'tried' => isset($j['tried']) ? $j['tried'] : array());
}

/* ── Яндекс.Метрика: визиты, отказы и цели по дням ───────────────────────── */
function a_metrika($cfg, $from, $to) {
  if (empty($cfg['metrika_token'])) return array('ok' => false, 'error' => 'нет metrika_token');
  $counter = !empty($cfg['metrika_counter']) ? $cfg['metrika_counter'] : '110089691';
  $base = !empty($cfg['metrika_api']) ? $cfg['metrika_api'] : 'https://api-metrika.yandex.net/stat/v1/data';
  $out = array();

  $last = '';
  // Метрика отвечает 400 «Запрос слишком сложный», когда на срезе много строк:
  // например, дата × полный URL на выросшем сайте. В этом случае просим у неё
  // выборку вместо полного пересчёта — цифры чуть грубее, но срез есть.
  $ask = function ($params, $retry = true) use ($base, $cfg, $counter, &$last, &$ask) {
    $q = array_merge(array('ids' => $counter, 'date1' => '', 'date2' => '', 'limit' => 500, 'lang' => 'ru',
                           'attribution' => a_attr_code($cfg)), $params);
    list($code, $body) = a_http($base . '?' . http_build_query($q),
      array('headers' => array('Authorization: OAuth ' . $cfg['metrika_token'])));
    if ($code === 400 && $retry && strpos((string)$body, 'слишком сложн') !== false) {
      a_log('Метрика: запрос слишком сложный, повтор с выборкой');
      $params['accuracy'] = '0.1';
      return $ask($params, false);
    }
    if ($code !== 200) { a_log('Метрика HTTP ' . $code . ' ' . mb_substr($body, 0, 200)); $last = a_why('HTTP ' . $code, $body); return null; }
    $j = json_decode($body, true);
    return is_array($j) ? $j : null;
  };

  // Тяжёлые срезы с двумя измерениями собираем по одному дню: запрос на день
  // простой и проходит всегда, а склеенный за неделю упирается в лимит.
  $askByDay = function ($params, $key1, $key2) use ($ask, $from, $to) {
    $rows = array();
    for ($d = $from; $d <= $to; $d = date('Y-m-d', strtotime($d . ' +1 day'))) {
      $one = $ask(array_merge($params, array('date1' => $d, 'date2' => $d)));
      if (!$one || empty($one['data'])) continue;
      foreach ($one['data'] as $r) {
        $r['_date'] = $d;
        $rows[] = $r;
      }
      if ($d === $to) break;
    }
    return $rows;
  };

  $byDay = $ask(array('date1' => $from, 'date2' => $to, 'dimensions' => 'ym:s:date',
                      'metrics' => 'ym:s:visits,ym:s:users,ym:s:bounceRate,ym:s:avgVisitDurationSeconds',
                      'sort' => 'ym:s:date'));
  if ($byDay === null) return array('ok' => false, 'error' => $last !== '' ? $last : 'запрос не прошёл');
  foreach ($byDay['data'] as $r) {
    $out['days'][] = array('date' => $r['dimensions'][0]['name'],
                           'visits' => (int)$r['metrics'][0], 'users' => (int)$r['metrics'][1],
                           'bounce' => round($r['metrics'][2], 1), 'duration' => (int)$r['metrics'][3]);
  }

  $bySource = $ask(array('date1' => $from, 'date2' => $to, 'dimensions' => a_dim('TrafficSource', $cfg),
                         'metrics' => 'ym:s:visits,ym:s:bounceRate', 'sort' => '-ym:s:visits'));
  if ($bySource) foreach ($bySource['data'] as $r) {
    $out['sources'][] = array('source' => $r['dimensions'][0]['name'],
                              'visits' => (int)$r['metrics'][0], 'bounce' => round($r['metrics'][1], 1));
  }

  /* Достижения целей по дням. Без них «заявки» в кабинете — это только наш
     журнал форм: он не знает ни звонков, ни визитов, где человек вернулся
     позже. Метрика считает по своей модели, и сверять надо именно с ней. */
  $goals = a_metrika_goal_list($cfg);
  if ($goals) {
    $out['goals'] = array();
    foreach ($goals as $g) $out['goals'][] = array('id' => $g['id'], 'name' => $g['name']);
    // Метрик в одном запросе ограниченное число, поэтому цели идут пачками.
    $chunk = array();
    foreach ($goals as $g) $chunk[] = $g;
    $packs = array_chunk($chunk, 8);
    foreach ($packs as $pack) {
      $metrics = array();
      foreach ($pack as $g) $metrics[] = 'ym:s:goal' . $g['id'] . 'reaches';
      $r = $ask(array('date1' => $from, 'date2' => $to, 'dimensions' => 'ym:s:date',
                      'metrics' => implode(',', $metrics), 'sort' => 'ym:s:date', 'limit' => 400));
      if (!$r || empty($r['data'])) continue;
      foreach ($r['data'] as $row) {
        $date = $row['dimensions'][0]['name'];
        foreach ($pack as $i => $g) {
          $n = isset($row['metrics'][$i]) ? (int)$row['metrics'][$i] : 0;
          if ($n === 0) continue;
          $out['goals_by_day'][] = array('date' => $date, 'id' => $g['id'],
                                         'name' => $g['name'], 'reaches' => $n);
        }
      }
    }
  }

  $byPage = $ask(array('date1' => $from, 'date2' => $to, 'dimensions' => 'ym:pv:URLPathFull',
                       'metrics' => 'ym:pv:pageviews,ym:pv:users', 'sort' => '-ym:pv:pageviews', 'limit' => 40));
  if ($byPage) foreach ($byPage['data'] as $r) {
    $out['pages'][] = array('page' => $r['dimensions'][0]['name'],
                            'views' => (int)$r['metrics'][0], 'users' => (int)$r['metrics'][1]);
  }

  // Те же срезы, но с датой: без них произвольный период на странице собрать
  // не из чего — суммы выше посчитаны только за период сбора.
  $srcRows = $askByDay(array('dimensions' => a_dim('TrafficSource', $cfg),
                             'metrics' => 'ym:s:visits,ym:s:bounceRate',
                             'sort' => '-ym:s:visits', 'limit' => 100), 'source', 'date');
  foreach ($srcRows as $r) {
    $out['sources_by_day'][] = array('date' => $r['_date'],
                                     'source' => $r['dimensions'][0]['name'],
                                     'visits' => (int)$r['metrics'][0], 'bounce' => round($r['metrics'][1], 1));
  }

  /* Визиты по меткам площадок. Дзен, VC, посевы и боты помечены utm_source,
     и только по этому срезу видно, что внешняя площадка реально приводит
     людей. Без него канал живёт на ощущениях: тексты выходят, а есть ли с
     них хоть один переход — не знает никто. */
  $utmRows = $askByDay(array('dimensions' => 'ym:s:UTMSource',
                             'metrics' => 'ym:s:visits,ym:s:bounceRate',
                             'sort' => '-ym:s:visits', 'limit' => 60), 'utm', 'date');
  foreach ($utmRows as $r) {
    $name = isset($r['dimensions'][0]['name']) ? $r['dimensions'][0]['name'] : '';
    if ($name === '' || $name === 'Не определено') continue;
    $out['utm_by_day'][] = array('date' => $r['_date'], 'source' => $name,
                                 'visits' => (int)$r['metrics'][0],
                                 'bounce' => round($r['metrics'][1], 1));
  }

  $pageRows = $askByDay(array('dimensions' => 'ym:pv:URLPathFull',
                              'metrics' => 'ym:pv:pageviews,ym:pv:users',
                              'sort' => '-ym:pv:pageviews', 'limit' => 300), 'page', 'date');
  foreach ($pageRows as $r) {
    $out['pages_by_day'][] = array('date' => $r['_date'],
                                   'page' => $r['dimensions'][0]['name'],
                                   'views' => (int)$r['metrics'][0], 'users' => (int)$r['metrics'][1]);
  }
  return array('ok' => true, 'data' => $out);
}


/* ── Яндекс.Вебмастер: показы, клики, позиции и состояние индексации ─────── */
function a_webmaster($cfg, $from, $to) {
  if (empty($cfg['webmaster_token'])) return array('ok' => false, 'error' => 'нет webmaster_token');
  $base = !empty($cfg['webmaster_api']) ? rtrim($cfg['webmaster_api'], '/') : 'https://api.webmaster.yandex.net/v4';
  $h = array('Authorization: OAuth ' . $cfg['webmaster_token'], 'Accept: application/json');

  $last = '';
  $get = function ($url) use ($h, &$last) {
    $o = array('headers' => $h, 'timeout' => 150);
    list($code, $body) = a_http($url, $o);
    /* Код 0 — ответа не было. Это бывает плавающим: сеть хостинга, DNS,
       обрыв на стороне площадки, а на тяжёлых срезах — просто нехватка
       времени. Одна повторная попытка стоит пары секунд и закрывает
       большую часть таких случаев; если и она не прошла, сообщаем
       причину, а не голый «HTTP 0». */
    if ($code === 0) {
      sleep(3);
      list($code, $body) = a_http($url, $o);
    }
    if ($code !== 200) { a_log('Вебмастер HTTP ' . $code . ' ' . mb_substr($body, 0, 200)); $last = a_why('HTTP ' . $code, $body); return null; }
    $j = json_decode($body, true);
    return is_array($j) ? $j : null;
  };

  $me = $get($base . '/user/');
  if (!$me || empty($me['user_id'])) return array('ok' => false, 'error' => $last !== '' ? $last : 'не получил user_id');
  $uid = $me['user_id'];

  $hosts = $get($base . '/user/' . $uid . '/hosts/');
  $list = isset($hosts['hosts']) ? $hosts['hosts'] : (is_array($hosts) ? $hosts : array());
  $want = !empty($cfg['webmaster_host']) ? $cfg['webmaster_host'] : 'проектирование-под-ключ.рф';
  $host = null;
  foreach ($list as $x) {
    $u = (isset($x['unicode_host_url']) ? $x['unicode_host_url'] : '') . (isset($x['ascii_host_url']) ? $x['ascii_host_url'] : '');
    if (mb_strpos($u, $want) !== false) { $host = $x; break; }
  }
  if (!$host && count($list)) $host = $list[0];
  if (!$host) return array('ok' => false, 'error' => 'в аккаунте нет подтверждённых сайтов');
  $H = $base . '/user/' . $uid . '/hosts/' . $host['host_id'];
  $range = 'date_from=' . $from . '&date_to=' . $to;

  $out = array('host' => isset($host['unicode_host_url']) ? $host['unicode_host_url'] : $host['host_id']);

  $sum = $get($H . '/summary/');
  if ($sum) $out['summary'] = array(
    'sqi' => isset($sum['sqi']) ? (int)$sum['sqi'] : null,
    'searchable' => isset($sum['searchable_pages_count']) ? (int)$sum['searchable_pages_count'] : null,
    'excluded' => isset($sum['excluded_pages_count']) ? (int)$sum['excluded_pages_count'] : null,
    'problems' => isset($sum['site_problems']) ? $sum['site_problems'] : array(),
  );

  $qi = 'query_indicator=TOTAL_SHOWS&query_indicator=TOTAL_CLICKS&query_indicator=AVG_SHOW_POSITION';
  $hist = $get($H . '/search-queries/all/history/?' . $range . '&' . $qi);
  if ($hist && isset($hist['indicators'])) {
    $days = array();
    foreach ($hist['indicators'] as $name => $points) {
      foreach ($points as $pt) {
        $d = substr($pt['date'], 0, 10);
        if (!isset($days[$d])) $days[$d] = array('date' => $d);
        $key = $name === 'TOTAL_SHOWS' ? 'shows' : ($name === 'TOTAL_CLICKS' ? 'clicks' : 'pos');
        $days[$d][$key] = $name === 'AVG_SHOW_POSITION' ? round((float)$pt['value'], 1) : (int)$pt['value'];
      }
    }
    ksort($days);
    $out['days'] = array_values($days);
  }

  $pop = $get($H . '/search-queries/popular/?' . $range . '&order_by=TOTAL_SHOWS&' . $qi . '&limit=30');
  if ($pop && isset($pop['queries'])) {
    $out['queries'] = array();
    foreach ($pop['queries'] as $q) {
      $i = isset($q['indicators']) ? $q['indicators'] : array();
      $shows = isset($i['TOTAL_SHOWS']) ? (int)$i['TOTAL_SHOWS'] : 0;
      $clicks = isset($i['TOTAL_CLICKS']) ? (int)$i['TOTAL_CLICKS'] : 0;
      $out['queries'][] = array(
        'query' => isset($q['query_text']) ? $q['query_text'] : '',
        'shows' => $shows, 'clicks' => $clicks,
        'ctr' => $shows ? round(100 * $clicks / $shows, 2) : null,
        'pos' => isset($i['AVG_SHOW_POSITION']) ? round((float)$i['AVG_SHOW_POSITION'], 1) : null,
      );
    }
  }

  $ins = $get($H . '/search-urls/in-search/history/?' . $range);
  if ($ins && isset($ins['history'])) {
    $out['in_search'] = array();
    foreach ($ins['history'] as $pt) {
      $out['in_search'][] = array('date' => substr($pt['date'], 0, 10), 'value' => (int)$pt['value']);
    }
  }

  $diag = $get($H . '/diagnostics/');
  if ($diag && isset($diag['problems'])) {
    $out['problems'] = array();
    foreach ($diag['problems'] as $pr) {
      if (isset($pr['state']) && $pr['state'] !== 'PRESENT') continue;
      $out['problems'][] = array('severity' => isset($pr['severity']) ? $pr['severity'] : '',
                                 'type' => isset($pr['problem_type']) ? $pr['problem_type'] : '');
    }
  }

  // итоги периода
  $sh = 0; $cl = 0; $pw = 0;
  foreach ((isset($out['days']) ? $out['days'] : array()) as $d) {
    $sh += isset($d['shows']) ? $d['shows'] : 0;
    $cl += isset($d['clicks']) ? $d['clicks'] : 0;
    if (isset($d['pos'], $d['shows'])) $pw += $d['pos'] * $d['shows'];
  }
  $out['total'] = array('shows' => $sh, 'clicks' => $cl,
                        'ctr' => $sh ? round(100 * $cl / $sh, 2) : null,
                        'pos' => $sh ? round($pw / $sh, 1) : null);
  return array('ok' => true, 'data' => $out);
}

/* ── Заявки сайта: разбираем лог, который пишет lead-send.php ────────────── */
function a_leads($from, $to) {
  global $HOME;
  $f = $HOME . '/leads.log';
  if (!file_exists($f)) return array('ok' => false, 'error' => 'нет leads.log');
  $rows = array();
  $fh = fopen($f, 'r');
  while (($line = fgets($fh)) !== false) {
    if (!preg_match('/^\[(\d{4}-\d{2}-\d{2}) [\d:]+\]\s*(.*)$/u', trim($line), $m)) continue;
    $date = $m[1];
    if ($date < $from || $date > $to) continue;
    $rec = array('date' => $date, 'form' => '', 'page' => '', 'utm_campaign' => '', 'utm_source' => '', 'phone' => '');
    foreach (explode('|', $m[2]) as $part) {
      $part = trim($part);
      if (strpos($part, ':') === false) continue;
      list($k, $v) = array_map('trim', explode(':', $part, 2));
      if ($k === 'Форма') $rec['form'] = $v;
      elseif ($k === 'Страница') $rec['page'] = $v;
      elseif ($k === 'Телефон') $rec['phone'] = $v;
      elseif ($k === 'utm_campaign') $rec['utm_campaign'] = $v;
      elseif ($k === 'utm_source') $rec['utm_source'] = $v;
    }
    $rows[] = $rec;
  }
  fclose($fh);
  return array('ok' => true, 'rows' => $rows);
}

/* ── правила: то, что должно бросаться в глаза ───────────────────────────── */
function a_rules($snap, $prev) {
  $out = array();
  $add = function ($level, $title, $text) use (&$out) {
    $out[] = array('level' => $level, 'title' => $title, 'text' => $text);
  };

  $d = isset($snap['direct']['total']) ? $snap['direct']['total'] : null;
  $l = isset($snap['leads']['total']) ? (int)$snap['leads']['total'] : 0;

  if ($d && $d['cost'] > 0 && $l === 0) {
    $add('bad', 'Расход есть, заявок нет',
      'За период потрачено ' . round($d['cost']) . ' ₽ и получено ' . $d['clicks'] .
      ' кликов, но ни одной заявки в логе. Проверьте формы и цели в Метрике.');
  }
  if ($d && $l > 0) {
    $cpl = $d['cost'] / $l;
    $prevCpl = ($prev && !empty($prev['direct']['total']['cost']) && !empty($prev['leads']['total']))
      ? $prev['direct']['total']['cost'] / $prev['leads']['total'] : null;
    if ($prevCpl && $cpl > $prevCpl * 1.4) {
      $add('bad', 'Заявка подорожала',
        'Стоимость заявки ' . round($cpl) . ' ₽ против ' . round($prevCpl) . ' ₽ в прошлом периоде.');
    } elseif ($prevCpl && $cpl < $prevCpl * 0.75) {
      $add('good', 'Заявка подешевела',
        'Стоимость заявки ' . round($cpl) . ' ₽ против ' . round($prevCpl) . ' ₽ в прошлом периоде.');
    }
  }
  if (!empty($snap['direct']['campaigns'])) {
    foreach ($snap['direct']['campaigns'] as $c) {
      if ($c['cost'] >= 3000 && $c['leads'] === 0) {
        $add('bad', 'Кампания без заявок: ' . $c['campaign'],
          'Потрачено ' . round($c['cost']) . ' ₽, кликов ' . $c['clicks'] . ', заявок нет.');
      }
      if ($c['clicks'] >= 50 && $c['impressions'] > 0 && ($c['clicks'] / $c['impressions']) < 0.02) {
        $add('warn', 'Низкий CTR: ' . $c['campaign'],
          'CTR ' . round(100 * $c['clicks'] / $c['impressions'], 2) . ' % — объявления не отвечают запросу.');
      }
    }
  }
  if (!empty($snap['metrika']['total']['bounce']) && $snap['metrika']['total']['bounce'] > 40) {
    $add('warn', 'Высокий отказ',
      'Отказы ' . $snap['metrika']['total']['bounce'] . ' % — стоит посмотреть, с каких кампаний идёт трафик.');
  }
  if (!empty($snap['search']['summary'])) {
    $sm = $snap['search']['summary'];
    $psm = isset($prev['search']['summary']) ? $prev['search']['summary'] : null;
    if ($psm && isset($sm['searchable'], $psm['searchable'])) {
      $d = $sm['searchable'] - $psm['searchable'];
      if ($d <= -3) $add('bad', 'Страниц в поиске стало меньше',
        'Было ' . $psm['searchable'] . ', стало ' . $sm['searchable'] . '. Стоит посмотреть, что выпало.');
      elseif ($d >= 3) $add('good', 'Страниц в поиске больше',
        'Было ' . $psm['searchable'] . ', стало ' . $sm['searchable'] . '.');
    }
    $pr = isset($sm['problems']) ? $sm['problems'] : array();
    $fatal = (isset($pr['FATAL']) ? (int)$pr['FATAL'] : 0) + (isset($pr['CRITICAL']) ? (int)$pr['CRITICAL'] : 0);
    if ($fatal > 0) $add('bad', 'Вебмастер видит критичные проблемы',
      'Фатальных и критичных: ' . $fatal . '. Раздел «Диагностика» в Вебмастере.');
  }
  if (!empty($snap['search']['total']['shows']) && isset($prev['search']['total']['shows'])) {
    $now = $snap['search']['total']['shows']; $was = $prev['search']['total']['shows'];
    if ($was > 0 && $now < $was * 0.7) $add('warn', 'Показы в поиске просели',
      'Было ' . $was . ', стало ' . $now . ' за сопоставимый период.');
  }
  if ($prev && isset($snap['leads']['total'], $prev['leads']['total'])) {
    $dl = $snap['leads']['total'] - $prev['leads']['total'];
    if ($dl > 0) $add('good', 'Заявок больше', 'Прирост на ' . $dl . ' по сравнению с прошлым периодом.');
    elseif ($dl < 0) $add('warn', 'Заявок меньше', 'Минус ' . abs($dl) . ' к прошлому периоду.');
  }
  return $out;
}

/* ── каналы: к какому источнику отнести визит и заявку ───────────────────── */
// Метрика отдаёт последний значимый переход (автоматическая атрибуция).
// Названия приходят по-русски и меняются от версии к версии, поэтому
// сопоставляем по подстроке, а не по точному совпадению.
function a_channel($name) {
  $n = mb_strtolower(trim((string)$name));
  if ($n === '') return 'unknown';
  if (mb_strpos($n, 'реклам') !== false || mb_strpos($n, 'ad traffic') !== false) return 'ads';
  if (mb_strpos($n, 'поисков') !== false || mb_strpos($n, 'search engine') !== false) return 'search';
  if (mb_strpos($n, 'прямые') !== false || mb_strpos($n, 'прямой') !== false
      || mb_strpos($n, 'direct traffic') !== false) return 'direct';
  if (mb_strpos($n, 'внутренн') !== false || mb_strpos($n, 'internal') !== false) return 'internal';
  return 'other';
}

// Заявка относится к рекламе, если на ней есть метка кампании или источник
// указывает на Директ. Всё остальное — не реклама: органика, прямые заходы,
// переходы по ссылкам. Точнее по логу заявок сказать нельзя.
function a_lead_channel($lead) {
  $c = isset($lead['utm_campaign']) ? trim((string)$lead['utm_campaign']) : '';
  $src = mb_strtolower(isset($lead['utm_source']) ? trim((string)$lead['utm_source']) : '');
  if ($c !== '') return 'ads';
  if ($src !== '' && (mb_strpos($src, 'yandex') !== false || mb_strpos($src, 'direct') !== false
      || mb_strpos($src, 'google') !== false || mb_strpos($src, 'ads') !== false)) return 'ads';
  if ($src !== '') return 'other';
  return 'unknown';
}

/**
 * Метка площадки → её ключ. Один и тот же канал приходит под разными
 * написаниями (dzen, zen, dzen.ru), и без приведения он разваливается
 * в отчёте на несколько строк с одной-двумя заявками.
 */
function a_platform_key($src) {
  $n = mb_strtolower(trim((string)$src));
  if ($n === '') return 'other';
  if (mb_strpos($n, 'dzen') !== false || mb_strpos($n, 'zen') !== false) return 'dzen';
  if (mb_strpos($n, 'vc') !== false) return 'vc';
  if (mb_strpos($n, 'max') !== false) return 'max';
  if (mb_strpos($n, 'tg') !== false || mb_strpos($n, 'telegram') !== false) return 'tg';
  if (mb_strpos($n, 'yandex') !== false || mb_strpos($n, 'direct') !== false
      || mb_strpos($n, 'google') !== false) return 'ads';
  return 'other';
}

function a_platform_title($key) {
  $map = array('dzen' => 'Дзен', 'vc' => 'VC.ru', 'max' => 'MAX', 'tg' => 'Telegram',
               'ads' => 'Реклама', 'other' => 'Прочие метки');
  return isset($map[$key]) ? $map[$key] : $key;
}

/* ── дневное хранилище: из него собирается любой период ──────────────────── */
// Снапшот отвечает на вопрос «что было за неделю сбора». Чтобы страница могла
// показать произвольные даты и сравнить с предыдущим отрезком, те же данные
// раскладываются по дням в daily.json и накапливаются там.
function a_daily_merge($cfg, $from, $to, $direct, $criteria, $metrika, $leads, $search) {
  $daily = a_read('daily', array());
  $touch = function (&$d, $date) {
    if (!isset($d[$date])) $d[$date] = array(
      'direct' => array('impressions' => 0, 'clicks' => 0, 'cost' => 0.0, 'conversions' => 0,
                        'campaigns' => array(), 'campaign_ids' => array(), 'groups' => array(), 'phrases' => array()),
      'metrika' => array('visits' => 0, 'users' => 0, 'bounce' => null, 'duration' => 0,
                         'sources' => array(), 'pages' => array(), 'goals' => array(),
                         'utm' => array()),
      'leads' => array(),
      'search' => null,
    );
  };
  $add = function (&$bucket, $key, $n) {
    if (!isset($bucket[$key])) $bucket[$key] = array('impressions' => 0, 'clicks' => 0, 'cost' => 0.0, 'conversions' => 0);
    $bucket[$key]['impressions'] += $n['impressions'];
    $bucket[$key]['clicks'] += $n['clicks'];
    $bucket[$key]['cost'] += $n['cost'];
    $bucket[$key]['conversions'] += $n['conversions'];
  };

  // Директ по кампаниям: день пересобирается целиком, чтобы повторный сбор
  // за тот же период не удваивал цифры.
  if (!empty($direct['ok'])) {
    $reset = array();
    foreach ($direct['rows'] as $r) {
      if ($r['date'] === '') continue;
      $touch($daily, $r['date']);
      if (!isset($reset[$r['date']])) {
        $daily[$r['date']]['direct']['impressions'] = 0;
        $daily[$r['date']]['direct']['clicks'] = 0;
        $daily[$r['date']]['direct']['cost'] = 0.0;
        $daily[$r['date']]['direct']['conversions'] = 0;
        $daily[$r['date']]['direct']['campaigns'] = array();
        $daily[$r['date']]['direct']['campaign_ids'] = array();
        $reset[$r['date']] = true;
      }
      $n = array('impressions' => $r['impressions'], 'clicks' => $r['clicks'],
                 'cost' => $r['cost'], 'conversions' => $r['conversions']);
      $daily[$r['date']]['direct']['impressions'] += $n['impressions'];
      $daily[$r['date']]['direct']['clicks'] += $n['clicks'];
      $daily[$r['date']]['direct']['cost'] += $n['cost'];
      $daily[$r['date']]['direct']['conversions'] += $n['conversions'];
      $add($daily[$r['date']]['direct']['campaigns'], $r['campaign'], $n);
      if (!empty($r['campaign_id'])) $daily[$r['date']]['direct']['campaign_ids'][$r['campaign']] = $r['campaign_id'];
    }
  }

  // Группы и фразы
  if (!empty($criteria['ok'])) {
    $reset = array();
    foreach ($criteria['rows'] as $r) {
      if ($r['date'] === '') continue;
      $touch($daily, $r['date']);
      if (!isset($reset[$r['date']])) {
        $daily[$r['date']]['direct']['groups'] = array();
        $daily[$r['date']]['direct']['phrases'] = array();
        $reset[$r['date']] = true;
      }
      $n = array('impressions' => $r['impressions'], 'clicks' => $r['clicks'],
                 'cost' => $r['cost'], 'conversions' => $r['conversions']);
      $add($daily[$r['date']]['direct']['groups'], $r['campaign'] . ' / ' . $r['group'], $n);
      $add($daily[$r['date']]['direct']['phrases'], $r['phrase'] . ' — ' . $r['campaign'], $n);
    }
  }

  // Метрика
  if (!empty($metrika['ok'])) {
    $m = $metrika['data'];
    foreach ((isset($m['days']) ? $m['days'] : array()) as $d) {
      $touch($daily, $d['date']);
      $daily[$d['date']]['metrika']['visits'] = $d['visits'];
      $daily[$d['date']]['metrika']['users'] = $d['users'];
      $daily[$d['date']]['metrika']['bounce'] = $d['bounce'];
      $daily[$d['date']]['metrika']['duration'] = $d['duration'];
    }
    $reset = array();
    foreach ((isset($m['sources_by_day']) ? $m['sources_by_day'] : array()) as $r) {
      $touch($daily, $r['date']);
      if (!isset($reset[$r['date']])) { $daily[$r['date']]['metrika']['sources'] = array(); $reset[$r['date']] = true; }
      $daily[$r['date']]['metrika']['sources'][$r['source']] = array('visits' => $r['visits'], 'bounce' => $r['bounce']);
    }
    $reset = array();
    foreach ((isset($m['pages_by_day']) ? $m['pages_by_day'] : array()) as $r) {
      $touch($daily, $r['date']);
      if (!isset($reset[$r['date']])) { $daily[$r['date']]['metrika']['pages'] = array(); $reset[$r['date']] = true; }
      $daily[$r['date']]['metrika']['pages'][$r['page']] = array('views' => $r['views'], 'users' => $r['users']);
    }
    /* Достижения целей — по дням, иначе произвольный период на странице
       собрать не из чего. День пересобирается целиком: повторный сбор за
       тот же отрезок не должен удваивать конверсии. */
    $reset = array();
    foreach ((isset($m['goals_by_day']) ? $m['goals_by_day'] : array()) as $r) {
      $touch($daily, $r['date']);
      if (!isset($reset[$r['date']])) { $daily[$r['date']]['metrika']['goals'] = array(); $reset[$r['date']] = true; }
      $daily[$r['date']]['metrika']['goals'][(string)$r['id']] =
        array('name' => $r['name'], 'reaches' => (int)$r['reaches']);
    }
    $reset = array();
    foreach ((isset($m['utm_by_day']) ? $m['utm_by_day'] : array()) as $r) {
      $touch($daily, $r['date']);
      if (!isset($reset[$r['date']])) { $daily[$r['date']]['metrika']['utm'] = array(); $reset[$r['date']] = true; }
      $daily[$r['date']]['metrika']['utm'][$r['source']] =
        array('visits' => (int)$r['visits'], 'bounce' => $r['bounce']);
    }
  }

  // Заявки: телефоны в хранилище не кладём — для аналитики они не нужны
  if (!empty($leads['ok'])) {
    $reset = array();
    foreach ($leads['rows'] as $r) {
      $touch($daily, $r['date']);
      if (!isset($reset[$r['date']])) { $daily[$r['date']]['leads'] = array(); $reset[$r['date']] = true; }
      $daily[$r['date']]['leads'][] = array('form' => $r['form'], 'page' => $r['page'],
                                            'utm_campaign' => $r['utm_campaign'], 'utm_source' => $r['utm_source']);
    }
  }

  // Поиск
  if (!empty($search['ok']) && !empty($search['data']['days'])) {
    foreach ($search['data']['days'] as $d) {
      if (empty($d['date'])) continue;
      $touch($daily, $d['date']);
      $daily[$d['date']]['search'] = array('shows' => isset($d['shows']) ? $d['shows'] : 0,
                                           'clicks' => isset($d['clicks']) ? $d['clicks'] : 0,
                                           'pos' => isset($d['pos']) ? $d['pos'] : null);
    }
  }

  ksort($daily);
  if (count($daily) > 400) $daily = array_slice($daily, -400, null, true);

  // Хвосты внутри дня режем: фраз за день набираются сотни, страниц — больше
  // сотни, и за год хранилище разрастается так, что перестаёт влезать
  // в память при разборе. Существенное — вверху списка, остальное для
  // отчётов роли не играет. Проход по всем дням, а не только по новым:
  // один сбор приводит в порядок и то, что накопилось раньше.
  $cut = function (&$bucket, $by, $keep) {
    if (!is_array($bucket) || count($bucket) <= $keep) return;
    uasort($bucket, function ($a, $b) use ($by) {
      $x = isset($a[$by]) ? $a[$by] : 0; $y = isset($b[$by]) ? $b[$by] : 0;
      $x = $y; $y = $x; return $x == $y ? 0 : ($x > $y ? 1 : -1);
    });
    $bucket = array_slice($bucket, 0, $keep, true);
  };
  foreach ($daily as $date => &$day) {
    if (isset($day['direct']['phrases'])) $cut($day['direct']['phrases'], 'cost', 120);
    if (isset($day['direct']['groups']))  $cut($day['direct']['groups'], 'cost', 60);
    if (isset($day['metrika']['pages']))  $cut($day['metrika']['pages'], 'views', 60);
  }
  unset($day);

  a_write('daily', $daily);
  return $daily;
}

// Свод за произвольный отрезок дат из дневного хранилища.
function a_range($daily, $from, $to) {
  $out = array(
    'from' => $from, 'to' => $to,
    'total' => array('impressions' => 0, 'clicks' => 0, 'cost' => 0.0, 'conversions' => 0,
                     'visits' => 0, 'users' => 0, 'leads' => 0, 'shows' => 0, 'search_clicks' => 0,
                     'goals' => 0),
    'days' => array(), 'campaigns' => array(), 'groups' => array(), 'phrases' => array(),
    'goals' => array(), 'external' => array(),
    'sources' => array(), 'pages' => array(), 'forms' => array(), 'lead_pages' => array(),
    'campaign_ids' => array(),
  );
  $bsum = 0; $bn = 0; $psum = 0; $pn = 0;
  $periodLeads = array();
  $roll = function (&$dst, $src) {
    foreach ($src as $k => $n) {
      if (!isset($dst[$k])) $dst[$k] = array('impressions' => 0, 'clicks' => 0, 'cost' => 0.0, 'conversions' => 0, 'leads' => 0);
      $dst[$k]['impressions'] += $n['impressions'];
      $dst[$k]['clicks'] += $n['clicks'];
      $dst[$k]['cost'] += $n['cost'];
      $dst[$k]['conversions'] += $n['conversions'];
    }
  };

  $out['channels'] = array('ads' => array('visits' => 0, 'leads' => 0),
                           'search' => array('visits' => 0, 'leads' => 0),
                           'direct' => array('visits' => 0, 'leads' => 0),
                           'other' => array('visits' => 0, 'leads' => 0),
                           'internal' => array('visits' => 0, 'leads' => 0),
                           'unknown' => array('visits' => 0, 'leads' => 0));

  foreach ($daily as $date => $d) {
    if ($date < $from || $date > $to) continue;
    $dd = isset($d['direct']) ? $d['direct'] : array();
    $mm = isset($d['metrika']) ? $d['metrika'] : array();
    $ll = isset($d['leads']) ? $d['leads'] : array();
    $ss = isset($d['search']) ? $d['search'] : null;

    $out['total']['impressions'] += isset($dd['impressions']) ? $dd['impressions'] : 0;
    $out['total']['clicks'] += isset($dd['clicks']) ? $dd['clicks'] : 0;
    $out['total']['cost'] += isset($dd['cost']) ? $dd['cost'] : 0;
    $out['total']['conversions'] += isset($dd['conversions']) ? $dd['conversions'] : 0;
    $out['total']['visits'] += isset($mm['visits']) ? $mm['visits'] : 0;
    $out['total']['users'] += isset($mm['users']) ? $mm['users'] : 0;
    $out['total']['leads'] += count($ll);
    /* Площадки: визиты по меткам и заявки с теми же метками рядом. Это
       единственный честный ответ на вопрос «что приносит внешний канал»:
       количество статей и постов на него не отвечает. */
    foreach ((isset($mm['utm']) ? $mm['utm'] : array()) as $uname => $uv) {
      $k = a_platform_key($uname);
      if (!isset($out['external'][$k])) {
        $out['external'][$k] = array('key' => $k, 'title' => a_platform_title($k),
                                      'visits' => 0, 'leads' => 0);
      }
      $out['external'][$k]['visits'] += (int)$uv['visits'];
    }
    foreach ($ll as $l) {
      $src = isset($l['utm_source']) ? trim((string)$l['utm_source']) : '';
      $k = '';
      if ($src !== '') {
        $k = a_platform_key($src);
      } else {
        $ref = isset($l['referrer']) ? mb_strtolower(trim((string)$l['referrer'])) : '';
        if ($ref !== '') {
          if (mb_strpos($ref, 'vc.ru') !== false) $k = 'vc';
          elseif (mb_strpos($ref, 'dzen.ru') !== false) $k = 'dzen';
          elseif (mb_strpos($ref, 'max.ru') !== false) $k = 'max';
          elseif (mb_strpos($ref, 't.me') !== false || mb_strpos($ref, 'telegram') !== false) $k = 'tg';
        }
      }
      if ($k === '') continue;
      if (!isset($out['external'][$k])) {
        $out['external'][$k] = array('key' => $k, 'title' => a_platform_title($k),
                                      'visits' => 0, 'leads' => 0);
      }
      $out['external'][$k]['leads']++;
    }

    /* Достижения целей считаем отдельно от заявок журнала: это две разные
       величины. Журнал знает только отправленные формы, Метрика — ещё и то,
       что настроено целью, и приписывает конверсию по своей модели. */
    foreach ((isset($mm['goals']) ? $mm['goals'] : array()) as $gid => $gv) {
      if (!isset($out['goals'][$gid])) {
        $out['goals'][$gid] = array('id' => $gid, 'name' => $gv['name'], 'reaches' => 0);
      }
      $out['goals'][$gid]['reaches'] += (int)$gv['reaches'];
      $out['total']['goals'] += (int)$gv['reaches'];
    }
    if ($ss) { $out['total']['shows'] += $ss['shows']; $out['total']['search_clicks'] += $ss['clicks'];
               if ($ss['pos'] !== null) { $psum += $ss['pos'] * max(1, $ss['shows']); $pn += max(1, $ss['shows']); } }
    if (!empty($mm['visits']) && $mm['bounce'] !== null) { $bsum += $mm['bounce'] * $mm['visits']; $bn += $mm['visits']; }

    // Визиты по каналам за день: на вкладке SEO нужен поисковый трафик,
    // а не весь сайт целиком.
    $chDay = array('ads' => 0, 'search' => 0, 'direct' => 0, 'other' => 0, 'internal' => 0);
    foreach ((isset($mm['sources']) ? $mm['sources'] : array()) as $sname => $sv) {
      $ch = a_channel($sname);
      $chDay[$ch] = (isset($chDay[$ch]) ? $chDay[$ch] : 0) + $sv['visits'];
    }
    $leadsDay = array('ads' => 0, 'other' => 0, 'unknown' => 0);
    foreach ($ll as $l) {
      $lc = a_lead_channel($l);
      $leadsDay[$lc] = (isset($leadsDay[$lc]) ? $leadsDay[$lc] : 0) + 1;
    }
    foreach ($chDay as $k => $v) $out['channels'][$k]['visits'] += $v;
    foreach ($leadsDay as $k => $v) $out['channels'][$k]['leads'] += $v;

    $out['days'][] = array('date' => $date,
      'clicks' => isset($dd['clicks']) ? $dd['clicks'] : 0,
      'cost' => round(isset($dd['cost']) ? $dd['cost'] : 0),
      'impressions' => isset($dd['impressions']) ? $dd['impressions'] : 0,
      'visits' => isset($mm['visits']) ? $mm['visits'] : 0,
      'visits_ads' => $chDay['ads'],
      'visits_search' => $chDay['search'],
      'visits_direct' => $chDay['direct'],
      'leads' => count($ll),
      'goals' => array_sum(array_map(function ($g) { return (int)$g['reaches']; },
                                     isset($mm['goals']) ? $mm['goals'] : array())),
      'leads_ads' => $leadsDay['ads'],
      'leads_other' => $leadsDay['other'] + $leadsDay['unknown'],
      'shows' => $ss ? $ss['shows'] : 0);

    if (!empty($dd['campaigns'])) $roll($out['campaigns'], $dd['campaigns']);
    if (!empty($dd['campaign_ids'])) {
      foreach ($dd['campaign_ids'] as $cname => $cid) $out['campaign_ids'][$cname] = $cid;
    }
    if (!empty($dd['groups'])) $roll($out['groups'], $dd['groups']);
    if (!empty($dd['phrases'])) $roll($out['phrases'], $dd['phrases']);

    foreach ((isset($mm['sources']) ? $mm['sources'] : array()) as $k => $v) {
      if (!isset($out['sources'][$k])) $out['sources'][$k] = array('visits' => 0, 'bounce_sum' => 0, 'bounce_n' => 0);
      $out['sources'][$k]['visits'] += $v['visits'];
      if ($v['bounce'] !== null) { $out['sources'][$k]['bounce_sum'] += $v['bounce'] * $v['visits']; $out['sources'][$k]['bounce_n'] += $v['visits']; }
    }
    foreach ((isset($mm['pages']) ? $mm['pages'] : array()) as $k => $v) {
      if (!isset($out['pages'][$k])) $out['pages'][$k] = array('views' => 0, 'users' => 0, 'leads' => 0);
      $out['pages'][$k]['views'] += $v['views'];
      $out['pages'][$k]['users'] += $v['users'];
    }
    foreach ($ll as $l) {
      $f = $l['form'] !== '' ? $l['form'] : 'без пометки';
      $out['forms'][$f] = (isset($out['forms'][$f]) ? $out['forms'][$f] : 0) + 1;
      $pg = $l['page'] !== '' ? $l['page'] : 'не указана';
      $out['lead_pages'][$pg] = (isset($out['lead_pages'][$pg]) ? $out['lead_pages'][$pg] : 0) + 1;
      if (isset($out['pages'][$pg])) $out['pages'][$pg]['leads']++;
      $periodLeads[] = $l;
    }
  }

  // Сопоставляем заявки с кампаниями ПОСЛЕ сборки всех дней периода,
  // чтобы campaign_ids были заполнены полностью (и числовые ID, и названия).
  foreach ($periodLeads as $l) {
    $mark = isset($l['utm_campaign']) ? trim((string)$l['utm_campaign']) : '';
    if ($mark === '') continue;
    $markDigits = preg_replace('/\D+/', '', $mark);
    foreach ($out['campaigns'] as $cname => &$cv) {
      $byName = ($cname === $mark || mb_stripos($cname, $mark) !== false);
      $cidStr = isset($out['campaign_ids'][$cname]) ? (string)$out['campaign_ids'][$cname] : '';
      $byId = ($cidStr !== '' && ($cidStr === $mark || ($markDigits !== '' && $cidStr === $markDigits)));
      if ($byName || $byId) $cv['leads']++;
    }
    unset($cv);
  }

  $out['total']['cost'] = round($out['total']['cost']);
  $out['total']['bounce'] = $bn ? round($bsum / $bn, 1) : null;
  $out['total']['pos'] = $pn ? round($psum / $pn, 1) : null;
  $out['total']['ctr'] = $out['total']['impressions'] ? round(100 * $out['total']['clicks'] / $out['total']['impressions'], 2) : null;
  $out['total']['cpl'] = $out['total']['leads'] ? round($out['total']['cost'] / $out['total']['leads']) : null;
  $out['total']['cpc'] = $out['total']['clicks'] ? round($out['total']['cost'] / $out['total']['clicks']) : null;
  $out['total']['cr'] = $out['total']['visits'] ? round(100 * $out['total']['leads'] / $out['total']['visits'], 2) : null;

  // Срезы по каналам: реклама и поиск считаются отдельно, иначе одна цифра
  // визитов кочует между вкладками и путает картину.
  $ch = $out['channels'];
  $out['total']['visits_ads'] = $ch['ads']['visits'];
  $out['total']['visits_search'] = $ch['search']['visits'];
  $out['total']['visits_direct'] = $ch['direct']['visits'];
  $out['total']['leads_ads'] = $ch['ads']['leads'];
  $out['total']['leads_other'] = $ch['other']['leads'] + $ch['unknown']['leads'];
  $out['total']['cr_ads'] = $ch['ads']['visits'] ? round(100 * $ch['ads']['leads'] / $ch['ads']['visits'], 2) : null;
  $out['total']['cr_search'] = $ch['search']['visits'] ? round(100 * $ch['search']['leads'] / $ch['search']['visits'], 2) : null;
  $out['total']['cpl_ads'] = $ch['ads']['leads'] ? round($out['total']['cost'] / $ch['ads']['leads']) : null;
  $out['total']['cpc_visit'] = $ch['ads']['visits'] ? round($out['total']['cost'] / $ch['ads']['visits']) : null;

  // таблицы: из ассоциативных массивов в списки, уже с производными метриками
  $tab = function ($src, $nameKey) {
    $rows = array();
    foreach ($src as $k => $v) {
      $r = array_merge(array($nameKey => $k), $v);
      $r['cost'] = round($v['cost']);
      $r['ctr'] = $v['impressions'] ? round(100 * $v['clicks'] / $v['impressions'], 2) : null;
      $r['cpc'] = $v['clicks'] ? round($v['cost'] / $v['clicks']) : null;
      $r['cpl'] = !empty($v['leads']) ? round($v['cost'] / $v['leads']) : null;
      $rows[] = $r;
    }
    usort($rows, function ($a, $b) { return $b['cost'] == $a['cost'] ? $b['clicks'] - $a['clicks'] : ($b['cost'] < $a['cost'] ? -1 : 1); });
    return $rows;
  };
  $out['campaigns'] = $tab($out['campaigns'], 'campaign');
  $out['groups'] = $tab($out['groups'], 'group');
  $out['phrases'] = array_slice($tab($out['phrases'], 'phrase'), 0, 100);

  $src = array();
  foreach ($out['sources'] as $k => $v) {
    $src[] = array('source' => $k, 'visits' => $v['visits'],
                   'bounce' => $v['bounce_n'] ? round($v['bounce_sum'] / $v['bounce_n'], 1) : null);
  }
  usort($src, function ($a, $b) { return $b['visits'] - $a['visits']; });
  $out['sources'] = $src;

  /* Площадки — списком. Сортируем по заявкам, а не по визитам: канал,
     который приводит людей без обращений, должен быть виден внизу. */
  $pl = array_values($out['external']);
  usort($pl, function ($a, $b) {
    if ($a['leads'] !== $b['leads']) return $b['leads'] - $a['leads'];
    return $b['visits'] - $a['visits'];
  });
  foreach ($pl as &$row) {
    $row['cr'] = $row['visits'] ? round(100 * $row['leads'] / $row['visits'], 2) : null;
  }
  unset($row);
  $out['external'] = $pl;

  // Цели — списком, от частых к редким, и конверсия Метрики к визитам:
  // именно её владелец видит в самой Метрике и с ней сверяет кабинет.
  $gl = array_values($out['goals']);
  usort($gl, function ($a, $b) { return $b['reaches'] - $a['reaches']; });
  $out['goals'] = $gl;
  $out['total']['cr_goals'] = $out['total']['visits']
    ? round(100 * $out['total']['goals'] / $out['total']['visits'], 2) : null;

  $pg = array();
  foreach ($out['pages'] as $k => $v) $pg[] = array_merge(array('page' => $k), $v);
  usort($pg, function ($a, $b) { return $b['views'] - $a['views']; });
  $out['pages'] = array_slice($pg, 0, 60);

  arsort($out['forms']);
  arsort($out['lead_pages']);
  return $out;
}

/* ── сборка снапшота ─────────────────────────────────────────────────────── */
function a_collect($cfg, $days) {
  $to = date('Y-m-d', strtotime('-1 day'));
  $from = date('Y-m-d', strtotime('-' . $days . ' day'));

  /* Модель атрибуции выясняем до первого запроса: от неё зависят имена
     группировок во всех срезах Метрики. Проверка идёт не чаще раза в
     неделю и результат сохраняется. */
  $attr = a_attr_info($cfg);

  $direct = a_direct($cfg, $from, $to);
  $criteria = a_direct_criteria($cfg, $from, $to);
  $places = a_direct_placements($cfg, $from, $to);
  $metrika = a_metrika($cfg, $from, $to);
  $leads = a_leads($from, $to);
  // Вебмастер отдаёт данные с задержкой в пару дней — берём период с запасом
  $search = a_webmaster($cfg, date('Y-m-d', strtotime($from . ' -3 day')), $to);

  $snap = array('from' => $from, 'to' => $to, 'collected' => date('c'), 'errors' => array(),
                'attribution' => $attr);
  /* Если автоматическая модель площадке не подошла, об этом надо сказать
     вслух: цифры кабинета в этом случае считаются иначе, чем в Метрике
     по умолчанию, и расхождение не должно выглядеть ошибкой сбора. */
  if ($attr['code'] !== 'automatic') {
    $snap['errors'][] = 'Атрибуция: автоматическая модель недоступна, считаем по «'
                      . $attr['title'] . '»';
  }
  if (!empty($attr['changed_from'])) {
    $snap['errors'][] = 'Атрибуция сменилась на «' . $attr['title']
      . '». Дни, собранные раньше, посчитаны по прежней модели — чтобы сравнение '
      . 'периодов было честным, пересоберите нужный отрезок кнопкой «Обновить данные».';
  }

  // Директ: сворачиваем по кампаниям и по дням
  if (!empty($direct['ok'])) {
    $camp = array(); $byDay = array(); $tot = array('impressions'=>0,'clicks'=>0,'cost'=>0.0,'conversions'=>0);
    foreach ($direct['rows'] as $r) {
      $k = $r['campaign'];
      if (!isset($camp[$k])) $camp[$k] = array('campaign'=>$k,'impressions'=>0,'clicks'=>0,'cost'=>0.0,'conversions'=>0,'leads'=>0);
      $camp[$k]['impressions'] += $r['impressions'];
      $camp[$k]['clicks'] += $r['clicks'];
      $camp[$k]['cost'] += $r['cost'];
      $camp[$k]['conversions'] += $r['conversions'];
      $d = $r['date'];
      if (!isset($byDay[$d])) $byDay[$d] = array('date'=>$d,'impressions'=>0,'clicks'=>0,'cost'=>0.0);
      $byDay[$d]['impressions'] += $r['impressions'];
      $byDay[$d]['clicks'] += $r['clicks'];
      $byDay[$d]['cost'] += $r['cost'];
      $tot['impressions'] += $r['impressions']; $tot['clicks'] += $r['clicks'];
      $tot['cost'] += $r['cost']; $tot['conversions'] += $r['conversions'];
    }
    ksort($byDay);
    $snap['direct'] = array('campaigns'=>array_values($camp),'days'=>array_values($byDay),'total'=>$tot);
  } else {
    $snap['errors'][] = 'Директ: ' . (isset($direct['error']) ? $direct['error'] : 'нет данных');
  }

  if (!empty($metrika['ok'])) {
    $m = $metrika['data'];
    $tv = 0; $tu = 0; $bsum = 0; $bn = 0;
    foreach ((isset($m['days']) ? $m['days'] : array()) as $d) {
      $tv += $d['visits']; $tu += $d['users']; $bsum += $d['bounce'] * $d['visits']; $bn += $d['visits'];
    }
    $m['total'] = array('visits'=>$tv,'users'=>$tu,'bounce'=> $bn ? round($bsum/$bn,1) : null);
    $snap['metrika'] = $m;
  } else {
    $snap['errors'][] = 'Метрика: ' . (isset($metrika['error']) ? $metrika['error'] : 'нет данных');
  }

  if (!empty($leads['ok'])) {
    $byDay = array(); $byForm = array(); $byCamp = array();
    foreach ($leads['rows'] as $r) {
      $byDay[$r['date']] = (isset($byDay[$r['date']]) ? $byDay[$r['date']] : 0) + 1;
      $f = $r['form'] !== '' ? $r['form'] : 'без пометки';
      $byForm[$f] = (isset($byForm[$f]) ? $byForm[$f] : 0) + 1;
      if ($r['utm_campaign'] !== '') $byCamp[$r['utm_campaign']] = (isset($byCamp[$r['utm_campaign']]) ? $byCamp[$r['utm_campaign']] : 0) + 1;
    }
    ksort($byDay);
    $snap['leads'] = array('total'=>count($leads['rows']),
      'days'=>array_map(function($d,$n){return array('date'=>$d,'leads'=>$n);}, array_keys($byDay), array_values($byDay)),
      'forms'=>$byForm, 'campaigns'=>$byCamp);
    // заявки к кампаниям Директа — по utm_campaign
    if (!empty($snap['direct']['campaigns'])) {
      foreach ($snap['direct']['campaigns'] as &$c) {
        foreach ($byCamp as $name => $n) {
          if ($name === $c['campaign'] || mb_stripos($c['campaign'], $name) !== false) $c['leads'] += $n;
        }
        $c['cpl'] = $c['leads'] ? round($c['cost'] / $c['leads']) : null;
        $c['ctr'] = $c['impressions'] ? round(100 * $c['clicks'] / $c['impressions'], 2) : null;
      }
      unset($c);
    }
  } else {
    $snap['errors'][] = 'Заявки: ' . (isset($leads['error']) ? $leads['error'] : 'нет данных');
  }

  if (!empty($search['ok'])) {
    $snap['search'] = $search['data'];
  } else {
    $snap['errors'][] = 'Вебмастер: ' . (isset($search['error']) ? $search['error'] : 'нет данных');
  }

  // Кто приходит: возраст, пол, география, устройства
  $aud = a_metrika_audience($cfg, $from, $to);
  if (!empty($aud['ok'])) $snap['audience'] = $aud['data'];
  else $snap['errors'][] = 'Аудитория: ' . (isset($aud['error']) ? $aud['error'] : 'нет данных');

  // Стык Директа и Метрики: к расходу по кампании подставляем поведение
  // людей, которые по этому расходу пришли.
  $mdir = a_metrika_direct($cfg, $from, $to);
  if (!empty($mdir['ok'])) {
    $snap['metrika_direct'] = $mdir['data'];
    if (!empty($snap['direct']['campaigns'])) {
      $snap['match'] = array(
        'campaigns' => a_match_rows($snap['direct']['campaigns'],
                                    isset($mdir['data']['campaigns']) ? $mdir['data']['campaigns'] : array(),
                                    'campaign'),
      );
    }
    if (!empty($criteria['ok'])) {
      $phr = array();
      foreach ($criteria['rows'] as $r) {
        $k = $r['phrase'];
        if (!isset($phr[$k])) $phr[$k] = array('phrase' => $k, 'impressions' => 0, 'clicks' => 0, 'cost' => 0.0);
        $phr[$k]['impressions'] += $r['impressions'];
        $phr[$k]['clicks'] += $r['clicks'];
        $phr[$k]['cost'] += $r['cost'];
      }
      usort($phr, function ($a, $b) { $x = $b['cost']; $y = $a['cost']; return $x == $y ? 0 : ($x > $y ? 1 : -1); });
      $snap['match']['phrases'] = array_slice(
        a_match_rows(array_slice($phr, 0, 120),
                     isset($mdir['data']['phrases']) ? $mdir['data']['phrases'] : array(),
                     'phrase'), 0, 120);
    }
  } else {
    $snap['errors'][] = 'Метрика по Директу: ' . (isset($mdir['error']) ? $mdir['error'] : 'нет данных');
  }

  // Конверсии по целям Метрики: атрибуция её собственная, и для Директа
  // это единственный честный способ понять, какая кампания приносит заявки.
  $goals = a_metrika_goals($cfg, $from, $to);
  if (!empty($goals['ok'])) {
    $snap['goals'] = $goals;
  } else {
    $snap['errors'][] = 'Цели Метрики: ' . (isset($goals['error']) ? $goals['error'] : 'нет данных');
  }

  // Площадки РСЯ: сворачиваем по адресу площадки, чтобы было видно,
  // на каких сайтах откручивается бюджет и с каким результатом.
  if (!empty($places['ok'])) {
    $pl = array();
    foreach ($places['rows'] as $r) {
      $k = $r['placement'];
      if ($k === '' || $k === '--') continue;
      if (!isset($pl[$k])) $pl[$k] = array('placement' => $k, 'network' => $r['network'],
        'impressions' => 0, 'clicks' => 0, 'cost' => 0.0, 'conversions' => 0);
      $pl[$k]['impressions'] += $r['impressions'];
      $pl[$k]['clicks'] += $r['clicks'];
      $pl[$k]['cost'] += $r['cost'];
      $pl[$k]['conversions'] += $r['conversions'];
    }
    usort($pl, function ($a, $b) { $x = $b['cost']; $y = $a['cost']; return $x == $y ? 0 : ($x > $y ? 1 : -1); });
    foreach ($pl as &$x) {
      $x['ctr'] = $x['impressions'] ? round(100 * $x['clicks'] / $x['impressions'], 2) : null;
      $x['cpc'] = $x['clicks'] ? round($x['cost'] / $x['clicks']) : null;
      $x['cost'] = round($x['cost']);
    }
    unset($x);
    $snap['placements'] = array_slice($pl, 0, 120);
  } else {
    $snap['errors'][] = 'Площадки РСЯ: ' . (isset($places['error']) ? $places['error'] : 'нет данных');
  }

  // Частотность докупаем понемногу и только по фразам, на которые идут деньги:
  // суточная квота Вордстата невелика, а меняется частотность медленно.
  if (!empty($cfg['wordstat_token']) && !empty($criteria['ok'])) {
    $hot = array();
    foreach ($criteria['data'] as $r) $hot[$r['phrase']] = isset($r['cost']) ? $r['cost'] : 0;
    arsort($hot);
    $ws = a_wordstat($cfg, array_keys(array_slice($hot, 0, 60, true)), 40);
    if (!empty($ws['asked'])) a_log('Вордстат: добрано фраз — ' . $ws['asked']);
  }

  // дневное хранилище: из него страница собирает произвольный период
  a_daily_merge($cfg, $from, $to, $direct, $criteria, $metrika, $leads, $search);
  if (empty($criteria['ok'])) $snap['errors'][] = 'Фразы Директа: ' . (isset($criteria['error']) ? $criteria['error'] : 'нет данных');

  // история: снапшот за период кладём рядом с предыдущими — но без тяжёлых
  // срезов. Из прошлых снапшотов нужны только итоги, а фразы, площадки, стык
  // и аудитория есть в latest за текущий период и в daily по дням. Полные
  // копии росли вместе с числом срезов и разбор истории переставал влезать
  // в память — отсюда и был пятисотый ответ на любое действие.
  $hist = a_read_capped('history', 40);
  $prev = count($hist) ? $hist[count($hist) - 1] : null;
  $snap['rules'] = a_rules($snap, $prev);
  $light = $snap;
  unset($light['placements'], $light['match'], $light['audience'], $light['metrika_direct']);
  if (isset($light['direct']['phrases'])) unset($light['direct']['phrases']);
  if (isset($light['metrika']['pages'])) unset($light['metrika']['pages']);
  if (isset($light['search']['queries'])) $light['search']['queries'] = array_slice($light['search']['queries'], 0, 20);
  $hist = array_values(array_filter($hist, function ($h) use ($snap) { return $h['from'] !== $snap['from'] || $h['to'] !== $snap['to']; }));
  $hist[] = $light;
  if (count($hist) > 30) $hist = array_slice($hist, -30);
  a_write('history', $hist);
  a_write('latest', $snap);
  return $snap;
}

/* ── учёт токенов: сколько ИИ уже потратил ───────────────────────────────── */
function a_tokens_add($n) {
  if ($n <= 0) return;
  $st = a_read('tokens', array());
  $m = date('Y-m');
  if (!isset($st[$m])) $st[$m] = array('tokens' => 0, 'calls' => 0);
  $st[$m]['tokens'] += $n;
  $st[$m]['calls']++;
  if (count($st) > 24) { ksort($st); $st = array_slice($st, -24, null, true); }
  a_write('tokens', $st);
}
function a_tokens_stat() {
  $st = a_read('tokens', array());
  $m = date('Y-m');
  return array('month' => $m,
               'tokens' => isset($st[$m]['tokens']) ? $st[$m]['tokens'] : 0,
               'calls' => isset($st[$m]['calls']) ? $st[$m]['calls'] : 0);
}

/**
 * Запрос к Метрике с повтором по выборке.
 *
 * На больших периодах Метрика отвечает «Запрос слишком сложный»: строк
 * в срезе больше, чем она готова пересчитать точно. Повторяем с выборкой —
 * цифры становятся чуть грубее, но срез есть, а это лучше пустоты.
 */
function a_metrika_ask($base, $cfg, $q, $label, &$err) {
  $try = function ($q) use ($base, $cfg) {
    return a_http($base . '?' . http_build_query($q),
                  array('headers' => array('Authorization: OAuth ' . $cfg['metrika_token'])));
  };
  list($code, $body) = $try($q);
  if ($code === 400 && strpos((string)$body, 'слишком сложн') !== false) {
    a_log($label . ': запрос слишком сложный, повтор с выборкой');
    $q['accuracy'] = '0.1';
    list($code, $body) = $try($q);
    if ($code === 400) {                       // и выборки мало — берём грубее
      $q['accuracy'] = 'low';
      list($code, $body) = $try($q);
    }
  }
  if ($code !== 200) {
    a_log($label . ' HTTP ' . $code . ' ' . mb_substr((string)$body, 0, 160));
    $err = a_why('HTTP ' . $code, $body);
    return null;
  }
  $j = json_decode($body, true);
  return is_array($j) && isset($j['data']) ? $j : null;
}

/**
 * Цели счётчика. Список спрашиваем один раз за запуск: он меняется редко,
 * а метод управления считается в тех же лимитах, что и отчёты.
 */
function a_metrika_goal_list($cfg) {
  static $cache = null;
  if ($cache !== null) return $cache;
  $cache = array();
  if (empty($cfg['metrika_token']) || empty($cfg['metrika_counter'])) return $cache;
  $mgmt = !empty($cfg['metrika_mgmt']) ? rtrim($cfg['metrika_mgmt'], '/')
        : 'https://api-metrika.yandex.net/management/v1';
  list($code, $body) = a_http($mgmt . '/counter/'
    . rawurlencode($cfg['metrika_counter']) . '/goals',
    array('headers' => array('Authorization: OAuth ' . $cfg['metrika_token'])));
  if ($code === 200) {
    $j = json_decode((string)$body, true);
    foreach ((isset($j['goals']) ? $j['goals'] : array()) as $g) {
      if (!isset($g['id'])) continue;
      $cache[] = array('id' => $g['id'], 'name' => isset($g['name']) ? $g['name'] : ('цель ' . $g['id']));
    }
  } else {
    a_log('Метрика/цели HTTP ' . $code . ' ' . mb_substr((string)$body, 0, 160));
  }
  return $cache;
}

/**
 * Конверсии по целям из самой Метрики — та самая автоматическая атрибуция.
 *
 * Наш журнал заявок знает только метки, которые были в адресе: прямой заход
 * после рекламного клика в нём уже не реклама. Метрика считает иначе — она
 * помнит визиты человека и приписывает конверсию последнему значимому
 * источнику. Поэтому цифры отсюда и из журнала расходятся, и обе нужны:
 * журнал говорит, что заявка была, Метрика — чему её засчитать.
 */
function a_metrika_goals($cfg, $from, $to) {
  if (empty($cfg['metrika_token']) || empty($cfg['metrika_counter'])) {
    return array('ok' => false, 'error' => 'нет доступа к Метрике');
  }
  $base = 'https://api-metrika.yandex.net/stat/v1/data';
  $counter = $cfg['metrika_counter'];
  $err = '';

  $goals = a_metrika_goal_list($cfg);
  if (!$goals) return array('ok' => false, 'error' => 'на счётчике нет целей', 'goals' => array());

  // конверсии по кампаниям Директа — по модели атрибуции самой Метрики
  $out = array('goals' => $goals, 'by_campaign' => array(), 'total' => 0);
  foreach ($goals as $g) {
    $q = array(
      'ids' => $counter, 'date1' => $from, 'date2' => $to, 'lang' => 'ru', 'limit' => 100,
      'dimensions' => a_dim('DirectClickOrderName', $cfg),
      'metrics' => 'ym:s:goal' . $g['id'] . 'reaches,ym:s:visits',
      'filters' => a_dim('TrafficSource', $cfg) . "=='ad'",
      'sort' => '-ym:s:goal' . $g['id'] . 'reaches',
      'attribution' => a_attr_code($cfg),
    );
    $j = a_metrika_ask($base, $cfg, $q, 'Метрика/цель ' . $g['id'], $err);
    if ($j === null) continue;
    foreach ($j['data'] as $r) {
      $name = isset($r['dimensions'][0]['name']) ? $r['dimensions'][0]['name'] : '';
      $n = (int)$r['metrics'][0];
      if ($name === '' || $n === 0) continue;
      if (!isset($out['by_campaign'][$name])) {
        $out['by_campaign'][$name] = array('campaign' => $name, 'goals' => array(), 'total' => 0);
      }
      $out['by_campaign'][$name]['goals'][$g['name']] = $n;
      $out['by_campaign'][$name]['total'] += $n;
      $out['total'] += $n;
    }
  }
  $out['by_campaign'] = array_values($out['by_campaign']);
  usort($out['by_campaign'], function ($a, $b) {
    $x = $b['total']; $y = $a['total'];
    return $x == $y ? 0 : ($x > $y ? 1 : -1);
  });
  $out['ok'] = true;
  return $out;
}

/* ── ИИ-аналитик: разбор цифр и ответы на вопросы ────────────────────────── */
// Модель получает только те цифры, что собраны в снапшот, и работает строго
// по ним. Своя копия вызова, а не общая с chat.php: виджет на сайте — рабочий
// код, и трогать его ради аналитики не стоит.
function a_yagpt($cfg, $system, $msgs, $maxTokens) {
  if (empty($cfg['yagpt_key']) || empty($cfg['yagpt_folder'])) {
    return array('ok' => false, 'error' => 'нет ключа YandexGPT');
  }
  $url   = !empty($cfg['yagpt_url']) ? $cfg['yagpt_url'] : 'https://llm.api.cloud.yandex.net/foundationModels/v1/completion';
  $model = !empty($cfg['yagpt_model']) ? $cfg['yagpt_model'] : 'yandexgpt';
  $payload = json_encode(array(
    'modelUri' => 'gpt://' . $cfg['yagpt_folder'] . '/' . $model . '/latest',
    'completionOptions' => array('stream' => false, 'temperature' => 0.3, 'maxTokens' => (string)$maxTokens),
    'messages' => array_merge(array(array('role' => 'system', 'text' => $system)), $msgs),
  ), JSON_UNESCAPED_UNICODE);

  list($code, $body) = a_http($url, array('method' => 'POST', 'body' => $payload, 'headers' => array(
    'Content-Type: application/json',
    'Authorization: Api-Key ' . $cfg['yagpt_key'],
    'x-folder-id: ' . $cfg['yagpt_folder'],
  )));
  if ($code !== 200) {
    a_log('YandexGPT HTTP ' . $code . ' ' . mb_substr((string)$body, 0, 300));
    return array('ok' => false, 'error' => a_why('HTTP ' . $code, $body));
  }
  $j = json_decode($body, true);
  $txt = isset($j['result']['alternatives'][0]['message']['text']) ? $j['result']['alternatives'][0]['message']['text'] : '';
  if ($txt === '') { a_log('YandexGPT: пустой ответ ' . mb_substr((string)$body, 0, 200)); return array('ok' => false, 'error' => 'пустой ответ модели'); }
  return array('ok' => true, 'text' => trim($txt),
               'usage' => isset($j['result']['usage']) ? $j['result']['usage'] : null);
}

// Факты для модели: короткая сводка цифр вместо сырого JSON — так дешевле
// по токенам и меньше шансов, что модель начнёт домысливать.
function a_ai_facts($r, $p, $seo) {
  $t = $r['total']; $pt = $p['total'];
  // Короткая запись: «было → стало». Слова вроде «руб» и «нет данных»
  // повторялись в каждой строке и стоили токенов на пустом месте.
  $v = function ($x) { return $x === null || $x === '' ? '—' : (is_float($x) ? round($x, 1) : $x); };
  $d = function ($now, $was) use ($v) { return $v($now) . ($was === null || $was === '' || $was == 0 ? '' : ' (было ' . $v($was) . ')'); };
  $L = array();
  $L[] = 'Период ' . $r['from'] . '..' . $r['to'] . ', сравнение с ' . $p['from'] . '..' . $p['to'] . '. Деньги в рублях.';
  $L[] = 'Директ: расход ' . $d($t['cost'], $pt['cost']) . '; показы ' . $d($t['impressions'], $pt['impressions'])
       . '; клики ' . $d($t['clicks'], $pt['clicks']) . '; CTR ' . $v($t['ctr']) . '%; цена клика ' . $v($t['cpc'])
       . '; визиты из рекламы ' . $d($t['visits_ads'], $pt['visits_ads']) . '.';
  $L[] = 'Заявки: всего ' . $d($t['leads'], $pt['leads']) . '; с меткой кампании ' . $v($t['leads_ads'])
       . '; без метки ' . $v($t['leads_other']) . '; цена заявки ' . $d($t['cpl'], $pt['cpl']) . '.';
  $L[] = 'Сайт: визиты ' . $d($t['visits'], $pt['visits']) . '; отказы ' . $v($t['bounce']) . '%; конверсия ' . $v($t['cr']) . '%.';
  $L[] = 'Поиск: показы ' . $d($t['shows'], $pt['shows']) . '; клики ' . $v($t['search_clicks'])
       . '; позиция ' . $v($t['pos']) . '; визиты из поиска ' . $v($t['visits_search']) . '.';

  // Топы урезаны: дальше первых строк модель всё равно не делает выводов,
  // а токены тратятся на каждую.
  $line = function ($rows, $fn, $n) { $o = array(); foreach (array_slice($rows, 0, $n) as $x) $o[] = $fn($x); return implode('; ', $o); };
  if (!empty($r['campaigns'])) {
    $L[] = 'Кампании (расход/клики/CTR/заявки): ' . $line($r['campaigns'], function ($c) {
      return $c['campaign'] . ' ' . round($c['cost']) . '/' . $c['clicks'] . '/'
           . ($c['ctr'] === null ? '—' : $c['ctr']) . '%/' . (int)$c['leads']; }, 6) . '.';
  }
  if (!empty($r['phrases'])) {
    // Частотность рядом с расходом: по ней видно, редкий это запрос
    // или мы просто не выигрываем аукцион.
    $ws = a_read('wordstat', array());
    $L[] = 'Фразы (расход/показы/клики/CTR/частотность в месяц): ' . $line($r['phrases'], function ($c) use ($ws) {
      $f = a_ws_get($ws, $c['phrase']);
      return $c['phrase'] . ' ' . round($c['cost']) . '/' . $c['impressions'] . '/' . $c['clicks'] . '/'
           . ($c['ctr'] === null ? '—' : $c['ctr']) . '%'
           . ($f === null ? '' : '/~' . $f); }, 8) . '.';
  }
  // Стык расхода и поведения: по нему видно не «дорого» и не «отказы»,
  // а дорого при отказах — то есть где деньги уходят впустую.
  if ($lt0 = a_read('latest', null)) {
    if (!empty($lt0['match']['campaigns'])) {
      $mm = array();
      foreach (array_slice($lt0['match']['campaigns'], 0, 8) as $x) {
        $mm[] = $x['name'] . ' ' . $x['cost'] . '₽/' . $x['clicks'] . 'кл'
              . ($x['visits'] === null ? '' : '/' . $x['visits'] . 'виз')
              . ($x['reach'] === null ? '' : '/дошло ' . $x['reach'] . '%')
              . ($x['bounce'] === null ? '' : '/отказы ' . $x['bounce'] . '%')
              . '/' . $x['leads'] . 'зая';
      }
      $L[] = 'Кампании на стыке Директа и Метрики (расход/клики/визиты/доля дошедших/отказы/заявки): '
           . implode('; ', $mm) . '.';
    }
    if (!empty($lt0['metrika_direct']['platforms'])) {
      $pp = array();
      foreach ($lt0['metrika_direct']['platforms'] as $x) {
        $pp[] = $x['name'] . ' ' . $x['visits'] . 'виз/отказы ' . $x['bounce'] . '%';
      }
      $L[] = 'Поиск против сетей: ' . implode('; ', $pp) . '.';
    }
  }

  // Площадки РСЯ берём из последнего снапшота: по дням Директ их не отдаёт,
  // да и смысла в суточном разрезе по площадке нет — важен итог за период.
  $lt = a_read('latest', null);
  if ($lt && !empty($lt['placements'])) {
    $pl = array();
    foreach (array_slice($lt['placements'], 0, 10) as $x) {
      $pl[] = $x['placement'] . ' ' . round($x['cost']) . '/' . $x['impressions'] . '/'
            . $x['clicks'] . '/' . ($x['ctr'] === null ? '—' : $x['ctr']) . '%';
    }
    $L[] = 'Площадки РСЯ (расход/показы/клики/CTR): ' . implode('; ', $pl) . '.';
  } else {
    /* Пустой срез и отсутствующий срез — разные вещи, и модель должна
       отвечать по-разному: «сетевых показов не было» против «данные не
       собрались». Без этой строки она просто говорит «в данных нет»,
       и непонятно, то ли чистить нечего, то ли сбор сломан. */
    $why = '';
    if ($lt && !empty($lt['errors'])) {
      foreach ($lt['errors'] as $e) {
        if (mb_strpos($e, 'Площадки') !== false) { $why = ' Причина: ' . $e . '.'; break; }
      }
    }
    $L[] = 'Площадки РСЯ: срез пуст — в последнем сборе площадок нет.' . $why
         . ' Это может значить и что сетевых показов не было, и что отчёт не собрался;'
         . ' списка площадок для запрета по этим данным составить нельзя.';
  }
  if (!empty($r['sources'])) {
    $L[] = 'Источники (визиты/отказы): ' . $line($r['sources'], function ($c) {
      return $c['source'] . ' ' . $c['visits'] . '/' . ($c['bounce'] === null ? '—' : $c['bounce']) . '%'; }, 5) . '.';
  }
  if (!empty($r['pages'])) {
    $L[] = 'Страницы (просмотры/заявки): ' . $line($r['pages'], function ($c) {
      return $c['page'] . ' ' . $c['views'] . '/' . (int)$c['leads']; }, 6) . '.';
  }
  if (!empty($r['forms'])) {
    $o = array(); $i = 0;
    foreach ($r['forms'] as $k => $n) { if ($i++ >= 6) break; $o[] = $k . ' ' . $n; }
    $L[] = 'Формы: ' . implode('; ', $o) . '.';
  }
  if (!empty($seo['queries']) && !empty($r['phrases'])) {
    // Запросы, по которым сайт уже в первой десятке органики, а мы за них
    // ещё и платим. Самый дешёвый способ сократить расход без потери трафика.
    $tops = array();
    foreach ($seo['queries'] as $q) {
      $pos = isset($q['position']) ? $q['position'] : (isset($q['pos']) ? $q['pos'] : null);
      if ($pos !== null && $pos <= 10) $tops[a_ws_norm($q['query'])] = round($pos, 1);
    }
    $both = array();
    foreach ($r['phrases'] as $c) {
      $k = a_ws_norm($c['phrase']);
      if (isset($tops[$k]) && $c['cost'] > 0) {
        $both[] = $k . ' — в органике ' . $tops[$k] . ', в Директе ' . round($c['cost']) . ' ₽';
      }
      if (count($both) >= 6) break;
    }
    if ($both) $L[] = 'Платим за то, что уже есть в органике: ' . implode('; ', $both) . '.';
  }
  if (!empty($seo['queries'])) {
    $L[] = 'Запросы (показы/клики/позиция): ' . $line($seo['queries'], function ($q) {
      return (isset($q['query']) ? $q['query'] : '') . ' ' . (isset($q['shows']) ? $q['shows'] : 0) . '/'
           . (isset($q['clicks']) ? $q['clicks'] : 0) . '/' . (isset($q['pos']) ? round($q['pos'], 1) : '—'); }, 6) . '.';
  }

  // Дни: при длинном периоде посуточный список раздувается, поэтому
  // недели сворачиваем в одну строку каждая.
  $days = $r['days'];
  if (count($days) > 16) {
    $weeks = array(); $i = 0;
    foreach ($days as $x) {
      $k = intdiv($i++, 7);
      if (!isset($weeks[$k])) $weeks[$k] = array('from' => $x['date'], 'to' => $x['date'], 'cost' => 0, 'clicks' => 0, 'visits' => 0, 'leads' => 0);
      $weeks[$k]['to'] = $x['date'];
      $weeks[$k]['cost'] += $x['cost']; $weeks[$k]['clicks'] += $x['clicks'];
      $weeks[$k]['visits'] += $x['visits']; $weeks[$k]['leads'] += $x['leads'];
    }
    $L[] = 'По неделям (расход/клики/визиты/заявки): ' . implode('; ', array_map(function ($w) {
      return $w['from'] . '..' . $w['to'] . ' ' . $w['cost'] . '/' . $w['clicks'] . '/' . $w['visits'] . '/' . $w['leads'];
    }, $weeks)) . '.';
  } else {
    $L[] = 'По дням (расход/клики/визиты/заявки): ' . implode('; ', array_map(function ($x) {
      return substr($x['date'], 5) . ' ' . $x['cost'] . '/' . $x['clicks'] . '/' . $x['visits'] . '/' . $x['leads'];
    }, $days)) . '.';
  }
  return implode("\n", $L);
}

function a_ai_system() {
  // Файл ai-context.txt лежит рядом с этим скриптом и хранит то, чего нет
  // в цифрах: экономику, цикл сделки, что уже пробовали. Без него модель
  // рассуждает общими словами. Файла может не быть — это нормально.
  $extra = '';
  $f = __DIR__ . '/ai-context.txt';
  if (is_readable($f)) {
    $txt = trim((string)file_get_contents($f));
    if ($txt !== '') $extra = ' Вот что нужно знать о бизнесе и о том, как ведётся реклама — '
      . 'учитывай это в каждом выводе: ' . mb_substr($txt, 0, 4000);
  }
  return $extra . ' Ты — аналитик рекламы и поискового продвижения проектной компании «Сфера». '
    . 'Компания проектирует коммерческую недвижимость и получает разрешения на строительство в Москве, '
    . 'Московской и Тверской областях. Средний чек высокий, заявок мало по своей природе — '
    . 'это нормально для такого бизнеса, не считай единичные заявки статистикой. '
    . 'Отвечай ТОЛЬКО по цифрам, которые тебе дали. Никогда не придумывай данные, которых нет: '
    . 'Никогда не подменяй один срез другим: кампания — это не площадка, фраза — не запрос '
    . 'из поиска, источник — не кампания. Если спросили про срез, которого нет в данных, '
    . 'прямо ответь, что такого среза нет, и назови, какой есть. '
    . 'если чего-то не хватает для вывода, так и скажи. Не давай общих советов уровня «улучшите объявления» — '
    . 'каждая рекомендация должна опираться на конкретную цифру из данных и называть её. '
    . 'Пиши по-русски, коротко и по делу, без вступлений и без канцелярита. Валюта — рубли.';
}

/* ── Кто приходит: возраст, пол, география, устройства ───────────────────────
   Эти срезы отвечают на вопрос, который не виден ни в расходе, ни в визитах:
   кого именно приводит реклама. Для проектной компании это важнее среднего
   по больнице — решение о здании принимает собственник, а не студент.

   Каждый срез собираем дважды: по всем визитам и отдельно по рекламным.
   Разница между ними и показывает, тот ли трафик покупается. */

function a_metrika_audience($cfg, $from, $to) {
  if (empty($cfg['metrika_token'])) return array('ok' => false, 'error' => 'нет metrika_token');
  $counter = !empty($cfg['metrika_counter']) ? $cfg['metrika_counter'] : '110089691';
  $base = !empty($cfg['metrika_api']) ? $cfg['metrika_api'] : 'https://api-metrika.yandex.net/stat/v1/data';
  $err = '';

  $ask = function ($dim, $limit, $adsOnly) use ($base, $cfg, $counter, $from, $to, &$err) {
    $q = array(
      'ids' => $counter, 'date1' => $from, 'date2' => $to, 'lang' => 'ru', 'limit' => $limit,
      'dimensions' => $dim,
      'metrics' => 'ym:s:visits,ym:s:bounceRate,ym:s:pageDepth',
      'sort' => '-ym:s:visits',
    );
    if ($adsOnly) $q['filters'] = a_dim('TrafficSource', $cfg) . "=='ad'";
    $j = a_metrika_ask($base, $cfg, $q, 'Метрика/аудитория', $err);
    if ($j === null) return null;
    $o = array();
    foreach ($j['data'] as $r) {
      $n = isset($r['dimensions'][0]['name']) ? $r['dimensions'][0]['name'] : '';
      if ($n === '') continue;
      $o[] = array('name' => $n, 'visits' => (int)$r['metrics'][0],
                   'bounce' => round($r['metrics'][1], 1), 'depth' => round($r['metrics'][2], 2));
    }
    return $o;
  };

  $out = array();
  $dims = array(
    'age' => array('ym:s:ageInterval', 12, true),
    'gender' => array('ym:s:gender', 6, true),
    'region' => array('ym:s:regionArea', 20, false),
    'city' => array('ym:s:regionCity', 20, false),
    'device' => array('ym:s:deviceCategory', 8, true),
  );
  foreach ($dims as $key => $d) {
    list($dim, $limit, $withAds) = $d;
    $all = $ask($dim, $limit, false);
    if ($all !== null) $out[$key] = $all;
    if ($withAds) {
      $ads = $ask($dim, $limit, true);
      if ($ads !== null) $out[$key . '_ads'] = $ads;
    }
  }
  if (!$out) return array('ok' => false, 'error' => $err !== '' ? $err : 'срезы аудитории не отдались');
  return array('ok' => true, 'data' => $out);
}

/* ── Стык Директа и Метрики ──────────────────────────────────────────────────
   Директ знает, сколько потрачено и сколько кликов. Метрика знает, что люди
   делали на сайте. По отдельности каждый отвечает на половину вопроса:
   «дорогая кампания» и «кампания с отказами» — это разные списки, а решение
   принимается по их пересечению.

   Метрика умеет отдавать визиты в разрезе Директа — по кампании, фразе,
   типу площадки и условию показа. Собираем эти срезы и склеиваем с расходом
   по названию кампании и по тексту фразы. */

function a_metrika_direct($cfg, $from, $to) {
  if (empty($cfg['metrika_token'])) return array('ok' => false, 'error' => 'нет metrika_token');
  $counter = !empty($cfg['metrika_counter']) ? $cfg['metrika_counter'] : '110089691';
  $base = !empty($cfg['metrika_api']) ? $cfg['metrika_api'] : 'https://api-metrika.yandex.net/stat/v1/data';
  $err = '';

  $ask = function ($dim, $limit) use ($base, $cfg, $counter, $from, $to, &$err) {
    $q = array(
      'ids' => $counter, 'date1' => $from, 'date2' => $to, 'lang' => 'ru', 'limit' => $limit,
      'dimensions' => $dim,
      'metrics' => 'ym:s:visits,ym:s:bounceRate,ym:s:pageDepth,ym:s:avgVisitDurationSeconds',
      'sort' => '-ym:s:visits',
      // только рекламные визиты: без фильтра в срез попадёт вся посещаемость
      'filters' => a_dim('TrafficSource', $cfg) . "=='ad'",
      'attribution' => a_attr_code($cfg),
    );
    $j = a_metrika_ask($base, $cfg, $q, 'Метрика/Директ', $err);
    return $j === null ? null : $j['data'];
  };

  $out = array();
  $pack = function ($rows) {
    $o = array();
    foreach ($rows as $r) {
      $name = isset($r['dimensions'][0]['name']) ? $r['dimensions'][0]['name'] : '';
      if ($name === '' || $name === 'Не определено') continue;
      $o[] = array(
        'name' => $name,
        'visits' => (int)$r['metrics'][0],
        'bounce' => round($r['metrics'][1], 1),
        'depth' => round($r['metrics'][2], 2),
        'duration' => (int)$r['metrics'][3],
      );
    }
    return $o;
  };

  $camp = $ask(a_dim('DirectClickOrderName', $cfg), 200);
  if ($camp !== null) $out['campaigns'] = $pack($camp);
  $phr = $ask(a_dim('DirectPhrase', $cfg), 300);
  if ($phr !== null) $out['phrases'] = $pack($phr);
  $plat = $ask(a_dim('DirectPlatformType', $cfg), 20);
  if ($plat !== null) $out['platforms'] = $pack($plat);

  if (!$out) return array('ok' => false, 'error' => $err !== '' ? $err : 'срез по Директу не отдался');
  return array('ok' => true, 'data' => $out);
}

/** Ключ для сопоставления: регистр и лишние пробелы в названиях не совпадают. */
function a_match_key($s) {
  $s = mb_strtolower(trim((string)$s));
  return preg_replace('/\s+/u', ' ', $s);
}

/**
 * Склейка расхода из Директа с поведением из Метрики.
 * Возвращает строки, где рядом стоят деньги и то, что за них получено.
 */
function a_match_rows($directRows, $metrikaRows, $nameKey) {
  $by = array();
  foreach ((array)$metrikaRows as $m) $by[a_match_key($m['name'])] = $m;
  $out = array();
  foreach ((array)$directRows as $d) {
    $k = a_match_key($d[$nameKey]);
    $m = isset($by[$k]) ? $by[$k] : null;
    $row = array(
      'name' => $d[$nameKey],
      'cost' => round(isset($d['cost']) ? $d['cost'] : 0),
      'clicks' => isset($d['clicks']) ? $d['clicks'] : 0,
      'impressions' => isset($d['impressions']) ? $d['impressions'] : 0,
      'visits' => $m ? $m['visits'] : null,
      'bounce' => $m ? $m['bounce'] : null,
      'depth' => $m ? $m['depth'] : null,
      'leads' => isset($d['leads']) ? (int)$d['leads'] : 0,
    );
    // Доля кликов, дошедших до сайта: меньше половины — либо долгая загрузка,
    // либо скликивание. Это то, чего не видно ни в одном отчёте по отдельности.
    $row['reach'] = ($row['clicks'] && $row['visits'] !== null)
      ? round(100 * $row['visits'] / $row['clicks']) : null;
    $row['cpl'] = $row['leads'] ? round($row['cost'] / $row['leads']) : null;
    $out[] = $row;
  }
  usort($out, function ($a, $b) { $x = $b['cost']; $y = $a['cost']; return $x == $y ? 0 : ($x > $y ? 1 : -1); });
  return $out;
}

/* ── Вордстат: частотность запросов ──────────────────────────────────────────
   Без частотности агент не отличает редкий запрос от задушенного ставкой:
   и там и там в отчёте будет один показ. Вордстат отвечает на этот вопрос,
   а заодно показывает, сколько спроса режет минус-слово.

   Доступ выдаётся по заявке, лимит — тысяча запросов в сутки. Поэтому
   частотность кэшируется на месяц: она меняется медленно, а лимит тратить
   впустую нельзя. Нет ключа — всё работает как раньше, просто без цифр. */

function a_ws_norm($phrase) {
  // В отчёте Директа фраза приходит с минус-словами и названием кампании.
  // Вордстату нужна только сама фраза.
  $s = (string)$phrase;
  $i = mb_strrpos($s, ' — ');
  if ($i !== false) $s = mb_substr($s, 0, $i);
  $s = preg_replace('/\s-\S+/u', '', $s);          // минус-слова
  $s = preg_replace('/[!+"\[\]]/u', ' ', $s);      // операторы Директа
  $s = trim(preg_replace('/\s+/u', ' ', $s));
  return mb_strtolower($s);
}

/** Частотность одной фразы. Возвращает число или null. */
function a_wordstat_one($cfg, $phrase, $regions) {
  $url = !empty($cfg['wordstat_api']) ? $cfg['wordstat_api'] : 'https://api.wordstat.yandex.net';
  $body = json_encode(array(
    'phrase' => $phrase,
    'regions' => $regions,
    'devices' => array('all'),
  ), JSON_UNESCAPED_UNICODE);
  list($code, $resp) = a_http($url . '/v1/topRequests', array(
    'method' => 'POST', 'body' => $body,
    'headers' => array('Content-Type: application/json',
                       'Authorization: Bearer ' . $cfg['wordstat_token']),
  ));
  if ($code !== 200) { a_log('Вордстат HTTP ' . $code . ' ' . mb_substr((string)$resp, 0, 200)); return null; }
  $j = json_decode($resp, true);
  // В ответе сама фраза лежит первой строкой топа либо отдельным полем.
  if (isset($j['totalCount'])) return (int)$j['totalCount'];
  if (isset($j['topRequests'][0]['count'])) return (int)$j['topRequests'][0]['count'];
  return null;
}

/**
 * Частотность для списка фраз с кэшем на месяц.
 * $limit бережёт суточную квоту: за один сбор добираем не больше нужного.
 */
function a_wordstat($cfg, $phrases, $limit = 40) {
  if (empty($cfg['wordstat_token'])) return array('ok' => false, 'error' => 'нет wordstat_token');
  $regions = !empty($cfg['wordstat_regions']) ? $cfg['wordstat_regions'] : array(1, 10645); // Москва и область, Тверская
  $cache = a_read('wordstat', array());
  $fresh = date('Y-m-d', strtotime('-30 day'));
  $asked = 0;

  foreach ($phrases as $raw) {
    $key = a_ws_norm($raw);
    if ($key === '' || mb_strlen($key) < 3) continue;
    // Автотаргетинг — не фраза, спрашивать по нему частотность нечего,
    // а квоту он бы съедал наравне с настоящими запросами.
    if (strpos($key, '--') === 0 || strpos($key, 'autotargeting') !== false) continue;
    if (isset($cache[$key]) && !empty($cache[$key]['at']) && $cache[$key]['at'] >= $fresh) continue;
    if ($asked >= $limit) break;
    $n = a_wordstat_one($cfg, $key, $regions);
    $asked++;
    if ($n === null) continue;
    $cache[$key] = array('shows' => $n, 'at' => date('Y-m-d'));
    usleep(120000); // не упираемся в десять запросов в секунду
  }
  if ($asked) a_write('wordstat', $cache);
  return array('ok' => true, 'data' => $cache, 'asked' => $asked);
}

/** Частотность для фразы из отчёта — берём только из кэша, без обращений. */
function a_ws_get($cache, $phrase) {
  $k = a_ws_norm($phrase);
  return isset($cache[$k]['shows']) ? (int)$cache[$k]['shows'] : null;
}

/* ── ИИ-агент по Директу: профиль принципов ──────────────────────────────────
   Агент без понимания принципов оптимизирует по учебнику и сносит то, что
   держат намеренно. Поэтому сначала бриф, и только потом советы. Профиль —
   не разовая анкета: каждое решение владельца дописывает в него правило,
   и со временем агент знает подход лучше, чем описано в любом брифе. */

function a_agent_questions() {
  // Вопросы сгруппированы по блокам и почти везде имеют готовые варианты:
  // владельцу быстрее ткнуть в подходящий, чем формулировать с нуля.
  // Поле для своих слов есть у каждого вопроса — варианты не должны
  // ограничивать того, кому есть что добавить.
  // type: one — один вариант, many — несколько, text — только свои слова.
  return array(

    /* ── Деньги и цель ─────────────────────────────────────────────── */
    array('id' => 'cpl_ok', 'block' => 'Деньги и цель', 'type' => 'one',
      'q' => 'Какая цена заявки для вас нормальная?',
      'why' => 'Главный порог: по нему агент решает, что оставлять, а что резать.',
      'options' => array('до 2 000 ₽', 'до 4 000 ₽', 'до 6 000 ₽', 'до 10 000 ₽', 'до 15 000 ₽', 'важнее качество, чем цена')),
    array('id' => 'cpl_max', 'block' => 'Деньги и цель', 'type' => 'one',
      'q' => 'С какой цены заявка считается дорогой?',
      'why' => 'Граница, после которой агент предлагает вмешаться.',
      'options' => array('от 5 000 ₽', 'от 8 000 ₽', 'от 12 000 ₽', 'от 20 000 ₽', 'смотрим по ситуации')),
    array('id' => 'lead_what', 'block' => 'Деньги и цель', 'type' => 'many',
      'q' => 'Что считается заявкой?',
      'why' => 'Иначе агент посчитает результатом не то, за чем вы гонитесь.',
      'options' => array('звонок', 'форма на сайте', 'чат на сайте', 'Telegram', 'MAX', 'письмо на почту', 'заявка с лид-магнита')),
    array('id' => 'lead_main', 'block' => 'Деньги и цель', 'type' => 'one',
      'q' => 'Какое обращение самое ценное?',
      'why' => 'На него агент будет ориентироваться в первую очередь.',
      'options' => array('звонок', 'форма', 'чат', 'мессенджер', 'все равнозначны')),
    array('id' => 'budget', 'block' => 'Деньги и цель', 'type' => 'one',
      'q' => 'Месячный бюджет на Директ?',
      'why' => 'От него зависит, что агент может предлагать: перенос денег или только сокращение.',
      'options' => array('до 50 000 ₽', '50–100 000 ₽', '100–200 000 ₽', '200–400 000 ₽', 'больше 400 000 ₽')),
    array('id' => 'budget_move', 'block' => 'Деньги и цель', 'type' => 'one',
      'q' => 'Можно ли перераспределять бюджет между кампаниями?',
      'why' => 'Без этого агент сможет только резать, но не усиливать работающее.',
      'options' => array('да, свободно', 'да, но с согласованием', 'нет, бюджеты фиксированы')),
    array('id' => 'tradeoff', 'block' => 'Деньги и цель', 'type' => 'one',
      'q' => 'Что важнее: объём или цена?',
      'why' => 'Развилка, из которой следует половина решений по ставкам.',
      'options' => array('больше заявок, даже дороже', 'меньше, но дешевле', 'держать баланс')),
    array('id' => 'norm', 'block' => 'Деньги и цель', 'type' => 'one',
      'q' => 'Сколько заявок в неделю для вас норма?',
      'why' => 'Граница между «работает» и «надо вмешаться».',
      'options' => array('1–2', '3–5', '6–10', 'больше 10')),

    /* ── Директ: структура ─────────────────────────────────────────── */
    array('id' => 'untouch', 'block' => 'Директ', 'type' => 'text',
      'q' => 'Какие кампании нельзя трогать ни при каких условиях?',
      'why' => 'Стоп-лист: по этим кампаниям агент не предложит ничего. Перечислите названия.'),
    array('id' => 'longplay', 'block' => 'Директ', 'type' => 'text',
      'q' => 'Какие кампании работают вдолгую и не оцениваются по заявкам за неделю?',
      'why' => 'Например, показы на статьи: расход есть, заявка приходит позже и с другого канала.'),
    array('id' => 'search_rsy', 'block' => 'Директ', 'type' => 'one',
      'q' => 'Что приоритетнее: поиск или сети?',
      'why' => 'Определяет, куда агент предложит двигать деньги.',
      'options' => array('поиск важнее', 'сети важнее', 'оба нужны', 'сети только для узнаваемости')),
    array('id' => 'autotarget', 'block' => 'Директ', 'type' => 'one',
      'q' => 'Как относиться к автотаргетингу?',
      'why' => 'Он часто съедает заметную долю бюджета с низким CTR.',
      'options' => array('резать смело', 'резать осторожно', 'оставить как есть', 'разберитесь и предложите')),
    array('id' => 'strategy', 'block' => 'Директ', 'type' => 'one',
      'q' => 'Какие стратегии используете?',
      'why' => 'На автостратегиях ручное управление ставками бессмысленно — агент будет предлагать другое.',
      'options' => array('ручное управление', 'автостратегии', 'и то и другое', 'не знаю')),
    array('id' => 'places', 'block' => 'Директ', 'type' => 'one',
      'q' => 'Насколько агрессивно чистить площадки РСЯ?',
      'why' => 'На площадках сливается бюджет, но слишком жёсткая чистка сокращает охват.',
      'options' => array('чистить смело', 'чистить осторожно', 'только с моего согласия', 'не трогать')),
    array('id' => 'minus', 'block' => 'Директ', 'type' => 'one',
      'q' => 'Как добавлять минус-слова?',
      'why' => 'Минус-слово режет спрос — важно, насколько вы готовы рисковать охватом.',
      'options' => array('смело, лишь бы не было мусора', 'осторожно, только очевидное', 'показывать список на утверждение')),
    array('id' => 'bid_step', 'block' => 'Директ', 'type' => 'one',
      'q' => 'Каким шагом менять ставки?',
      'why' => 'Крупный шаг быстрее даёт эффект, мелкий безопаснее.',
      'options' => array('до 10 % за раз', 'до 20 %', 'до 30 %', 'по обстоятельствам')),

    /* ── Метрика: поведение ────────────────────────────────────────── */
    array('id' => 'bounce_bad', 'block' => 'Метрика', 'type' => 'one',
      'q' => 'С какого процента отказы считаются плохими?',
      'why' => 'Ориентир, по которому агент будет отмечать проблемный трафик.',
      'options' => array('выше 20 %', 'выше 30 %', 'выше 40 %', 'выше 50 %')),
    array('id' => 'depth', 'block' => 'Метрика', 'type' => 'one',
      'q' => 'Важна ли глубина просмотра?',
      'why' => 'Для длинного цикла сделки глубина говорит больше, чем мгновенная заявка.',
      'options' => array('да, это важный сигнал', 'скорее да', 'не показатель')),
    array('id' => 'goals', 'block' => 'Метрика', 'type' => 'many',
      'q' => 'Какие цели в Метрике для вас главные?',
      'why' => 'Агент будет считать результатом именно их.',
      'options' => array('отправка формы', 'клик по телефону', 'открытие чата', 'переход в мессенджер', 'скачивание файла', 'глубина или время')),
    array('id' => 'micro', 'block' => 'Метрика', 'type' => 'one',
      'q' => 'Считать ли микроконверсии результатом?',
      'why' => 'При малом числе заявок микроконверсии — единственная статистика, по которой можно судить.',
      'options' => array('да, они помогают оценивать', 'только как дополнение', 'нет, результат — заявка')),

    /* ── Кто нужен ─────────────────────────────────────────────────── */
    array('id' => 'age', 'block' => 'Аудитория', 'type' => 'many',
      'q' => 'Возраст тех, кто принимает решение?',
      'why' => 'По этому срезу видно, приводит ли реклама тех, кто платит.',
      'options' => array('25–34', '35–44', '45–54', '55+', 'возраст не важен')),
    array('id' => 'gender', 'block' => 'Аудитория', 'type' => 'one',
      'q' => 'Есть ли перекос по полу?',
      'why' => 'Если перекос есть, на него можно настроить корректировки ставок.',
      'options' => array('в основном мужчины', 'в основном женщины', 'примерно поровну', 'не важно')),
    array('id' => 'geo_yes', 'block' => 'Аудитория', 'type' => 'many',
      'q' => 'Где реклама обязательна?',
      'why' => 'Эти регионы агент не тронет ни при каких цифрах.',
      'options' => array('Москва', 'Московская область', 'Тверь и область', 'вся Россия')),
    array('id' => 'geo_no', 'block' => 'Аудитория', 'type' => 'text',
      'q' => 'Где реклама точно не нужна?',
      'why' => 'Регионы, откуда заявки не превращаются в сделки.'),
    array('id' => 'device', 'block' => 'Аудитория', 'type' => 'one',
      'q' => 'С каких устройств приходят те, кто нужен?',
      'why' => 'Позволит корректировать ставки по типу устройства.',
      'options' => array('чаще компьютер', 'чаще телефон', 'поровну', 'не знаю')),

    /* ── Услуги и спрос ────────────────────────────────────────────── */
    array('id' => 'services_top', 'block' => 'Услуги', 'type' => 'many',
      'q' => 'Какие направления приоритетны?',
      'why' => 'Туда агент будет предлагать двигать бюджет.',
      'options' => array('разрешение на строительство', 'проектирование под ключ', 'отдельные процедуры', 'изыскания', 'экспертиза', 'реконструкция', 'легализация самостроя')),
    array('id' => 'services_no', 'block' => 'Услуги', 'type' => 'text',
      'q' => 'Что вы не берёте или брать не хотите?',
      'why' => 'Чтобы агент чистил трафик по этим темам, а не приводил его.'),
    array('id' => 'stop', 'block' => 'Услуги', 'type' => 'text',
      'q' => 'Слова и темы, по которым показов быть не должно?',
      'why' => 'Уйдут в минус-слова. Например: бесплатно, вакансии, скачать, курсы, своими руками.'),
    array('id' => 'object_size', 'block' => 'Услуги', 'type' => 'one',
      'q' => 'Объекты какого масштаба интересны?',
      'why' => 'Мелкие запросы можно отсекать, если они не превращаются в сделки.',
      'options' => array('любые', 'от 500 м²', 'от 1 000 м²', 'от 3 000 м²', 'только крупные')),

    /* ── Процесс ───────────────────────────────────────────────────── */
    array('id' => 'cycle', 'block' => 'Процесс', 'type' => 'one',
      'q' => 'Через сколько после клика обычно приходит заявка?',
      'why' => 'Задаёт окно, на котором вообще можно делать выводы.',
      'options' => array('в тот же день', 'за неделю', 'за две-три недели', 'дольше месяца')),
    array('id' => 'speed', 'block' => 'Процесс', 'type' => 'one',
      'q' => 'Как реагировать на просадку?',
      'why' => 'Определяет, насколько резкие действия агент будет предлагать.',
      'options' => array('сразу же', 'подождать несколько дней', 'подождать неделю', 'смотреть по масштабу')),
    array('id' => 'can_self', 'block' => 'Процесс', 'type' => 'many',
      'q' => 'Что агент мог бы делать сам, без вашего согласия?',
      'why' => 'Пока всё идёт через подтверждение — ответ пригодится, когда включим автопилот.',
      'options' => array('минус-слова', 'ставки', 'отключение площадок', 'остановка фраз', 'остановка кампаний', 'пока ничего')),
    array('id' => 'report', 'block' => 'Процесс', 'type' => 'one',
      'q' => 'Как часто вы хотите видеть предложения?',
      'why' => 'Чтобы агент не дёргал чаще, чем нужно.',
      'options' => array('каждый день', 'два раза в неделю', 'раз в неделю', 'когда есть что сказать')),
    array('id' => 'tried', 'block' => 'Процесс', 'type' => 'text',
      'q' => 'Что уже пробовали и что не сработало?',
      'why' => 'Чтобы агент не предлагал то, что вы уже прошли.'),
    array('id' => 'other', 'block' => 'Процесс', 'type' => 'text',
      'q' => 'Что ещё агенту стоит знать о вашем подходе?',
      'why' => 'Всё, что не уложилось в вопросы выше.'),
  );
}

function a_agent_profile() {
  $p = a_read('agent-profile', array());
  if (!isset($p['brief']))  $p['brief'] = array();
  if (!isset($p['rules']))  $p['rules'] = array();
  return $p;
}

function a_agent_save($p) {
  $p['updated'] = date('c');
  a_write('agent-profile', $p);
  return $p;
}

/** Профиль в виде текста для модели. Пустой профиль — тоже сигнал. */
function a_agent_context($p) {
  $qs = array();
  foreach (a_agent_questions() as $q) $qs[$q['id']] = $q;
  $blocks = array();
  foreach ($p['brief'] as $id => $ans) {
    // Раньше ответ был строкой, теперь это выбор плюс свои слова.
    // Старые профили читаем как прежде, чтобы ничего не потерялось.
    $pick = array(); $txt = '';
    if (is_array($ans)) {
      $pick = isset($ans['pick']) ? (array)$ans['pick'] : array();
      $txt = isset($ans['text']) ? trim((string)$ans['text']) : '';
    } else {
      $txt = trim((string)$ans);
    }
    if (!$pick && $txt === '') continue;
    $line = '— ' . (isset($qs[$id]) ? $qs[$id]['q'] : $id) . "\n  Ответ: ";
    $parts = array();
    if ($pick) $parts[] = implode(', ', $pick);
    if ($txt !== '') $parts[] = $txt;
    $line .= implode('. ', $parts);
    $b = isset($qs[$id]['block']) ? $qs[$id]['block'] : 'Прочее';
    $blocks[$b][] = $line;
  }
  $txt = '';
  if ($blocks) {
    $out = array();
    foreach ($blocks as $name => $lines) $out[] = $name . ":\n" . implode("\n", $lines);
    $txt = "Принципы владельца, полученные в брифе:\n" . implode("\n\n", $out);
  }
  if (!empty($p['rules'])) {
    $r = array();
    foreach ($p['rules'] as $x) $r[] = '— ' . $x['text'];
    $txt .= ($txt ? "\n\n" : '') . "Правила, накопленные из решений владельца:\n" . implode("\n", $r);
  }
  return $txt;
}

/** Сколько вопросов брифа закрыто, всего и по блокам. */
function a_agent_progress($p) {
  $all = a_agent_questions();
  $done = 0; $byBlock = array();
  foreach ($all as $q) {
    $b = $q['block'];
    if (!isset($byBlock[$b])) $byBlock[$b] = array('done' => 0, 'total' => 0);
    $byBlock[$b]['total']++;
    $a = isset($p['brief'][$q['id']]) ? $p['brief'][$q['id']] : null;
    $has = is_array($a)
      ? (!empty($a['pick']) || (isset($a['text']) && trim((string)$a['text']) !== ''))
      : (trim((string)$a) !== '');
    if ($has) { $done++; $byBlock[$b]['done']++; }
  }
  return array('done' => $done, 'total' => count($all), 'blocks' => $byBlock);
}

/* ── маршруты ────────────────────────────────────────────────────────────── */
if ($action === 'collect') {
  $days = isset($data['days']) ? max(1, min(90, (int)$data['days'])) : 7;
  $snap = a_collect($cfg, $days);
  echo json_encode(array('ok' => true, 'snapshot' => $snap), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'data') {
  $hist = a_read_capped('history', 40);
  echo json_encode(array('ok' => true, 'history' => $hist, 'latest' => a_read('latest', null)), JSON_UNESCAPED_UNICODE);
  exit;
}

// Свод за произвольный период плюс предыдущий отрезок той же длины —
// страница показывает динамику по каждой цифре.
if ($action === 'range') {
  $daily = a_read('daily', array());
  $keys = array_keys($daily);
  $lastDay = count($keys) ? end($keys) : date('Y-m-d', strtotime('-1 day'));
  $to = isset($data['to']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $data['to']) ? $data['to'] : $lastDay;
  $from = isset($data['from']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $data['from'])
        ? $data['from'] : date('Y-m-d', strtotime($to . ' -6 day'));
  if ($from > $to) { $t = $from; $from = $to; $to = $t; }

  $len = max(1, (int)round((strtotime($to) - strtotime($from)) / 86400) + 1);
  $prevTo = date('Y-m-d', strtotime($from . ' -1 day'));
  $prevFrom = date('Y-m-d', strtotime($prevTo . ' -' . ($len - 1) . ' day'));

  // Запросы, индексация и проблемы сайта Вебмастер отдаёт только суммарно за
  // период сбора — по дням их нет, поэтому вкладка SEO берёт их из снапшота.
  $latest = a_read('latest', null);
  $seo = array();
  if ($latest && !empty($latest['search'])) {
    $seo = $latest['search'];
    $seo['period'] = array('from' => $latest['from'], 'to' => $latest['to']);
  }

  echo json_encode(array('ok' => true,
    'range' => a_range($daily, $from, $to),
    'prev' => a_range($daily, $prevFrom, $prevTo),
    'seo' => $seo,
    'placements' => $latest && !empty($latest['placements']) ? $latest['placements'] : array(),
    'match' => $latest && !empty($latest['match']) ? $latest['match'] : array(),
    'audience' => $latest && !empty($latest['audience']) ? $latest['audience'] : array(),
    'goals' => $latest && !empty($latest['goals']) ? $latest['goals'] : array(),
    'platforms' => $latest && !empty($latest['metrika_direct']['platforms']) ? $latest['metrika_direct']['platforms'] : array(),
    'rules' => $latest && !empty($latest['rules']) ? $latest['rules'] : array(),
    'errors' => $latest && !empty($latest['errors']) ? $latest['errors'] : array(),
    'collected' => $latest && !empty($latest['collected']) ? $latest['collected'] : null,
    // По какой модели Метрика приписывала источник: цифры кабинета сверяют
    // с Метрикой, и модель должна быть видна, а не подразумеваться.
    'attribution' => a_attr_info($cfg),
    'available' => array('from' => count($keys) ? $keys[0] : null, 'to' => $lastDay, 'days' => count($keys)),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

// Ежедневный разбор. Результат кэшируется по периоду и времени сбора:
// пока данные те же, повторные открытия страницы не тратят токены.
if ($action === 'insight') {
  $daily = a_read('daily', array());
  $keys = array_keys($daily);
  $lastDay = count($keys) ? end($keys) : date('Y-m-d', strtotime('-1 day'));
  $to = isset($data['to']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $data['to']) ? $data['to'] : $lastDay;
  $from = isset($data['from']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $data['from'])
        ? $data['from'] : date('Y-m-d', strtotime($to . ' -6 day'));
  $latest = a_read('latest', null);
  $collected = $latest && !empty($latest['collected']) ? $latest['collected'] : '';
  $cacheKey = $from . '|' . $to . '|' . $collected;

  $cache = a_read('insight', array());
  if (empty($data['force']) && isset($cache['key']) && $cache['key'] === $cacheKey) {
    echo json_encode(array('ok' => true, 'text' => $cache['text'], 'made' => $cache['made'],
                           'cached' => true, 'spent' => a_tokens_stat()), JSON_UNESCAPED_UNICODE);
    exit;
  }

  // Открытие вкладки не должно стоить денег: без явной кнопки в модель не идём
  if (!empty($data['cache_only'])) {
    echo json_encode(array('ok' => true, 'text' => null, 'made' => null,
                           'cached' => true, 'spent' => a_tokens_stat()), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $len = max(1, (int)round((strtotime($to) - strtotime($from)) / 86400) + 1);
  $prevTo = date('Y-m-d', strtotime($from . ' -1 day'));
  $prevFrom = date('Y-m-d', strtotime($prevTo . ' -' . ($len - 1) . ' day'));
  $seo = $latest && !empty($latest['search']) ? $latest['search'] : array();
  $facts = a_ai_facts(a_range($daily, $from, $to), a_range($daily, $prevFrom, $prevTo), $seo);

  $ask = "Вот данные за период.\n\n" . $facts . "\n\n"
    . "Напиши разбор в четырёх частях, каждая — с подзаголовком:\n"
    . "1) Что изменилось — 2-3 предложения о главном сдвиге к прошлому периоду, с цифрами.\n"
    . "2) Где теряются деньги — конкретные кампании или фразы с расходом без результата, с суммами.\n"
    . "3) Что работает — что стоит усилить, с цифрами.\n"
    . "4) Что сделать на неделе — 3-4 конкретных действия, каждое со ссылкой на цифру.\n"
    . "Если данных для какой-то части не хватает, напиши об этом одной строкой вместо выдуманных выводов.";

  $res = a_yagpt($cfg, a_ai_system(), array(array('role' => 'user', 'text' => $ask)), 800);
  if (empty($res['ok'])) {
    echo json_encode(array('ok' => false, 'error' => $res['error']), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $used = isset($res['usage']['totalTokens']) ? (int)$res['usage']['totalTokens'] : 0;
  $out = array('key' => $cacheKey, 'text' => $res['text'], 'made' => date('c'), 'tokens' => $used);
  a_write('insight', $out);
  a_tokens_add($used);
  echo json_encode(array('ok' => true, 'text' => $out['text'], 'made' => $out['made'],
                         'cached' => false, 'tokens' => $used, 'spent' => a_tokens_stat()), JSON_UNESCAPED_UNICODE);
  exit;
}

// Вопрос по данным. Кэша нет — ответ зависит от вопроса.
if ($action === 'ask') {
  $q = isset($data['q']) ? trim((string)$data['q']) : '';
  if ($q === '') { echo json_encode(array('ok' => false, 'error' => 'пустой вопрос'), JSON_UNESCAPED_UNICODE); exit; }
  if (mb_strlen($q) > 500) $q = mb_substr($q, 0, 500);

  $daily = a_read('daily', array());
  $keys = array_keys($daily);
  $lastDay = count($keys) ? end($keys) : date('Y-m-d', strtotime('-1 day'));
  $to = isset($data['to']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $data['to']) ? $data['to'] : $lastDay;
  $from = isset($data['from']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $data['from'])
        ? $data['from'] : date('Y-m-d', strtotime($to . ' -6 day'));
  $len = max(1, (int)round((strtotime($to) - strtotime($from)) / 86400) + 1);
  $prevTo = date('Y-m-d', strtotime($from . ' -1 day'));
  $prevFrom = date('Y-m-d', strtotime($prevTo . ' -' . ($len - 1) . ' day'));
  $latest = a_read('latest', null);
  $seo = $latest && !empty($latest['search']) ? $latest['search'] : array();
  $facts = a_ai_facts(a_range($daily, $from, $to), a_range($daily, $prevFrom, $prevTo), $seo);

  $msgs = array();
  foreach ((isset($data['history']) && is_array($data['history']) ? array_slice($data['history'], -4) : array()) as $h) {
    if (!isset($h['role'], $h['text'])) continue;
    $msgs[] = array('role' => $h['role'] === 'assistant' ? 'assistant' : 'user',
                    'text' => mb_substr((string)$h['text'], 0, 800));
  }
  $msgs[] = array('role' => 'user', 'text' => "Данные за период:\n\n" . $facts . "\n\nВопрос: " . $q
    . "\n\nОтветь коротко и только по этим цифрам. Если в данных нет нужного, скажи, чего именно не хватает.");

  $res = a_yagpt($cfg, a_ai_system(), $msgs, 600);
  if (empty($res['ok'])) { echo json_encode(array('ok' => false, 'error' => $res['error']), JSON_UNESCAPED_UNICODE); exit; }
  $used = isset($res['usage']['totalTokens']) ? (int)$res['usage']['totalTokens'] : 0;
  a_tokens_add($used);
  echo json_encode(array('ok' => true, 'text' => $res['text'], 'tokens' => $used, 'spent' => a_tokens_stat()), JSON_UNESCAPED_UNICODE);
  exit;
}

/* ── ИИ-агент: бриф, план действий, решения ─────────────────────────────── */

// Состояние агента: профиль целиком, вопросы с вариантами и прогресс.
if ($action === 'agent') {
  $p = a_agent_profile();
  echo json_encode(array(
    'ok' => true,
    'brief' => $p['brief'],
    'rules' => $p['rules'],
    'questions' => a_agent_questions(),
    'progress' => a_agent_progress($p),
    'updated' => isset($p['updated']) ? $p['updated'] : null,
    'plan' => a_read('agent-plan', null),
    'task' => a_read('agent-task', null),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

// Ответ на вопрос брифа: отмеченные варианты и свои слова. Пустой ответ
// стирает пункт — владелец вправе передумать.
if ($action === 'agent_answer') {
  $id = isset($data['id']) ? preg_replace('/[^a-z_]/', '', (string)$data['id']) : '';
  if ($id === '') { echo json_encode(array('ok' => false, 'error' => 'не указан вопрос')); exit; }

  $pick = isset($data['pick']) ? (array)$data['pick'] : array();
  $pick = array_values(array_filter(array_map(function ($x) {
    return mb_substr(trim((string)$x), 0, 120);
  }, $pick), function ($x) { return $x !== ''; }));
  if (count($pick) > 12) $pick = array_slice($pick, 0, 12);

  $txt = isset($data['text']) ? trim((string)$data['text']) : '';
  if (mb_strlen($txt) > 2000) $txt = mb_substr($txt, 0, 2000);

  $p = a_agent_profile();
  if (!$pick && $txt === '') unset($p['brief'][$id]);
  else $p['brief'][$id] = array('pick' => $pick, 'text' => $txt);
  $p = a_agent_save($p);

  echo json_encode(array('ok' => true, 'progress' => a_agent_progress($p)), JSON_UNESCAPED_UNICODE);
  exit;
}

// Правило профиля: добавить своё или убрать лишнее.
if ($action === 'agent_rule') {
  $p = a_agent_profile();
  if (!empty($data['remove'])) {
    $i = (int)$data['remove'] - 1;
    if (isset($p['rules'][$i])) { array_splice($p['rules'], $i, 1); a_agent_save($p); }
    echo json_encode(array('ok' => true, 'rules' => $p['rules']), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $t = isset($data['text']) ? trim((string)$data['text']) : '';
  if ($t === '') { echo json_encode(array('ok' => false, 'error' => 'пустое правило')); exit; }
  if (mb_strlen($t) > 400) $t = mb_substr($t, 0, 400);
  $p['rules'][] = array('text' => $t, 'from' => 'вручную', 'at' => date('c'));
  a_agent_save($p);
  echo json_encode(array('ok' => true, 'rules' => $p['rules']), JSON_UNESCAPED_UNICODE);
  exit;
}

// План действий. Агент предлагает, владелец соглашается, и только после этого
// правка уходит в Директ: сам по себе агент ничего не меняет.
// Журнал: список решений с датами. Отдаём как есть, разбирает его страница.
if ($action === 'agent_log') {
  $log = a_read('agent-log', array());
  $sum = array('ждёт правки' => 0, 'сделано' => 0, 'отклонено' => 0, 'откатано' => 0);
  foreach ($log as $x) {
    $st = isset($x['status']) ? $x['status'] : '';
    if (isset($sum[$st])) $sum[$st]++;
  }
  echo json_encode(array('ok' => true, 'log' => array_reverse($log), 'summary' => $sum),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

// Отметка «правка внесена»: закрывает запись и ставит дату.
if ($action === 'agent_done') {
  $id = isset($data['id']) ? (string)$data['id'] : '';
  $note = isset($data['note']) ? mb_substr(trim((string)$data['note']), 0, 300) : '';
  if ($id === '') { echo json_encode(array('ok' => false, 'error' => 'нет записи')); exit; }
  $log = a_agent_log_set($id, array(
    'status' => 'сделано', 'done_at' => date('c'), 'note' => $note,
  ));
  echo json_encode(array('ok' => true, 'log' => array_reverse($log)), JSON_UNESCAPED_UNICODE);
  exit;
}

/**
 * Исполнение согласованной правки. Сюда попадает только то, на что владелец
 * нажал «Согласен», и только команда из белого списка a_direct_apply.
 *
 * Два предохранителя помимо белого списка: запись должна быть согласована
 * (иначе исполнять нечего) и за сутки проходит ограниченное число правок.
 * Второе — не про недоверие агенту, а про цикл: ошибка в разборе ответа
 * модели не должна за ночь перебрать весь кабинет.
 */
if ($action === 'agent_apply') {
  if (empty($cfg['direct_token'])) {
    echo json_encode(array('ok' => false, 'error' => 'нет direct_token: писать в Директ нечем'),
                     JSON_UNESCAPED_UNICODE);
    exit;
  }
  $id = isset($data['id']) ? (string)$data['id'] : '';
  if ($id === '') { echo json_encode(array('ok' => false, 'error' => 'нет записи')); exit; }

  $log = a_read('agent-log', array());
  $entry = null;
  foreach ($log as $x) if (isset($x['id']) && $x['id'] === $id) { $entry = $x; break; }
  if (!$entry) { echo json_encode(array('ok' => false, 'error' => 'запись не найдена')); exit; }
  if (empty($entry['accept'])) {
    echo json_encode(array('ok' => false, 'error' => 'эта правка не согласована'),
                     JSON_UNESCAPED_UNICODE);
    exit;
  }
  if (isset($entry['status']) && $entry['status'] === 'сделано') {
    echo json_encode(array('ok' => false, 'error' => 'правка уже внесена'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $line = isset($entry['cmd']) ? trim((string)$entry['cmd']) : '';
  if ($line === '') {
    echo json_encode(array('ok' => false,
      'error' => 'к этому шагу агент не дал исполнимой команды — правку вносим руками'),
      JSON_UNESCAPED_UNICODE);
    exit;
  }

  $lim = a_direct_limits($cfg);
  $today = date('Y-m-d');
  $n = 0;
  foreach ($log as $x) {
    if (!empty($x['applied_at']) && substr($x['applied_at'], 0, 10) === $today) $n++;
  }
  if ($n >= $lim['ops_day']) {
    echo json_encode(array('ok' => false, 'error' => 'за сутки уже внесено ' . $n
      . ' правок — это предел. Остальное завтра или руками.'), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $cmd = a_direct_parse($line);
  if (!$cmd) {
    echo json_encode(array('ok' => false, 'error' => 'команду не удалось разобрать: ' . $line),
                     JSON_UNESCAPED_UNICODE);
    exit;
  }
  $res = a_direct_apply($cfg, $cmd);
  if (empty($res['ok'])) {
    a_agent_log_set($id, array('error' => $res['error'], 'tried_at' => date('c')));
    echo json_encode(array('ok' => false, 'error' => $res['error']), JSON_UNESCAPED_UNICODE);
    exit;
  }
  a_log('Директ/правка: ' . $res['done'] . ($res['was'] !== '' ? ' (было: ' . $res['was'] . ')' : ''));
  $log = a_agent_log_set($id, array(
    'status' => 'сделано', 'done_at' => date('c'), 'applied_at' => date('c'),
    'note' => $res['done'], 'was' => $res['was'], 'by' => 'агент',
    'undo' => isset($res['undo']) ? $res['undo'] : null, 'error' => '',
  ));
  echo json_encode(array('ok' => true, 'done' => $res['done'], 'was' => $res['was'],
                         'log' => array_reverse($log)), JSON_UNESCAPED_UNICODE);
  exit;
}

/**
 * Возврат как было. Работает по команде, сохранённой при исполнении:
 * прежнее значение известно, потому что мы читали объект перед правкой.
 * Если вернуть нечем — так и говорим, а не делаем вид, что откатили.
 */
if ($action === 'agent_undo') {
  $id = isset($data['id']) ? (string)$data['id'] : '';
  if ($id === '') { echo json_encode(array('ok' => false, 'error' => 'нет записи')); exit; }
  $log = a_read('agent-log', array());
  $entry = null;
  foreach ($log as $x) if (isset($x['id']) && $x['id'] === $id) { $entry = $x; break; }
  if (!$entry) { echo json_encode(array('ok' => false, 'error' => 'запись не найдена')); exit; }
  if (empty($entry['undo']) || empty($entry['undo']['op'])) {
    echo json_encode(array('ok' => false,
      'error' => 'прежнее значение не сохранено — вернуть автоматически нельзя'),
      JSON_UNESCAPED_UNICODE);
    exit;
  }
  $res = a_direct_apply($cfg, $entry['undo']);
  if (empty($res['ok'])) {
    echo json_encode(array('ok' => false, 'error' => $res['error']), JSON_UNESCAPED_UNICODE);
    exit;
  }
  a_log('Директ/откат: ' . $res['done']);
  $log = a_agent_log_set($id, array(
    'status' => 'откатано', 'undo_at' => date('c'), 'undo' => null,
    'note' => 'вернули как было: ' . $res['done'],
  ));
  echo json_encode(array('ok' => true, 'done' => $res['done'], 'log' => array_reverse($log)),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

/**
 * Задача агенту своими словами. Он разбирает её по тем же цифрам и
 * принципам, что и остальные предложения, и возвращает конкретный план:
 * что именно поменять, где и на сколько.
 *
 * К каждому шагу он прикладывает исполнимую команду. Нажмёте «Согласен
 * и применить» — правка уйдёт в Директ, и в журнале останется, что именно
 * изменилось и как было до того. Ни одна правка не уходит без согласия:
 * цена ошибки здесь измеряется деньгами.
 */
if ($action === 'agent_task') {
  $cfg = sfera_lead_config();
  $task = isset($data['task']) ? trim((string)$data['task']) : '';
  if ($task === '') { echo json_encode(array('ok' => false, 'error' => 'пустая задача')); exit; }
  if (mb_strlen($task) > 600) $task = mb_substr($task, 0, 600);
  if (empty($cfg['yagpt_key']) || empty($cfg['yagpt_folder'])) {
    echo json_encode(array('ok' => false, 'error' => 'нет ключа YandexGPT'), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $daily = a_read('daily', array());
  $keys = array_keys($daily);
  $lastDay = count($keys) ? end($keys) : date('Y-m-d', strtotime('-1 day'));
  $to = isset($data['to']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $data['to']) ? $data['to'] : $lastDay;
  $from = isset($data['from']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $data['from'])
        ? $data['from'] : date('Y-m-d', strtotime($to . ' -13 day'));
  $latest = a_read('latest', null);
  $seo = $latest && !empty($latest['search']) ? $latest['search'] : array();
  $len = max(1, (int)round((strtotime($to) - strtotime($from)) / 86400) + 1);
  $prevTo = date('Y-m-d', strtotime($from . ' -1 day'));
  $prevFrom = date('Y-m-d', strtotime($prevTo . ' -' . ($len - 1) . ' day'));
  $facts = a_ai_facts(a_range($daily, $from, $to), a_range($daily, $prevFrom, $prevTo), $seo);
  $p = a_agent_profile();

  $ask = "Данные за период " . $from . " — " . $to . ":\n\n" . $facts . "\n\n"
    . a_agent_context($p) . "\n\n"
    . "Задача от владельца: " . $task . "\n\n"
    . "Разбери её по этим цифрам и принципам и верни от одного до четырёх шагов, "
    . "каждый отдельным блоком строго в таком виде:\n"
    . "ДЕЙСТВИЕ: что именно поменять — объект и новое значение, одной строкой.\n"
    . "ЦИФРА: показатель из данных, на котором держится шаг.\n"
    . "ПРИНЦИП: какому принципу владельца это отвечает.\n"
    . "РИСК: чем обернётся, если шаг окажется неверным.\n"
    . a_direct_ops_help() . "\n\n"
    . "Если задача не решается по этим данным — так и напиши вместо выдуманного плана. "
    . "Если задача противоречит принципам владельца — скажи об этом прямо и объясни, в чём.";

  $res = a_yagpt($cfg, a_ai_system() . ' Ты агент по ведению Директа. Разбираешь задачу '
    . 'владельца и превращаешь её в конкретные шаги с цифрами. Принципы владельца важнее '
    . 'общих практик. Ничего не выдумывай: если нужной цифры в данных нет, скажи, какой '
    . 'не хватает.', array(array('role' => 'user', 'text' => $ask)), 900);
  if (empty($res['ok'])) {
    echo json_encode(array('ok' => false, 'error' => $res['error']), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $out = array('text' => $res['text'], 'task' => $task, 'made' => date('c'));
  a_write('agent-task', $out);
  a_agent_log_add(array(
    'at' => date('c'), 'act' => 'Задача: ' . $task, 'accept' => true, 'why' => '',
    'status' => 'ждёт правки', 'done_at' => '', 'numbers' => '', 'kind' => 'task',
  ));
  echo json_encode(array('ok' => true, 'task' => $out, 'spent' => a_tokens_stat()),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'agent_plan') {
  $p = a_agent_profile();
  $pr = a_agent_progress($p);
  if ($pr['done'] < 4) {
    echo json_encode(array('ok' => false,
      'error' => 'Сначала бриф: отвечено ' . $pr['done'] . ' из ' . $pr['total'] .
                 '. Без принципов агент даст советы из учебника.'), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $daily = a_read('daily', array());
  $keys = array_keys($daily);
  $lastDay = count($keys) ? end($keys) : date('Y-m-d', strtotime('-1 day'));
  $to = isset($data['to']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $data['to']) ? $data['to'] : $lastDay;
  $from = isset($data['from']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $data['from'])
        ? $data['from'] : date('Y-m-d', strtotime($to . ' -13 day'));

  $latest = a_read('latest', null);
  $collected = $latest && !empty($latest['collected']) ? $latest['collected'] : '';
  $cacheKey = $from . '|' . $to . '|' . $collected . '|' . md5(a_agent_context($p));

  $cache = a_read('agent-plan', array());
  if (empty($data['force']) && isset($cache['key']) && $cache['key'] === $cacheKey) {
    echo json_encode(array('ok' => true, 'plan' => $cache, 'cached' => true,
                           'spent' => a_tokens_stat()), JSON_UNESCAPED_UNICODE);
    exit;
  }
  if (!empty($data['cache_only'])) {
    echo json_encode(array('ok' => true, 'plan' => null, 'cached' => true,
                           'spent' => a_tokens_stat()), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $len = max(1, (int)round((strtotime($to) - strtotime($from)) / 86400) + 1);
  $prevTo = date('Y-m-d', strtotime($from . ' -1 day'));
  $prevFrom = date('Y-m-d', strtotime($prevTo . ' -' . ($len - 1) . ' day'));
  $seo = $latest && !empty($latest['search']) ? $latest['search'] : array();
  $facts = a_ai_facts(a_range($daily, $from, $to), a_range($daily, $prevFrom, $prevTo), $seo);

  $ask = "Данные за период " . $from . " — " . $to . ":\n\n" . $facts . "\n\n"
    . a_agent_context($p) . "\n\n"
    . "Предложи от трёх до шести действий по Директу. Каждое — отдельным блоком строго в таком виде:\n"
    . "ДЕЙСТВИЕ: что именно сделать, одной строкой и конкретно "
    . "(какую фразу минусовать, какую ставку снизить и на сколько, какую кампанию остановить).\n"
    . "ЦИФРА: показатель из данных, на котором держится решение.\n"
    . "ПРИНЦИП: какому принципу владельца это отвечает, дословной отсылкой к его ответу.\n"
    . "РИСК: чем это может обернуться, если решение окажется неверным.\n"
    . a_direct_ops_help() . "\n\n"
    . "Требования: по кампаниям из стоп-листа владельца предлагать можно, но в ДЕЙСТВИИ прямо пометь, что кампания в стоп-листе, и объясни, почему к ней всё равно стоит прикоснуться. "
    . "Не оценивай по заявкам те кампании, которые владелец назвал работающими вдолгую. "
    . "Если данных для действия не хватает — так и напиши вместо выдуманного совета. "
    . "Не давай советов, не опирающихся на конкретную цифру.";

  $res = a_yagpt($cfg, a_ai_system() . ' Ты работаешь как агент по ведению Директа и обязан '
    . 'следовать принципам владельца, которые даны ниже цифр. Принципы важнее общих практик: '
    . 'если учебник советует одно, а владелец сказал другое — прав владелец. '
    . 'Если у фразы указана частотность (число после знака ~ — сколько раз в месяц её спрашивают '
    . 'в регионе показа), считай так: мало показов при высокой частотности — мы проигрываем аукцион, '
    . 'и вопрос в ставке; мало показов при низкой частотности — запрос просто редкий, и трогать '
    . 'ставку бессмысленно. Прежде чем предложить минус-слово, прикинь по частотности, '
    . 'сколько спроса оно отрежет. Если частотности нет, не додумывай её.',
    array(array('role' => 'user', 'text' => $ask)), 1100);
  if (empty($res['ok'])) {
    echo json_encode(array('ok' => false, 'error' => $res['error']), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $used = isset($res['usage']['totalTokens']) ? (int)$res['usage']['totalTokens'] : 0;
  $out = array('key' => $cacheKey, 'text' => $res['text'], 'made' => date('c'),
               'from' => $from, 'to' => $to, 'tokens' => $used, 'decisions' => array());
  a_write('agent-plan', $out);
  a_tokens_add($used);
  echo json_encode(array('ok' => true, 'plan' => $out, 'cached' => false,
                         'spent' => a_tokens_stat()), JSON_UNESCAPED_UNICODE);
  exit;
}

// Решение владельца по предложению. Отказ — не просто «нет», а новое правило:
// так профиль растёт из реальных решений, а не из абстрактных формулировок.
/**
 * Журнал решений по агенту: что он предложил, что вы решили и что из этого
 * реально ушло в Директ. Теперь правку вносит и сам агент — по согласию, —
 * поэтому журнал стал единственным местом, где видно, что произошло в
 * кабинете и чьей рукой: «агент» против отметки вручную.
 *
 * Запись: когда, предложение, решение, причина, команда, состояние, когда
 * закрыто, прежнее значение и команда возврата.
 */
function a_agent_log_add($entry) {
  $log = a_read('agent-log', array());
  $entry['id'] = substr(md5($entry['act'] . $entry['at']), 0, 12);
  $log[] = $entry;
  if (count($log) > 500) $log = array_slice($log, -500);
  a_write('agent-log', $log);
  return $entry['id'];
}

function a_agent_log_set($id, $fields) {
  $log = a_read('agent-log', array());
  foreach ($log as &$x) {
    if (isset($x['id']) && $x['id'] === $id) {
      foreach ($fields as $k => $v) $x[$k] = $v;
      break;
    }
  }
  unset($x);
  a_write('agent-log', $log);
  return $log;
}

if ($action === 'agent_decide') {
  $act = isset($data['act']) ? trim((string)$data['act']) : '';
  $ok  = !empty($data['accept']);
  $why = isset($data['why']) ? trim((string)$data['why']) : '';
  if ($act === '') { echo json_encode(array('ok' => false, 'error' => 'нет предложения')); exit; }
  if (mb_strlen($act) > 400) $act = mb_substr($act, 0, 400);
  if (mb_strlen($why) > 400) $why = mb_substr($why, 0, 400);

  $plan = a_read('agent-plan', array());
  if (!isset($plan['decisions'])) $plan['decisions'] = array();
  $plan['decisions'][] = array('act' => $act, 'accept' => $ok, 'why' => $why, 'at' => date('c'));
  a_write('agent-plan', $plan);

  // Принятое предложение ждёт исполнения: либо нажмёте «Применить» и его
  // внесёт агент, либо сделаете руками и отметите. Отклонённое закрывается сразу.
  $cmd = isset($data['cmd']) ? trim((string)$data['cmd']) : '';
  if (mb_strlen($cmd) > 600) $cmd = '';
  // «руками» — это не команда, а признание, что операции под такой шаг нет.
  if (preg_match('/^(руками|вручную|нет|—|-)$/ui', $cmd)) $cmd = '';
  $logId = a_agent_log_add(array(
    'at' => date('c'), 'act' => $act, 'accept' => $ok, 'why' => $why,
    'status' => $ok ? 'ждёт правки' : 'отклонено',
    'done_at' => $ok ? '' : date('c'),
    'numbers' => isset($data['numbers']) ? mb_substr(trim((string)$data['numbers']), 0, 300) : '',
    'cmd' => $ok ? $cmd : '',
  ));

  $p = a_agent_profile();
  if ($why !== '') {
    $p['rules'][] = array(
      'text' => ($ok ? 'Владелец согласился: ' : 'Владелец отклонил: ') . $act . '. Причина: ' . $why,
      'from' => 'решение', 'at' => date('c'),
    );
    a_agent_save($p);
  }
  echo json_encode(array('ok' => true, 'rules' => $p['rules'], 'id' => $logId),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

/**
 * Посевы: деньги против людей.
 *
 * Три источника сходятся здесь в одну таблицу. Сколько заплачено — из
 * карточек каналов (их кладёт сборка). Сколько людей дошло до бота и
 * сколько забрало обещанное — из счётчиков бота. Сколько оставило
 * телефон — из общего журнала заявок, по метке канала.
 *
 * Порознь ни одна из трёх цифр ничего не значит: охват без переходов
 * не говорит ни о чём, переходы без заявок — тоже.
 */
if ($action === 'seeding') {
  $chans = array();
  $f = $_SERVER['DOCUMENT_ROOT'] . '/bot/seed-channels.json';
  if (is_readable($f)) {
    $j = json_decode((string)file_get_contents($f), true);
    if (is_array($j)) foreach ($j as $c) if (!empty($c['code'])) $chans[$c['code']] = $c;
  }

  $seed = array();
  $sf = $HOME . '/bot-seeding.json';
  if (is_readable($sf)) {
    $j = json_decode((string)file_get_contents($sf), true);
    if (is_array($j)) $seed = $j;
  }

  // Заявки по метке канала за всё время: посев живёт дольше отчётного окна,
  // человек из поста может вернуться через месяц.
  $leadsBy = array();
  $lf = $HOME . '/leads.log';
  if (is_readable($lf)) {
    $fh = fopen($lf, 'r');
    while (($line = fgets($fh)) !== false) {
      if (!preg_match('/utm_campaign\s*:\s*([^|]+)/u', $line, $m)) continue;
      $c = trim($m[1]);
      if ($c === '') continue;
      if (!isset($leadsBy[$c])) $leadsBy[$c] = 0;
      $leadsBy[$c]++;
    }
    fclose($fh);
  }

  $rows = array();
  $codes = array();
  foreach ($seed as $x) {
    $sc = isset($x['source']) && trim((string)$x['source']) !== '' ? trim((string)$x['source']) : 'bez-koda';
    $codes[$sc] = true;
  }
  foreach ($chans as $code => $c) if (!empty($c['wave'])) $codes[$code] = true;

  foreach (array_keys($codes) as $code) {
    $people = 0; $clicks = 0; $took = 0; $last = '';
    foreach ($seed as $x) {
      $sc = isset($x['source']) && trim((string)$x['source']) !== '' ? trim((string)$x['source']) : 'bez-koda';
      if ($sc !== $code) continue;
      $people += (int)$x['start'];
      $clicks += isset($x['clicks']) ? (int)$x['clicks'] : (int)$x['start'];
      $took   += (int)$x['sent'];
      if (!isset($x['last'])) continue;
      if ($last === '' || $x['last'] > $last) $last = $x['last'];
    }
    $c = isset($chans[$code]) ? $chans[$code] : array();
    $price = isset($c['price']) ? (float)$c['price'] : 0;
    $leads = isset($leadsBy[$code]) ? $leadsBy[$code] : 0;
    $rows[] = array(
      'code' => $code,
      'name' => isset($c['name']) ? $c['name'] : ($code === 'bez-koda' ? 'Без кода / прямой заход' : $code),
      'wave' => isset($c['wave']) ? $c['wave'] : null,
      'price' => $price,
      'reach' => isset($c['reach']) ? (int)$c['reach'] : 0,
      'people' => $people, 'clicks' => $clicks, 'took' => $took, 'leads' => $leads,
      'cpp'  => $people ? $price / $people : null,   // цена пришедшего
      'cps'  => $took   ? $price / $took   : null,   // цена подписчика
      'cpl'  => $leads  ? $price / $leads  : null,   // цена заявки
      'reached' => $people ? round($took * 100 / $people) : null,
      'last' => $last,
    );
  }
  // Дороже — выше: разбирать посев начинают с того, где больше денег.
  usort($rows, 'a_seed_cmp');

  // Статус привязки закрытого канала и последней 5-минутной сверки подписок
  $botCfg = file_exists($HOME . '/bot.config.php') ? (include $HOME . '/bot.config.php') : array();
  $chCfg  = is_array($botCfg) && !empty($botCfg['max_chat_id']) ? trim((string)$botCfg['max_chat_id']) : '';
  $chFile = file_exists($HOME . '/max-channel.txt') ? trim((string)@file_get_contents($HOME . '/max-channel.txt')) : '';
  $chUsed = $chCfg !== '' ? $chCfg : $chFile;
  $lastCatchup = '';
  if (is_readable($HOME . '/vps-cron.log')) {
    $cl = @file($HOME . '/vps-cron.log', FILE_IGNORE_NEW_LINES);
    if (is_array($cl)) {
      for ($i = count($cl) - 1; $i >= 0; $i--) {
        if (strpos($cl[$i], '[catchup]') !== false) { $lastCatchup = function_exists('mb_convert_encoding') ? mb_convert_encoding($cl[$i], 'UTF-8', 'UTF-8') : $cl[$i]; break; }
      }
    }
  }
  $memCount = null;
  if (is_readable($HOME . '/max-members.json')) {
    $mj = json_decode((string)@file_get_contents($HOME . '/max-members.json'), true);
    if (is_array($mj) && isset($mj['ids']) && is_array($mj['ids'])) $memCount = count($mj['ids']);
  }

  // Все входящие в бота (из bot-users.json + дополняем сырыми кодами из max-bot.log)
  $rawByUid = array();
  $logEntries = array();
  if (is_readable($HOME . '/max-bot.log')) {
    $ml = @file($HOME . '/max-bot.log', FILE_IGNORE_NEW_LINES);
    if (is_array($ml)) {
      foreach ($ml as $ln) {
        if (preg_match('/^\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\]\s+старт\s+(\{.*\})$/u', $ln, $mm)) {
          $j = json_decode($mm[2], true);
          if (!is_array($j) || !isset($j['user'])) continue;
          $uId = (string)$j['user'];
          $rc = isset($j['код']) ? trim((string)$j['код']) : '';
          $rawByUid[$uId] = array('at' => $mm[1], 'raw_code' => $rc);
          $logEntries[$uId] = array(
            'uid' => $uId,
            'at' => $mm[1],
            'raw_code' => $rc,
            'source' => isset($j['разобрано']['source']) ? (string)$j['разобрано']['source'] : '',
            'magnet' => isset($j['разобрано']['magnet']) ? (string)$j['разобрано']['magnet'] : '',
            'subscribed' => false,
            'sent_at' => '',
          );
        }
      }
    }
  }
  $usersFile = $HOME . '/bot-users.json';
  $usersMap = array();
  if (is_readable($usersFile)) {
    $uj = json_decode((string)@file_get_contents($usersFile), true);
    if (is_array($uj)) {
      foreach ($uj as $uk => $uv) {
        if (strpos($uk, 'max:') !== 0 || !is_array($uv)) continue;
        $uId = substr($uk, 4);
        $rc = isset($uv['raw_code']) ? (string)$uv['raw_code'] : (isset($rawByUid[$uId]) ? $rawByUid[$uId]['raw_code'] : '');
        $at = !empty($uv['at']) ? (string)$uv['at'] : (isset($rawByUid[$uId]) ? $rawByUid[$uId]['at'] : '');
        $usersMap[$uId] = array(
          'uid' => $uId,
          'at' => $at,
          'raw_code' => $rc,
          'source' => isset($uv['source']) ? (string)$uv['source'] : '',
          'magnet' => isset($uv['magnet']) ? (string)$uv['magnet'] : '',
          'subscribed' => !empty($uv['sent']),
          'sent_at' => !empty($uv['sent_at']) ? (string)$uv['sent_at'] : '',
        );
      }
    }
  }
  // Добавляем тех, кто был в max-bot.log, но не попал в bot-users.json (например, из-за отброшенного кода)
  foreach ($logEntries as $uId => $le) {
    if (!isset($usersMap[$uId])) $usersMap[$uId] = $le;
  }
  $incoming = array_values($usersMap);
  usort($incoming, function ($a, $b) {
    return strcmp((string)$b['at'], (string)$a['at']);
  });
  $incoming = array_slice($incoming, 0, 100);

  echo json_encode(array('ok' => true, 'rows' => $rows, 'incoming' => $incoming,
    'bot_status' => array(
      'chat_id' => $chUsed,
      'chat_source' => $chCfg !== '' ? 'config' : ($chFile !== '' ? 'event' : 'none'),
      'members_cached' => $memCount,
      'last_catchup' => $lastCatchup,
    ),
    'total' => array(
      'price'  => array_sum(array_map('a_seed_price', $rows)),
      'people' => array_sum(array_map('a_seed_people', $rows)),
      'took'   => array_sum(array_map('a_seed_took', $rows)),
      'leads'  => array_sum(array_map('a_seed_leads', $rows)),
    )), JSON_UNESCAPED_UNICODE | (defined('JSON_INVALID_UTF8_SUBSTITUTE') ? JSON_INVALID_UTF8_SUBSTITUTE : 0));
  exit;
}

function a_seed_cmp($a, $b) {
  if ($a['price'] == $b['price']) return 0;
  return $a['price'] < $b['price'] ? 1 : -1;
}
function a_seed_price($r)  { return $r['price']; }
function a_seed_people($r) { return $r['people']; }
function a_seed_took($r)   { return $r['took']; }
function a_seed_leads($r)  { return $r['leads']; }

if ($action === 'wordstat') {
  // Ручной добор частотности из админки: на случай, когда нужно быстро
  // подтянуть фразы, не дожидаясь ночного сбора.
  $latest = a_read('latest', null);
  $phr = array();
  if ($latest && !empty($latest['direct']['phrases'])) {
    foreach ($latest['direct']['phrases'] as $x) $phr[] = $x['phrase'];
  }
  $res = a_wordstat($cfg, $phr, 60);
  if (empty($res['ok'])) { echo json_encode(array('ok' => false, 'error' => $res['error']), JSON_UNESCAPED_UNICODE); exit; }
  echo json_encode(array('ok' => true, 'asked' => $res['asked'], 'known' => count($res['data'])),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

/* Проверка доступа к Вебмастеру по шагам. «HTTP 0» в сводке не говорит
   ничего: токен, сеть и сам сайт выглядят одинаково. Здесь каждый шаг
   отвечает отдельно, и видно, на каком именно всё встало. */
if ($action === 'webmaster_check') {
  $steps = array();
  $base = !empty($cfg['webmaster_api']) ? rtrim($cfg['webmaster_api'], '/') : 'https://api.webmaster.yandex.net/v4';
  $host = parse_url($base, PHP_URL_HOST);

  $tok = !empty($cfg['webmaster_token']);
  $steps[] = array('step' => 'Токен в конфиге', 'ok' => $tok,
                   'note' => $tok ? 'есть, ' . strlen((string)$cfg['webmaster_token']) . ' символов'
                                  : 'поле webmaster_token пустое');

  // Если в конфиге указан адрес, а не имя, разрешать нечего — шаг пройден.
  $isIp = $host && filter_var($host, FILTER_VALIDATE_IP);
  $ip = ($host && !$isIp) ? @gethostbyname($host) : $host;
  $dns = $isIp || ($ip !== '' && $ip !== $host);
  $steps[] = array('step' => 'Имя ' . $host . ' разрешается', 'ok' => $dns,
                   'note' => $isIp ? 'адрес задан напрямую'
                           : ($dns ? $ip : 'DNS не отвечает — запросы к площадке не уйдут'));

  if ($tok) {
    $h = array('Authorization: OAuth ' . $cfg['webmaster_token'], 'Accept: application/json');
    list($code, $body) = a_http($base . '/user/', array('headers' => $h));
    $err = a_http_error();
    $okUser = ($code === 200);
    $note = $okUser ? '' : ($code === 0 ? ('соединение не состоялось: ' . ($err !== '' ? $err : 'причина неизвестна'))
                                        : a_why('HTTP ' . $code, $body));
    if ($okUser) {
      $j = json_decode((string)$body, true);
      $note = isset($j['user_id']) ? ('user_id ' . $j['user_id']) : 'ответ без user_id';
    }
    $steps[] = array('step' => 'Запрос /user/', 'ok' => $okUser, 'note' => $note);

    if ($okUser) {
      $j = json_decode((string)$body, true);
      $uid = isset($j['user_id']) ? $j['user_id'] : '';
      list($c2, $b2) = a_http($base . '/user/' . $uid . '/hosts/', array('headers' => $h));
      $ok2 = ($c2 === 200);
      $names = array();
      if ($ok2) {
        $jh = json_decode((string)$b2, true);
        $list = isset($jh['hosts']) ? $jh['hosts'] : array();
        foreach ($list as $x) {
          $names[] = (isset($x['unicode_host_url']) ? $x['unicode_host_url'] : $x['host_id'])
                   . (isset($x['verified']) ? ($x['verified'] ? ' (подтверждён)' : ' (НЕ подтверждён)') : '');
        }
      }
      $steps[] = array('step' => 'Список сайтов', 'ok' => $ok2 && count($names) > 0,
                       'note' => $ok2 ? (count($names) ? implode('; ', $names) : 'в аккаунте нет сайтов')
                                      : a_why('HTTP ' . $c2, $b2));
    }
  }

  $bad = 0;
  foreach ($steps as $x) if (empty($x['ok'])) $bad++;
  echo json_encode(array('ok' => true, 'steps' => $steps, 'failed' => $bad),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'status') {
  echo json_encode(array('ok' => true,
    'direct' => !empty($cfg['direct_token']),
    'metrika' => !empty($cfg['metrika_token']),
    'webmaster' => !empty($cfg['webmaster_token']),
    'leads_log' => file_exists($HOME . '/leads.log'),
    'snapshots' => a_count('history'),
    'wordstat' => !empty($cfg['wordstat_token']),
    'wordstat_known' => a_count('wordstat'),
    'daily_days' => a_count('daily'),
    'ai' => !empty($cfg['yagpt_key']) && !empty($cfg['yagpt_folder']),
    'user' => $byUser,
    'spent' => a_tokens_stat(),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

http_response_code(400);
echo json_encode(array('ok' => false, 'error' => 'unknown action'), JSON_UNESCAPED_UNICODE);
