<?php
// Вписать значение в конфиг, не открывая редактор.
//
//   php /root/setcfg.php <файл> <ключ> <значение>
//   php /root/setcfg.php lead tg_chat_id -5596867756
//   php /root/setcfg.php bot  max2_token 12345:abc
//
// Короткие имена: lead → lead.config.php, bot → bot.config.php.
// Значение пишется как строка. Перед записью делается копия.

$map = array('lead' => '/var/www/sfera/lead.config.php',
             'bot'  => '/var/www/sfera/bot.config.php');
if ($argc < 4) { echo "нужно: setcfg.php <lead|bot> <ключ> <значение>\n"; exit(1); }
$f = isset($map[$argv[1]]) ? $map[$argv[1]] : $argv[1];
$k = $argv[2];
$v = $argv[3];
if (!is_writable($f) && !is_writable(dirname($f))) { echo "нет доступа: $f\n"; exit(1); }

$cfg = require $f;
if (!is_array($cfg)) { echo "не массив: $f\n"; exit(1); }

copy($f, $f . '.bak');
$cfg[$k] = $v;

$s = "<?php\n// Правлен " . date('d.m.Y H:i') . ". Лежит ВЫШЕ корня сайта.\n\nreturn array(\n";
foreach ($cfg as $key => $val) {
  if (is_array($val))      $s .= sprintf("  %-24s => array(%s),\n", "'$key'", $val ? "'" . implode("', '", $val) . "'" : '');
  elseif (is_bool($val))   $s .= sprintf("  %-24s => %s,\n", "'$key'", $val ? 'true' : 'false');
  elseif (is_int($val))    $s .= sprintf("  %-24s => %d,\n", "'$key'", $val);
  else                     $s .= sprintf("  %-24s => '%s',\n", "'$key'", str_replace("'", "\\'", $val));
}
$s .= ");\n";
file_put_contents($f, $s);

$len = strlen($v);
echo "записано: $k = " . ($len > 12 ? substr($v, 0, 4) . '…' . substr($v, -3) . " ($len знаков)" : $v) . "\n";
echo "копия: $f.bak\n";
