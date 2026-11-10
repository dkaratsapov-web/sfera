<?php
/**
 * Вход в кабинет по логину и паролю.
 *
 * Было: вход через Яндекс ID. На бумаге удобнее — один аккаунт на всё, —
 * но он требовал приложения на oauth.yandex.ru, точного совпадения адреса
 * возврата (домен кириллический, и punycode каждый раз не сходился) и
 * живой связи с Яндексом. На переезде 10.11.2026 всё это осталось
 * ненастроенным, и кабинет был закрыт для владельца. Логин и пароль
 * никуда не звонят и работают, пока работает сам сайт.
 *
 * Пользователи — в файле вне корня (см. auth-lib.php), пароли хешами.
 * Здесь только двери: вход, выход, смена пароля и ответ «кто я» для
 * страниц кабинета.
 */

require_once __DIR__ . '/auth-lib.php';

header('X-Robots-Tag: noindex, nofollow', true);
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

$cfg = sfera_admin_cfg();
$do  = isset($_GET['do']) ? (string)$_GET['do'] : '';

function sfera_auth_ip() {
  return isset($_SERVER['REMOTE_ADDR']) ? (string)$_SERVER['REMOTE_ADDR'] : 'нет';
}

/** Куда вернуть после входа. Только внутрь кабинета: иначе форму входа
 *  можно было бы использовать как открытый перенаправитель. */
function sfera_auth_to() {
  $to = isset($_REQUEST['to']) ? (string)$_REQUEST['to'] : '/admin/';
  if (strpos($to, '/admin/') !== 0 || strpos($to, '//') !== false) $to = '/admin/';
  return $to;
}

function sfera_auth_e($x) {
  return htmlspecialchars((string)$x, ENT_QUOTES, 'UTF-8');
}

/**
 * Оформление страницы входа. Держим прямо здесь, а не отдельным css:
 * любой файл рядом с auth.php отдаётся по своему адресу, и его пришлось
 * бы закрывать в nginx. Один файл — нечего закрывать.
 */
function sfera_auth_css() {
  return '*{box-sizing:border-box}'
    . 'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f5f9;'
    . "font:400 15px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;"
    . 'color:#15171f;padding:24px}'
    . '.box{width:100%;max-width:420px;background:#fff;border:1px solid #e3e6ef;'
    . 'border-radius:18px;padding:32px 30px;box-shadow:0 18px 44px -26px rgba(20,24,60,.3)}'
    . '.logo{display:flex;align-items:center;gap:9px;font-weight:800;font-size:19px;'
    . 'color:#ff5a1f;margin-bottom:22px;letter-spacing:-.01em}'
    . 'h1{margin:0 0 16px;font-size:21px;font-weight:800;letter-spacing:-.01em}'
    . 'p{margin:0 0 16px;color:#5c6374;font-size:14px}'
    . 'label{display:block;margin-bottom:14px;font-size:13px;font-weight:700;color:#5c6374}'
    . 'input{display:block;width:100%;margin-top:6px;padding:12px 14px;font-size:15px;'
    . 'font-family:inherit;color:#15171f;background:#fff;border:1px solid #d8dce8;'
    . 'border-radius:12px}'
    . 'input:focus{outline:0;border-color:#ff5a1f;box-shadow:0 0 0 3px rgba(255,90,31,.15)}'
    . '.btn{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;'
    . "border:0;border-radius:999px;padding:14px 22px;font:800 15px inherit;font-family:inherit;"
    . 'background:#ff5a1f;color:#fff;text-decoration:none;cursor:pointer;margin-top:4px}'
    . '.btn:hover{background:#e8480f}'
    . '.btn--ghost{background:#fff;color:#15171f;border:1px solid #e3e6ef;margin-top:10px}'
    . '.btn--ghost:hover{background:#f4f5f9}'
    . '.err{margin:0 0 16px;padding:12px 14px;background:#fff1ec;border-left:3px solid #e8480f;'
    . 'border-radius:0 10px 10px 0;font-size:13.5px;color:#8a2c0c;line-height:1.5}'
    . '.hint{margin-top:16px;font-size:13px;color:#8a90a0}'
    . '.who{font-size:13.5px}.who b{color:#15171f}';
}

function sfera_auth_logo() {
  return '<div class="logo">'
    . '<svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">'
    . '<circle cx="16" cy="16" r="13" stroke="#ff5a1f" stroke-width="2.6"/>'
    . '<path d="M9 20c4.5-3 9.5-6 14-8" stroke="#ff5a1f" stroke-width="2.6" stroke-linecap="round"/>'
    . '</svg><span>сфера</span></div>';
}

/* ── кто я: этим пользуются страницы кабинета ────────────────────────── */
if ($do === 'me') {
  header('Content-Type: application/json; charset=utf-8');
  $login = sfera_admin_user($cfg);
  echo json_encode(array(
    'ok' => $login !== '',
    'login' => $login,
    // email оставлен для старых страниц, которые читают это поле
    'email' => $login,
    'ready' => sfera_admin_enabled($cfg),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

/* ── выход ───────────────────────────────────────────────────────────── */
if ($do === 'out') {
  sfera_admin_put_cookie(SFERA_ADMIN_COOKIE, '', time() - 3600);
  header('Location: /admin/auth.php');
  exit;
}

/* ── вход не настроен ────────────────────────────────────────────────── */
if (!sfera_admin_enabled($cfg)) sfera_admin_setup_page();

/* ── смена пароля ────────────────────────────────────────────────────── */
$passError = '';
$passDone  = false;
if ($do === 'pass') {
  $login = sfera_admin_user($cfg);
  if ($login === '') { header('Location: /admin/auth.php'); exit; }

  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $old  = isset($_POST['old'])  ? (string)$_POST['old']  : '';
    $new  = isset($_POST['new'])  ? (string)$_POST['new']  : '';
    $new2 = isset($_POST['new2']) ? (string)$_POST['new2'] : '';

    if (!sfera_admin_check_password($login, $old)) {
      $passError = 'Текущий пароль не подошёл.';
    } elseif (mb_strlen($new, 'UTF-8') < 10) {
      $passError = 'Новый пароль короче десяти знаков. Короткий подбирают перебором.';
    } elseif ($new !== $new2) {
      $passError = 'Два новых пароля не совпали.';
    } elseif ($new === $old) {
      $passError = 'Новый пароль совпадает с текущим.';
    } else {
      $users = sfera_admin_users();
      $users[$login]['hash'] = password_hash($new, PASSWORD_DEFAULT);
      $users[$login]['must_change'] = false;
      $users[$login]['changed'] = time();
      if (sfera_admin_users_save($users)) {
        // Пропуск надо выдать заново сейчас: в подписи участвует хеш
        // пароля, и прежняя кука только что стала недействительной —
        // на всех устройствах сразу. Берём хеш из $users, а не через
        // sfera_admin_users(): та держит прочитанное в памяти запроса.
        $exp = time() + SFERA_ADMIN_TTL;
        $sig = sfera_admin_sign($login, $exp, $users[$login]['hash'], sfera_admin_secret($cfg));
        sfera_admin_put_cookie(SFERA_ADMIN_COOKIE, $login . '|' . $exp . '|' . $sig, $exp);
        $passDone = true;
      } else {
        $passError = 'Не удалось записать файл пользователей. Проверьте права: '
                   . 'писать в него должен php.';
      }
    }
  }

  $must = sfera_admin_must_change($login) && !$passDone;
  ?><!doctype html>
<html lang="ru"><head>
<meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>СФЕРА — смена пароля</title>
<style><?= sfera_auth_css() ?></style>
</head><body><div class="box">
  <?= sfera_auth_logo() ?>
  <?php if ($passDone): ?>
    <h1>Пароль изменён</h1>
    <p>Прежний пропуск больше не действует — если кабинет был открыт
       на другом устройстве, там попросят войти заново.</p>
    <a class="btn" href="/admin/">Перейти в кабинет</a>
  <?php else: ?>
    <h1><?= $must ? 'Смените пароль' : 'Смена пароля' ?></h1>
    <?php if ($must): ?>
      <p>Вы вошли по паролю, который выдали открытым текстом. Пока он не
         сменён, в кабинет не пускаем: такой пароль мог прочитать кто
         угодно по дороге.</p>
    <?php endif; ?>
    <?php if ($passError !== ''): ?>
      <div class="err"><?= sfera_auth_e($passError) ?></div>
    <?php endif; ?>
    <form method="post" action="/admin/auth.php?do=pass" autocomplete="off">
      <label>Текущий пароль
        <input type="password" name="old" required autocomplete="current-password" />
      </label>
      <label>Новый пароль
        <input type="password" name="new" required minlength="10" autocomplete="new-password" />
      </label>
      <label>Новый пароль ещё раз
        <input type="password" name="new2" required minlength="10" autocomplete="new-password" />
      </label>
      <button class="btn" type="submit">Сменить пароль</button>
    </form>
    <p class="hint">Не меньше десяти знаков. Лучше четыре несвязанных
       слова, чем восемь знаков с цифрой на конце: такое и запоминается,
       и перебирается дольше.</p>
    <a class="btn btn--ghost" href="/admin/auth.php?do=out">Выйти</a>
  <?php endif; ?>
</div></body></html><?php
  exit;
}

/* ── вход ────────────────────────────────────────────────────────────── */
$login = sfera_admin_user($cfg);
$error = '';
$to = sfera_auth_to();

if ($login === '' && $_SERVER['REQUEST_METHOD'] === 'POST') {
  $l = isset($_POST['login']) ? trim((string)$_POST['login']) : '';
  $p = isset($_POST['password']) ? (string)$_POST['password'] : '';
  $key = sfera_auth_ip();
  $left = sfera_admin_pause_left($key);

  if ($left > 0) {
    $error = 'Слишком много попыток. Подождите ' . ceil($left / 60) . ' мин.';
  } elseif ($l === '' || $p === '') {
    $error = 'Заполните логин и пароль.';
  } elseif (sfera_admin_check_password($l, $p)) {
    sfera_admin_tries_clear($key);
    sfera_admin_login_cookie($l);
    header('Location: ' . (sfera_admin_must_change($l) ? '/admin/auth.php?do=pass' : $to));
    exit;
  } else {
    // Пауза в треть секунды: для человека незаметна, а перебор замедляет
    // ощутимо — вместе со счётчиком попыток этого достаточно.
    usleep(300000);
    $n = sfera_admin_tries_add($key);
    $error = $n >= SFERA_ADMIN_TRIES
      ? 'Логин или пароль не подошли. Попытки исчерпаны, следующая через '
        . (SFERA_ADMIN_PAUSE / 60) . ' мин.'
      : 'Логин или пароль не подошли. Осталось попыток: ' . (SFERA_ADMIN_TRIES - $n) . '.';
  }
}
?><!doctype html>
<html lang="ru"><head>
<meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>СФЕРА — вход в кабинет</title>
<style><?= sfera_auth_css() ?></style>
</head><body><div class="box">
  <?= sfera_auth_logo() ?>
<?php if ($login !== ''): ?>
  <h1>Вы вошли</h1>
  <p class="who">Пользователь <b><?= sfera_auth_e($login) ?></b></p>
  <a class="btn" href="<?= sfera_auth_e($to) ?>">Перейти в кабинет</a>
  <a class="btn btn--ghost" href="/admin/auth.php?do=pass">Сменить пароль</a>
  <a class="btn btn--ghost" href="/admin/auth.php?do=out">Выйти</a>
<?php else: ?>
  <h1>Вход в кабинет</h1>
  <?php if ($error !== ''): ?>
    <div class="err"><?= sfera_auth_e($error) ?></div>
  <?php endif; ?>
  <form method="post" action="/admin/auth.php" autocomplete="off">
    <input type="hidden" name="to" value="<?= sfera_auth_e($to) ?>" />
    <label>Логин
      <input type="text" name="login" required autocomplete="username"
             autocapitalize="off" spellcheck="false" autofocus />
    </label>
    <label>Пароль
      <input type="password" name="password" required autocomplete="current-password" />
    </label>
    <button class="btn" type="submit">Войти</button>
  </form>
<?php endif; ?>
</div></body></html>
