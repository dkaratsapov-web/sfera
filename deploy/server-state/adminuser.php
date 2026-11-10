<?php
/**
 * Пользователи кабинета: создать, сменить пароль, удалить, перечислить.
 *
 *   php adminuser.php list
 *   php adminuser.php add <логин>        пароль — со стандартного ввода
 *   php adminuser.php add <логин> --keep не требовать смены при входе
 *   php adminuser.php del <логин>
 *
 * Пароль читается со стандартного ввода, а не из аргумента: аргументы
 * видны в списке процессов любому, кто в этот момент смотрит ps.
 *
 * Файл с пользователями лежит вне корня сайта и доступен на запись php:
 * иначе смена пароля из кабинета была бы невозможна. Токены при этом
 * остаются только для чтения — у них другая цена утечки.
 */

$base  = '/var/www/sfera';
$store = $base . '/admin-users.json';
$cmd   = isset($argv[1]) ? $argv[1] : '';
$login = isset($argv[2]) ? trim($argv[2]) : '';
$keep  = in_array('--keep', $argv, true);

function load($store) {
  if (!is_readable($store)) return array();
  $j = json_decode((string)file_get_contents($store), true);
  return is_array($j) ? $j : array();
}

function save($store, $users) {
  $json = json_encode($users, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  $tmp = $store . '.tmp';
  if (file_put_contents($tmp, $json, LOCK_EX) === false) { echo "не записать: $tmp\n"; exit(1); }
  chmod($tmp, 0660);
  if (!rename($tmp, $store)) { unlink($tmp); echo "не переименовать в $store\n"; exit(1); }
  // Группа www-data, права 660: читает и пишет php, читает и пишет
  // владелец. Посторонним — ничего.
  @chgrp($store, 'www-data');
  @chmod($store, 0660);
  return true;
}

$users = load($store);

if ($cmd === 'list') {
  if (!$users) { echo "пользователей нет — кабинет закрыт\n"; exit(0); }
  foreach ($users as $l => $row) {
    printf("  %-16s создан %s%s%s\n", $l,
      !empty($row['created']) ? date('d.m.Y H:i', (int)$row['created']) : '—',
      !empty($row['changed']) ? ', пароль менялся ' . date('d.m.Y H:i', (int)$row['changed']) : '',
      !empty($row['must_change']) ? ', ТРЕБУЕТСЯ СМЕНА ПАРОЛЯ' : '');
  }
  echo "файл: $store\n";
  $st = @stat($store);
  if ($st) printf("права: %o, владелец %s:%s\n", $st['mode'] & 0777,
    (function_exists('posix_getpwuid') && posix_getpwuid($st['uid'])) ? posix_getpwuid($st['uid'])['name'] : $st['uid'],
    (function_exists('posix_getgrgid') && posix_getgrgid($st['gid'])) ? posix_getgrgid($st['gid'])['name'] : $st['gid']);
  exit(0);
}

if ($cmd === 'del') {
  if ($login === '') { echo "нужен логин\n"; exit(1); }
  if (!isset($users[$login])) { echo "нет такого: $login\n"; exit(1); }
  if (count($users) === 1) {
    echo "это последний пользователь — удалив его, кабинет запрётся для всех. Отказываюсь.\n";
    exit(1);
  }
  unset($users[$login]);
  save($store, $users);
  echo "удалён: $login\n";
  exit(0);
}

if ($cmd !== 'add') {
  echo "нужно: adminuser.php list | add <логин> [--keep] | del <логин>\n";
  exit(1);
}

if ($login === '' || !preg_match('/^[a-z0-9_.-]{3,32}$/i', $login)) {
  echo "логин: 3–32 знака, латиница, цифры, точка, дефис, подчёркивание\n";
  exit(1);
}

$pass = trim((string)stream_get_contents(STDIN));
if (mb_strlen($pass, 'UTF-8') < 10) {
  echo "пароль короче десяти знаков — не годится\n";
  exit(1);
}

$was = isset($users[$login]);
$users[$login] = array(
  'hash' => password_hash($pass, PASSWORD_DEFAULT),
  'created' => $was && !empty($users[$login]['created']) ? (int)$users[$login]['created'] : time(),
  'must_change' => !$keep,
);
save($store, $users);

// Проверяем не то, что записали, а то, что прочитается: файл мог лечь
// туда, откуда сайт его не читает, и мы бы об этом не узнали.
$check = load($store);
$ok = isset($check[$login]['hash']) && password_verify($pass, $check[$login]['hash']);

echo ($was ? "обновлён" : "создан") . ": $login\n";
echo "пароль проверен на месте: " . ($ok ? "да" : "НЕТ — что-то не так") . "\n";
echo "смена пароля при входе: " . ($keep ? "не требуется" : "требуется") . "\n";
echo "файл: $store\n";
exit($ok ? 0 : 1);
