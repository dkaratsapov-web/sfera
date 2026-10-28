<?php
/**
 * Вход в админку через Яндекс ID.
 *
 * Зачем: раньше в трёх разделах было три разных входа — GitHub для CMS,
 * общий пароль для аналитики, чужой токен для календаря. Теперь одна дверь:
 * рабочая почта на Яндексе. Пароль из конфига продолжает работать как
 * запасной вход, чтобы не остаться снаружи, если OAuth недоступен.
 *
 * В lead.config.php (вне корня сайта) нужны:
 *   'ya_client_id'     => '...'    ID приложения с oauth.yandex.ru
 *   'ya_client_secret' => '...'    его секрет
 *   'ya_allowed'       => array('...@yandex.ru', ...)   кому можно входить
 *   'ya_cookie_secret' => '...'    любая длинная случайная строка для подписи
 *
 * Приложению на oauth.yandex.ru нужно право «Доступ к адресу электронной
 * почты» (login:email) и Redirect URI вида
 *   https://<домен>/admin/auth.php?do=back
 */

header('X-Robots-Tag: noindex, nofollow', true);

/** Короткая страница с объяснением. Без неё сообщения уходили голым
 *  текстом, и браузер показывал их в неверной кодировке. */
function ya_stop($code, $title, $text, $extra = '') {
  http_response_code($code);
  header('Content-Type: text/html; charset=utf-8');
  $e = function ($x) { return htmlspecialchars((string)$x, ENT_QUOTES, 'UTF-8'); };
  echo '<!doctype html><html lang="ru"><head><meta charset="utf-8">'
     . '<meta name="viewport" content="width=device-width,initial-scale=1">'
     . '<meta name="robots" content="noindex, nofollow"><title>' . $e($title) . '</title><style>'
     . 'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f5f9;padding:24px;'
     . 'font:15px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#15171f}'
     . '.b{max-width:460px;background:#fff;border:1px solid #e3e6ef;border-radius:18px;padding:30px 28px;'
     . 'box-shadow:0 18px 44px -26px rgba(20,24,60,.3)}'
     . 'h1{margin:0 0 10px;font-size:20px;font-weight:800}p{margin:0 0 12px;color:#5c6374;font-size:14.5px}'
     . 'code{background:#f4f5f9;padding:3px 7px;border-radius:6px;font-size:13.5px;color:#15171f;'
     . 'word-break:break-all}a{color:#ff5a1f;font-weight:700;text-decoration:none}'
     . '</style></head><body><div class="b"><h1>' . $e($title) . '</h1><p>' . $text . '</p>'
     . $extra . '<p><a href="/admin/auth.php">Вернуться ко входу</a></p></div></body></html>';
  exit;
}

$CFG_PATHS = array(
  dirname(dirname(dirname(__DIR__))) . '/lead.config.php',
  dirname(dirname(__DIR__)) . '/lead.config.php',
  dirname(__DIR__) . '/lead.config.php',
);
$cfg = array();
foreach ($CFG_PATHS as $p) { if (is_readable($p)) { $c = include $p; if (is_array($c)) { $cfg = $c; break; } } }

const YA_COOKIE = 'sfera_admin';
const YA_TTL = 2592000;               // тридцать дней: вход не должен мешать работать

function ya_secret($cfg) {
  if (!empty($cfg['ya_cookie_secret'])) return (string)$cfg['ya_cookie_secret'];
  // запасной вариант: пароль аналитики тоже секрет и уже лежит в конфиге
  return isset($cfg['analytics_key']) ? (string)$cfg['analytics_key'] : '';
}

/** Подписанное значение куки: email + срок + подпись. */
function ya_sign($cfg, $email, $exp) {
  $base = $email . '|' . $exp;
  return $base . '|' . hash_hmac('sha256', $base, ya_secret($cfg));
}

/** Кто сейчас вошёл. Возвращает email или пустую строку. */
function ya_user($cfg) {
  if (empty($_COOKIE[YA_COOKIE])) return '';
  $parts = explode('|', rawurldecode((string)$_COOKIE[YA_COOKIE]));
  if (count($parts) !== 3) return '';
  list($email, $exp, $sig) = $parts;
  if ((int)$exp < time()) return '';
  $want = hash_hmac('sha256', $email . '|' . $exp, ya_secret($cfg));
  if (!hash_equals($want, $sig)) return '';
  return $email;
}

function ya_allowed($cfg, $email) {
  $list = isset($cfg['ya_allowed']) ? (array)$cfg['ya_allowed'] : array();
  if (!$list) return false;                     // пустой список никого не пускает
  foreach ($list as $x) {
    if (strcasecmp(trim((string)$x), $email) === 0) return true;
  }
  return false;
}

function ya_base() {
  $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
  return $https . '://' . $_SERVER['HTTP_HOST'];
}

/**
 * Ставим пропуск заголовком, а не setcookie с массивом настроек: массив
 * понимает только PHP 7.3 и новее, а на хостинге версия может быть старше —
 * тогда кука молча не ставилась бы, и вход ходил бы по кругу.
 *
 * Secure выставляем только на https: по http браузер такую куку выбросит,
 * и вход опять же не состоялся бы.
 */
function ya_put_cookie($name, $value, $exp) {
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

function ya_set_cookie($cfg, $email) {
  $exp = time() + YA_TTL;
  ya_put_cookie(YA_COOKIE, ya_sign($cfg, $email, $exp), $exp);
}

function ya_http($url, $post = null) {
  $ch = curl_init($url);
  curl_setopt_array($ch, array(
    CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20,
    CURLOPT_FOLLOWLOCATION => false,
  ));
  if ($post !== null) { curl_setopt($ch, CURLOPT_POST, true); curl_setopt($ch, CURLOPT_POSTFIELDS, $post); }
  $body = curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
  curl_close($ch);
  return array($code, $body);
}

$do = isset($_GET['do']) ? (string)$_GET['do'] : '';

/* ── что настроено ────────────────────────────────────────────────────────
   Страница нужна ровно тогда, когда войти не получается, — но показывает
   путь к файлу настроек на сервере и список допущенных почт. Постороннему
   это подсказка, какой аккаунт ломать и где что лежит. Поэтому открывается
   либо вошедшему, либо по ключу: /admin/auth.php?do=check&key=<analytics_key>. */
if ($do === 'check') {
  $diagKey = isset($cfg['analytics_key']) ? (string)$cfg['analytics_key'] : '';
  $byKey = $diagKey !== '' && isset($_GET['key']) && hash_equals($diagKey, (string)$_GET['key']);
  $byUser = '';
  $lib = __DIR__ . '/auth-lib.php';
  if (!$byKey && is_readable($lib)) { require_once $lib; $byUser = sfera_admin_user(); }
  if (!$byKey && $byUser === '') {
    http_response_code(403);
    header('Content-Type: text/html; charset=utf-8');
    header('X-Robots-Tag: noindex, nofollow');
    echo '<!doctype html><meta charset="utf-8"><title>Закрыто</title>'
       . '<p style="font:15px/1.6 sans-serif;padding:24px">Проверка настроек закрыта. '
       . 'Откройте её с ключом: <code>/admin/auth.php?do=check&amp;key=&lt;analytics_key&gt;</code> '
       . '— он лежит в <code>lead.config.php</code> рядом с остальными ключами.</p>';
    exit;
  }
  header('Content-Type: text/html; charset=utf-8');
  header('X-Robots-Tag: noindex, nofollow');
  $found = '';
  foreach ($CFG_PATHS as $p) { if (is_readable($p)) { $found = $p; break; } }
  $redirect = ya_base() . '/admin/auth.php?do=back';
  $e = function ($x) { return htmlspecialchars((string)$x, ENT_QUOTES, 'UTF-8'); };
  $mask = function ($v) {
    $v = (string)$v;
    return $v === '' ? '— не задано' : 'задано, ' . strlen($v) . ' символов';
  };
  $list = isset($cfg['ya_allowed']) ? (array)$cfg['ya_allowed'] : array();
  echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
     . '<title>Проверка входа</title><style>'
     . 'body{margin:0;padding:24px;font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5f9;color:#15171f}'
     . '.w{max-width:760px;margin:0 auto}h1{font-size:21px;margin:0 0 16px}'
     . 'section{background:#fff;border:1px solid #e3e6ef;border-left:4px solid #0f9d58;border-radius:12px;'
     . 'padding:14px 16px;margin-bottom:12px}section.bad{border-left-color:#e8480f}'
     . 'h2{font-size:15px;margin:0 0 8px}table{border-collapse:collapse;width:100%;font-size:13.5px}'
     . 'td{padding:6px 8px;border-bottom:1px solid #eceef5}td:first-child{color:#5c6374;width:40%}'
     . 'code{background:#f4f5f9;padding:2px 6px;border-radius:5px;font-size:13px;word-break:break-all}'
     . 'p{margin:0 0 8px}</style><div class="w"><h1>Проверка входа через Яндекс</h1>';

  echo '<section class="' . ($found ? '' : 'bad') . '"><h2>Файл настроек</h2>'
     . ($found ? '<p>Найден: <code>' . $e($found) . '</code></p>'
               : '<p>Не найден ни по одному из путей. Проверено:</p><ul><li><code>'
                 . implode('</code></li><li><code>', array_map($e, $CFG_PATHS)) . '</code></li></ul>')
     . '</section>';

  $ok = !empty($cfg['ya_client_id']) && !empty($cfg['ya_client_secret']) && $list;
  echo '<section class="' . ($ok ? '' : 'bad') . '"><h2>Что в настройках</h2><table>'
     . '<tr><td>ya_client_id</td><td>' . $e($mask(isset($cfg['ya_client_id']) ? $cfg['ya_client_id'] : '')) . '</td></tr>'
     . '<tr><td>ya_client_secret</td><td>' . $e($mask(isset($cfg['ya_client_secret']) ? $cfg['ya_client_secret'] : '')) . '</td></tr>'
     . '<tr><td>ya_cookie_secret</td><td>' . $e($mask(ya_secret($cfg))) . '</td></tr>'
     . '<tr><td>ya_allowed</td><td>' . ($list ? $e(implode(', ', $list)) : '— пусто, никого не пустит') . '</td></tr>'
     . '</table></section>';

  echo '<section><h2>Адрес возврата</h2>'
     . '<p>Именно эту строку мы отправляем Яндексу. В приложении на oauth.yandex.ru '
     . 'она должна совпадать <b>посимвольно</b>:</p><p><code>' . $e($redirect) . '</code></p>'
     . '<p style="font-size:13px;color:#5c6374">Домен у нас кириллический, и браузер '
     . 'передаёт его в кодировке punycode — поэтому адрес выглядит так. Если в приложении '
     . 'записан кириллический вариант, Яндекс вернёт ошибку несовпадения.</p></section>';

  // Разбор куки по косточкам: при цикле «вход → снова вход» виновата она,
  // и важно понять, не ставится она или не читается.
  $raw = isset($_COOKIE[YA_COOKIE]) ? (string)$_COOKIE[YA_COOKIE] : '';
  echo '<section class="' . ($raw === '' ? 'bad' : '') . '"><h2>Пропуск в браузере</h2>';
  if ($raw === '') {
    echo '<p>Куки <code>' . YA_COOKIE . '</code> нет. Значит она либо не ставится, либо '
       . 'браузер её не отдаёт.</p>'
       . '<p>Проверьте, что сайт открыт по <b>https</b>: пропуск помечен как secure '
       . 'и по http не сохраняется.</p>';
  } else {
    $parts = explode('|', $raw);
    echo '<table><tr><td>частей в куке</td><td>' . count($parts) . ' (нужно 3)</td></tr>';
    if (count($parts) === 3) {
      list($em, $exp, $sig) = $parts;
      $want = hash_hmac('sha256', $em . '|' . $exp, ya_secret($cfg));
      echo '<tr><td>адрес</td><td><code>' . $e($em) . '</code></td></tr>'
         . '<tr><td>срок</td><td>' . $e(date('d.m.Y H:i', (int)$exp))
         . ((int)$exp < time() ? ' — <b>истёк</b>' : ' — действует') . '</td></tr>'
         . '<tr><td>подпись</td><td>' . (hash_equals($want, $sig)
             ? 'сходится' : '<b>не сходится</b> — секрет подписи изменился после входа') . '</td></tr>'
         . '<tr><td>в списке доступа</td><td>' . (ya_allowed($cfg, $em) ? 'да' : '<b>нет</b>') . '</td></tr>';
    }
    echo '</table>';
  }
  echo '<p style="font-size:13px;color:#5c6374">Соединение: '
     . (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https' : '<b>http — пропуск не сохранится</b>')
     . '</p></section>';

  $me = ya_user($cfg);
  echo '<section><h2>Сейчас</h2><p>'
     . ($me !== '' ? 'Вошли как <code>' . $e($me) . '</code>' : 'Вход не выполнен')
     . '</p><p><a href="/admin/auth.php">К странице входа</a></p></section>';
  echo '</div>';
  exit;
}

/* ── кто я: этим пользуются страницы админки ─────────────────────────── */
if ($do === 'me') {
  header('Content-Type: application/json; charset=utf-8');
  $email = ya_user($cfg);
  echo json_encode(array(
    'ok' => $email !== '',
    'email' => $email,
    'ready' => !empty($cfg['ya_client_id']) && !empty($cfg['ya_client_secret']),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

/* ── выход ───────────────────────────────────────────────────────────── */
if ($do === 'out') {
  ya_put_cookie(YA_COOKIE, '', time() - 3600);
  header('Location: /admin/auth.php');
  exit;
}

/* ── возврат от Яндекса ──────────────────────────────────────────────── */
if ($do === 'back') {
  $code = isset($_GET['code']) ? (string)$_GET['code'] : '';
  if ($code === '') ya_stop(400, 'Яндекс не прислал код', 'Попробуйте войти ещё раз.');

  list($hc, $body) = ya_http('https://oauth.yandex.ru/token', http_build_query(array(
    'grant_type' => 'authorization_code', 'code' => $code,
    'client_id' => $cfg['ya_client_id'], 'client_secret' => $cfg['ya_client_secret'],
  )));
  $tok = json_decode((string)$body, true);
  if ($hc !== 200 || empty($tok['access_token'])) {
    ya_stop(502, 'Яндекс не выдал токен',
      'Скорее всего в настройках перепутаны <code>ya_client_id</code> и '
      . '<code>ya_client_secret</code>.',
      '<p>Что именно задано, видно на <a href="/admin/auth.php?do=check">странице проверки</a>.</p>');
  }

  list($ic, $info) = ya_http('https://login.yandex.ru/info?format=json&oauth_token='
                             . urlencode($tok['access_token']));
  $u = json_decode((string)$info, true);
  $email = '';
  if (is_array($u)) {
    $email = !empty($u['default_email']) ? $u['default_email']
           : (!empty($u['emails'][0]) ? $u['emails'][0] : '');
  }
  if ($email === '') ya_stop(502, 'Не удалось узнать адрес почты',
    'Приложению на oauth.yandex.ru нужно право «Доступ к адресу электронной почты».');

  if (!ya_allowed($cfg, $email)) {
    ya_stop(403, 'Этот адрес не пускают',
      'Вы вошли под <code>' . htmlspecialchars($email, ENT_QUOTES, 'UTF-8')
      . '</code>, а в списке доступа его нет.',
      '<p>Чтобы пустить, добавьте адрес в <code>ya_allowed</code> в файле '
      . '<code>lead.config.php</code> — он лежит рядом с <code>public_html</code>:</p>'
      . '<p><code>&#039;ya_allowed&#039; =&gt; array(&#039;'
      . htmlspecialchars($email, ENT_QUOTES, 'UTF-8') . '&#039;),</code></p>');
  }

  ya_set_cookie($cfg, $email);
  $to = isset($_COOKIE['sfera_admin_to']) ? (string)$_COOKIE['sfera_admin_to'] : '/admin/';
  if (strpos($to, '/admin/') !== 0) $to = '/admin/';
  ya_put_cookie('sfera_admin_to', '', time() - 3600);
  header('Location: ' . $to);
  exit;
}

/* ── начать вход ─────────────────────────────────────────────────────── */
if ($do === 'go') {
  if (empty($cfg['ya_client_id'])) ya_stop(500, 'Вход не настроен',
    'В <code>lead.config.php</code> нет <code>ya_client_id</code>.',
    '<p>Подробности — на <a href="/admin/auth.php?do=check">странице проверки</a>.</p>');
  $to = isset($_GET['to']) ? (string)$_GET['to'] : '/admin/';
  if (strpos($to, '/admin/') !== 0) $to = '/admin/';
  ya_put_cookie('sfera_admin_to', $to, time() + 600);
  header('Location: https://oauth.yandex.ru/authorize?' . http_build_query(array(
    'response_type' => 'code', 'client_id' => $cfg['ya_client_id'],
    'redirect_uri' => ya_base() . '/admin/auth.php?do=back',
    'force_confirm' => 'yes',
  )));
  exit;
}

/* ── страница входа ──────────────────────────────────────────────────── */
$email = ya_user($cfg);
$ready = !empty($cfg['ya_client_id']) && !empty($cfg['ya_client_secret']);
$to = isset($_GET['to']) ? (string)$_GET['to'] : '/admin/';
if (strpos($to, '/admin/') !== 0) $to = '/admin/';
?><!doctype html>
<html lang="ru"><head>
<meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>СФЕРА — вход в админку</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700;800&display=swap" rel="stylesheet" />
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f5f9;
    font:400 15px/1.5 'Manrope',-apple-system,'Segoe UI',Roboto,sans-serif;color:#15171f;padding:24px}
  .box{width:100%;max-width:420px;background:#fff;border:1px solid #e3e6ef;border-radius:18px;
    padding:32px 30px;box-shadow:0 18px 44px -26px rgba(20,24,60,.3)}
  .logo{display:flex;align-items:center;gap:9px;font-weight:800;font-size:19px;color:#ff5a1f;
    margin-bottom:22px;letter-spacing:-.01em}
  h1{margin:0 0 20px;font-size:21px;font-weight:800;letter-spacing:-.01em}
  p{margin:0 0 20px;color:#5c6374;font-size:14px}
  .btn{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;
    border:0;border-radius:999px;padding:14px 22px;font:800 15px 'Manrope',sans-serif;
    background:#ff5a1f;color:#fff;text-decoration:none;cursor:pointer;transition:background .2s}
  .btn:hover{background:#e8480f}
  .btn--ghost{background:#fff;color:#15171f;border:1px solid #e3e6ef;margin-top:10px}
  .btn--ghost:hover{background:#f4f5f9}
  .note{margin-top:18px;padding:12px 14px;background:#f4f5f9;border-left:3px solid #ff5a1f;
    border-radius:0 10px 10px 0;font-size:13px;color:#5c6374;line-height:1.5}
  .who{font-size:13.5px;color:#5c6374}
  .who b{color:#15171f}
  code{font:600 12.5px ui-monospace,Menlo,monospace;background:#eceef5;padding:2px 6px;border-radius:6px}
</style></head>
<body>
<div class="box">
  <div class="logo">
    <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="13" stroke="#ff5a1f" stroke-width="2.6"/>
      <path d="M9 20c4.5-3 9.5-6 14-8" stroke="#ff5a1f" stroke-width="2.6" stroke-linecap="round"/>
    </svg>
    <span>сфера</span>
  </div>
<?php if ($email !== ''): ?>
  <h1>Вы вошли</h1>
  <p class="who">Аккаунт <b><?= htmlspecialchars($email, ENT_QUOTES, 'UTF-8') ?></b></p>
  <a class="btn" href="<?= htmlspecialchars($to, ENT_QUOTES, 'UTF-8') ?>">Перейти в админку</a>
  <a class="btn btn--ghost" href="/admin/auth.php?do=out">Выйти</a>
<?php elseif ($ready): ?>
  <h1>Вход в админку</h1>
  <a class="btn" href="/admin/auth.php?do=go&amp;to=<?= urlencode($to) ?>">Войти через Яндекс</a>
<?php else: ?>
  <h1>Вход не настроен</h1>
  <p>Чтобы включить, добавьте в <code>lead.config.php</code> — файл вне корня сайта, там же где почта и токены:</p>
  <div class="note">
    <b>ya_client_id</b> и <b>ya_client_secret</b> — приложение с oauth.yandex.ru с правом «Доступ к адресу
    электронной почты».<br><br>
    <b>ya_allowed</b> — массив адресов, которым разрешён вход.<br><br>
    <b>ya_cookie_secret</b> — длинная случайная строка для подписи сессии.<br><br>
    Redirect URI в приложении: <code><?= htmlspecialchars(ya_base(), ENT_QUOTES, 'UTF-8') ?>/admin/auth.php?do=back</code>
  </div>
<?php endif; ?>
</div>
</body></html>
