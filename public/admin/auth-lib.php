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

/** Настроен ли вход через Яндекс. Пока не настроен, кабинет закрыт целиком. */
function sfera_admin_enabled($cfg = null) {
  if ($cfg === null) $cfg = sfera_admin_cfg();
  return !empty($cfg['ya_client_id']) && !empty($cfg['ya_client_secret'])
      && !empty($cfg['ya_allowed']);
}

/**
 * Страница-заглушка, когда вход ещё не настроен.
 *
 * Раньше в этом случае кабинет просто пускал всех — чтобы первая выкладка
 * не заперла владельца снаружи. Цена была велика: кто угодно, зная адрес,
 * видел заявки и планы публикаций. Теперь закрыто, а настройка делается
 * там же, где создавался сам конфиг, — в файловом менеджере хостинга.
 */
function sfera_admin_setup_page() {
  http_response_code(503);
  header('Content-Type: text/html; charset=utf-8');
  header('Cache-Control: no-store');
  header('X-Robots-Tag: noindex, nofollow');
  echo '<!doctype html><html lang="ru"><head><meta charset="utf-8" />'
     . '<meta name="viewport" content="width=device-width,initial-scale=1" />'
     . '<title>Кабинет закрыт</title><style>'
     . 'body{font:16px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5f9;color:#11163a;'
     . 'margin:0;display:grid;place-items:center;min-height:100vh;padding:20px}'
     . '.b{background:#fff;border-radius:16px;padding:26px 28px;max-width:560px;'
     . 'box-shadow:0 12px 30px rgba(10,12,40,.08)}h1{font-size:20px;margin:0 0 12px}'
     . 'p{margin:0 0 10px}code{background:#eef0f6;border-radius:6px;padding:2px 6px;font-size:14px}'
     . 'ol{margin:10px 0 0 18px;padding:0}li{margin-bottom:6px}</style></head><body><div class="b">'
     . '<h1>Кабинет закрыт</h1>'
     . '<p>Вход не настроен, поэтому раздел не открывается никому — включая вас. '
     . 'Так сделано нарочно: пока вход не работает, открытый кабинет показывал бы '
     . 'заявки и планы публикаций любому, кто знает адрес.</p>'
     . '<p>Чтобы включить, заполните в файле <code>lead.config.php</code> '
     . '(он лежит на уровень выше <code>public_html</code>) четыре поля:</p>'
     . '<ol><li><code>ya_client_id</code> — идентификатор приложения Яндекс OAuth;</li>'
     . '<li><code>ya_client_secret</code> — его секрет;</li>'
     . '<li><code>ya_allowed</code> — почты, которым можно входить, через запятую;</li>'
     . '<li><code>ya_cookie_secret</code> — любая длинная случайная строка.</li></ol>'
     . '<p style="margin-top:14px">Правится через файловый менеджер хостинга — там же, '
     . 'где этот файл создавался. После сохранения обновите страницу.</p>'
     . '</div></body></html>';
  exit;
}

/**
 * Страж для страниц админки. Пускает только вошедшего. Вход не настроен —
 * показываем, как его настроить, но внутрь не пускаем: кабинет без двери
 * это кабинет, открытый всем.
 */
function sfera_admin_guard() {
  $cfg = sfera_admin_cfg();
  if (!sfera_admin_enabled($cfg)) sfera_admin_setup_page();
  $email = sfera_admin_user($cfg);
  if ($email !== '') return $email;
  $to = isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '/admin/';
  header('Location: /admin/auth.php?to=' . urlencode($to));
  exit;
}

/**
 * То же для запросов API: вместо страницы — отказ в JSON. Возвращает почту
 * вошедшего, а если входа нет, заканчивает выполнение.
 */
function sfera_admin_api_guard() {
  $cfg = sfera_admin_cfg();
  $email = sfera_admin_user($cfg);
  if ($email !== '') return $email;
  http_response_code(403);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode(array('ok' => false, 'error' => sfera_admin_enabled($cfg)
    ? 'нужен вход в кабинет'
    : 'Кабинет закрыт: вход не настроен. Заполните поля ya_* в lead.config.php.'),
    JSON_UNESCAPED_UNICODE);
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
