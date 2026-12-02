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
    exit(0);
  }
  echo "ERR: POST /subscriptions HTTP {$set['code']}\n";
  exit(2);
}

echo "OK: MAX webhook already active on $working\n";
exit(0);
