<?php
// Показывает, какие ключи конфига заполнены, не раскрывая значений.
$f = $argv[1];
if (!is_readable($f)) { echo "нет файла: $f\n"; exit(1); }
$c = require $f;
if (!is_array($c)) { echo "не массив\n"; exit(1); }
$есть = $пусто = array();
foreach ($c as $k => $v) {
  if (is_array($v))      $s = $v ? 'список из ' . count($v) : 'пусто';
  elseif (is_bool($v))   $s = $v ? 'true' : 'false';
  elseif ($v === '' )    $s = 'пусто';
  else                   $s = 'ЕСТЬ, ' . strlen((string)$v) . ' знаков';
  if (strpos($s, 'ЕСТЬ') === 0 || strpos($s, 'список') === 0) $есть[] = $k;
  else $пусто[] = $k;
  printf("  %-24s %s\n", $k, $s);
}
echo "\nзаполнено: " . count($есть) . ", пусто: " . count($пусто) . "\n";
