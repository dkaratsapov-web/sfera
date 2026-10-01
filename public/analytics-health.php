<?php
/**
 * Состояние аналитики. Отдельный файл, ничего не подключающий, — чтобы
 * ответить даже тогда, когда analytics.php падает до первой строки
 * и браузер видит пустой пятисотый ответ.
 *
 * Открывается в браузере:
 *   /analytics-health.php?key=<analytics_key>
 *   /analytics-health.php?key=<...>&compact=1   — сжать хранилище
 *
 * Показывает версию PHP и лимиты, размеры файлов хранилища, разбирает
 * analytics.php на текущей версии PHP (чтобы поймать несовместимый
 * синтаксис) и печатает последние ошибки из журнала.
 */

// Сжатие читает многомегабайтные файлы — просим памяти заранее.
if (function_exists('ini_set')) { @ini_set('memory_limit', '1024M'); @ini_set('max_execution_time', '120'); }

header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex');

$HOME = dirname($_SERVER['DOCUMENT_ROOT']);
$DIR  = $HOME . '/analytics';

$cfgPath = $HOME . '/lead.config.php';
$cfg = file_exists($cfgPath) ? (include $cfgPath) : array();
$key = isset($cfg['analytics_key']) ? (string)$cfg['analytics_key'] : '';

if ($key === '' || !isset($_GET['key']) || !hash_equals($key, (string)$_GET['key'])) {
  http_response_code(403);
  echo 'Нужен ключ: /analytics-health.php?key=&lt;analytics_key из lead.config.php&gt;';
  exit;
}

function h_esc($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function h_mb($bytes) { return $bytes >= 1048576 ? round($bytes / 1048576, 1) . ' МБ' : round($bytes / 1024) . ' КБ'; }

/** Во что превращается файл при разборе: JSON в памяти занимает кратно больше. */
function h_weight($bytes) { return round($bytes * 3.8 / 1048576); }

function h_limit_mb() {
  $v = trim((string)ini_get('memory_limit'));
  if ($v === '-1') return 0;
  $n = (float)$v;
  $u = strtolower(substr($v, -1));
  if ($u === 'g') $n *= 1024; elseif ($u === 'k') $n /= 1024;
  elseif ($u !== 'm') $n = $n / 1048576;
  return (int)$n;
}

$files = array();
if (is_dir($DIR)) {
  foreach (glob($DIR . '/*.json') as $f) $files[basename($f)] = filesize($f);
  arsort($files);
}
$limit = h_limit_mb();
$heavy = array();
foreach ($files as $n => $b) if (h_weight($b) > max(1, $limit * 0.6)) $heavy[] = $n;

/* ── сжатие хранилища ──────────────────────────────────────────────────── */
$compacted = null;
if (isset($_GET['compact'])) {
  $compacted = array();
  $cut = function (&$bucket, $by, $keep) {
    if (!is_array($bucket) || count($bucket) <= $keep) return;
    uasort($bucket, function ($a, $b) use ($by) {
      $x = isset($a[$by]) ? $a[$by] : 0; $y = isset($b[$by]) ? $b[$by] : 0;
      $x = $y; $y = $x; return $x == $y ? 0 : ($x > $y ? 1 : -1);
    });
    $bucket = array_slice($bucket, 0, $keep, true);
  };

  $f = $DIR . '/daily.json';
  if (file_exists($f)) {
    $was = filesize($f);
    $daily = json_decode(file_get_contents($f), true);
    if (is_array($daily)) {
      ksort($daily);
      if (count($daily) > 400) $daily = array_slice($daily, -400, null, true);
      foreach ($daily as $date => &$day) {
        if (isset($day['direct']['phrases'])) $cut($day['direct']['phrases'], 'cost', 120);
        if (isset($day['direct']['groups']))  $cut($day['direct']['groups'], 'cost', 60);
        if (isset($day['metrika']['pages']))  $cut($day['metrika']['pages'], 'views', 60);
      }
      unset($day);
      file_put_contents($f, json_encode($daily, JSON_UNESCAPED_UNICODE), LOCK_EX);
      $compacted['daily.json'] = array($was, filesize($f), count($daily));
      unset($daily);
    }
  }

  $f = $DIR . '/history.json';
  if (file_exists($f)) {
    $was = filesize($f);
    $hist = json_decode(file_get_contents($f), true);
    if (is_array($hist)) {
      $hist = array_slice($hist, -30);
      foreach ($hist as &$snap) {
        unset($snap['placements'], $snap['match'], $snap['audience'], $snap['metrika_direct']);
        if (isset($snap['direct']['phrases'])) unset($snap['direct']['phrases']);
        if (isset($snap['metrika']['pages'])) unset($snap['metrika']['pages']);
      }
      unset($snap);
      file_put_contents($f, json_encode($hist, JSON_UNESCAPED_UNICODE), LOCK_EX);
      $compacted['history.json'] = array($was, filesize($f), count($hist));
    }
  }
  // счётчики пересобираем, чтобы страница настроек не лезла в сами файлы
  $counts = array();
  foreach (array('history', 'daily', 'wordstat') as $n) {
    $p = $DIR . '/' . $n . '.json';
    if (!file_exists($p)) continue;
    $d = json_decode(file_get_contents($p), true);
    if (is_array($d)) $counts[$n] = count($d);
  }
  if ($counts) file_put_contents($DIR . '/counts.json', json_encode($counts), LOCK_EX);

  // размеры перечитываем после сжатия
  $files = array();
  foreach (glob($DIR . '/*.json') as $f) $files[basename($f)] = filesize($f);
  arsort($files);
}

/* ── подходит ли код этой версии PHP ───────────────────────────────────── */
// Файл с конструкцией новее, чем умеет сервер, не разбирается целиком —
// и ответ приходит пустым, без единой строки объяснения. Поэтому ищем
// такие конструкции прямо в тексте: это работает на любой версии.
$modern = array(
  '<' . '=>'            => array(70000, 'оператор <=>'),
  '??'                  => array(70000, 'оператор ??'),
  'Throwable'           => array(70000, 'Throwable'),
  'str_contains('       => array(80000, 'str_contains'),
  'str_starts_with('    => array(80000, 'str_starts_with'),
  '?->'                 => array(80000, 'nullsafe ->'),
);
$syntax = array();
foreach (array('analytics.php', 'lead-send.php') as $name) {
  $f = __DIR__ . '/' . $name;
  if (!file_exists($f)) continue;
  $code = file_get_contents($f);
  foreach ($modern as $needle => $info) {
    if (strpos($code, $needle) !== false && PHP_VERSION_ID < $info[0]) {
      $syntax[] = $name . ': ' . $info[1] . ' — нужен PHP '
                . ($info[0] >= 80000 ? '8.0' : '7.0') . ' и новее';
    }
  }
}

$log = $HOME . '/analytics-errors.log';
$tail = file_exists($log)
  ? implode("\n", array_slice(explode("\n", trim((string)file_get_contents($log))), -25))
  : '(журнал пуст)';
?><!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Состояние аналитики</title>
<style>
  body{margin:0;padding:24px;font:15px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;color:#15171f;background:#f4f5f9}
  .wrap{max-width:880px;margin:0 auto}
  h1{font-size:22px;margin:0 0 18px}
  section{background:#fff;border:1px solid #e3e6ef;border-left:4px solid #0f9d58;border-radius:12px;
    padding:14px 16px;margin-bottom:12px}
  section.bad{border-left-color:#e8480f}
  h2{font-size:15px;margin:0 0 9px}
  table{border-collapse:collapse;width:100%;font-size:13.5px}
  td,th{text-align:left;padding:6px 8px;border-bottom:1px solid #eceef5}
  th{color:#8a93ab;font-size:12px;text-transform:uppercase;letter-spacing:.05em}
  td.num{text-align:right;font-variant-numeric:tabular-nums}
  pre{margin:0;padding:10px 12px;background:#fafbfd;border-radius:8px;font:12px/1.5 monospace;
    white-space:pre-wrap;word-break:break-word;max-height:300px;overflow:auto}
  .btn{display:inline-block;padding:10px 18px;border-radius:999px;background:#ff5a1f;color:#fff;
    text-decoration:none;font-weight:700;font-size:14px}
  .btn--ghost{background:#fff;color:#15171f;border:1px solid #e3e6ef}
  code{background:#f4f5f9;padding:1px 5px;border-radius:4px}
  p{margin:0 0 9px}
</style></head><body><div class="wrap">
<h1>Состояние аналитики</h1>

<?php if ($compacted !== null): ?>
<section><h2>Хранилище сжато</h2><table><tr><th>Файл</th><th>Было</th><th>Стало</th><th>Записей</th></tr>
<?php foreach ($compacted as $n => $c): ?>
  <tr><td><?= h_esc($n) ?></td><td class="num"><?= h_mb($c[0]) ?></td>
      <td class="num"><?= h_mb($c[1]) ?></td><td class="num"><?= $c[2] ?></td></tr>
<?php endforeach; ?>
</table><p style="margin-top:10px">Откройте админку — она должна открыться.</p></section>
<?php endif; ?>

<section class="<?= $limit && $limit < 256 ? 'bad' : '' ?>">
  <h2>Окружение</h2>
  <table>
    <tr><td>PHP</td><td class="num"><?= h_esc(PHP_VERSION) ?></td></tr>
    <tr><td>Предел памяти</td><td class="num"><?= $limit ? $limit . ' МБ' : 'без предела' ?></td></tr>
    <tr><td>Можно ли поднять предел</td><td class="num"><?= function_exists('ini_set') ? 'да' : 'НЕТ' ?></td></tr>
    <tr><td>Предел времени, с</td><td class="num"><?= h_esc(ini_get('max_execution_time')) ?></td></tr>
    <tr><td>Папка хранилища</td><td class="num"><?= is_dir($DIR) ? 'на месте' : 'НЕТ' ?></td></tr>
  </table>
</section>

<section class="<?= $heavy ? 'bad' : '' ?>">
  <h2>Хранилище</h2>
  <?php if (!$files): ?><p>Файлов нет — сбор ещё не делался.</p><?php else: ?>
  <table><tr><th>Файл</th><th>Размер</th><th>В памяти, ~МБ</th></tr>
  <?php foreach ($files as $n => $b): ?>
    <tr><td><?= h_esc($n) ?></td><td class="num"><?= h_mb($b) ?></td>
        <td class="num"><?= h_weight($b) ?></td></tr>
  <?php endforeach; ?>
  </table>
  <?php endif; ?>
  <?php if ($heavy): ?>
    <p style="margin-top:10px"><b>Вот причина пятисотой ошибки:</b> разбор файла
      <?= h_esc(implode(', ', $heavy)) ?> не помещается в <?= $limit ?> МБ.</p>
    <p><a class="btn" href="?key=<?= h_esc($_GET['key']) ?>&amp;compact=1">Сжать хранилище</a></p>
    <p style="font-size:13px;color:#5c6374">В каждом дне останутся 120 фраз по расходу,
      60 групп и 60 страниц по просмотрам; в истории — 30 последних сборов без тяжёлых срезов.
      Итоги и графики не пострадают.</p>
  <?php endif; ?>
</section>

<section class="<?= $syntax ? 'bad' : '' ?>">
  <h2>Код и версия PHP</h2>
  <?php if (!$syntax): ?>
    <p>Весь код подходит этой версии PHP.</p>
  <?php else: ?>
    <p><b>Вот причина пустой пятисотой ошибки:</b> в коде есть конструкции новее,
       чем понимает сервер. Такой файл не разбирается целиком, поэтому ответ приходит
       пустым, без объяснения.</p>
    <ul><?php foreach ($syntax as $x): ?><li><?= h_esc($x) ?></li><?php endforeach; ?></ul>
    <p>Либо переключите версию PHP в панели хостинга, либо пришлите этот экран —
       перепишу на совместимый синтаксис.</p>
  <?php endif; ?>
</section>

<section><h2>Последние ошибки сбора</h2><pre><?= h_esc($tail) ?></pre></section>

<section><h2>Что дальше</h2>
  <p><a class="btn btn--ghost" href="?key=<?= h_esc($_GET['key']) ?>">Проверить заново</a>
     <a class="btn btn--ghost" href="/admin/analytics/">Открыть админку</a></p>
</section>
</div></body></html>
