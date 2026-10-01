<?php
/**
 * Проверка входа в админку. Отдельный файл, потому что им пользуются
 * и страницы админки, и analytics.php: вход один, а точек проверки много.
 *
 * Хранится подписанная кука: адрес почты, срок и подпись HMAC. Сервер
 * ничего не помнит — подпись проверяется на месте, сессий на диске нет.
 */

if (!defined('SFERA_ADMIN_COOKIE')) {
  define('SFERA_ADMIN_COOKIE', 'sfera_admin');
  define('SFERA_ADMIN_TTL', 2592000);          // тридцать дней
}

/** Конфиг вне корня сайта. Ищем на уровень выше корня, как и остальные. */
function sfera_admin_cfg() {
  static $cfg = null;
  if ($cfg !== null) return $cfg;
  $cfg = array();
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : '';
  $paths = array();
  if ($root !== '') $paths[] = dirname($root) . '/lead.config.php';
  $paths[] = dirname(dirname(dirname(__DIR__))) . '/lead.config.php';
  $paths[] = dirname(dirname(__DIR__)) . '/lead.config.php';
  foreach ($paths as $p) {
    if (is_readable($p)) { $c = include $p; if (is_array($c)) { $cfg = $c; break; } }
  }
  return $cfg;
}

function sfera_admin_secret($cfg) {
  if (!empty($cfg['ya_cookie_secret'])) return (string)$cfg['ya_cookie_secret'];
  return isset($cfg['analytics_key']) ? (string)$cfg['analytics_key'] : '';
}

/** Кто вошёл: адрес почты или пустая строка. */
function sfera_admin_user($cfg = null) {
  if ($cfg === null) $cfg = sfera_admin_cfg();
  if (empty($_COOKIE[SFERA_ADMIN_COOKIE])) return '';
  $secret = sfera_admin_secret($cfg);
  if ($secret === '') return '';
  $parts = explode('|', rawurldecode((string)$_COOKIE[SFERA_ADMIN_COOKIE]));
  if (count($parts) !== 3) return '';
  list($email, $exp, $sig) = $parts;
  if ((int)$exp < time()) return '';
  if (!hash_equals(hash_hmac('sha256', $email . '|' . $exp, $secret), $sig)) return '';
  return $email;
}

/** Включён ли вход через Яндекс: без настроек пускаем по-старому, по ключу. */
function sfera_admin_enabled($cfg = null) {
  if ($cfg === null) $cfg = sfera_admin_cfg();
  return !empty($cfg['ya_client_id']) && !empty($cfg['ya_client_secret'])
      && !empty($cfg['ya_allowed']);
}

/**
 * Страж для страниц админки. Если вход настроен и человек не вошёл —
 * отправляем на дверь. Если не настроен — пропускаем: иначе первая же
 * выкладка заперла бы админку снаружи.
 */
function sfera_admin_guard() {
  $cfg = sfera_admin_cfg();
  if (!sfera_admin_enabled($cfg)) return '';
  $email = sfera_admin_user($cfg);
  if ($email !== '') return $email;
  $to = isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '/admin/';
  header('Location: /admin/auth.php?to=' . urlencode($to));
  exit;
}

/** Отдать статическую страницу раздела после проверки входа. */
function sfera_admin_page($file) {
  sfera_admin_guard();
  if (!is_readable($file)) { http_response_code(404); exit('Страница не найдена.'); }
  header('Content-Type: text/html; charset=utf-8');
  header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
  header('X-Robots-Tag: noindex, nofollow');
  readfile($file);
  exit;
}
