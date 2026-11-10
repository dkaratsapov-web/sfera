<?php
/**
 * Проверка входа в кабинет. Отдельный файл, потому что им пользуются и
 * страницы кабинета, и analytics.php, и очередь публикаций: вход один,
 * а точек проверки много.
 *
 * Вход по логину и паролю. Пароли хранятся хешами (password_hash) в
 * отдельном файле вне корня сайта — не в lead.config.php. Так сделано
 * нарочно: чтобы менять пароль из кабинета, php нужно право записи, а
 * давать его файлу с токенами Телеграма, Директа и YandexGPT нельзя.
 * Разные сроки жизни и разная цена утечки — значит разные файлы.
 *
 * Сервер сессий не хранит: в куке лежит логин, срок и подпись HMAC.
 * В подпись входит начало хеша пароля, поэтому смена пароля разом
 * выбивает все прежние входы — это и есть способ закрыть доступ, если
 * пропуск куда-то утёк.
 */

if (!defined('SFERA_ADMIN_COOKIE')) {
  define('SFERA_ADMIN_COOKIE', 'sfera_admin');
  define('SFERA_ADMIN_TTL', 2592000);          // тридцать дней
  define('SFERA_ADMIN_TRIES', 5);              // попыток до паузы
  define('SFERA_ADMIN_PAUSE', 900);            // пауза после них, секунды
}

/** Конфиг вне корня сайта. Ищем на уровень выше корня, как и остальные. */
function sfera_admin_cfg() {
  static $cfg = null;
  if ($cfg !== null) return $cfg;
  $cfg = array();
  foreach (sfera_admin_roots() as $dir) {
    $p = $dir . '/lead.config.php';
    if (is_readable($p)) { $c = include $p; if (is_array($c)) { $cfg = $c; break; } }
  }
  return $cfg;
}

/** Каталоги, где может лежать хозяйство вне корня. Порядок важен. */
function sfera_admin_roots() {
  $out = array();
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : '';
  if ($root !== '') $out[] = dirname($root);
  $out[] = dirname(dirname(dirname(__DIR__)));
  $out[] = dirname(dirname(__DIR__));
  return array_unique($out);
}

/** Файл с пользователями. Возвращает путь, даже если файла ещё нет. */
function sfera_admin_store() {
  static $path = null;
  if ($path !== null) return $path;
  $dirs = sfera_admin_roots();
  foreach ($dirs as $dir) {
    if (is_file($dir . '/admin-users.json')) { $path = $dir . '/admin-users.json'; return $path; }
  }
  $path = $dirs[0] . '/admin-users.json';       // куда писать, если создаём
  return $path;
}

/** Все пользователи: логин => массив с хешем и пометками. */
function sfera_admin_users() {
  static $users = null;
  if ($users !== null) return $users;
  $users = array();
  $p = sfera_admin_store();
  if (is_readable($p)) {
    $j = json_decode((string)file_get_contents($p), true);
    if (is_array($j)) {
      foreach ($j as $login => $row) {
        if (!is_array($row) || empty($row['hash'])) continue;
        $users[(string)$login] = $row;
      }
    }
  }
  return $users;
}

/**
 * Записать пользователей. Пишем через временный файл в том же каталоге и
 * переименованием: при обрыве на середине файл остался бы битым, а это
 * заперло бы кабинет для всех.
 */
function sfera_admin_users_save($users) {
  $p = sfera_admin_store();
  $tmp = $p . '.tmp' . getmypid();
  $json = json_encode($users, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  if ($json === false) return false;
  if (@file_put_contents($tmp, $json, LOCK_EX) === false) return false;
  @chmod($tmp, 0660);
  if (!@rename($tmp, $p)) { @unlink($tmp); return false; }
  return true;
}

function sfera_admin_secret($cfg = null) {
  if ($cfg === null) $cfg = sfera_admin_cfg();
  foreach (array('admin_cookie_secret', 'ya_cookie_secret', 'analytics_key') as $k) {
    if (!empty($cfg[$k])) return (string)$cfg[$k];
  }
  return '';
}

/**
 * Подпись пропуска. В неё входит начало хеша пароля: сменили пароль —
 * прежние пропуска перестали работать, причём на всех устройствах сразу.
 */
function sfera_admin_sign($login, $exp, $hash, $secret) {
  return hash_hmac('sha256', $login . '|' . $exp . '|' . substr((string)$hash, 0, 29), $secret);
}

/** Кто вошёл: логин или пустая строка. */
function sfera_admin_user($cfg = null) {
  if ($cfg === null) $cfg = sfera_admin_cfg();
  if (empty($_COOKIE[SFERA_ADMIN_COOKIE])) return '';
  $secret = sfera_admin_secret($cfg);
  if ($secret === '') return '';
  $parts = explode('|', rawurldecode((string)$_COOKIE[SFERA_ADMIN_COOKIE]));
  if (count($parts) !== 3) return '';
  list($login, $exp, $sig) = $parts;
  if ((int)$exp < time()) return '';
  $users = sfera_admin_users();
  if (!isset($users[$login])) return '';
  $want = sfera_admin_sign($login, $exp, $users[$login]['hash'], $secret);
  if (!hash_equals($want, $sig)) return '';
  return $login;
}

/** Надо ли этому пользователю сменить пароль перед работой. */
function sfera_admin_must_change($login) {
  $users = sfera_admin_users();
  return isset($users[$login]) && !empty($users[$login]['must_change']);
}

/** Настроен ли вход. Пока нет ни одного пользователя, кабинет закрыт. */
function sfera_admin_enabled($cfg = null) {
  if ($cfg === null) $cfg = sfera_admin_cfg();
  return sfera_admin_users() && sfera_admin_secret($cfg) !== '';
}

/**
 * Проверить логин и пароль. Возвращает true только при полном совпадении.
 * Сравнение пароля идёт через password_verify — она сама тратит на это
 * одинаковое время независимо от того, где именно расхождение.
 */
function sfera_admin_check_password($login, $password) {
  $users = sfera_admin_users();
  if (!isset($users[$login])) {
    // Считаем хеш всё равно: иначе по времени ответа видно, какие логины
    // существуют, а какие нет.
    password_verify($password, '$2y$10$usesomesillystringfore7cvm5Ltd1RB7rSITvjbrPCHCHoJCzK');
    return false;
  }
  return password_verify($password, (string)$users[$login]['hash']);
}

/** Файл со счётчиком неудачных попыток. Рядом с пользователями. */
function sfera_admin_tries_file() {
  return dirname(sfera_admin_store()) . '/admin-tries.json';
}

/**
 * Сколько секунд осталось ждать этому адресу. Без этого пароль из восьми
 * знаков подбирается перебором за вечер: страница входа отвечает быстро
 * и сколько угодно раз.
 */
function sfera_admin_pause_left($key) {
  $f = sfera_admin_tries_file();
  if (!is_readable($f)) return 0;
  $j = json_decode((string)file_get_contents($f), true);
  if (!is_array($j) || empty($j[$key]['until'])) return 0;
  $left = (int)$j[$key]['until'] - time();
  return $left > 0 ? $left : 0;
}

function sfera_admin_tries_add($key) {
  $f = sfera_admin_tries_file();
  $j = is_readable($f) ? json_decode((string)file_get_contents($f), true) : array();
  if (!is_array($j)) $j = array();
  // Чистим чужие просроченные записи, иначе файл растёт без предела.
  foreach ($j as $k => $row) {
    if (empty($row['seen']) || (int)$row['seen'] < time() - 86400) unset($j[$k]);
  }
  $n = isset($j[$key]['n']) ? (int)$j[$key]['n'] + 1 : 1;
  $j[$key] = array('n' => $n, 'seen' => time(),
                   'until' => $n >= SFERA_ADMIN_TRIES ? time() + SFERA_ADMIN_PAUSE : 0);
  @file_put_contents($f, json_encode($j), LOCK_EX);
  @chmod($f, 0660);
  return $n;
}

function sfera_admin_tries_clear($key) {
  $f = sfera_admin_tries_file();
  if (!is_readable($f)) return;
  $j = json_decode((string)file_get_contents($f), true);
  if (!is_array($j) || !isset($j[$key])) return;
  unset($j[$key]);
  @file_put_contents($f, json_encode($j), LOCK_EX);
}

/**
 * Поставить пропуск заголовком, а не setcookie с массивом настроек:
 * массив понимает только PHP 7.3 и новее, а на хостинге версия может
 * быть старше — тогда кука молча не ставилась бы, и вход ходил бы по
 * кругу. Secure выставляем только на https: по http браузер такую куку
 * выбросит, и вход опять же не состоялся бы.
 */
function sfera_admin_put_cookie($name, $value, $exp) {
  $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https')
        || (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443);
  $parts = array(
    $name . '=' . rawurlencode($value),
    'Path=/',
    'Expires=' . gmdate('D, d-M-Y H:i:s', $exp) . ' GMT',
    'Max-Age=' . max(0, $exp - time()),
    'HttpOnly',
    'SameSite=Lax',
  );
  if ($https) $parts[] = 'Secure';
  header('Set-Cookie: ' . implode('; ', $parts), false);
}

/** Выдать пропуск вошедшему. */
function sfera_admin_login_cookie($login) {
  $users = sfera_admin_users();
  if (!isset($users[$login])) return;
  $exp = time() + SFERA_ADMIN_TTL;
  $sig = sfera_admin_sign($login, $exp, $users[$login]['hash'], sfera_admin_secret());
  sfera_admin_put_cookie(SFERA_ADMIN_COOKIE, $login . '|' . $exp . '|' . $sig, $exp);
}

/**
 * Страница-заглушка, когда вход ещё не настроен.
 *
 * Раньше в этом случае кабинет просто пускал всех — чтобы первая выкладка
 * не заперла владельца снаружи. Цена была велика: кто угодно, зная адрес,
 * видел заявки и планы публикаций. Теперь закрыто.
 */
function sfera_admin_setup_page() {
  http_response_code(503);
  header('Content-Type: text/html; charset=utf-8');
  header('Cache-Control: no-store');
  header('X-Robots-Tag: noindex, nofollow');
  $store = htmlspecialchars(sfera_admin_store(), ENT_QUOTES, 'UTF-8');
  echo '<!doctype html><html lang="ru"><head><meta charset="utf-8" />'
     . '<meta name="viewport" content="width=device-width,initial-scale=1" />'
     . '<title>Кабинет закрыт</title><style>'
     . 'body{font:16px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5f9;color:#11163a;'
     . 'margin:0;display:grid;place-items:center;min-height:100vh;padding:20px}'
     . '.b{background:#fff;border-radius:16px;padding:26px 28px;max-width:560px;'
     . 'box-shadow:0 12px 30px rgba(10,12,40,.08)}h1{font-size:20px;margin:0 0 12px}'
     . 'p{margin:0 0 10px}code{background:#eef0f6;border-radius:6px;padding:2px 6px;font-size:14px;'
     . 'word-break:break-all}</style></head><body><div class="b">'
     . '<h1>Кабинет закрыт</h1>'
     . '<p>Ни одного пользователя не создано, поэтому раздел не открывается никому — '
     . 'включая вас. Так сделано нарочно: кабинет без двери это кабинет, открытый всем.</p>'
     . '<p>Пользователи лежат в файле <code>' . $store . '</code> — он вне корня сайта. '
     . 'Создаётся прогоном «Кабинет — создать пользователя» в GitHub Actions: '
     . 'он сам считает хеш пароля и выставляет права.</p>'
     . '</div></body></html>';
  exit;
}

/**
 * Страж для страниц кабинета. Пускает только вошедшего. Вход не настроен —
 * показываем, как его настроить, но внутрь не пускаем.
 */
function sfera_admin_guard() {
  $cfg = sfera_admin_cfg();
  if (!sfera_admin_enabled($cfg)) sfera_admin_setup_page();
  $login = sfera_admin_user($cfg);
  $self = isset($_SERVER['SCRIPT_NAME']) ? $_SERVER['SCRIPT_NAME'] : '';
  if ($login !== '') {
    // Пока тестовый пароль не сменён, внутрь не пускаем: иначе он так и
    // останется навсегда, а он был выдан открытым текстом.
    if (sfera_admin_must_change($login) && strpos($self, '/admin/auth.php') === false) {
      header('Location: /admin/auth.php?do=pass');
      exit;
    }
    return $login;
  }
  $to = isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '/admin/';
  header('Location: /admin/auth.php?to=' . urlencode($to));
  exit;
}

/**
 * То же для запросов API: вместо страницы — отказ в JSON. Возвращает логин
 * вошедшего, а если входа нет, заканчивает выполнение.
 */
function sfera_admin_api_guard() {
  $cfg = sfera_admin_cfg();
  $login = sfera_admin_user($cfg);
  if ($login !== '') return $login;
  http_response_code(403);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode(array('ok' => false, 'error' => sfera_admin_enabled($cfg)
    ? 'нужен вход в кабинет'
    : 'Кабинет закрыт: не создано ни одного пользователя.'),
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
