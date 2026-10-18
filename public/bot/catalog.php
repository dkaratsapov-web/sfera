<?php
/**
 * Каталог сайта для бота: услуги, кейсы, статьи и города.
 *
 * Файл bot/catalog.json собирается при сборке сайта (scripts/strip-next-js.mjs)
 * из того, что реально опубликовано. Бот не ходит по сайту и не угадывает
 * адреса: он отвечает ссылками, которые точно существуют.
 */

if (!function_exists('sfera_cat')) {

function sfera_cat() {
  static $c = null;
  if ($c !== null) return $c;
  $f = __DIR__ . '/catalog.json';
  $c = is_readable($f) ? json_decode((string)file_get_contents($f), true) : array();
  if (!is_array($c)) $c = array();
  foreach (array('services', 'cases', 'articles', 'geo') as $k) {
    if (!isset($c[$k]) || !is_array($c[$k])) $c[$k] = array();
  }
  return $c;
}

function sfera_cat_site() {
  static $u = null;
  if ($u !== null) return $u;
  $cfg = function_exists('sfera_post_cfg') ? sfera_post_cfg() : array();
  $u = !empty($cfg['site_url']) ? rtrim($cfg['site_url'], '/') : 'https://проектирование-под-ключ.рф';
  return $u;
}

/** Полный адрес страницы с метками, чтобы переходы из бота были видны. */
function sfera_cat_url($path, $campaign = 'bot') {
  $u = sfera_cat_site() . $path;
  return $u . (strpos($u, '?') === false ? '?' : '&')
       . 'utm_source=max&utm_medium=bot&utm_campaign=' . rawurlencode($campaign);
}

/**
 * Поиск по каталогу. Нужен не для красоты: человек пишет «склад в Дмитрове»
 * или «нужен ГПЗУ», и бот должен дать страницу, а не пересказ.
 */
function sfera_cat_find($query, $limit = 3) {
  $c = sfera_cat();
  $words = preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower((string)$query), -1, PREG_SPLIT_NO_EMPTY);
  $words = array_filter($words, 'sfera_cat_word');
  if (!$words) return array();

  $pool = array();
  foreach ($c['services'] as $x) { $x['kind'] = isset($x['kind']) ? $x['kind'] : 'услуга'; $pool[] = $x; }
  foreach ($c['geo'] as $x)      { $x['kind'] = 'город';  $pool[] = $x; }
  foreach ($c['cases'] as $x)    { $x['kind'] = 'кейс';   $x['desc'] = isset($x['lead']) ? $x['lead'] : ''; $pool[] = $x; }
  foreach ($c['articles'] as $x) { $x['kind'] = 'статья'; $pool[] = $x; }

  $scored = array();
  foreach ($pool as $x) {
    $hay = mb_strtolower((isset($x['title']) ? $x['title'] : '') . ' ' . (isset($x['desc']) ? $x['desc'] : ''));
    $n = 0;
    foreach ($words as $w) {
      if (mb_strpos($hay, $w) === false) continue;
      // Совпадение в заголовке весит больше: там тема страницы, а в описании
      // слово может оказаться случайно.
      $n += (mb_strpos(mb_strtolower(isset($x['title']) ? $x['title'] : ''), $w) !== false) ? 3 : 1;
    }
    if ($n) $scored[] = array('n' => $n, 'x' => $x);
  }
  if (!$scored) return array();
  usort($scored, 'sfera_cat_cmp');
  $out = array();
  foreach (array_slice($scored, 0, $limit) as $s) $out[] = $s['x'];
  return $out;
}

function sfera_cat_word($w) { return mb_strlen($w) >= 4; }
function sfera_cat_cmp($a, $b) { return $b['n'] - $a['n']; }

/** Короткий список кейсов для сообщения в боте. */
function sfera_cat_cases($limit = 6) {
  $c = sfera_cat();
  $out = array();
  foreach ($c['cases'] as $x) {
    if (!isset($x['url']) || $x['url'] === '' || $x['url'] === '/proekty/') continue;
    $out[] = $x;
  }
  // Свежие кейсы интереснее первых: показываем с конца списка.
  $out = array_reverse($out);
  return array_slice($out, 0, $limit);
}

/** Услуги по разделам: процедуры и типы объектов — это разные вопросы. */
function sfera_cat_services($kind = '', $limit = 10) {
  $c = sfera_cat();
  $out = array();
  foreach ($c['services'] as $x) {
    $k = isset($x['kind']) ? $x['kind'] : 'услуга';
    if ($kind !== '' && $k !== $kind) continue;
    $out[] = $x;
  }
  return array_slice($out, 0, $limit);
}

}
