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
    'sitelinks'   => array('get', 'add'),
    'bids'        => array('get'),
    'keywordbids' => array('get'),
  );
  if (!isset($allowed[$service]) || !in_array($method, $allowed[$service], true)) {
    http_response_code(403);
    echo json_encode(array('ok' => false, 'error' => 'метод запрещён политикой безопасности: ' . $service . '.' . $method), JSON_UNESCAPED_UNICODE);
    exit;
  }

  $base = $sandbox ? 'https://api-sandbox.direct.yandex.com/json/v5/' : 'https://api.direct.yandex.com/json/v5/';
  $headers = array(
    'Authorization: Bearer ' . $tok,
    'Accept-Language: ru',
    'Content-Type: application/json; charset=utf-8',
  );
  if (!empty($cfg['direct_login'])) {
    $headers[] = 'Client-Login: ' . $cfg['direct_login'];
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

http_response_code(400);
echo json_encode(array('ok' => false, 'error' => 'unknown action'), JSON_UNESCAPED_UNICODE);
