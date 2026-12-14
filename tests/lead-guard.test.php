<?php
/**
 * Автотесты движка антиспам-защиты public/lead-guard.php.
 * Запуск на сервере с PHP: php tests/lead-guard.test.php
 */

require_once __DIR__ . '/../public/lead-guard.php';

$passed = 0;
$failed = 0;

function assert_true($cond, $label) {
  global $passed, $failed;
  if ($cond) {
    $passed++;
    echo "PASS: {$label}\n";
  } else {
    $failed++;
    echo "FAIL: {$label}\n";
  }
}

$now = 1797250000;
$tmpHome = sys_get_temp_dir() . '/sfera_guard_test_' . uniqid();
@mkdir($tmpHome, 0775, true);

$humanSignals = array(
  'dwellMs' => 14500,
  'fillMs' => 4200,
  'keys' => 12,
  'pastes' => 0,
  'inputs' => 12,
  'pointer' => true,
  'trustedScroll' => true,
  'maxScrollY' => 900,
  'webdriver' => false,
  'belowFold' => true,
  'hasHash' => false,
  'screen' => '1920x1080',
);

// 1. Отсев мусорных номеров РФ
assert_true(!sfera_validate_ru_phone('+7 (999) 999-99-99'), 'Отсев +7 (999) 999-99-99 (7+ одинаковых цифр)');
assert_true(!sfera_validate_ru_phone('+7 (910) 777-77-77'), 'Отсев 7 семёрок подряд');
assert_true(!sfera_validate_ru_phone('+7 (123) 456-78-90'), 'Отсев кода, начинающегося с 1');
assert_true(!sfera_validate_ru_phone('+7 (500) 123-45-67'), 'Отсев кода, начинающегося с 5');
assert_true(sfera_validate_ru_phone('+7 (910) 531-95-08'), 'Пропуск реального мобильного +7 (910)');
assert_true(sfera_validate_ru_phone('8 (495) 123-45-67'), 'Пропуск городского 8 (495)');

// 2. Блок-лист IP и подсети /24
sfera_blocked_ips_save(array('ips' => array('185.10.20.30'), 'subnets' => array('91.200.12.0/24')), $tmpHome);
$rIp = sfera_score_lead(array('phone' => '+7 (910) 111-22-33', 'signals' => $humanSignals), array('ip' => '185.10.20.30', 'now' => $now, 'home' => $tmpHome));
assert_true($rIp['is_spam'] && $rIp['score'] >= 100, 'Блок-лист точного IP -> score >= 100');
$rSub = sfera_score_lead(array('phone' => '+7 (910) 111-22-33', 'signals' => $humanSignals), array('ip' => '91.200.12.99', 'now' => $now, 'home' => $tmpHome));
assert_true($rSub['is_spam'] && $rSub['score'] >= 100, 'Блок-лист подсети /24 -> score >= 100');

// 3. Первый заход BAS-бота со свежим _ym_uid без скролла на нижней форме
$freshYm = ($now - 8) . '123456789';
$basLead = array(
  'form' => 'final',
  'phone' => '+7 (926) 451-22-19',
  'ym_client_id' => $freshYm,
  'signals' => array(
    'dwellMs' => 6500,
    'fillMs' => 900,
    'keys' => 11,
    'pastes' => 0,
    'inputs' => 11,
    'pointer' => true,
    'trustedScroll' => false,
    'maxScrollY' => 0,
    'webdriver' => false,
    'belowFold' => true,
    'hasHash' => false,
    'screen' => '1366x768',
  ),
);
$rBas = sfera_score_lead($basLead, array('ip' => '45.88.11.22', 'now' => $now, 'home' => $tmpHome));
assert_true($rBas['is_spam'] && $rBas['score'] >= 70, 'BAS-бот: свежий _ym_uid + нижняя форма без скролла -> карантин');

// 4. Ротация телефонов и экранов с одного прокси (без рекламных меток)
$proxyIp = '77.88.55.44';
$firstProxy = array(
  'form' => 'hero',
  'phone' => '+7 (916) 200-11-22',
  'screen' => '1920x1080',
  'ym_client_id' => ($now - 3600) . '111111111',
  'signals' => array_merge($humanSignals, array('belowFold' => false)),
);
$rP1 = sfera_score_lead($firstProxy, array('ip' => $proxyIp, 'now' => $now - 600, 'home' => $tmpHome));
assert_true(!$rP1['is_spam'], 'Первый лид с прокси без аномалий проходит');
sfera_record_lead($firstProxy, $rP1, array('ip' => $proxyIp, 'now' => $now - 600, 'home' => $tmpHome));

$secondProxy = array(
  'form' => 'hero',
  'phone' => '+7 (916) 200-33-44',
  'screen' => '1440x900',
  'ym_client_id' => ($now - 300) . '222222222',
  'signals' => array_merge($humanSignals, array('belowFold' => false)),
);
$rP2 = sfera_score_lead($secondProxy, array('ip' => $proxyIp, 'now' => $now, 'home' => $tmpHome));
assert_true($rP2['is_spam'] && $rP2['score'] >= 85, 'Ротация телефона + смена экрана/ym_uid без меток -> +85 (карантин)');

// 5. Два реальных лида из одного офиса с yclid -> оба проходят
$officeIp = '195.208.131.10';
$off1 = array(
  'form' => 'final',
  'phone' => '+7 (903) 555-12-34',
  'yclid' => '12739210261925199871',
  'utm_source' => 'yandex',
  'screen' => '1920x1080',
  'ym_client_id' => ($now - 120) . '333333333',
  'signals' => $humanSignals,
);
$rO1 = sfera_score_lead($off1, array('ip' => $officeIp, 'now' => $now - 300, 'home' => $tmpHome));
assert_true(!$rO1['is_spam'] && $rO1['score'] === 0, 'Офисный лид №1 с yclid -> проходит (score 0)');
sfera_record_lead($off1, $rO1, array('ip' => $officeIp, 'now' => $now - 300, 'home' => $tmpHome));

$off2 = array(
  'form' => 'final',
  'phone' => '+7 (903) 555-56-78',
  'yclid' => '12739210261925199999',
  'utm_source' => 'yandex',
  'screen' => '2560x1440',
  'ym_client_id' => ($now - 90) . '444444444',
  'signals' => $humanSignals,
);
$rO2 = sfera_score_lead($off2, array('ip' => $officeIp, 'now' => $now, 'home' => $tmpHome));
assert_true(!$rO2['is_spam'] && $rO2['score'] === 25, 'Офисный лид №2 с того же IP и yclid -> проходит (score +25)');

// Очистка
@unlink($tmpHome . '/leads-db.jsonl');
@unlink($tmpHome . '/blocked-ips.json');
@rmdir($tmpHome);

echo "\nИтого: {$passed} passed, {$failed} failed\n";
exit($failed > 0 ? 1 : 0);
