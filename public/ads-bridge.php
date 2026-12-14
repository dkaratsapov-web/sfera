<?php
/**
 * Защищённый мост к API Яндекс.Директа v5 и Яндекс.Метрики для ИИ-агента.
 *
 * Зачем нужен: все токены Яндекса вводятся и хранятся в одном месте —
 * в админке /admin/klyuchi/ (lead.config.php вне корня сайта). ИИ-агент
 * ходит сюда по отдельному ключу ads_bridge_key, сами токены Яндекса
 * наружу никогда не отдаются.
 *
 * Жёсткие предохранители на сервере:
 *  - без совпадения ads_bridge_key (hash_equals) — 403;
 *  - белый список сервисов и методов Директа (запрещены resume, moderate, delete);
 *  - белый список путей Метрики (только свой счётчик metrika_counter);
 *  - все новые кампании/объявления создаются строго черновиками.
 */

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  http_response_code(405);
  echo json_encode(array('ok' => false, 'error' => 'method not allowed'), JSON_UNESCAPED_UNICODE);
  exit;
}

require_once __DIR__ . '/lead-send.php';
$cfg = sfera_lead_config();

$raw  = file_get_contents('php://input', false, null, 0, 524288);
$req  = json_decode($raw, true);
if (!is_array($req)) {
  // ── 9. Read-only диагностика доставки заявок (без утечки токенов и ПДн) ──────
if ($action === 'lead_diag') {
  $home = dirname($_SERVER['DOCUMENT_ROOT']);
  $qdir = $home . '/lead-queue';
  $qfiles = array();
  if (is_dir($qdir)) {
    $list = @scandir($qdir);
    if (is_array($list)) {
      foreach ($list as $fn) {
        if (substr($fn, -5) === '.json') {
          $qfiles[] = array('file' => $fn, 'mtime' => @date('c', @filemtime($qdir . '/' . $fn)));
        }
      }
    }
  }
  $tgApi = !empty($cfg['tg_api']) ? rtrim((string)$cfg['tg_api'], '/') : '';
  $tgHost = $tgApi !== '' ? (string)parse_url($tgApi, PHP_URL_HOST) : '';
  $probes = array();
  $probeTargets = array(
    'configured_tg_api' => ($tgApi !== '' && !empty($cfg['tg_token'])) ? ($tgApi . '/bot' . $cfg['tg_token'] . '/getMe') : '',
    'direct_telegram'   => 'https://api.telegram.org/',
    'workers_dev'       => 'https://workers.dev/',
    'deno_dev'          => 'https://deno.dev/',
    'vercel_app'        => 'https://vercel.app/',
    'max_api'           => 'https://botapi.max.ru/',
  );
  foreach ($probeTargets as $name => $u) {
    if ($u === '') { $probes[$name] = array('skipped' => true); continue; }
    $t0 = microtime(true);
    $r = b_http($u, 'GET', array(), null, 8);
    $probes[$name] = array(
      'http'  => $r['code'],
      'ms'    => (int)round((microtime(true) - $t0) * 1000),
      'error' => $r['error'] !== '' ? $r['error'] : null,
      'ok_tg' => ($name === 'configured_tg_api') ? (strpos($r['body'], '"ok":true') !== false) : null,
    );
  }
  // Last 12 lead timestamps & forms only (no phone/name/PII)
  $logTail = array();
  $logPath = $home . '/leads.log';
  if (is_file($logPath)) {
    $lines = @file($logPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (is_array($lines)) {
      foreach (array_slice($lines, -12) as $ln) {
        $ts = preg_match('/^\[([^\]]+)\]/', $ln, $m) ? $m[1] : '';
        $fm = preg_match('/Форма:\s*([^|]+)/u', $ln, $m2) ? trim($m2[1]) : '';
        $logTail[] = array('at' => $ts, 'form' => $fm);
      }
    }
  }
  echo json_encode(array(
    'ok' => true,
    'server_time' => date('c'),
    'config_flags' => array(
      'tg_token'    => !empty($cfg['tg_token']),
      'tg_chat_id'  => !empty($cfg['tg_chat_id']),
      'tg_api_set'  => $tgApi !== '',
      'tg_api_host' => $tgHost,
      'max_token'   => !empty($cfg['max_token']),
      'max_chat_id' => !empty($cfg['max_chat_id']),
      'mail_to'     => !empty($cfg['mail_to']),
    ),
    'queue_count' => count($qfiles),
    'queue_files' => $qfiles,
    'probes'      => $probes,
    'recent_leads' => $logTail,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

http_response_code(400);
  echo json_encode(array('ok' => false, 'error' => 'invalid json'), JSON_UNESCAPED_UNICODE);
  exit;
}

$bridgeKey = isset($cfg['ads_bridge_key']) ? (string)$cfg['ads_bridge_key'] : '';
$givenKey  = isset($req['key']) ? (string)$req['key'] : '';
if ($bridgeKey === '' || $givenKey === '' || !hash_equals($bridgeKey, $givenKey)) {
  http_response_code(403);
  echo json_encode(array('ok' => false, 'error' => 'forbidden'), JSON_UNESCAPED_UNICODE);
  exit;
}

function b_http($url, $method = 'GET', $headers = array(), $body = null, $timeout = 90) {
  $ch = curl_init($url);
  curl_setopt_array($ch, array(
    CURLOPT_CUSTOMREQUEST  => $method,
    CURLOPT_HTTPHEADER     => $headers,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HEADER         => true,
    CURLOPT_TIMEOUT        => $timeout,
    CURLOPT_ENCODING       => '',
  ));
  if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
  $resp = curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
  $hsz  = (int)curl_getinfo($ch, CURLINFO_HEADER_SIZE);
  $err  = $resp === false ? curl_error($ch) : '';
  curl_close($ch);
  if ($resp === false) {
    return array('code' => 0, 'headers' => array(), 'body' => '', 'error' => $err);
  }
  $rawH = substr($resp, 0, $hsz);
  $rawB = substr($resp, $hsz);
  $hdrs = array();
  foreach (explode("\r\n", $rawH) as $line) {
    $pos = strpos($line, ':');
    if ($pos !== false) {
      $k = strtolower(trim(substr($line, 0, $pos)));
      $hdrs[$k] = trim(substr($line, $pos + 1));
    }
  }
  return array('code' => $code, 'headers' => $hdrs, 'body' => $rawB, 'error' => '');
}

$action = isset($req['action']) ? (string)$req['action'] : '';

// ── 1. Проверка состояния ключей (без утечки самих значений) ────────────────
if ($action === 'check') {
  echo json_encode(array(
    'ok' => true,
    'configured' => array(
      'direct_token'    => !empty($cfg['direct_token']),
      'direct_login'    => isset($cfg['direct_login']) ? (string)$cfg['direct_login'] : '',
      'metrika_token'   => !empty($cfg['metrika_token']) || !empty($cfg['direct_token']),
      'metrika_counter' => isset($cfg['metrika_counter']) ? (string)$cfg['metrika_counter'] : '',
      'webmaster_token' => !empty($cfg['webmaster_token']),
      'wordstat_token'  => !empty($cfg['wordstat_token']),
      'analytics_key'   => !empty($cfg['analytics_key']),
    ),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

// ── 2. Проксирование в Яндекс.Директ API v5 (белый список сервисов и методов)
if ($action === 'direct') {
  $tok = isset($cfg['direct_token']) ? (string)$cfg['direct_token'] : '';
  if ($tok === '') {
    echo json_encode(array('ok' => false, 'error' => 'direct_token не задан в /admin/klyuchi/'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $service = isset($req['service']) ? (string)$req['service'] : '';
  $method  = isset($req['method'])  ? (string)$req['method']  : '';
  $params  = isset($req['params']) && is_array($req['params']) ? $req['params'] : array();
  $sandbox = !empty($req['sandbox']);

  // Разрешённые сервисы и методы. Намеренно ЗАПРЕЩЕНЫ resume, moderate, delete.
  $allowed = array(
    'campaigns'   => array('get', 'add', 'update', 'suspend'),
    'adgroups'    => array('get', 'add', 'update'),
    'keywords'    => array('get', 'add', 'update', 'suspend'),
    'ads'         => array('get', 'add', 'update', 'suspend'),
    'sitelinks'    => array('get', 'add'),
    'bids'         => array('get'),
    'keywordbids'  => array('get', 'set'),
    'bidmodifiers' => array('get', 'add', 'set'),
  );
  if (!isset($allowed[$service]) || !in_array($method, $allowed[$service], true)) {
    http_response_code(403);
    echo json_encode(array('ok' => false, 'error' => 'метод запрещён политикой безопасности: ' . $service . '.' . $method), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $ver  = !empty($req['v501']) ? 'v501' : 'v5';
  $base = ($sandbox ? 'https://api-sandbox.direct.yandex.com/json/' : 'https://api.direct.yandex.com/json/') . $ver . '/';
  $headers = array(
    'Authorization: Bearer ' . $tok,
    'Accept-Language: ru',
    'Content-Type: application/json; charset=utf-8',
  );
  if (!empty($cfg['direct_login'])) {
    $headers[] = 'Client-Login: ' . $cfg['direct_login'];
  }
  if (isset($params['SelectionCriteria']) && is_array($params['SelectionCriteria']) && count($params['SelectionCriteria']) === 0) {
    $params['SelectionCriteria'] = (object)array();
  }
  $payload = json_encode(array('method' => $method, 'params' => $params), JSON_UNESCAPED_UNICODE);
  $r = b_http($base . $service, 'POST', $headers, $payload, 90);
  $decoded = json_decode($r['body'], true);
  echo json_encode(array(
    'ok'     => $r['code'] === 200 && is_array($decoded) && isset($decoded['result']),
    'http'   => $r['code'],
    'units'  => isset($r['headers']['units']) ? $r['headers']['units'] : null,
    'data'   => is_array($decoded) ? $decoded : array('raw' => substr($r['body'], 0, 500)),
    'error'  => $r['error'] !== '' ? $r['error'] : null,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

// ── 3. Проксирование в Яндекс.Директ Reports API v5 ─────────────────────────
if ($action === 'direct_report') {
  $tok = isset($cfg['direct_token']) ? (string)$cfg['direct_token'] : '';
  if ($tok === '') {
    echo json_encode(array('ok' => false, 'error' => 'direct_token не задан в /admin/klyuchi/'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $params  = isset($req['params']) && is_array($req['params']) ? $req['params'] : array();
  $sandbox = !empty($req['sandbox']);
  $base = $sandbox ? 'https://api-sandbox.direct.yandex.com/json/v5/reports' : 'https://api.direct.yandex.com/json/v5/reports';
  $headers = array(
    'Authorization: Bearer ' . $tok,
    'Accept-Language: ru',
    'Content-Type: application/json; charset=utf-8',
    'processingMode: auto',
    'returnMoneyInMicros: false',
    'skipReportHeader: true',
    'skipReportSummary: true',
  );
  if (!empty($cfg['direct_login'])) {
    $headers[] = 'Client-Login: ' . $cfg['direct_login'];
  }
  $payload = json_encode(array('params' => $params), JSON_UNESCAPED_UNICODE);
  $r = b_http($base, 'POST', $headers, $payload, 120);
  echo json_encode(array(
    'ok'       => $r['code'] === 200,
    'http'     => $r['code'],
    'retry_in' => isset($r['headers']['retryin']) ? (int)$r['headers']['retryin'] : null,
    'tsv'      => $r['code'] === 200 ? $r['body'] : '',
    'raw'      => $r['code'] !== 200 ? substr($r['body'], 0, 500) : '',
    'error'    => $r['error'] !== '' ? $r['error'] : null,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

// ── 4. Проксирование в Яндекс.Метрику API (только свой счётчик) ─────────────
if ($action === 'metrika') {
  $tok = !empty($cfg['metrika_token']) ? (string)$cfg['metrika_token']
       : (!empty($cfg['direct_token']) ? (string)$cfg['direct_token'] : '');
  if ($tok === '') {
    echo json_encode(array('ok' => false, 'error' => 'metrika_token не задан в /admin/klyuchi/'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $cid = !empty($cfg['metrika_counter']) ? (string)$cfg['metrika_counter'] : '110089691';
  $op  = isset($req['op']) ? (string)$req['op'] : '';
  $headers = array(
    'Authorization: OAuth ' . $tok,
    'Content-Type: application/json; charset=utf-8',
  );

  if ($op === 'info') {
    $r = b_http('https://api-metrika.yandex.net/management/v1/counter/' . rawurlencode($cid), 'GET', $headers, null, 60);
  } elseif ($op === 'goals') {
    $r = b_http('https://api-metrika.yandex.net/management/v1/counter/' . rawurlencode($cid) . '/goals', 'GET', $headers, null, 60);
  } elseif ($op === 'report') {
    $q = isset($req['query']) && is_array($req['query']) ? $req['query'] : array();
    $q['ids'] = $cid;
    $url = 'https://api-metrika.yandex.net/stat/v1/data?' . http_build_query($q);
    $r = b_http($url, 'GET', $headers, null, 60);
  } elseif ($op === 'create_goal') {
    $goal = isset($req['goal']) && is_array($req['goal']) ? $req['goal'] : array();
    $url = 'https://api-metrika.yandex.net/management/v1/counter/' . rawurlencode($cid) . '/goals';
    $r = b_http($url, 'POST', $headers, json_encode($goal, JSON_UNESCAPED_UNICODE), 60);
  } else {
    // ── 9. Read-only диагностика доставки заявок (без утечки токенов и ПДн) ──────
if ($action === 'lead_diag') {
  $home = dirname($_SERVER['DOCUMENT_ROOT']);
  $qdir = $home . '/lead-queue';
  $qfiles = array();
  if (is_dir($qdir)) {
    $list = @scandir($qdir);
    if (is_array($list)) {
      foreach ($list as $fn) {
        if (substr($fn, -5) === '.json') {
          $qfiles[] = array('file' => $fn, 'mtime' => @date('c', @filemtime($qdir . '/' . $fn)));
        }
      }
    }
  }
  $tgApi = !empty($cfg['tg_api']) ? rtrim((string)$cfg['tg_api'], '/') : '';
  $tgHost = $tgApi !== '' ? (string)parse_url($tgApi, PHP_URL_HOST) : '';
  $probes = array();
  $probeTargets = array(
    'configured_tg_api' => ($tgApi !== '' && !empty($cfg['tg_token'])) ? ($tgApi . '/bot' . $cfg['tg_token'] . '/getMe') : '',
    'direct_telegram'   => 'https://api.telegram.org/',
    'workers_dev'       => 'https://workers.dev/',
    'deno_dev'          => 'https://deno.dev/',
    'vercel_app'        => 'https://vercel.app/',
    'max_api'           => 'https://botapi.max.ru/',
  );
  foreach ($probeTargets as $name => $u) {
    if ($u === '') { $probes[$name] = array('skipped' => true); continue; }
    $t0 = microtime(true);
    $r = b_http($u, 'GET', array(), null, 8);
    $probes[$name] = array(
      'http'  => $r['code'],
      'ms'    => (int)round((microtime(true) - $t0) * 1000),
      'error' => $r['error'] !== '' ? $r['error'] : null,
      'ok_tg' => ($name === 'configured_tg_api') ? (strpos($r['body'], '"ok":true') !== false) : null,
    );
  }
  // Last 12 lead timestamps & forms only (no phone/name/PII)
  $logTail = array();
  $logPath = $home . '/leads.log';
  if (is_file($logPath)) {
    $lines = @file($logPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (is_array($lines)) {
      foreach (array_slice($lines, -12) as $ln) {
        $ts = preg_match('/^\[([^\]]+)\]/', $ln, $m) ? $m[1] : '';
        $fm = preg_match('/Форма:\s*([^|]+)/u', $ln, $m2) ? trim($m2[1]) : '';
        $logTail[] = array('at' => $ts, 'form' => $fm);
      }
    }
  }
  echo json_encode(array(
    'ok' => true,
    'server_time' => date('c'),
    'config_flags' => array(
      'tg_token'    => !empty($cfg['tg_token']),
      'tg_chat_id'  => !empty($cfg['tg_chat_id']),
      'tg_api_set'  => $tgApi !== '',
      'tg_api_host' => $tgHost,
      'max_token'   => !empty($cfg['max_token']),
      'max_chat_id' => !empty($cfg['max_chat_id']),
      'mail_to'     => !empty($cfg['mail_to']),
    ),
    'queue_count' => count($qfiles),
    'queue_files' => $qfiles,
    'probes'      => $probes,
    'recent_leads' => $logTail,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

http_response_code(400);
    echo json_encode(array('ok' => false, 'error' => 'неизвестная операция Метрики'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $decoded = json_decode($r['body'], true);
  echo json_encode(array(
    'ok'    => $r['code'] >= 200 && $r['code'] < 300,
    'http'  => $r['code'],
    'data'  => is_array($decoded) ? $decoded : array('raw' => substr($r['body'], 0, 500)),
    'error' => $r['error'] !== '' ? $r['error'] : null,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

// ── 5. Чтение сводной аналитики сайта (/analytics.php, только read-only) ────
if ($action === 'analytics') {
  $sub = isset($req['sub']) ? (string)$req['sub'] : '';
  $allowedSub = array('status', 'data', 'range', 'wordstat', 'webmaster_check');
  if (!in_array($sub, $allowedSub, true)) {
    http_response_code(403);
    echo json_encode(array('ok' => false, 'error' => 'разрешено только чтение аналитики'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $akey = isset($cfg['analytics_key']) ? (string)$cfg['analytics_key'] : '';
  if ($akey === '') {
    echo json_encode(array('ok' => false, 'error' => 'analytics_key не задан в /admin/klyuchi/'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $site = !empty($cfg['site_url']) ? rtrim((string)$cfg['site_url'], '/') : 'https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai';
  $fwd = isset($req['payload']) && is_array($req['payload']) ? $req['payload'] : array();
  $fwd['action'] = $sub;
  $fwd['key'] = $akey;
  $r = b_http($site . '/analytics.php', 'POST', array('Content-Type: application/json; charset=utf-8'), json_encode($fwd, JSON_UNESCAPED_UNICODE), 120);
  $decoded = json_decode($r['body'], true);
  echo json_encode(array(
    'ok'    => $r['code'] === 200 && is_array($decoded),
    'http'  => $r['code'],
    'data'  => is_array($decoded) ? $decoded : array('raw' => substr($r['body'], 0, 500)),
    'error' => $r['error'] !== '' ? $r['error'] : null,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

// ── 6. Проксирование в Яндекс.Вебмастер API v4 (строго read-only GET) ───────
if ($action === 'webmaster') {
  $tok = isset($cfg['webmaster_token']) ? (string)$cfg['webmaster_token'] : '';
  if ($tok === '') {
    echo json_encode(array('ok' => false, 'error' => 'webmaster_token не задан в /admin/klyuchi/'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $base = !empty($cfg['webmaster_api']) ? rtrim((string)$cfg['webmaster_api'], '/') : 'https://api.webmaster.yandex.net/v4';
  $headers = array(
    'Authorization: OAuth ' . $tok,
    'Accept: application/json',
  );
  $u = b_http($base . '/user/', 'GET', $headers, null, 30);
  $uj = json_decode($u['body'], true);
  if ($u['code'] !== 200 || empty($uj['user_id'])) {
    echo json_encode(array('ok' => false, 'http' => $u['code'], 'error' => 'не удалось получить user_id Вебмастера', 'raw' => substr($u['body'], 0, 300)), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $uid = (string)$uj['user_id'];
  $h = b_http($base . '/user/' . rawurlencode($uid) . '/hosts/', 'GET', $headers, null, 30);
  $hj = json_decode($h['body'], true);
  $hostId = '';
  $want = !empty($cfg['webmaster_host']) ? (string)$cfg['webmaster_host'] : 'проектирование-под-ключ.рф';
  if (isset($hj['hosts']) && is_array($hj['hosts'])) {
    foreach ($hj['hosts'] as $item) {
      $uni = isset($item['unicode_host_url']) ? (string)$item['unicode_host_url'] : '';
      $asc = isset($item['ascii_host_url']) ? (string)$item['ascii_host_url'] : '';
      if (!empty($item['verified']) && (strpos($uni, $want) !== false || strpos($asc, 'xn-----6kchmccvcqimtidgflhe4b3i2g') !== false)) {
        $hostId = (string)$item['host_id'];
        break;
      }
    }
    if ($hostId === '') {
      foreach ($hj['hosts'] as $item) {
        if (!empty($item['verified']) && !empty($item['host_id'])) {
          $hostId = (string)$item['host_id'];
          break;
        }
      }
    }
  }
  if ($hostId === '') {
    echo json_encode(array('ok' => false, 'error' => 'подтверждённый хост в Вебмастере не найден'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $ep = isset($req['endpoint']) ? (string)$req['endpoint'] : 'summary/';
  $allowedEp = array(
    'summary/',
    'sqi-history/',
    'indexing/history/',
    'indexing/insearch/history/',
    'search-queries/popular/',
    'search-queries/all/history/',
    'diagnostics/',
    'sitemaps/',
    'links/external/samples/',
    'search-url-events/samples/',
  );
  if (!in_array($ep, $allowedEp, true)) {
    http_response_code(403);
    echo json_encode(array('ok' => false, 'error' => 'эндпоинт Вебмастера запрещён: ' . $ep), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $qs = isset($req['query_string']) ? ltrim((string)$req['query_string'], '?') : '';
  $url = $base . '/user/' . rawurlencode($uid) . '/hosts/' . rawurlencode($hostId) . '/' . $ep;
  if ($qs !== '') $url .= '?' . $qs;
  $r = b_http($url, 'GET', $headers, null, 60);
  $decoded = json_decode($r['body'], true);
  echo json_encode(array(
    'ok'      => $r['code'] >= 200 && $r['code'] < 300,
    'http'    => $r['code'],
    'host_id' => $hostId,
    'data'    => is_array($decoded) ? $decoded : array('raw' => substr($r['body'], 0, 500)),
    'error'   => $r['error'] !== '' ? $r['error'] : null,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

// ── 7. Проксирование в Яндекс.Вордстат API v1 (строго read-only) ────────────
if ($action === 'wordstat') {
  $tok = isset($cfg['wordstat_token']) ? (string)$cfg['wordstat_token'] : '';
  if ($tok === '') {
    echo json_encode(array('ok' => false, 'error' => 'wordstat_token не задан в /admin/klyuchi/'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $base = !empty($cfg['wordstat_api']) ? rtrim((string)$cfg['wordstat_api'], '/') : 'https://api.wordstat.yandex.net';
  $op = isset($req['op']) ? (string)$req['op'] : 'topRequests';
  $allowedWs = array('topRequests', 'dynamics', 'regions', 'userInfo', 'getRegionsTree');
  if (!in_array($op, $allowedWs, true)) {
    http_response_code(403);
    echo json_encode(array('ok' => false, 'error' => 'операция Вордстата запрещена: ' . $op), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $payload = isset($req['payload']) && is_array($req['payload']) ? $req['payload'] : array();
  $body = count($payload) ? json_encode($payload, JSON_UNESCAPED_UNICODE) : '{}';
  $headers = array(
    'Authorization: Bearer ' . $tok,
    'Content-Type: application/json; charset=utf-8',
  );
  $r = b_http($base . '/v1/' . $op, 'POST', $headers, $body, 45);
  $decoded = json_decode($r['body'], true);
  echo json_encode(array(
    'ok'    => $r['code'] >= 200 && $r['code'] < 300,
    'http'  => $r['code'],
    'data'  => is_array($decoded) ? $decoded : array('raw' => substr($r['body'], 0, 500)),
    'error' => $r['error'] !== '' ? $r['error'] : null,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

// ── 8. Проксирование в Яндекс.Директ API v4 Live Wordstat (CreateNewWordstatReport)
if ($action === 'wordstat_v4') {
  $tok = isset($cfg['direct_token']) ? (string)$cfg['direct_token'] : '';
  if ($tok === '') {
    echo json_encode(array('ok' => false, 'error' => 'direct_token не задан в /admin/klyuchi/'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $method = isset($req['method']) ? (string)$req['method'] : '';
  $allowedV4 = array('CreateNewWordstatReport', 'GetWordstatReportList', 'GetWordstatReport', 'DeleteWordstatReport', 'GetRegions');
  if (!in_array($method, $allowedV4, true)) {
    http_response_code(403);
    echo json_encode(array('ok' => false, 'error' => 'метод v4 запрещён: ' . $method), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $bodyArr = array(
    'method' => $method,
    'token'  => $tok,
    'locale' => 'ru',
  );
  if (array_key_exists('param', $req) && $req['param'] !== null) {
    $bodyArr['param'] = $req['param'];
  }
  $r = b_http('https://api.direct.yandex.ru/live/v4/json/', 'POST', array('Content-Type: application/json; charset=utf-8'), json_encode($bodyArr, JSON_UNESCAPED_UNICODE), 60);
  $decoded = json_decode($r['body'], true);
  echo json_encode(array(
    'ok'    => $r['code'] === 200 && is_array($decoded) && !isset($decoded['error_code']),
    'http'  => $r['code'],
    'data'  => is_array($decoded) ? $decoded : array('raw' => substr($r['body'], 0, 500)),
    'error' => $r['error'] !== '' ? $r['error'] : null,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

// ── 9. Read-only диагностика доставки заявок (без утечки токенов и ПДн) ──────
if ($action === 'lead_diag') {
  $home = dirname($_SERVER['DOCUMENT_ROOT']);
  $qdir = $home . '/lead-queue';
  $qfiles = array();
  if (is_dir($qdir)) {
    $list = @scandir($qdir);
    if (is_array($list)) {
      foreach ($list as $fn) {
        if (substr($fn, -5) === '.json') {
          $qfiles[] = array('file' => $fn, 'mtime' => @date('c', @filemtime($qdir . '/' . $fn)));
        }
      }
    }
  }
  $tgApi = !empty($cfg['tg_api']) ? rtrim((string)$cfg['tg_api'], '/') : '';
  $tgHost = $tgApi !== '' ? (string)parse_url($tgApi, PHP_URL_HOST) : '';
  $probes = array();
  $probeTargets = array(
    'configured_tg_api' => ($tgApi !== '' && !empty($cfg['tg_token'])) ? ($tgApi . '/bot' . $cfg['tg_token'] . '/getMe') : '',
    'direct_telegram'   => 'https://api.telegram.org/',
    'workers_dev'       => 'https://workers.dev/',
    'deno_dev'          => 'https://deno.dev/',
    'vercel_app'        => 'https://vercel.app/',
    'max_api'           => 'https://botapi.max.ru/',
  );
  foreach ($probeTargets as $name => $u) {
    if ($u === '') { $probes[$name] = array('skipped' => true); continue; }
    $t0 = microtime(true);
    $r = b_http($u, 'GET', array(), null, 8);
    $probes[$name] = array(
      'http'  => $r['code'],
      'ms'    => (int)round((microtime(true) - $t0) * 1000),
      'error' => $r['error'] !== '' ? $r['error'] : null,
      'ok_tg' => ($name === 'configured_tg_api') ? (strpos($r['body'], '"ok":true') !== false) : null,
    );
  }
  // Last 12 lead timestamps & forms only (no phone/name/PII)
  $logTail = array();
  $logPath = $home . '/leads.log';
  if (is_file($logPath)) {
    $lines = @file($logPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (is_array($lines)) {
      foreach (array_slice($lines, -12) as $ln) {
        $ts = preg_match('/^\[([^\]]+)\]/', $ln, $m) ? $m[1] : '';
        $fm = preg_match('/Форма:\s*([^|]+)/u', $ln, $m2) ? trim($m2[1]) : '';
        $logTail[] = array('at' => $ts, 'form' => $fm);
      }
    }
  }
  echo json_encode(array(
    'ok' => true,
    'server_time' => date('c'),
    'config_flags' => array(
      'tg_token'    => !empty($cfg['tg_token']),
      'tg_chat_id'  => !empty($cfg['tg_chat_id']),
      'tg_api_set'  => $tgApi !== '',
      'tg_api_host' => $tgHost,
      'max_token'   => !empty($cfg['max_token']),
      'max_chat_id' => !empty($cfg['max_chat_id']),
      'mail_to'     => !empty($cfg['mail_to']),
    ),
    'queue_count' => count($qfiles),
    'queue_files' => $qfiles,
    'probes'      => $probes,
    'recent_leads' => $logTail,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

http_response_code(400);
echo json_encode(array('ok' => false, 'error' => 'unknown action'), JSON_UNESCAPED_UNICODE);
