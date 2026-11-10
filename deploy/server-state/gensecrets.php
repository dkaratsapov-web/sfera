<?php
/**
 * Досыпать в конфиги те секреты, которые придумываем мы сами.
 *
 * Часть ключей приходит извне — токены Телеграма, Директа, Метрики,
 * YandexGPT: их нельзя сгенерировать, только взять у владельца. Но
 * часть мы придумываем сами: это пароли к своим же диагностическим
 * страницам и секреты вебхуков. Их незачем носить руками, и тем более
 * незачем держать одинаковыми годами.
 *
 * Пустой секрет вебхука раньше означал «не проверять» — то есть события
 * принимались от кого угодно. Поэтому здесь они и заполняются: лучше
 * случайная строка, которую никто не знает, чем пустое поле.
 *
 * Заполненные значения не трогаем: смена секрета вебхука требует его
 * переустановки у площадки, и делать это молча нельзя.
 */

$files = array(
  'lead' => '/var/www/sfera/lead.config.php',
  'bot'  => '/var/www/sfera/bot.config.php',
);

// Что генерируем и зачем — в подписях, они же идут в вывод.
$need = array(
  'lead' => array(
    'analytics_key'   => 'ключ к диагностике аналитики и сбору по расписанию',
    'max_diag_key'    => 'ключ к диагностике ботов MAX',
    'tg_hook_secret'  => 'секрет вебхука Telegram — ответ менеджера в чат',
    'ya_cookie_secret'=> 'подпись пропуска в кабинет',
  ),
  'bot' => array(
    'max_collect_secret'  => 'секрет сборщика номеров каналов MAX',
    'max_webhook_secret'  => 'секрет вебхука первого бота MAX',
    'max2_webhook_secret' => 'секрет вебхука бота-консультанта MAX',
    'tg_webhook_secret'   => 'секрет вебхука публикующего бота Telegram',
    'max_publish_key'     => 'ключ запуска публикации по расписанию',
  ),
);

function gen() { return bin2hex(random_bytes(24)); }

function cfg_write($path, $cfg) {
  $s = "<?php\n// Правлен " . date('d.m.Y H:i') . ". Лежит ВЫШЕ корня сайта.\n\nreturn array(\n";
  foreach ($cfg as $k => $v) {
    if (is_array($v))      $s .= sprintf("  %-24s => array(%s),\n", "'$k'", $v ? "'" . implode("', '", $v) . "'" : '');
    elseif (is_bool($v))   $s .= sprintf("  %-24s => %s,\n", "'$k'", $v ? 'true' : 'false');
    elseif (is_int($v))    $s .= sprintf("  %-24s => %d,\n", "'$k'", $v);
    else                   $s .= sprintf("  %-24s => '%s',\n", "'$k'", str_replace("'", "\\'", $v));
  }
  $s .= ");\n";
  $tmp = $path . '.tmp';
  if (file_put_contents($tmp, $s) === false) return false;
  // Права как у исходного файла: иначе php потеряет доступ к своему же
  // конфигу и кабинет перестанет его править.
  $st = @stat($path);
  if ($st) { @chmod($tmp, $st['mode'] & 0777); @chgrp($tmp, $st['gid']); }
  return rename($tmp, $path);
}

$addedTotal = 0;
foreach ($files as $short => $path) {
  if (!is_file($path)) { echo "$short: файла нет, пропускаю\n"; continue; }
  $cfg = require $path;
  if (!is_array($cfg)) { echo "$short: не массив, не трогаю\n"; continue; }

  $added = array();
  foreach ($need[$short] as $key => $why) {
    if (!empty($cfg[$key])) { printf("  %-20s уже есть\n", $key); continue; }
    $cfg[$key] = gen();
    $added[$key] = $why;
  }

  if (!$added) { echo "$short: добавлять нечего\n"; continue; }

  copy($path, $path . '.bak');
  if (!cfg_write($path, $cfg)) { echo "$short: НЕ ЗАПИСАЛСЯ\n"; continue; }

  // Проверяем прочитанное, а не записанное: файл мог лечь битым.
  $back = require $path;
  foreach ($added as $key => $why) {
    $ok = is_array($back) && !empty($back[$key]) && $back[$key] === $cfg[$key];
    printf("  %-20s СОЗДАН (%s)%s\n", $key, $why, $ok ? '' : ' — но не перечитался!');
    if ($ok) $addedTotal++;
  }
}

echo "\nсоздано новых секретов: $addedTotal\n";
echo "значения наружу не выводятся: они нужны только самому сайту\n";
