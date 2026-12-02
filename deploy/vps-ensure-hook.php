<?php
if (PHP_SAPI !== 'cli') exit(1);

$baseDir = isset($argv[1]) ? rtrim($argv[1], '/') : dirname(__FILE__);
$pubDir  = isset($argv[2]) ? rtrim($argv[2], '/') : ($baseDir . '/public_html');
$cfgPath = $baseDir . '/bot.config.php';
$domain  = 'xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai';
$outFile = $pubDir . '/bot/hook-diag-tmp.txt';

$rep = array();
$rep[] = 'ts=' . date('c');
$rep[] = 'php=' . PHP_VERSION;

// 1. php -l on all bot files
foreach (array('max.php', 'magnets.php', 'notify.php', 'ai.php') as $bf) {
  $fp = $pubDir . '/bot/' . $bf;
  $o = array(); $rc = 0;
  @exec('php -l ' . escapeshellarg($fp) . ' 2>&1', $o, $rc);
  $rep[] = "lint_$bf=" . ($rc === 0 ? 'OK' : 'FAIL: ' . implode(' ', $o));
}

if (!is_readable($cfgPath)) {
  $rep[] = 'cfg=NOT_READABLE';
  @file_put_contents($outFile, implode("\n", $rep) . "\n");
  exit(0);
}
$cfg = include $cfgPath;
if (!is_array($cfg)) {
  $rep[] = 'cfg=NOT_ARRAY';
  @file_put_contents($outFile, implode("\n", $rep) . "\n");
  exit(0);
}

// List non-empty config key names (NEVER values!)
$nonEmpty = array();
foreach ($cfg as $k => $v) {
  if ($v !== '' && $v !== null && $v !== array()) $nonEmpty[] = $k . '(' . (is_string($v) ? strlen($v) : gettype($v)) . ')';
}
$rep[] = 'cfg_keys=' . implode(', ', $nonEmpty);

$token   = isset($cfg['max_token']) ? trim((string)$cfg['max_token']) : '';
$token2  = isset($cfg['max2_token']) ? trim((string)$cfg['max2_token']) : '';
$secret  = isset($cfg['max_webhook_secret']) ? trim((string)$cfg['max_webhook_secret']) : '';
$base    = isset($cfg['max_api_base']) ? rtrim((string)$cfg['max_api_base'], '/') : 'https://botapi.max.ru';
$rep[]   = 'max_api_base=' . $base;
$rep[]   = 'max_channel_url_has_new=' . (isset($cfg['max_channel_url']) && strpos((string)$cfg['max_channel_url'], 'uBIqNc0W') !== false ? 'yes' : 'no');

function hreq($url, $method, $token, $authMode = 'plain', $body = null) {
  $headers = array();
  if ($authMode === 'plain')  $headers[] = 'Authorization: ' . $token;
  elseif ($authMode === 'bearer') $headers[] = 'Authorization: Bearer ' . $token;
  elseif ($authMode === 'query')  $url .= (strpos($url, '?') === false ? '?' : '&') . 'access_token=' . rawurlencode($token);
  $ch = curl_init($url);
  curl_setopt_array($ch, array(
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 20,
    CURLOPT_CUSTOMREQUEST => $method,
  ));
  if ($body !== null) {
    $headers[] = 'Content-Type: application/json';
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
  }
  if ($headers) curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
  $res = curl_exec($ch);
  $code = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  $err = curl_error($ch);
  curl_close($ch);
  return array('code' => $code, 'err' => $err, 'raw' => (string)$res, 'json' => json_decode((string)$res, true));
}

function probe_bot($label, $tok, $base, &$rep) {
  if ($tok === '') { $rep[] = "$label=EMPTY_TOKEN"; return null; }
  $bases = array_values(array_unique(array($base, 'https://platform-api.max.ru', 'https://platform-api2.max.ru', 'https://botapi.max.ru')));
  $modes = array('plain', 'bearer', 'query');
  $errs = array();
  foreach ($bases as $b) {
    foreach ($modes as $m) {
      $r = hreq($b . '/me', 'GET', $tok, $m);
      if ($r['code'] >= 200 && $r['code'] < 300) {
        $un = isset($r['json']['username']) ? $r['json']['username'] : '';
        $nm = isset($r['json']['name']) ? $r['json']['name'] : '';
        $rep[] = "$label=OK base=$b auth=$m username=$un name=$nm";
        return array('base' => $b, 'auth' => $m, 'username' => $un);
      }
      $host = parse_url($b, PHP_URL_HOST);
      $errs[] = "$host/$m=" . $r['code'] . ($r['err'] ? '(' . substr($r['err'], 0, 30) . ')' : '');
    }
  }
  $rep[] = "$label=ALL_FAILED " . implode(' ', $errs);
  return null;
}

// Check what files exist in $baseDir (names and sizes only, never contents!)
$baseFiles = array();
foreach (glob($baseDir . '/*') as $bf) {
  if (is_file($bf)) $baseFiles[] = basename($bf) . '(' . filesize($bf) . 'b)';
}
$rep[] = 'base_files=' . implode(', ', $baseFiles);
// Also check bot-seeding.json and bot-users.json counts
foreach (array('bot-seeding.json', 'bot-users.json') as $jf) {
  $jp = $baseDir . '/' . $jf;
  if (is_readable($jp)) {
    $jd = json_decode((string)file_get_contents($jp), true);
    $rep[] = $jf . '_keys=' . (is_array($jd) ? count($jd) : 'invalid');
  } else {
    $rep[] = $jf . '=MISSING';
  }
}

$p1 = probe_bot('bot1_max_token', $token, $base, $rep);
$p2 = probe_bot('bot2_max2_token', $token2, $base, $rep);

// Inspect & fix webhook for bot1 (max.php)
if ($p1 && $secret !== '') {
  $w = $p1['base']; $am = $p1['auth'];
  $wantUrl = 'https://' . $domain . '/bot/max.php?s=' . rawurlencode($secret);
  $subs = hreq($w . '/subscriptions', 'GET', $token, $am);
  $rep[] = 'bot1_subs_get=' . $subs['code'];
  $list = (is_array($subs['json']) && isset($subs['json']['subscriptions'])) ? $subs['json']['subscriptions'] : array();
  $san = function ($u) {
    $pu = parse_url((string)$u);
    return (isset($pu['host']) ? $pu['host'] : '') . (isset($pu['path']) ? $pu['path'] : '') . (isset($pu['query']) ? '?<q>' : '');
  };
  $hasExact = false;
  foreach ($list as $s) {
    $u = isset($s['url']) ? (string)$s['url'] : '';
    $ut = isset($s['update_types']) && is_array($s['update_types']) ? implode(',', $s['update_types']) : 'all';
    $match = ($u === $wantUrl) ? 'EXACT' : 'DIFF';
    $rep[] = 'bot1_sub_before=' . $san($u) . " [$match] types=$ut";
    if ($u === $wantUrl) $hasExact = true;
    elseif (strpos($u, '/bot/max.php') !== false) {
      $d = hreq($w . '/subscriptions?url=' . rawurlencode($u), 'DELETE', $token, $am);
      $rep[] = 'bot1_del_stale=' . $d['code'];
    }
  }
  if (!$hasExact) {
    $types = array('message_created', 'message_callback', 'message_edited',
                   'bot_added', 'bot_removed', 'bot_started',
                   'user_added', 'user_removed', 'chat_title_changed');
    $set = hreq($w . '/subscriptions', 'POST', $token, $am, array('url' => $wantUrl, 'update_types' => $types));
    $rep[] = 'bot1_post_sub=' . $set['code'] . ' ' . substr(preg_replace('/\s+/', ' ', $set['raw']), 0, 140);
    if ($set['code'] >= 400) {
      $set2 = hreq($w . '/subscriptions', 'POST', $token, $am, array('url' => $wantUrl));
      $rep[] = 'bot1_post_sub_fallback=' . $set2['code'] . ' ' . substr(preg_replace('/\s+/', ' ', $set2['raw']), 0, 140);
    }
  }

  // Self-test local POST to max.php?s=<secret>
  $ch = curl_init($wantUrl);
  curl_setopt_array($ch, array(
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_SSL_VERIFYPEER => false,
    CURLOPT_SSL_VERIFYHOST => 0,
    CURLOPT_RESOLVE => array($domain . ':443:127.0.0.1'),
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => array('Content-Type: application/json'),
    CURLOPT_POSTFIELDS => '{"update_type":"self_ping"}',
  ));
  $stBody = curl_exec($ch);
  $stCode = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  $stErr  = curl_error($ch);
  curl_close($ch);
  $rep[] = 'self_post_max_php=' . $stCode . ($stErr ? " err=$stErr" : '') . ' body=' . substr((string)$stBody, 0, 120);
} elseif ($secret === '') {
  $rep[] = 'bot1_ERR=max_webhook_secret_IS_EMPTY';
}

// Also list bot2 subs (path only) just in case se14526328_bot is bot2!
if ($p2) {
  $subs2 = hreq($p2['base'] . '/subscriptions', 'GET', $token2, $p2['auth']);
  $list2 = (is_array($subs2['json']) && isset($subs2['json']['subscriptions'])) ? $subs2['json']['subscriptions'] : array();
  foreach ($list2 as $s) {
    $pu = parse_url(isset($s['url']) ? (string)$s['url'] : '');
    $rep[] = 'bot2_sub=' . (isset($pu['host']) ? $pu['host'] : '') . (isset($pu['path']) ? $pu['path'] : '');
  }
}

// Sanitized summary of last 15 lines of max-bot.log (timestamps + event tags + HTTP codes only, no user data)
$log = $baseDir . '/max-bot.log';
if (is_readable($log)) {
  $lines = @file($log, FILE_IGNORE_NEW_LINES);
  $rep[] = 'max_bot_log_lines=' . (is_array($lines) ? count($lines) : 0);
  if (is_array($lines)) {
    foreach (array_slice($lines, -15) as $ln) {
      // Strip anything after JSON brace to keep it 100% anonymized
      $short = preg_replace('/\{.*$/', '{...}', $ln);
      $short = preg_replace('/\b\d{6,}\b/', '<ID>', $short);
      $rep[] = 'log: ' . substr($short, 0, 120);
    }
  }
} else {
  $rep[] = 'max_bot_log=MISSING';
}

// Last 5 lines of vps-cron.log (anonymized)
$clog = $baseDir . '/vps-cron.log';
if (is_readable($clog)) {
  $cl = @file($clog, FILE_IGNORE_NEW_LINES);
  if (is_array($cl)) {
    foreach (array_slice($cl, -4) as $ln) {
      $rep[] = 'cron: ' . substr(preg_replace('/\b\d{6,}\b/', '<ID>', $ln), 0, 140);
    }
  }
}

$text = implode("\n", $rep) . "\n";
echo $text;
@unlink($pubDir . '/bot/.hook-diag.txt');
@file_put_contents($outFile, $text);
