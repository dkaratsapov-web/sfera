<?php
if (PHP_SAPI !== 'cli') exit(1);

$baseDir = isset($argv[1]) ? rtrim($argv[1], '/') : dirname(__FILE__);
$pubDir  = isset($argv[2]) ? rtrim($argv[2], '/') : ($baseDir . '/public_html');
$cfgPath = $baseDir . '/bot.config.php';
$domain  = 'xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai';

// Always remove any leftover temp diagnostic files from public_html
@unlink($pubDir . '/bot/.hook-diag.txt');
@unlink($pubDir . '/bot/hook-diag-tmp.txt');

if (!is_readable($cfgPath)) { echo "SKIP: no bot.config.php\n"; exit(2); }
$cfg = include $cfgPath;
if (!is_array($cfg)) { echo "SKIP: invalid bot.config.php\n"; exit(2); }

$token  = isset($cfg['max_token']) ? trim((string)$cfg['max_token']) : '';
$secret = isset($cfg['max_webhook_secret']) ? trim((string)$cfg['max_webhook_secret']) : '';
$base   = isset($cfg['max_api_base']) ? rtrim((string)$cfg['max_api_base'], '/') : 'https://botapi.max.ru';

if ($token === '' || $secret === '') {
  echo "SKIP: max_token or max_webhook_secret empty\n";
  exit(2);
}

function hreq($url, $method, $token, $body = null) {
  $headers = array('Authorization: ' . $token);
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
  curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
  $res = curl_exec($ch);
  $code = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  curl_close($ch);
  return array('code' => $code, 'raw' => (string)$res, 'json' => json_decode((string)$res, true));
}

$working = '';
foreach (array_values(array_unique(array($base, 'https://platform-api.max.ru', 'https://botapi.max.ru'))) as $cand) {
  $me = hreq($cand . '/me', 'GET', $token);
  if ($me['code'] >= 200 && $me['code'] < 300) { $working = $cand; break; }
}
if ($working === '') {
  echo "ERR: max_token rejected (401) by MAX API\n";
  exit(2);
}

$wantUrl = 'https://' . $domain . '/bot/max.php?s=' . rawurlencode($secret);
$subs = hreq($working . '/subscriptions', 'GET', $token);
$list = (is_array($subs['json']) && isset($subs['json']['subscriptions'])) ? $subs['json']['subscriptions'] : array();
$hasExact = false;
foreach ($list as $s) {
  $u = isset($s['url']) ? (string)$s['url'] : '';
  if ($u === $wantUrl) $hasExact = true;
  elseif (strpos($u, '/bot/max.php') !== false) {
    hreq($working . '/subscriptions?url=' . rawurlencode($u), 'DELETE', $token);
  }
}

if (!$hasExact) {
  $types = array('message_created', 'message_callback', 'message_edited',
                 'bot_added', 'bot_removed', 'bot_started',
                 'user_added', 'user_removed', 'chat_title_changed');
  $set = hreq($working . '/subscriptions', 'POST', $token, array('url' => $wantUrl, 'update_types' => $types));
  if ($set['code'] >= 400) {
    $set = hreq($working . '/subscriptions', 'POST', $token, array('url' => $wantUrl));
  }
  if ($set['code'] >= 200 && $set['code'] < 300) {
    echo "OK: MAX webhook installed on $working\n";
  } else {
    echo "ERR: POST /subscriptions HTTP {$set['code']}\n";
  }
} else {
  echo "OK: MAX webhook already active on $working\n";
}

// Print sanitized channel & seeding status (for deploy log and 35s check)
$chCfg  = isset($cfg['max_chat_id']) ? trim((string)$cfg['max_chat_id']) : '';
$chFile = is_readable($baseDir . '/max-channel.txt') ? trim((string)file_get_contents($baseDir . '/max-channel.txt')) : '';
$chUse  = $chCfg !== '' ? $chCfg : ($chFile !== '' ? $chFile : '-73485571037770');
if ($chCfg === '' && $chFile === '') @file_put_contents($baseDir . '/max-channel.txt', '-73485571037770', LOCK_EX);
$rep = array();
$rep[] = 'ts=' . date('c');
$rep[] = 'working_api=' . $working;
$rep[] = 'chat_id_cfg=' . ($chCfg !== '' ? $chCfg : '(empty)');
$rep[] = 'chat_id_caught=' . ($chFile !== '' ? $chFile : '(empty)');
$rep[] = 'chat_id_used=' . ($chUse !== '' ? $chUse : '(NONE)');

// Check /chats/{id} and /members directly if we have chat_id
if ($chUse !== '' && $working !== '') {
  $ci = hreq($working . '/chats/' . rawurlencode($chUse), 'GET', $token);
  $ct = isset($ci['json']['title']) ? $ci['json']['title'] : '';
  $ctp = isset($ci['json']['type']) ? $ci['json']['type'] : '';
  $cpc = isset($ci['json']['participants_count']) ? $ci['json']['participants_count'] : 'null';
  $rep[] = "chat_info=HTTP{$ci['code']} type=$ctp participants=$cpc title=$ct";

  $mm = hreq($working . '/chats/' . rawurlencode($chUse) . '/members?count=100', 'GET', $token);
  $mc = (is_array($mm['json']) && isset($mm['json']['members'])) ? count($mm['json']['members']) : -1;
  $rep[] = "chat_members=HTTP{$mm['code']} count=$mc";

  $ad = hreq($working . '/chats/' . rawurlencode($chUse) . '/admins', 'GET', $token);
  $ac = (is_array($ad['json']) && isset($ad['json']['admins'])) ? count($ad['json']['admins']) : -1;
  $rep[] = "chat_admins=HTTP{$ad['code']} count=$ac";
}

// List seen chats (types + titles + chat_ids) from max-chats.json
if (is_readable($baseDir . '/max-chats.json')) {
  $sc = json_decode((string)file_get_contents($baseDir . '/max-chats.json'), true);
  if (is_array($sc)) {
    foreach ($sc as $c) {
      $rep[] = 'seen_chat=' . (isset($c['chat_id']) ? $c['chat_id'] : '') . ' type=' . (isset($c['type']) ? $c['type'] : '') . ' title=' . (isset($c['title']) ? $c['title'] : '');
    }
  }
} else {
  $rep[] = 'max_chats_json=MISSING';
}

// Trigger fresh catchup right now so we immediately see subscription matching!
$ckey = isset($cfg['max_catchup_key']) ? (string)$cfg['max_catchup_key'] : (isset($cfg['max_diag_key']) ? (string)$cfg['max_diag_key'] : '');
if ($ckey !== '') {
  $chc = curl_init('https://' . $domain . '/bot/max.php?catchup=' . rawurlencode($ckey));
  curl_setopt_array($chc, array(CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 30, CURLOPT_SSL_VERIFYPEER => false, CURLOPT_SSL_VERIFYHOST => 0, CURLOPT_RESOLVE => array($domain . ':443:127.0.0.1')));
  $cbody = trim((string)curl_exec($chc));
  $ccode = curl_getinfo($chc, CURLINFO_RESPONSE_CODE);
  curl_close($chc);
  $rep[] = 'live_catchup=HTTP' . $ccode . ' ' . $cbody;
}

// Check bot-seeding.json summary (source -> start / sent)
if (is_readable($baseDir . '/bot-seeding.json')) {
  $sd = json_decode((string)file_get_contents($baseDir . '/bot-seeding.json'), true);
  if (is_array($sd)) {
    foreach ($sd as $k => $v) {
      $rep[] = 'seed=' . $k . ' start=' . (int)$v['start'] . ' sent=' . (int)$v['sent'] . ' clicks=' . (int)(isset($v['clicks']) ? $v['clicks'] : $v['start']);
    }
  }
} else {
  $rep[] = 'bot_seeding_json=MISSING';
}

// Last 3 lines of vps-cron.log
if (is_readable($baseDir . '/vps-cron.log')) {
  $cl = @file($baseDir . '/vps-cron.log', FILE_IGNORE_NEW_LINES);
  if (is_array($cl)) {
    foreach (array_slice($cl, -4) as $ln) {
      $rep[] = 'cron=' . substr($ln, 0, 180);
    }
  }
}

$outStr = implode("\n", $rep) . "\n";
echo $outStr;
$tmpCheck = $pubDir . '/bot/channel-check-tmp.txt';
@file_put_contents($tmpCheck, $outStr);
@exec('nohup sh -c "sleep 45 && rm -f ' . escapeshellarg($tmpCheck) . '" >/dev/null 2>&1 &');

exit(0);
