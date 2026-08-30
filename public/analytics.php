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

require_once __DIR__ . '/lead-send.php';
$cfg = sfera_lead_config();

$raw  = file_get_contents('php://input', false, null, 0, 20000);
$data = json_decode($raw, true);
if (!is_array($data)) $data = $_POST;
$action = isset($data['action']) ? (string)$data['action'] : '';

$HOME = dirname($_SERVER['DOCUMENT_ROOT']);
$DIR  = $HOME . '/analytics';

/* ── доступ ──────────────────────────────────────────────────────────────── */
$key = isset($cfg['analytics_key']) ? (string)$cfg['analytics_key'] : '';
if ($key === '' || !isset($data['key']) || !hash_equals($key, (string)$data['key'])) {
  http_response_code(403);
  echo json_encode(array('ok'=>false,'error'=>'forbidden'), JSON_UNESCAPED_UNICODE);
  exit;
}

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
}

/** HTTP-запрос с таймаутом. Возвращает array(код, тело). */
function a_http($url, $opts = array()) {
  $method  = isset($opts['method']) ? $opts['method'] : 'GET';
  $headers = isset($opts['headers']) ? $opts['headers'] : array();
  $body    = isset($opts['body']) ? $opts['body'] : null;
  if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt_array($ch, array(
      CURLOPT_CUSTOMREQUEST => $method,
      CURLOPT_HTTPHEADER => $headers,
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => 60,
      CURLOPT_ENCODING => '',
    ));
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    $res = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    if ($res === false) a_log('curl: ' . curl_error($ch));
    curl_close($ch);
    return array($code, $res === false ? '' : $res);
  }
  $ctx = stream_context_create(array('http' => array(
    'method' => $method, 'header' => implode("\r\n", $headers),
    'content' => $body, 'timeout' => 60, 'ignore_errors' => true,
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
function a_why($prefix, $body) {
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
  $tries = 0; $code = 0; $body = '';
  while ($tries < 6) {
    list($code, $body) = a_http($url, array('method' => 'POST', 'headers' => $headers, 'body' => $payload));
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

/* ── Яндекс.Метрика: визиты, отказы и цели по дням ───────────────────────── */
function a_metrika($cfg, $from, $to) {
  if (empty($cfg['metrika_token'])) return array('ok' => false, 'error' => 'нет metrika_token');
  $counter = !empty($cfg['metrika_counter']) ? $cfg['metrika_counter'] : '110089691';
  $base = !empty($cfg['metrika_api']) ? $cfg['metrika_api'] : 'https://api-metrika.yandex.net/stat/v1/data';
  $out = array();

  $last = '';
  $ask = function ($params) use ($base, $cfg, $counter, &$last) {
    $q = array_merge(array('ids' => $counter, 'date1' => '', 'date2' => '', 'limit' => 500, 'lang' => 'ru'), $params);
    list($code, $body) = a_http($base . '?' . http_build_query($q),
      array('headers' => array('Authorization: OAuth ' . $cfg['metrika_token'])));
    if ($code !== 200) { a_log('Метрика HTTP ' . $code . ' ' . mb_substr($body, 0, 200)); $last = a_why('HTTP ' . $code, $body); return null; }
    $j = json_decode($body, true);
    return is_array($j) ? $j : null;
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

  $bySource = $ask(array('date1' => $from, 'date2' => $to, 'dimensions' => 'ym:s:lastsignTrafficSource',
                         'metrics' => 'ym:s:visits,ym:s:bounceRate', 'sort' => '-ym:s:visits'));
  if ($bySource) foreach ($bySource['data'] as $r) {
    $out['sources'][] = array('source' => $r['dimensions'][0]['name'],
                              'visits' => (int)$r['metrics'][0], 'bounce' => round($r['metrics'][1], 1));
  }

  $byPage = $ask(array('date1' => $from, 'date2' => $to, 'dimensions' => 'ym:pv:URLPathFull',
                       'metrics' => 'ym:pv:pageviews,ym:pv:users', 'sort' => '-ym:pv:pageviews', 'limit' => 40));
  if ($byPage) foreach ($byPage['data'] as $r) {
    $out['pages'][] = array('page' => $r['dimensions'][0]['name'],
                            'views' => (int)$r['metrics'][0], 'users' => (int)$r['metrics'][1]);
  }

  // Те же срезы, но с датой: без них произвольный период на странице собрать
  // не из чего — суммы выше посчитаны только за период сбора.
  $srcDay = $ask(array('date1' => $from, 'date2' => $to,
                       'dimensions' => 'ym:s:date,ym:s:lastsignTrafficSource',
                       'metrics' => 'ym:s:visits,ym:s:bounceRate', 'limit' => 2000));
  if ($srcDay) foreach ($srcDay['data'] as $r) {
    $out['sources_by_day'][] = array('date' => $r['dimensions'][0]['name'],
                                     'source' => $r['dimensions'][1]['name'],
                                     'visits' => (int)$r['metrics'][0], 'bounce' => round($r['metrics'][1], 1));
  }

  $pageDay = $ask(array('date1' => $from, 'date2' => $to,
                        'dimensions' => 'ym:pv:date,ym:pv:URLPathFull',
                        'metrics' => 'ym:pv:pageviews,ym:pv:users', 'limit' => 3000));
  if ($pageDay) foreach ($pageDay['data'] as $r) {
    $out['pages_by_day'][] = array('date' => $r['dimensions'][0]['name'],
                                   'page' => $r['dimensions'][1]['name'],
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
    list($code, $body) = a_http($url, array('headers' => $h));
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
                         'sources' => array(), 'pages' => array()),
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
  a_write('daily', $daily);
  return $daily;
}

// Свод за произвольный отрезок дат из дневного хранилища.
function a_range($daily, $from, $to) {
  $out = array(
    'from' => $from, 'to' => $to,
    'total' => array('impressions' => 0, 'clicks' => 0, 'cost' => 0.0, 'conversions' => 0,
                     'visits' => 0, 'users' => 0, 'leads' => 0, 'shows' => 0, 'search_clicks' => 0),
    'days' => array(), 'campaigns' => array(), 'groups' => array(), 'phrases' => array(),
    'sources' => array(), 'pages' => array(), 'forms' => array(), 'lead_pages' => array(),
    'campaign_ids' => array(),
  );
  $bsum = 0; $bn = 0; $psum = 0; $pn = 0;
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
      // Метка может нести и название кампании, и её номер — проверяем оба
      if ($l['utm_campaign'] !== '') {
        $mark = trim($l['utm_campaign']);
        foreach ($out['campaigns'] as $cname => &$cv) {
          $byName = ($cname === $mark || mb_stripos($cname, $mark) !== false);
          $byId = isset($out['campaign_ids'][$cname]) && (string)$out['campaign_ids'][$cname] === $mark;
          if ($byName || $byId) $cv['leads']++;
        }
        unset($cv);
      }
    }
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

  $direct = a_direct($cfg, $from, $to);
  $criteria = a_direct_criteria($cfg, $from, $to);
  $metrika = a_metrika($cfg, $from, $to);
  $leads = a_leads($from, $to);
  // Вебмастер отдаёт данные с задержкой в пару дней — берём период с запасом
  $search = a_webmaster($cfg, date('Y-m-d', strtotime($from . ' -3 day')), $to);

  $snap = array('from' => $from, 'to' => $to, 'collected' => date('c'), 'errors' => array());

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

  // дневное хранилище: из него страница собирает произвольный период
  a_daily_merge($cfg, $from, $to, $direct, $criteria, $metrika, $leads, $search);
  if (empty($criteria['ok'])) $snap['errors'][] = 'Фразы Директа: ' . (isset($criteria['error']) ? $criteria['error'] : 'нет данных');

  // история: снапшот за период кладём рядом с предыдущими
  $hist = a_read('history', array());
  $prev = count($hist) ? $hist[count($hist) - 1] : null;
  $snap['rules'] = a_rules($snap, $prev);
  $hist = array_values(array_filter($hist, function ($h) use ($snap) { return $h['from'] !== $snap['from'] || $h['to'] !== $snap['to']; }));
  $hist[] = $snap;
  if (count($hist) > 60) $hist = array_slice($hist, -60);
  a_write('history', $hist);
  a_write('latest', $snap);
  return $snap;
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
  $n = function ($v, $suf) { return $v === null || $v === '' ? 'нет данных' : (is_float($v) ? round($v, 2) : $v) . $suf; };
  $L = array();
  $L[] = 'Период: ' . $r['from'] . ' — ' . $r['to'] . '. Предыдущий отрезок для сравнения: ' . $p['from'] . ' — ' . $p['to'] . '.';
  $L[] = 'Реклама (Яндекс.Директ): расход ' . $n($t['cost'], ' руб') . ' (было ' . $n($pt['cost'], ' руб') . '), '
       . 'показы ' . $n($t['impressions'], '') . ' (было ' . $n($pt['impressions'], '') . '), '
       . 'клики ' . $n($t['clicks'], '') . ' (было ' . $n($pt['clicks'], '') . '), '
       . 'CTR ' . $n($t['ctr'], '%') . ', цена клика ' . $n($t['cpc'], ' руб') . '.';
  $L[] = 'Заявки с сайта: ' . $n($t['leads'], '') . ' (было ' . $n($pt['leads'], '') . '), '
       . 'цена заявки ' . $n($t['cpl'], ' руб') . ' (было ' . $n($pt['cpl'], ' руб') . ').';
  $L[] = 'Сайт (Метрика): визиты ' . $n($t['visits'], '') . ' (было ' . $n($pt['visits'], '') . '), '
       . 'посетители ' . $n($t['users'], '') . ', отказы ' . $n($t['bounce'], '%') . ', '
       . 'конверсия в заявку ' . $n($t['cr'], '%') . '.';
  $L[] = 'Поиск (Вебмастер): показы ' . $n($t['shows'], '') . ' (было ' . $n($pt['shows'], '') . '), '
       . 'клики ' . $n($t['search_clicks'], '') . ', средняя позиция ' . $n($t['pos'], '') . '.';

  if (!empty($r['campaigns'])) {
    $rows = array();
    foreach (array_slice($r['campaigns'], 0, 8) as $c) {
      $rows[] = '«' . $c['campaign'] . '»: расход ' . round($c['cost']) . ' руб, клики ' . $c['clicks']
              . ', CTR ' . $n($c['ctr'], '%') . ', заявки ' . (int)$c['leads']
              . ($c['cpl'] ? ', цена заявки ' . round($c['cpl']) . ' руб' : ', заявок нет');
    }
    $L[] = 'Кампании: ' . implode('; ', $rows) . '.';
  }
  if (!empty($r['phrases'])) {
    $rows = array();
    foreach (array_slice($r['phrases'], 0, 10) as $c) {
      $rows[] = '«' . $c['phrase'] . '»: расход ' . round($c['cost']) . ' руб, показы ' . $c['impressions']
              . ', клики ' . $c['clicks'] . ', CTR ' . $n($c['ctr'], '%');
    }
    $L[] = 'Ключевые фразы по расходу: ' . implode('; ', $rows) . '.';
  }
  if (!empty($r['sources'])) {
    $rows = array();
    foreach (array_slice($r['sources'], 0, 6) as $c) $rows[] = $c['source'] . ' — ' . $c['visits'] . ' визитов, отказы ' . $n($c['bounce'], '%');
    $L[] = 'Источники трафика: ' . implode('; ', $rows) . '.';
  }
  if (!empty($r['pages'])) {
    $rows = array();
    foreach (array_slice($r['pages'], 0, 8) as $c) $rows[] = $c['page'] . ' — ' . $c['views'] . ' просмотров, заявок ' . (int)$c['leads'];
    $L[] = 'Страницы сайта: ' . implode('; ', $rows) . '.';
  }
  if (!empty($r['forms'])) {
    $rows = array();
    foreach ($r['forms'] as $k => $v) $rows[] = $k . ' — ' . $v;
    $L[] = 'Заявки по формам: ' . implode('; ', array_slice($rows, 0, 10)) . '.';
  }
  if (!empty($seo['queries'])) {
    $rows = array();
    foreach (array_slice($seo['queries'], 0, 10) as $q) {
      $rows[] = '«' . (isset($q['query']) ? $q['query'] : '') . '»: показы ' . (isset($q['shows']) ? $q['shows'] : 0)
              . ', клики ' . (isset($q['clicks']) ? $q['clicks'] : 0) . ', позиция ' . $n(isset($q['pos']) ? $q['pos'] : null, '');
    }
    $L[] = 'Поисковые запросы (за период сбора Вебмастера): ' . implode('; ', $rows) . '.';
  }
  $L[] = 'По дням: ' . implode(', ', array_map(function ($d) {
      return $d['date'] . ' — расход ' . $d['cost'] . ' руб, клики ' . $d['clicks'] . ', визиты ' . $d['visits'] . ', заявки ' . $d['leads'];
    }, array_slice($r['days'], -14))) . '.';
  return implode("\n", $L);
}

function a_ai_system() {
  return 'Ты — аналитик рекламы и поискового продвижения проектной компании «Сфера». '
    . 'Компания проектирует коммерческую недвижимость и получает разрешения на строительство в Москве, '
    . 'Московской и Тверской областях. Средний чек высокий, заявок мало по своей природе — '
    . 'это нормально для такого бизнеса, не считай единичные заявки статистикой. '
    . 'Отвечай ТОЛЬКО по цифрам, которые тебе дали. Никогда не придумывай данные, которых нет: '
    . 'если чего-то не хватает для вывода, так и скажи. Не давай общих советов уровня «улучшите объявления» — '
    . 'каждая рекомендация должна опираться на конкретную цифру из данных и называть её. '
    . 'Пиши по-русски, коротко и по делу, без вступлений и без канцелярита. Валюта — рубли.';
}

/* ── маршруты ────────────────────────────────────────────────────────────── */
if ($action === 'collect') {
  $days = isset($data['days']) ? max(1, min(90, (int)$data['days'])) : 7;
  $snap = a_collect($cfg, $days);
  echo json_encode(array('ok' => true, 'snapshot' => $snap), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'data') {
  $hist = a_read('history', array());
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
    'rules' => $latest && !empty($latest['rules']) ? $latest['rules'] : array(),
    'errors' => $latest && !empty($latest['errors']) ? $latest['errors'] : array(),
    'collected' => $latest && !empty($latest['collected']) ? $latest['collected'] : null,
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
    echo json_encode(array('ok' => true, 'text' => $cache['text'], 'made' => $cache['made'], 'cached' => true), JSON_UNESCAPED_UNICODE);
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

  $res = a_yagpt($cfg, a_ai_system(), array(array('role' => 'user', 'text' => $ask)), 1200);
  if (empty($res['ok'])) {
    echo json_encode(array('ok' => false, 'error' => $res['error']), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $out = array('key' => $cacheKey, 'text' => $res['text'], 'made' => date('c'));
  a_write('insight', $out);
  echo json_encode(array('ok' => true, 'text' => $out['text'], 'made' => $out['made'], 'cached' => false), JSON_UNESCAPED_UNICODE);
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
  foreach ((isset($data['history']) && is_array($data['history']) ? array_slice($data['history'], -6) : array()) as $h) {
    if (!isset($h['role'], $h['text'])) continue;
    $msgs[] = array('role' => $h['role'] === 'assistant' ? 'assistant' : 'user',
                    'text' => mb_substr((string)$h['text'], 0, 1500));
  }
  $msgs[] = array('role' => 'user', 'text' => "Данные за период:\n\n" . $facts . "\n\nВопрос: " . $q
    . "\n\nОтветь коротко и только по этим цифрам. Если в данных нет нужного, скажи, чего именно не хватает.");

  $res = a_yagpt($cfg, a_ai_system(), $msgs, 800);
  if (empty($res['ok'])) { echo json_encode(array('ok' => false, 'error' => $res['error']), JSON_UNESCAPED_UNICODE); exit; }
  echo json_encode(array('ok' => true, 'text' => $res['text']), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'status') {
  echo json_encode(array('ok' => true,
    'direct' => !empty($cfg['direct_token']),
    'metrika' => !empty($cfg['metrika_token']),
    'webmaster' => !empty($cfg['webmaster_token']),
    'leads_log' => file_exists($HOME . '/leads.log'),
    'snapshots' => count(a_read('history', array())),
    'daily_days' => count(a_read('daily', array())),
    'ai' => !empty($cfg['yagpt_key']) && !empty($cfg['yagpt_folder']),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

http_response_code(400);
echo json_encode(array('ok' => false, 'error' => 'unknown action'), JSON_UNESCAPED_UNICODE);
