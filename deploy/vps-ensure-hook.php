<?php
// CLI-скрипт для VPS: проверяет и при необходимости восстанавливает вебхук MAX-бота (max.php).
if (PHP_SAPI !== 'cli') exit(1);

$baseDir = isset($argv[1]) ? rtrim($argv[1], '/') : dirname(__FILE__);
$cfgPath = $baseDir . '/bot.config.php';
$domain  = 'xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai';

if (!is_readable($cfgPath)) {
  echo "ERR: $cfgPath not readable\n";
  exit(0);
}
$cfg = include $cfgPath;
if (!is_array($cfg)) {
  echo "ERR: bot.config.php did not return array\n";
  exit(0);
}

$token  = isset($cfg['max_token']) ? trim((string)$cfg['max_token']) : '';
$secret = isset($cfg['max_webhook_secret']) ? trim((string)$cfg['max_webhook_secret']) : '';
$base   = isset($cfg['max_api_base']) ? rtrim((string)$cfg['max_api_base'], '/') : 'https://botapi.max.ru';
$chatId = isset($cfg['max_chat_id']) ? trim((string)$cfg['max_chat_id']) : '';
$chUrl  = isset($cfg['max_channel_url']) ? trim((string)$cfg['max_channel_url']) : '';

echo "Config: token_len=" . strlen($token)
   . " secret_len=" . strlen($secret)
   . " base=" . $base
   . " chat_id=" . ($chatId !== '' ? $chatId : '(empty)')
   . " ch_url=" . ($chUrl !== '' ? $chUrl : '(empty)') . "\n";

if ($token === '') {
  echo "SKIP: max_token is empty\n";
  exit(0);
}
if ($secret === '') {
  echo "WARN: max_webhook_secret is EMPTY — max.php returns 403 until set!\n";
  exit(0);
}

function hreq($url, $method, $token, $body = null) {
  $ch = curl_init($url);
  $headers = array('Authorization: ' . $token);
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
  $err = curl_error($ch);
  curl_close($ch);
  return array('code' => $code, 'err' => $err, 'raw' => (string)$res, 'json' => json_decode((string)$res, true));
}

// Find working API base
$candidates = array_values(array_unique(array_filter(array($base, 'https://platform-api.max.ru', 'https://botapi.max.ru'))));
$working = '';
foreach ($candidates as $cand) {
  $me = hreq($cand . '/me', 'GET', $token);
  echo "GET $cand/me -> HTTP {$me['code']} " . ($me['err'] ? "err={$me['err']}" : '') . "\n";
  if ($me['code'] >= 200 && $me['code'] < 300) {
    $working = $cand;
    $uname = isset($me['json']['username']) ? $me['json']['username'] : (isset($me['json']['name']) ? $me['json']['name'] : '');
    echo "Bot identity: $uname (API base: $working)\n";
    break;
  }
}

if ($working === '') {
  echo "ERR: No MAX API base responded 200 for /me\n";
  exit(0);
}

$wantUrl = 'https://' . $domain . '/bot/max.php?s=' . rawurlencode($secret);
$mask = function ($u) use ($secret) {
  return str_replace(array($secret, rawurlencode($secret)), '***', (string)$u);
};

$subs = hreq($working . '/subscriptions', 'GET', $token);
echo "GET /subscriptions -> HTTP {$subs['code']}\n";
$list = (is_array($subs['json']) && isset($subs['json']['subscriptions']) && is_array($subs['json']['subscriptions']))
      ? $subs['json']['subscriptions'] : array();

$hasExact = false;
foreach ($list as $s) {
  $u = isset($s['url']) ? (string)$s['url'] : '';
  $ut = isset($s['update_types']) && is_array($s['update_types']) ? implode(',', $s['update_types']) : 'all';
  echo "  existing sub: " . $mask($u) . " [types=$ut]\n";
  if ($u === $wantUrl) {
    $hasExact = true;
  } elseif (strpos($u, '/bot/max.php') !== false) {
    // Remove stale max.php webhook (wrong domain or old secret)
    $del = hreq($working . '/subscriptions?url=' . rawurlencode($u), 'DELETE', $token);
    echo "  removed stale max.php sub -> HTTP {$del['code']}\n";
  }
}

if (!$hasExact) {
  $types = array('message_created', 'message_callback', 'message_edited',
                 'bot_added', 'bot_removed', 'bot_started',
                 'user_added', 'user_removed', 'chat_title_changed');
  $set = hreq($working . '/subscriptions', 'POST', $token, array('url' => $wantUrl, 'update_types' => $types));
  echo "POST /subscriptions (with types) -> HTTP {$set['code']} " . substr($set['raw'], 0, 200) . "\n";
  if ($set['code'] >= 400) {
    $set2 = hreq($working . '/subscriptions', 'POST', $token, array('url' => $wantUrl));
    echo "POST /subscriptions (fallback) -> HTTP {$set2['code']} " . substr($set2['raw'], 0, 200) . "\n";
  }
} else {
  echo "OK: exact webhook for max.php already registered.\n";
}

// Tail max-bot.log (last 15 lines) to diagnose recent events
$log = $baseDir . '/max-bot.log';
if (is_readable($log)) {
  $lines = @file($log, FILE_IGNORE_NEW_LINES);
  if (is_array($lines)) {
    echo "=== last 15 lines of max-bot.log ===\n";
    foreach (array_slice($lines, -15) as $ln) {
      echo $mask($ln) . "\n";
    }
  }
} else {
  echo "max-bot.log does not exist yet.\n";
}
