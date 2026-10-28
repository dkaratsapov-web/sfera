<?php
// Предельно простой файл: ни одной конструкции новее PHP 5.2.
// Нужен, чтобы ответить даже там, где остальные файлы не разбираются
// из-за слишком нового синтаксиса. Секретов не показывает.
header('Content-Type: text/plain; charset=utf-8');
header('X-Robots-Tag: noindex');

/* Файл диагностический, но до сих пор отдавался кому угодно: версия PHP,
   настройки и список файлов хранилища аналитики — это разведданные для
   того, кто ищет, за что зацепиться. Закрываем тем же ключом, что и
   остальная диагностика; нет ключа в конфиге — файл молчит. */
$cfgPath = dirname($_SERVER['DOCUMENT_ROOT']) . '/lead.config.php';
$cfg = is_readable($cfgPath) ? include $cfgPath : array();
$key = isset($cfg['analytics_key']) ? (string)$cfg['analytics_key'] : '';
if ($key === '' || !isset($_GET['key']) || !hash_equals($key, (string)$_GET['key'])) {
  http_response_code(403);
  echo "Диагностика закрыта. Откройте /php-check.php?key=<analytics_key>\n";
  exit;
}
echo "PHP: " . phpversion() . "\n";
echo "memory_limit: " . ini_get('memory_limit') . "\n";
echo "max_execution_time: " . ini_get('max_execution_time') . "\n";
echo "ini_set доступен: " . (function_exists('ini_set') ? 'да' : 'нет') . "\n";
echo "curl: " . (function_exists('curl_init') ? 'есть' : 'нет') . "\n";
echo "\n--- файлы аналитики ---\n";
$dir = dirname($_SERVER['DOCUMENT_ROOT']) . '/analytics';
if (is_dir($dir)) {
  $h = opendir($dir);
  while (($f = readdir($h)) !== false) {
    if (substr($f, -5) !== '.json') continue;
    $size = filesize($dir . '/' . $f);
    echo str_pad($f, 24) . round($size / 1048576, 1) . " МБ\n";
  }
  closedir($h);
} else {
  echo "папки analytics нет\n";
}
