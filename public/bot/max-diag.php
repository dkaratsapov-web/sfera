<?php
/**
 * Диагностика MAX-бота. Подключается из max.php по ссылке
 *   /bot/max.php?diag=<max_diag_key>
 * и показывает, что на самом деле отвечает API: живой ли токен, какие
 * чаты видит бот, виден ли в канале конкретный человек, стоит ли вебхук.
 *
 * Нужна потому, что документация MAX меняется, а бот молчит одинаково
 * при любой причине: не тот адрес API, не те поля, нет прав в канале.
 * Здесь каждый шаг показан с кодом ответа и сырым телом.
 *
 * Ключ задаётся в bot.config.php:  'max_diag_key' => '<случайная строка>'
 * Без ключа режим выключен целиком.
 *
 * Ссылки:
 *   ?diag=КЛЮЧ                     — проверить токен, чаты и вебхук
 *   ?diag=КЛЮЧ&user=<id>           — плюс проверить подписку этого человека
 *   ?diag=КЛЮЧ&hook=1              — установить вебхук на этот адрес
 *   ?diag=КЛЮЧ&say=<id>            — отправить этому человеку тестовое сообщение
 *   ?diag=КЛЮЧ&log=1               — показать последние строки журнала
 */

header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex');

if ($DIAG_KEY === '' || !isset($_GET['diag']) || !hash_equals($DIAG_KEY, (string)$_GET['diag'])) {
  http_response_code(403);
  echo 'Диагностика недоступна: задайте max_diag_key в bot.config.php и откройте ссылку с этим ключом.';
  exit;
}

/** Запрос к API напрямую, в обход настроек — чтобы перебрать адреса. */
function d_req($base, $method, $path, $token, $query = array(), $body = null, $auth = 'bearer') {
  $url = rtrim($base, '/') . $path;
  if ($auth === 'query') $query['access_token'] = $token;
  if (!empty($query)) $url .= (strpos($url, '?') === false ? '?' : '&') . http_build_query($query);
  $headers = array();
  if ($auth === 'bearer') $headers[] = 'Authorization: Bearer ' . $token;
  if ($auth === 'plain')  $headers[] = 'Authorization: ' . $token;
  $ch = curl_init($url);
  curl_setopt_array($ch, array(
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 20,
    CURLOPT_CUSTOMREQUEST => $method,
  ));
  if ($body !== null) {
    $headers[] = 'Content-Type: application/json';
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
  }
  if ($headers) curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
  $res = curl_exec($ch);
  $out = array(
    'code' => curl_getinfo($ch, CURLINFO_RESPONSE_CODE),
    'err'  => curl_error($ch),
    'raw'  => is_string($res) ? $res : '',
    'json' => is_string($res) ? json_decode($res, true) : null,
    'url'  => preg_replace('/access_token=[^&]+/', 'access_token=…', $url),
    'auth' => $auth,
  );
  curl_close($ch);
  return $out;
}

function d_esc($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

function d_block($title, $r, $hint = '') {
  $ok = $r['code'] >= 200 && $r['code'] < 300;
  echo '<section class="' . ($ok ? 'ok' : 'bad') . '">';
  echo '<h2>' . d_esc($title) . ' <b>' . ($r['code'] ?: 'нет ответа') . '</b></h2>';
  echo '<div class="url">' . d_esc($r['url']) . '</div>';
  if ($r['err']) echo '<p class="err">Сеть: ' . d_esc($r['err']) . '</p>';
  if ($hint && !$ok) echo '<p class="hint">' . $hint . '</p>';
  $body = $r['raw'] === '' ? '(пусто)' : mb_substr($r['raw'], 0, 2500);
  echo '<pre>' . d_esc($body) . '</pre></section>';
}

// Адреса, под которыми в разное время работал MAX Bot API. Перебираем,
// чтобы не гадать, какой верен сейчас: отвечает — тот и верен.
$BASES = array($BASE, 'https://botapi.max.ru', 'https://platform-api2.max.ru');
$BASES = array_values(array_unique(array_filter($BASES)));

?><!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Диагностика MAX-бота</title>
<style>
  body{margin:0;padding:24px;font:15px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;color:#15171f;background:#f4f5f9}
  .wrap{max-width:900px;margin:0 auto}
  h1{font-size:22px;margin:0 0 6px}
  .sub{color:#5c6374;margin:0 0 20px}
  section{background:#fff;border:1px solid #e3e6ef;border-left-width:4px;border-radius:12px;padding:14px 16px;margin-bottom:12px}
  section.ok{border-left-color:#0f9d58}
  section.bad{border-left-color:#e8480f}
  h2{font-size:15px;margin:0 0 6px;display:flex;gap:10px;align-items:center}
  h2 b{font:700 12px/1 monospace;padding:3px 7px;border-radius:5px;background:#f4f5f9;color:#5c6374}
  .url{font:12px/1.4 monospace;color:#8a93ab;word-break:break-all;margin-bottom:8px}
  pre{margin:0;padding:10px 12px;background:#fafbfd;border-radius:8px;font:12px/1.5 monospace;
      white-space:pre-wrap;word-break:break-word;max-height:320px;overflow:auto}
  .err{color:#e8480f;font-weight:700;margin:4px 0}
  .hint{background:#fff6f2;border-radius:8px;padding:9px 11px;margin:6px 0;font-size:13.5px}
  .links{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}
  .links a{display:inline-block;padding:8px 14px;border:1px solid #e3e6ef;border-radius:999px;
    background:#fff;color:#15171f;text-decoration:none;font-weight:600;font-size:13.5px}
  .links a:hover{border-color:#ff5a1f;color:#ff5a1f}
  table{border-collapse:collapse;width:100%;font-size:13.5px}
  td,th{text-align:left;padding:6px 8px;border-bottom:1px solid #eceef5}
  th{color:#8a93ab;font-size:12px;text-transform:uppercase;letter-spacing:.06em}
  code{background:#f4f5f9;padding:1px 5px;border-radius:4px;font-size:12.5px}
</style></head><body><div class="wrap">
<h1>Диагностика MAX-бота</h1>
<p class="sub">Каждый шаг показан с кодом ответа и сырым телом — по ним видно, где именно обрывается цепочка.</p>

<?php
$self = '?diag=' . rawurlencode($_GET['diag']);
echo '<div class="links">'
  . '<a href="' . $self . '">Проверить заново</a>'
  . '<a href="' . $self . '&hook=1">Установить вебхук</a>'
  . '<a href="' . $self . '&forget=1">Забыть пойманный канал</a>'
  . '<a href="' . $self . '&log=1">Журнал</a>'
  . '</div>';

/* Сброс пойманного номера канала. Нужен, когда в файл попал не тот чат:
   бот тогда спрашивает у API про подписку не в том месте и отвечает
   «не вижу подписку» человеку, который подписан. Без этой кнопки чинится
   только файлом на сервере, а это лишний круг через хостинг. */
if (isset($_GET['forget'])) {
  $f = dirname($_SERVER['DOCUMENT_ROOT']) . '/max-channel.txt';
  $was = file_exists($f) ? trim((string)file_get_contents($f)) : '';
  $done = $was !== '' ? @unlink($f) : false;
  echo '<section class="' . ($was === '' ? 'ok' : ($done ? 'ok' : 'bad')) . '">'
     . '<h2>Пойманный канал</h2><p>'
     . ($was === '' ? 'Файла не было — забывать нечего.'
        : ($done ? 'Забыли номер <code>' . d_esc($was) . '</code>. Бот поймает канал заново '
                   . 'из первого же события в нём: напишите что-нибудь в канал или добавьте '
                   . 'туда бота заново.'
                 : 'Не удалось удалить <code>' . d_esc($f) . '</code> — проверьте права.'))
     . '</p></section>';
}

if ($TOKEN === '') {
  echo '<section class="bad"><h2>Токен не задан</h2><p>В <code>bot.config.php</code> нет поля '
     . '<code>max_token</code>. Токен берётся в кабинете бота MAX.</p></section></div></body></html>';
  exit;
}

/* ── 1. Живой ли токен и какой адрес API отвечает ───────────────────────── */
$working = null;
$auth = 'bearer';
$AUTHS = array(
  'plain'  => 'заголовок Authorization без Bearer',
  'bearer' => 'заголовок Authorization: Bearer',
  'query'  => 'параметр access_token в адресе (устаревший)',
);
foreach ($BASES as $base) {
  foreach ($AUTHS as $mode => $label) {
    $r = d_req($base, 'GET', '/me', $TOKEN, array(), null, $mode);
    d_block('Кто я — ' . $base . '/me · ' . $label, $r,
      'Если тут 401 — либо токен неверный, либо способ авторизации не тот. '
      . 'Перебираем все известные: достаточно, чтобы сработал один.');
    if ($r['code'] >= 200 && $r['code'] < 300) { $working = $base; $auth = $mode; break 2; }
  }
}

if (!$working) {
  echo '<section class="bad"><h2>Ни один адрес API не ответил</h2>'
     . '<p>Проверьте токен и то, что хостинг не блокирует исходящие запросы.</p>'
     . '</section></div></body></html>';
  exit;
}
echo '<section class="ok"><h2>Авторизация</h2><p>Работает: <code>' . d_esc($AUTHS[$auth])
   . '</code>. Остальные запросы идут этим же способом.</p></section>';

if ($working !== $BASE) {
  echo '<section class="bad"><h2>Адрес API отличается от настроенного</h2>'
     . '<p>Отвечает <code>' . d_esc($working) . '</code>, а в конфиге <code>' . d_esc($BASE) . '</code>. '
     . 'Добавьте в <code>bot.config.php</code>: <code>\'max_api_base\' => \'' . d_esc($working) . '\'</code></p>'
     . '</section>';
}

/* ── 2. Чаты и каналы, которые видит бот ────────────────────────────────── */
$chats = d_req($working, 'GET', '/chats', $TOKEN, array('count' => 50), null, $auth);
$list = isset($chats['json']['chats']) && is_array($chats['json']['chats']) ? $chats['json']['chats'] : array();
$gone = isset($chats['json']['code']) && $chats['json']['code'] === 'method.not.found';

if ($gone) {
  echo '<section class="ok"><h2>Списка чатов у API больше нет <b>404</b></h2>'
     . '<p>MAX убрал метод <code>/chats</code> в июне 2026 года — это ожидаемо и не поломка. '
     . 'Номер канала теперь узнаётся иначе: когда бота добавляют в канал или когда в канале '
     . 'что-то происходит, MAX присылает событие с <code>chat_id</code>, и бот его запоминает.</p>'
     . '<p><b>Что для этого нужно:</b> сначала вебхук (ставится ниже сам), затем убрать бота '
     . 'из канала и добавить заново — придёт событие, номер запомнится.</p></section>';
} else {
  d_block('Чаты и каналы бота — /chats', $chats,
    'Пусто или ошибка — бот ещё не добавлен в канал администратором.');
}

// Что бот успел запомнить из событий
$chFile = dirname($_SERVER['DOCUMENT_ROOT']) . '/max-channel.txt';
$known = file_exists($chFile) ? trim((string)file_get_contents($chFile)) : '';
if ($known !== '') {
  if ($CHAT_ID === '') $CHAT_ID = $known;
  /* Заданное руками весомее пойманного: если в конфиге есть номер, бот
     берёт его, а пойманное не трогает. Раньше здесь было написано, что
     пользуется именно пойманным, — после правки это неправда. */
  $cfgCh = isset($cfg['max_chat_id']) ? trim((string)$cfg['max_chat_id']) : '';
  echo '<section class="ok"><h2>Канал, пойманный из событий</h2><p><code>' . d_esc($known) . '</code> — '
     . ($cfgCh !== ''
        ? 'не используется: в конфиге задан <code>' . d_esc($cfgCh) . '</code>, он главнее. '
          . 'Эта строка осталась от прежних событий и ни на что не влияет.'
        : 'этим номером бот и пользуется. Если канал не тот, впишите нужный '
          . 'в <code>bot.config.php</code> как <code>max_chat_id</code>.')
     . '</p></section>';
} elseif ($CHAT_ID === '') {
  echo '<section class="bad"><h2>Номер канала пока неизвестен</h2>'
     . '<p>Бот ещё не получал событий из канала. Убедитесь, что вебхук стоит (блок ниже), '
     . 'затем уберите бота из канала и добавьте заново — событие придёт, номер запомнится. '
     . 'После этого обновите эту страницу.</p></section>';
}
if ($list) {
  echo '<section class="ok"><h2>Что из этого канал</h2><table><tr><th>Название</th><th>Тип</th>'
     . '<th>chat_id</th><th>Права бота</th></tr>';
  foreach ($list as $c) {
    $id = isset($c['chat_id']) ? $c['chat_id'] : (isset($c['id']) ? $c['id'] : '—');
    $perm = isset($c['permissions']) ? implode(', ', (array)$c['permissions']) : '—';
    echo '<tr><td>' . d_esc(isset($c['title']) ? $c['title'] : '—') . '</td>'
       . '<td>' . d_esc(isset($c['type']) ? $c['type'] : '—') . '</td>'
       . '<td><code>' . d_esc($id) . '</code></td>'
       . '<td>' . d_esc($perm) . '</td></tr>';
  }
  echo '</table><p class="hint">Нужный <code>chat_id</code> впишите в <code>bot.config.php</code> '
     . 'как <code>max_chat_id</code>.</p></section>';
}

/* ── 3. Проверка подписки ───────────────────────────────────────────────── */
if ($CHAT_ID === '' && $list) {
  foreach ($list as $c) {
    if (isset($c['type']) && $c['type'] === 'channel') {
      $CHAT_ID = (string)(isset($c['chat_id']) ? $c['chat_id'] : $c['id']);
      echo '<section class="ok"><h2>Канал определён сам</h2><p>В конфиге <code>max_chat_id</code> пуст, '
         . 'поэтому берём единственный канал бота: <code>' . d_esc($CHAT_ID) . '</code>. '
         . 'Бот делает так же, вписывать ничего не нужно — но если каналов станет несколько, '
         . 'укажите нужный явно.</p></section>';
      break;
    }
  }
}

if ($CHAT_ID === '') {
  echo '<section class="bad"><h2>Канал не найден</h2><p>Бот не состоит ни в одном канале — '
     . 'добавьте его администратором, тогда он появится в таблице выше.</p></section>';
} else {
  $members = d_req($working, 'GET', '/chats/' . rawurlencode($CHAT_ID) . '/members', $TOKEN, array('count' => 3), null, $auth);
  /* У отказа здесь две разные причины, и лечатся они по-разному. «Method is
     not available for dialogs» — номер принадлежит личной переписке, а не
     каналу: правится номером. Всё остальное — права бота в канале. */
  $isDialog = strpos((string)$members['body'], 'not available for dialogs') !== false;
  d_block('Участники канала — /chats/' . $CHAT_ID . '/members', $members,
    $isDialog
      ? 'Это номер <b>личной переписки</b>, а не канала — API так и отвечает. '
        . 'Проверка подписки по нему не сработает ни у кого. Впишите номер канала '
        . 'в <code>bot.config.php</code> как <code>max_chat_id</code> и удалите рядом '
        . 'файл <code>max-channel.txt</code> (или нажмите «Забыть пойманный канал» наверху).'
      : 'Ошибка прав — бот в канале не администратор либо у него нет доступа к списку '
        . 'участников. Именно на этом месте и ломается проверка подписки.');

  /* Что это за чат вообще. Самый важный ответ на странице, если подписка
     не находится ни у кого: если в названии не наш канал — бот всё это
     время смотрел не туда, и чинить надо номер, а не проверку. */
  $info = d_req($working, 'GET', '/chats/' . rawurlencode($CHAT_ID), $TOKEN, array(), null, $auth);
  d_block('Что это за чат — /chats/' . $CHAT_ID, $info,
    'Не отвечает — номер чата неверный либо бот в нём не состоит.');
  $ij = isset($info['json']) ? $info['json'] : array();
  if (!empty($ij['title']) || isset($ij['participants_count'])) {
    $cnt = isset($ij['participants_count']) ? (int)$ij['participants_count'] : null;
    echo '<section class="ok"><h2>Сверьте с каналом</h2><table>'
       . '<tr><th>Название</th><td>' . d_esc(isset($ij['title']) ? $ij['title'] : '—') . '</td></tr>'
       . '<tr><th>Тип</th><td>' . d_esc(isset($ij['type']) ? $ij['type'] : '—') . '</td></tr>'
       . '<tr><th>Участников по версии MAX</th><td>'
       . ($cnt === null ? '—' : $cnt) . '</td></tr></table>'
       . '<p class="hint">Название не совпадает с вашим каналом — значит бот проверяет подписку '
       . 'в чужом чате, и не найдёт в нём никого. Участников заметно больше, чем видит бот '
       . 'в списке выше, — значит список читается не целиком.</p></section>';
  }

  /* Администраторы отдельным списком: владельца канала в списке участников
     нет, и без этого ответа непонятно, то ли он не подписан, то ли площадка
     просто не показывает его среди обычных участников. */
  $admins = d_req($working, 'GET', '/chats/' . rawurlencode($CHAT_ID) . '/admins', $TOKEN, array(), null, $auth);
  d_block('Администраторы канала — /chats/' . $CHAT_ID . '/admins', $admins,
    'Метод не отвечает — значит узнать админов нельзя, и владелец канала для бота '
    . 'выглядит неподписанным. Тогда проверяйте выдачу с обычного аккаунта.');

  if (isset($_GET['user']) && $_GET['user'] !== '') {
    $uid = preg_replace('/\D+/', '', (string)$_GET['user']);
    $one = d_req($working, 'GET', '/chats/' . rawurlencode($CHAT_ID) . '/members', $TOKEN,
                 array('user_ids' => $uid), null, $auth);
    $found = !empty($one['json']['members']) && count($one['json']['members']) > 0;
    d_block('Подписан ли ' . $uid . '?', $one);
    echo '<section class="' . ($found ? 'ok' : 'bad') . '"><h2>Ответ по этому человеку</h2><p>'
       . ($found ? '<b>Подписка видна.</b> Проверка работает — гейт можно включать.'
                 : '<b>Подписки не видно.</b> Либо человек не подписан, либо бот не видит участников.')
       . '</p></section>';
  } else {
    echo '<section class="ok"><h2>Проверить конкретного человека</h2>'
       . '<p>Напишите боту любое сообщение, посмотрите свой <code>user_id</code> в журнале '
       . 'и откройте <code>' . d_esc($self) . '&amp;user=ВАШ_ID</code></p></section>';
  }
}

/* ── 4. Вебхук ──────────────────────────────────────────────────────────── */
$hookUrl = 'https://' . $_SERVER['HTTP_HOST'] . '/bot/max.php'
         . ($SECRET !== '' ? '?s=' . rawurlencode($SECRET) : '');

$subs = d_req($working, 'GET', '/subscriptions', $TOKEN, array(), null, $auth);
$have = !empty($subs['json']['subscriptions']);
if (isset($_GET['hook']) || !$have) {
  /* Просим все типы событий явно. По умолчанию площадка может присылать
     лишь часть, и тогда бот не узнаёт о вступлении в канал — а на этом
     держится автоматическая выдача. Если список типов не примут, ставим
     вебхук без него: лучше неполная подписка, чем никакой. */
  $types = array('message_created', 'message_callback', 'message_edited',
                 'bot_added', 'bot_removed', 'bot_started',
                 'user_added', 'user_removed', 'chat_title_changed');
  $set = d_req($working, 'POST', '/subscriptions', $TOKEN, array(),
               array('url' => $hookUrl, 'update_types' => $types), $auth);
  if ($set['code'] >= 400) {
    $set2 = d_req($working, 'POST', '/subscriptions', $TOKEN, array(), array('url' => $hookUrl), $auth);
    d_block('Вебхук со списком типов не принят — поставили без него', $set,
      'Это не поломка: значит площадка список типов не принимает. Смотрите блок ниже.');
    $set = $set2;
  }
  d_block('Установка вебхука' . ($have ? '' : ' (ставим сами — его не было)'), $set,
    'Не прошло — проверьте, что адрес доступен снаружи по https и отвечает на POST.');
  $subs = d_req($working, 'GET', '/subscriptions', $TOKEN, array(), null, $auth);
}
d_block('Текущие вебхуки — /subscriptions', $subs,
  'Пусто — бот не получает сообщения. Нажмите «Установить вебхук» наверху.');
echo '<section class="ok"><h2>Адрес вебхука</h2><pre>' . d_esc($hookUrl) . '</pre></section>';

/* ── 4.3. Какой номер канала бот использует сейчас ───────────────────────── */
$chFile = dirname($_SERVER['DOCUMENT_ROOT']) . '/max-channel.txt';
$chCaught = file_exists($chFile) ? trim((string)file_get_contents($chFile)) : '';
$chCfg = isset($cfg['max_chat_id']) ? trim((string)$cfg['max_chat_id']) : '';
$chUse = $chCfg !== '' ? $chCfg : $chCaught;
echo '<section class="' . ($chUse !== '' ? 'ok' : 'bad') . '"><h2>Номер канала для проверки подписки</h2>'
   . '<table><tr><th>Откуда</th><th>Значение</th></tr>'
   . '<tr><td>конфиг <code>max_chat_id</code></td><td><code>'
   . d_esc($chCfg !== '' ? $chCfg : '(пусто)') . '</code></td></tr>'
   . '<tr><td>пойман из событий</td><td><code>'
   . d_esc($chCaught !== '' ? $chCaught : '(пусто)') . '</code></td></tr>'
   . '<tr><td><b>используется</b></td><td><code>'
   . d_esc($chUse !== '' ? $chUse : '(нет)') . '</code></td></tr></table>'
   . '<p class="hint">Именно у этого чата бот спрашивает, состоит ли в нём человек. '
   . 'Если здесь номер личной переписки, а не канала, подписка не найдётся ни у кого: '
   . 'нажмите «Забыть пойманный канал» и впишите верный номер в <code>max_chat_id</code>.</p>'
   . '</section>';

/* ── 4.35. Чаты, которые видел бот ───────────────────────────────────────── */
/* Списка чатов у API больше нет, а номер чата для уведомлений откуда-то
   взять надо. Бот записывает всё, что проходит мимо, — отсюда и копируется. */
require_once __DIR__ . '/notify.php';
$seen = sfera_state_read('max-chats.json');
echo '<section class="ok"><h2>Чаты, которые видел бот</h2>';
if ($seen) {
  echo '<table><tr><th>chat_id</th><th>Тип</th><th>Название</th><th>Последнее событие</th></tr>';
  foreach ($seen as $c) {
    echo '<tr><td><code>' . d_esc($c['chat_id']) . '</code></td>'
       . '<td>' . d_esc($c['type'] !== '' ? $c['type'] : '—') . '</td>'
       . '<td>' . d_esc($c['title'] !== '' ? $c['title'] : '—') . '</td>'
       . '<td>' . d_esc(substr((string)$c['last'], 0, 16)) . '</td></tr>';
  }
  echo '</table>';
} else {
  echo '<p class="hint">Пока пусто — бот ещё не получал событий.</p>';
}
$notifyMax = isset($cfg['max_notify_chat_id']) ? trim((string)$cfg['max_notify_chat_id']) : '';
$notifyTg  = isset($cfg['tg_notify_chat']) ? trim((string)$cfg['tg_notify_chat']) : '';
echo '<p class="hint">Уведомления о новых людях уходят в '
   . ($notifyMax !== '' ? 'чат MAX <code>' . d_esc($notifyMax) . '</code>' : '')
   . ($notifyMax !== '' && $notifyTg !== '' ? ' и в ' : '')
   . ($notifyTg !== '' ? 'Telegram <code>' . d_esc($notifyTg) . '</code>' : '')
   . ($notifyMax === '' && $notifyTg === ''
      ? '<b>никуда</b>: задайте <code>max_notify_chat_id</code> (номер из таблицы выше — '
        . 'создайте чат, добавьте туда бота, напишите в чат что-нибудь и обновите эту страницу) '
        . 'или <code>tg_notify_chat</code> в <code>bot.config.php</code>.'
      : '.')
   . '</p></section>';

/* ── 4.38. Кто ждёт расчёт ───────────────────────────────────────────────── */
/* Самое важное на этой странице, когда «бот не отдаёт»: видно, кто пришёл,
   видит ли бот его подписку и получил ли он обещанное. */
$users = sfera_state_read('bot-users.json');
$wait = array();
foreach ($users as $k => $u) {
  if (strpos($k, 'max:') !== 0) continue;
  $want = isset($u['magnet']) ? $u['magnet'] : '';
  if ($want === '') continue;
  if (isset($u['sent']) && $u['sent'] === $want) continue;
  $wait[substr($k, 4)] = $u;
}
echo '<section class="' . (count($wait) ? 'bad' : 'ok') . '"><h2>Ждут расчёт</h2>';
if (!$wait) {
  echo '<p class="hint">Никто не ждёт: все, кто приходил, своё получили.</p>';
} else {
  echo '<table><tr><th>Человек</th><th>Ждёт</th><th>Канал посева</th>'
     . '<th>Пришёл</th><th>Подписка</th></tr>';
  $n = 0;
  foreach ($wait as $uid => $u) {
    if (++$n > 10) break;                    // десяти хватит, чтобы понять картину
    $sub = max_is_subscribed($uid);
    echo '<tr><td><code>' . d_esc($uid) . '</code></td>'
       . '<td>' . d_esc($u['magnet']) . '</td>'
       . '<td>' . d_esc(isset($u['source']) && $u['source'] !== '' ? $u['source'] : '—') . '</td>'
       . '<td>' . d_esc(substr((string)(isset($u['at']) ? $u['at'] : ''), 0, 16)) . '</td>'
       . '<td>' . ($sub ? '<b>видна — отдадим на ближайшей проверке</b>' : 'не видна') . '</td></tr>';
  }
  echo '</table><p class="hint">Подписка видна, а расчёт не ушёл — значит догоняющая '
     . 'проверка ещё не отработала. Запустить вручную: <a href="' . $self
     . '&catchrun=1">обойти ожидающих сейчас</a>.</p>';
}
echo '</section>';

if (isset($_GET['catchrun'])) {
  $done = 0;
  foreach ($wait as $uid => $u) {
    if (!max_is_subscribed($uid)) continue;
    max_deliver($uid, $u['magnet']);
    $done++;
  }
  echo '<section class="ok"><h2>Обход выполнен</h2><p>Отдали расчёт: ' . $done
     . '. Обновите страницу, чтобы увидеть список заново.</p></section>';
}

/* ── 4.4. Ссылка на канал ────────────────────────────────────────────────── */
/* Пригласительная ссылка max.ru/join/<код> открывает карточку вступления:
   подписка в одно подтверждение, без листания ленты. Обычный адрес канала
   ведёт в ленту, и часть людей оттуда не подписывается вовсе — на платном
   трафике это заметные деньги. */
$chUrl = isset($cfg['max_channel_url']) ? (string)$cfg['max_channel_url'] : '';
$isJoin = $chUrl !== '' && strpos($chUrl, '/join/') !== false;
echo '<section class="' . ($isJoin ? 'ok' : 'bad') . '"><h2>Ссылка на канал</h2>'
   . '<pre>' . d_esc($chUrl !== '' ? $chUrl : '(не задана — бот подставит запасную)') . '</pre>';
echo $isJoin
  ? '<p class="hint">Пригласительная: открывает карточку вступления, подписка в одно подтверждение.</p>'
  : '<p class="hint">Это не пригласительная ссылка. В <code>bot.config.php</code> → '
    . '<code>max_channel_url</code> нужен адрес вида <code>https://max.ru/join/КОД</code> — '
    . 'его даёт сам MAX в настройках канала («Пригласить» / «Поделиться»). Обычный адрес '
    . 'канала ведёт в ленту, и до кнопки подписки доходят не все.</p>';
echo '</section>';

/* ── 4.5. Магниты и посевы ──────────────────────────────────────────────── */
require_once __DIR__ . '/magnets.php';

echo '<section class="ok"><h2>Лид-магниты</h2><table><tr><th>Код</th><th>Чем отдаём</th>'
   . '<th>Файл</th><th>Название</th><th>Готов</th></tr>';
foreach (sfera_magnets($cfg) as $k => $m) {
  // Магнит-ссылка готов и без файла — иначе по столбцу «готов» можно
  // решить, что PDF залит, когда его там нет.
  $how = $m['kind'] === 'link' ? 'ссылкой' : 'файлом';
  $file = $m['file'] !== '' ? d_esc($m['file']) . ' — ' . (!empty($m['has_file']) ? 'есть' : '<b>нет</b>')
                            : '—';
  echo '<tr><td><code>' . d_esc($k) . '</code></td><td>' . $how . '</td>'
     . '<td><code>' . $file . '</code></td>'
     . '<td>' . d_esc($m['title']) . '</td><td>' . ($m['ready'] ? 'да' : '<b>НЕТ</b>') . '</td></tr>';
}
$def = sfera_magnet_default($cfg);
$defAll = sfera_magnets($cfg);
echo '</table><p class="hint">По умолчанию (когда человек пришёл без кода в ссылке): <code>'
   . d_esc($def) . '</code> — '
   . (isset($defAll[$def])
      ? d_esc($defAll[$def]['title']) . (empty($defAll[$def]['ready'])
          ? ' <b>— но он недоступен, бот спросит кнопками</b>' : '')
      : '<b>такого кода нет в справочнике</b>')
   . '. Меняется полем <code>magnet_default</code> в <code>bot.config.php</code>. '
   . 'Если человек пришёл по ссылке за конкретным файлом, а файла нет, бот не подменяет '
   . 'его этим: говорит прямо и предлагает выбрать.</p>';
echo '<p class="hint">Файлы лежат в <code>' . d_esc(sfera_magnets_dir($cfg))
   . '</code> — вне корня сайта. Магнит без файла бот не предложит: кнопка, '
   . 'по которой приходит «файл недоступен», хуже отсутствия кнопки.</p></section>';

/* Посевы: сколько человек пришло по коду и сколько получило файл. Это
   единственная цифра, по которой видно отдачу закупленного канала, —
   просмотры в чужом канале не говорят ни о чём. */
$seed = sfera_state_read('bot-seeding.json');
if ($seed) {
  echo '<section class="ok"><h2>Посевы: кто пришёл и кто забрал</h2>'
     . '<table><tr><th>Площадка</th><th>Канал посева</th><th>Магнит</th>'
     . '<th>Людей</th><th>Нажатий</th><th>Забрали</th><th>Дошло</th><th>Последний</th></tr>';
  foreach ($seed as $row) {
    $st = (int)$row['start']; $sn = (int)$row['sent'];
    $cl = isset($row['clicks']) ? (int)$row['clicks'] : $st;
    echo '<tr><td>' . d_esc($row['platform']) . '</td>'
       . '<td><code>' . d_esc($row['source'] !== '' ? $row['source'] : 'без кода') . '</code></td>'
       . '<td>' . d_esc($row['magnet'] !== '' ? $row['magnet'] : '—') . '</td>'
       . '<td><b>' . $st . '</b></td><td>' . $cl . '</td><td>' . $sn . '</td>'
       . '<td>' . ($st ? round($sn * 100 / $st) . '%' : '—') . '</td>'
       . '<td>' . d_esc(substr((string)$row['last'], 0, 16)) . '</td></tr>';
  }
  echo '</table><p class="hint">«Людей» — сколько разных человек пришло по ссылке с этим кодом, '
     . '«нажатий» — сколько раз её открывали всего: один человек нажимает и с телефона, '
     . 'и с компьютера. Отдачу канала считайте по людям. «Забрали» — сколько получили '
     . 'обещанное, то есть подписались: без подписки бот не отдаёт.</p></section>';
} else {
  echo '<section class="ok"><h2>Посевы</h2><p class="hint">Переходов по ссылкам с кодом '
     . 'пока не было. Код живёт в ссылке вида <code>?start=budget_dirclub</code>: '
     . 'первая часть — магнит, вторая — канал закупа.</p></section>';
}

/* ── 4.7. Кнопка, открывающая приложение ─────────────────────────────────── */
/* Какой тип кнопки MAX открывает мини-приложением, по документации из
   разработки не выяснить. Поэтому здесь можно отправить себе кнопку любого
   типа и посмотреть сырой ответ API: минута на проверку вместо догадок. */
$btnFile = dirname($_SERVER['DOCUMENT_ROOT']) . '/max-button.txt';
$btnKnown = file_exists($btnFile) ? trim((string)file_get_contents($btnFile)) : '';
if (isset($_GET['btnforget'])) {
  @unlink($btnFile);
  $btnKnown = '';
  echo '<section class="ok"><h2>Тип кнопки забыт</h2><p>Бот переберёт типы заново '
     . 'при следующей выдаче.</p></section>';
}
echo '<section class="ok" id="btn"><h2>Кнопка «Открыть расчёт»</h2>'
   . '<p>Запомненный тип: <code>' . d_esc($btnKnown !== '' ? $btnKnown : '(не запомнен — перебирает заново)')
   . '</code> · <a href="' . $self . '&btnforget=1">забыть</a></p>';

$appUrl = sfera_app_base($cfg);
if (isset($_GET['btn']) && $_GET['btn'] !== '' && isset($_GET['user']) && $_GET['user'] !== '') {
  $bt = preg_replace('/[^a-z_]/', '', strtolower((string)$_GET['btn']));
  $bu = preg_replace('/\D+/', '', (string)$_GET['user']);
  $body = array('text' => 'Проверка кнопки типа «' . $bt . '». Если открывается внутри MAX — это он.',
                'attachments' => array(array('type' => 'inline_keyboard',
                  'payload' => array('buttons' => array(array(
                    array('type' => $bt, 'text' => 'Открыть расчёт', 'url' => $appUrl,
                          'web_app' => array('url' => $appUrl))))))));
  $res = d_req($working, 'POST', '/messages', $TOKEN, array('user_id' => $bu), $body, $auth);
  d_block('Отправка кнопки типа «' . $bt . '»', $res,
    'Тип не принят. Попробуйте следующий из списка ниже.');
}
/* Кому слать проверку. Номер из адреса, иначе — последний, кто писал боту:
   требовать вписать его руками значит ставить лишний шаг там, где он
   и так известен. */
$btnUser = isset($_GET['user']) ? preg_replace('/\D+/', '', (string)$_GET['user']) : '';
$btnUserFrom = 'из адреса';
if ($btnUser === '') {
  $users = sfera_state_read('bot-users.json');
  $last = '';
  foreach ($users as $k => $v) {
    if (strpos($k, 'max:') !== 0) continue;
    if ($last === '' || (isset($v['at']) && isset($users[$last]['at']) && $v['at'] > $users[$last]['at'])) $last = $k;
  }
  if ($last !== '') { $btnUser = substr($last, 4); $btnUserFrom = 'последний, кто писал боту'; }
}
echo '<p class="hint">Отправить себе кнопку и посмотреть, что ответит API. Получатель: <code>'
   . d_esc($btnUser !== '' ? $btnUser : 'некому — боту ещё никто не писал')
   . '</code> (' . $btnUserFrom . '; другого можно задать как <code>&amp;user=НОМЕР</code>)</p><p>';
foreach (array('open_app', 'app', 'web_app', 'mini_app', 'open_mini_app', 'link') as $bt) {
  echo '<a href="' . $self . '&user=' . rawurlencode($btnUser)
     . '&btn=' . $bt . '#btn" style="margin-right:8px"><code>' . $bt . '</code></a>';
}
echo '</p><p class="hint">Жмите по очереди: каждая ссылка пришлёт в MAX кнопку своего типа. '
   . 'Тот, который и пройдёт без ошибки, и откроется внутри MAX, впишите '
   . 'в <code>bot.config.php</code> как <code>max_app_button</code>. <b>Проверено 05.10.2026 на живом боте:</b> MAX отклонил все пять типов приложения, прошла только <code>link</code> — значит открыть приложение кнопкой в сообщении нельзя, вход один: кнопка «Открыть» внизу чата. Если ни один не откроется '
   . 'внутри — значит MAX не умеет открывать приложение кнопкой в сообщении, и остаётся '
   . 'кнопка «Открыть» внизу чата.</p>'
   . '<p class="hint">Адрес приложения в кнопке: <code>' . d_esc($appUrl) . '</code>. '
   . 'MAX сравнивает его со своей записью посимвольно, поэтому он должен совпадать '
   . 'с полем «Введите ссылку» в кабинете бота (Настройки → Мини-приложение) — '
   . 'включая то, кириллический домен там или punycode. Не совпал — ссылка считается '
   . 'чужой и открывается в браузере. Менять через <code>max_app_url</code> '
   . 'в <code>bot.config.php</code>.</p></section>';

/* ── 5. Тестовое сообщение ──────────────────────────────────────────────── */
if (isset($_GET['say']) && $_GET['say'] !== '') {
  $uid = preg_replace('/\D+/', '', (string)$_GET['say']);
  $msg = d_req($working, 'POST', '/messages', $TOKEN, array('user_id' => $uid),
               array('text' => 'Проверка связи от бота «Сфера». Если вы это видите — отправка работает.'), $auth);
  d_block('Тестовое сообщение для ' . $uid, $msg,
    'Не ушло — возможно, человек ещё не писал боту первым.');
}

/* ── 6. Журнал ──────────────────────────────────────────────────────────── */
if (isset($_GET['log'])) {
  $text = file_exists($LOG) ? (string)file_get_contents($LOG) : '';
  $tail = $text === '' ? '(журнал пуст — бот ещё ничего не получал)'
                       : implode("\n", array_slice(explode("\n", trim($text)), -60));
  echo '<section class="ok"><h2>Журнал бота</h2><pre>' . d_esc($tail) . '</pre></section>';
}
?>
</div></body></html>
