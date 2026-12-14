<?php
/**
 * Многослойная защита форм заявок от спам-ботов нагула Метрики (BAS / Zennoposter)
 * без капчи и без потери реальных заявок.
 *
 * Хранение вне корня сайта (<домашняя папка>):
 *   - leads-db.jsonl   — журнал всех заявок (рабочие + спам-карантин)
 *   - blocked-ips.json — чёрный список IP и подсетей /24
 */

if (!function_exists('sfera_guard_home')) {

function sfera_guard_home($override = null) {
  if (is_string($override) && $override !== '') return rtrim($override, '/');
  $docRoot = isset($_SERVER['DOCUMENT_ROOT']) ? (string)$_SERVER['DOCUMENT_ROOT'] : '';
  return $docRoot !== '' ? dirname($docRoot) : sys_get_temp_dir();
}

function sfera_client_ip() {
  $ip = isset($_SERVER['REMOTE_ADDR']) ? trim((string)$_SERVER['REMOTE_ADDR']) : '';
  if ($ip === '127.0.0.1' || $ip === '::1') {
    if (!empty($_SERVER['HTTP_X_REAL_IP'])) {
      $ip = trim((string)$_SERVER['HTTP_X_REAL_IP']);
    } elseif (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
      $parts = explode(',', (string)$_SERVER['HTTP_X_FORWARDED_FOR']);
      if (!empty($parts[0])) $ip = trim($parts[0]);
    }
  }
  return $ip !== '' ? $ip : '0.0.0.0';
}

function sfera_is_private_ip($ip) {
  $ip = trim((string)$ip);
  if ($ip === '' || $ip === '0.0.0.0' || $ip === '::1') return true;
  if (strpos($ip, ':') !== false) {
    $low = strtolower($ip);
    if ($low === '::1' || strpos($low, 'fc') === 0 || strpos($low, 'fd') === 0 || strpos($low, 'fe80') === 0) {
      return true;
    }
    return false;
  }
  $long = ip2long($ip);
  if ($long === false) return true;
  $u = sprintf('%u', $long);
  $ranges = array(
    array('127.0.0.0', '127.255.255.255'),
    array('10.0.0.0', '10.255.255.255'),
    array('172.16.0.0', '172.31.255.255'),
    array('192.168.0.0', '192.168.255.255'),
    array('169.254.0.0', '169.254.255.255'),
    array('0.0.0.0', '0.255.255.255'),
  );
  foreach ($ranges as $r) {
    $a = sprintf('%u', ip2long($r[0]));
    $b = sprintf('%u', ip2long($r[1]));
    if ($u >= $a && $u <= $b) return true;
  }
  return false;
}

function sfera_ip_to_subnet24($ip) {
  $ip = trim((string)$ip);
  if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) === false) return '';
  $parts = explode('.', $ip);
  if (count($parts) !== 4) return '';
  return $parts[0] . '.' . $parts[1] . '.' . $parts[2] . '.0/24';
}

function sfera_normalize_ru_phone($raw) {
  $d = preg_replace('/\D+/', '', (string)$raw);
  if (strlen($d) === 11 && $d[0] === '8') {
    $d = '7' . substr($d, 1);
  }
  return $d;
}

/**
 * Проверка телефона РФ: 10 цифр после +7, код начинается только с [3,4,6,7,8,9],
 * запрет 7+ одинаковых цифр подряд.
 */
function sfera_validate_ru_phone($raw) {
  $d = sfera_normalize_ru_phone($raw);
  if (!preg_match('/^7[346789]\d{9}$/', $d)) return false;
  $sub = substr($d, 1);
  if (preg_match('/(\d)\1{6,}/', $sub)) return false;
  return true;
}

function sfera_blocked_ips_load($home = null) {
  $path = sfera_guard_home($home) . '/blocked-ips.json';
  $empty = array('ips' => array(), 'subnets' => array());
  if (!is_file($path)) return $empty;
  $raw = @file_get_contents($path);
  $j = is_string($raw) ? json_decode($raw, true) : null;
  if (!is_array($j)) return $empty;
  return array(
    'ips'     => isset($j['ips']) && is_array($j['ips']) ? array_values(array_unique($j['ips'])) : array(),
    'subnets' => isset($j['subnets']) && is_array($j['subnets']) ? array_values(array_unique($j['subnets'])) : array(),
  );
}

function sfera_blocked_ips_save($blocked, $home = null) {
  $path = sfera_guard_home($home) . '/blocked-ips.json';
  $out = array(
    'ips'     => isset($blocked['ips']) && is_array($blocked['ips']) ? array_values(array_unique($blocked['ips'])) : array(),
    'subnets' => isset($blocked['subnets']) && is_array($blocked['subnets']) ? array_values(array_unique($blocked['subnets'])) : array(),
  );
  return @file_put_contents($path, json_encode($out, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX) !== false;
}

function sfera_is_ip_blocked($ip, $blocked) {
  $ip = trim((string)$ip);
  if ($ip === '') return '';
  if (!empty($blocked['ips']) && in_array($ip, $blocked['ips'], true)) {
    return 'blocked_ip';
  }
  $sub24 = sfera_ip_to_subnet24($ip);
  if ($sub24 !== '' && !empty($blocked['subnets']) && in_array($sub24, $blocked['subnets'], true)) {
    return 'blocked_subnet';
  }
  return '';
}

function sfera_leads_db_load($home = null, $limit = 1000) {
  $path = sfera_guard_home($home) . '/leads-db.jsonl';
  if (!is_file($path)) return array();
  $lines = @file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
  if (!is_array($lines)) return array();
  if ($limit > 0 && count($lines) > $limit) {
    $lines = array_slice($lines, -$limit);
  }
  $rows = array();
  foreach ($lines as $ln) {
    $j = json_decode($ln, true);
    if (is_array($j)) $rows[] = $j;
  }
  return $rows;
}

function sfera_leads_db_append($rec, $home = null) {
  $path = sfera_guard_home($home) . '/leads-db.jsonl';
  $line = json_encode($rec, JSON_UNESCAPED_UNICODE) . "\n";
  return @file_put_contents($path, $line, FILE_APPEND | LOCK_EX) !== false;
}

function sfera_leads_db_save_all($rows, $home = null) {
  $path = sfera_guard_home($home) . '/leads-db.jsonl';
  $buf = '';
  foreach ($rows as $r) {
    $buf .= json_encode($r, JSON_UNESCAPED_UNICODE) . "\n";
  }
  return @file_put_contents($path, $buf, LOCK_EX) !== false;
}

/**
 * Извлекает Unix-timestamp создания куки _ym_uid (первые 10 цифр).
 */
function sfera_ym_uid_ts($ymClientId) {
  $s = preg_replace('/\D+/', '', (string)$ymClientId);
  if (strlen($s) < 10) return 0;
  $ts = (int)substr($s, 0, 10);
  if ($ts < 1577836800) return 0; // < 2020-01-01
  return $ts;
}

/**
 * Скоринг спама заявки. Карантин при score >= 70.
 *
 * @param array $data Входящий JSON-запрос формы
 * @param array $ctx  Контекст: ip, ua, now, home, blocked, history
 * @return array      ['score' => int, 'is_spam' => bool, 'reasons' => string[]]
 */
function sfera_score_lead($data, $ctx = array()) {
  $score = 0;
  $reasons = array();

  $ip      = isset($ctx['ip']) ? (string)$ctx['ip'] : sfera_client_ip();
  $ua      = isset($ctx['ua']) ? (string)$ctx['ua'] : (isset($_SERVER['HTTP_USER_AGENT']) ? (string)$_SERVER['HTTP_USER_AGENT'] : '');
  $now     = isset($ctx['now']) ? (int)$ctx['now'] : time();
  $home    = isset($ctx['home']) ? $ctx['home'] : null;
  $blocked = isset($ctx['blocked']) && is_array($ctx['blocked']) ? $ctx['blocked'] : sfera_blocked_ips_load($home);
  $history = isset($ctx['history']) && is_array($ctx['history']) ? $ctx['history'] : sfera_leads_db_load($home, 2000);

  $signals = isset($data['signals']) && is_array($data['signals']) ? $data['signals'] : array();
  $phoneRaw  = isset($data['phone']) ? (string)$data['phone'] : '';
  $phoneNorm = sfera_normalize_ru_phone($phoneRaw);
  $screen    = isset($data['screen']) ? (string)$data['screen'] : (isset($signals['screen']) ? (string)$signals['screen'] : '');
  $ymCid     = isset($data['ym_client_id']) ? (string)$data['ym_client_id'] : '';
  $utmSource = isset($data['utm_source']) ? trim((string)$data['utm_source']) : '';
  $yclid     = isset($data['yclid']) ? trim((string)$data['yclid']) : '';
  $gclid     = isset($data['gclid']) ? trim((string)$data['gclid']) : '';
  $referrer  = isset($data['referrer']) ? trim((string)$data['referrer']) : '';
  $formKey   = isset($data['form']) ? (string)$data['form'] : '';

  $hasAdTags = ($yclid !== '' || $gclid !== '' || $utmSource !== '');
  $isDirect  = (!$hasAdTags && $referrer === '');

  // 1. Honeypot
  if (!empty($data['website'])) {
    $score += 100;
    $reasons[] = 'honeypot (+100)';
  }

  // 2. IP или подсеть /24 в чёрном списке blocked_ips
  $blk = sfera_is_ip_blocked($ip, $blocked);
  if ($blk !== '') {
    $score += 100;
    $reasons[] = $blk . ' (+100)';
  }

  // 3. webdriver === true или HeadlessChrome/Puppeteer/Playwright в User-Agent
  $isWebdriver = !empty($signals['webdriver']);
  $isHeadlessUa = ($ua !== '' && preg_match('/HeadlessChrome|Puppeteer|Playwright/i', $ua));
  if ($isWebdriver || $isHeadlessUa) {
    $score += 85;
    $reasons[] = 'webdriver_or_headless (+85)';
  }

  // 4. История публичного IP за последние 30 дней
  if (!sfera_is_private_ip($ip)) {
    $cutoff = $now - (30 * 86400);
    $prevSpam = false;
    $prevPhones = array();
    $prevScreens = array();
    $prevYmCids = array();

    foreach ($history as $row) {
      if (!isset($row['ip']) || (string)$row['ip'] !== $ip) continue;
      $rts = isset($row['ts']) ? (int)$row['ts'] : 0;
      if ($rts > 0 && $rts < $cutoff) continue;
      if (isset($row['status']) && $row['status'] === 'spam') {
        $prevSpam = true;
      }
      if (!empty($row['phone_norm'])) {
        $prevPhones[(string)$row['phone_norm']] = true;
      }
      if (!empty($row['screen'])) {
        $prevScreens[(string)$row['screen']] = true;
      }
      if (!empty($row['ym_client_id'])) {
        $prevYmCids[(string)$row['ym_client_id']] = true;
      }
    }

    if ($prevSpam) {
      $score += 80;
      $reasons[] = 'ip_prev_spam (+80)';
    }

    $allPhones = $prevPhones;
    $isNewPhoneForIp = ($phoneNorm !== '' && !isset($prevPhones[$phoneNorm]));
    if ($phoneNorm !== '') {
      $allPhones[$phoneNorm] = true;
    }
    $distinctPhones = count($allPhones);

    if ($distinctPhones >= 3) {
      $score += 85;
      $reasons[] = 'ip_3plus_phones_30d (+85)';
    } elseif ($distinctPhones === 2 && $isNewPhoneForIp) {
      if ($hasAdTags) {
        $score += 25;
        $reasons[] = 'ip_2nd_phone_with_ads (+25)';
      } else {
        $screenChanged = ($screen !== '' && count($prevScreens) > 0 && !isset($prevScreens[$screen]));
        $ymChanged     = ($ymCid !== '' && count($prevYmCids) > 0 && !isset($prevYmCids[$ymCid]));
        if ($screenChanged || $ymChanged) {
          $score += 85;
          $reasons[] = 'ip_2nd_phone_no_ads_fp_shift (+85)';
        } else {
          $score += 75;
          $reasons[] = 'ip_2nd_phone_no_ads (+75)';
        }
      }
    }
  }

  // 5. Поведенческие сигналы
  $hasSignals = count($signals) > 0;
  $dwellMs       = isset($signals['dwellMs']) ? (int)$signals['dwellMs'] : 0;
  $keys          = isset($signals['keys']) ? (int)$signals['keys'] : 0;
  $pastes        = isset($signals['pastes']) ? (int)$signals['pastes'] : 0;
  $inputs        = isset($signals['inputs']) ? (int)$signals['inputs'] : 0;
  $pointer       = !empty($signals['pointer']);
  $trustedScroll = !empty($signals['trustedScroll']);
  $maxScrollY    = isset($signals['maxScrollY']) ? (int)$signals['maxScrollY'] : 0;
  $hasHash       = !empty($signals['hasHash']);

  // Определяем, находится ли форма ниже первого экрана
  if (array_key_exists('belowFold', $signals)) {
    $belowFold = !empty($signals['belowFold']);
  } else {
    $topForms = array('hero', 'klin-hero', 'lead', 'chat', 'lead-catcher', 'uslugi-head');
    $belowFold = ($formKey !== '' && !in_array($formKey, $topForms, true));
  }

  if ($hasSignals) {
    if ($dwellMs < 2800) {
      $score += 75;
      $reasons[] = 'fast_dwell_' . $dwellMs . 'ms (+75)';
    }
    if (!$pointer && $keys === 0 && $pastes === 0) {
      $score += 75;
      $reasons[] = 'no_pointer_keys_pastes (+75)';
    }
    if ($inputs === 0 && $keys === 0 && $pastes === 0) {
      $score += 65;
      $reasons[] = 'no_inputs_keys_pastes (+65)';
    }
    if ($belowFold && !$hasHash && $maxScrollY < 300 && !$trustedScroll) {
      $score += 75;
      $reasons[] = 'below_fold_no_scroll (+75)';
    }
  }

  // 6. Свежий _ym_uid (возраст куки <= 25 сек) при прямом заходе без UTM/реферера
  $ymTs = sfera_ym_uid_ts($ymCid);
  if ($ymTs > 0 && $isDirect) {
    $ymAge = $now - $ymTs;
    if ($ymAge >= -60 && $ymAge <= 25) {
      $score += 35;
      $reasons[] = 'fresh_ym_uid_direct_' . max(0, $ymAge) . 's (+35)';
      if ($belowFold && ($dwellMs < 12000 || !$trustedScroll)) {
        $score += 40;
        $reasons[] = 'fresh_ym_uid_below_fold_fast (+40)';
      }
    }
  }

  return array(
    'score'   => $score,
    'is_spam' => ($score >= 70),
    'reasons' => $reasons,
  );
}

/**
 * Формирует запись для leads-db.jsonl и сохраняет её.
 */
function sfera_record_lead($data, $eval, $ctx = array()) {
  date_default_timezone_set('Europe/Moscow');
  $ip   = isset($ctx['ip']) ? (string)$ctx['ip'] : sfera_client_ip();
  $ua   = isset($ctx['ua']) ? (string)$ctx['ua'] : (isset($_SERVER['HTTP_USER_AGENT']) ? (string)$_SERVER['HTTP_USER_AGENT'] : '');
  $now  = isset($ctx['now']) ? (int)$ctx['now'] : time();
  $home = isset($ctx['home']) ? $ctx['home'] : null;

  $signals = isset($data['signals']) && is_array($data['signals']) ? $data['signals'] : array();
  $phoneRaw = isset($data['phone']) ? (string)$data['phone'] : '';

  $rec = array(
    'id'           => date('YmdHis', $now) . '_' . substr(md5(uniqid('', true)), 0, 8),
    'at'           => date('Y-m-d H:i:s', $now),
    'ts'           => $now,
    'status'       => !empty($eval['is_spam']) ? 'spam' : 'ok',
    'score'        => isset($eval['score']) ? (int)$eval['score'] : 0,
    'reasons'      => isset($eval['reasons']) ? $eval['reasons'] : array(),
    'delivered'    => empty($eval['is_spam']),
    'ip'           => $ip,
    'subnet24'     => sfera_ip_to_subnet24($ip),
    'phone'        => $phoneRaw,
    'phone_norm'   => sfera_normalize_ru_phone($phoneRaw),
    'name'         => isset($data['name']) ? mb_substr(trim((string)$data['name']), 0, 120, 'UTF-8') : '',
    'form'         => isset($data['form']) ? (string)$data['form'] : '',
    'page'         => isset($data['page']) ? (string)$data['page'] : '/',
    'entry_page'   => isset($data['entry_page']) ? (string)$data['entry_page'] : '',
    'screen'       => isset($data['screen']) ? (string)$data['screen'] : (isset($signals['screen']) ? (string)$signals['screen'] : ''),
    'ym_client_id' => isset($data['ym_client_id']) ? (string)$data['ym_client_id'] : '',
    'utm_source'   => isset($data['utm_source']) ? (string)$data['utm_source'] : '',
    'yclid'        => isset($data['yclid']) ? (string)$data['yclid'] : '',
    'gclid'        => isset($data['gclid']) ? (string)$data['gclid'] : '',
    'referrer'     => isset($data['referrer']) ? (string)$data['referrer'] : '',
    'ua'           => mb_substr($ua, 0, 240, 'UTF-8'),
    'signals'      => $signals,
    'data'         => $data,
  );
  sfera_leads_db_append($rec, $home);
  return $rec;
}

}
