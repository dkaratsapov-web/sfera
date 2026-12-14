<?php
/**
 * Общая оболочка админки: боковая панель с разделами.
 *
 * Раньше каждый раздел был отдельной страницей со своей полосой кнопок
 * наверху, и переходы между ними выглядели как переходы между разными
 * сайтами. Теперь панель одна и рисуется из этого файла: разделы, активный
 * пункт, профиль и выход лежат в одном месте, а страницы остаются сами
 * собой — оболочка вставляется в готовую разметку при отдаче.
 *
 * Decap (раздел «Контент») рисует свой интерфейс сам и занимает весь экран,
 * поэтому отступ под панель задаётся стилями, а не вёрсткой страницы.
 */

require_once __DIR__ . '/auth-lib.php';

/** Разделы кабинета. Порядок — от ежедневного к редкому. */
function sfera_admin_nav() {
  return array(
    array('key' => 'svodka',    'href' => '/admin/svodka/',    'title' => 'Главное',
          'icon' => 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10'),
    array('key' => 'zayavki',   'href' => '/admin/zayavki/',   'title' => 'Заявки',
          'note' => 'рабочие и спам-карантин',
          'icon' => 'M4 6h16v12H4zM4 8l8 5 8-5'),
    array('key' => 'content',   'href' => '/admin/',           'title' => 'Контент',
          'note' => 'страницы сайта',
          'icon' => 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5'),
    array('key' => 'plan',      'href' => '/admin/plan/',      'title' => 'Календарь',
          'note' => 'что и когда выходит',
          'icon' => 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4'),
    array('key' => 'max',       'href' => '/admin/max/',       'title' => 'Каналы',
          'note' => 'посты в MAX и Telegram',
          'icon' => 'M4 5h16v11H9l-5 4z'),
    array('key' => 'analytics', 'href' => '/admin/analytics/', 'title' => 'Аналитика',
          'icon' => 'M5 20V9M12 20V4M19 20v-7'),
    array('key' => 'klyuchi',   'href' => '/admin/klyuchi/',   'title' => 'Ключи',
          'icon' => 'M15 7a4 4 0 1 1-3.9 5H7v3H4v-3l3.1-3H11A4 4 0 0 1 15 7z'),
  );
}

/** Разметка панели. $active — ключ текущего раздела. */
function sfera_admin_shell_html($active = '') {
  $user = sfera_admin_user();
  $esc = function ($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); };

  $items = '';
  foreach (sfera_admin_nav() as $n) {
    $on = ($n['key'] === $active);
    // Подпись под названием: «Контент» и «Каналы» на слух одинаковы, и
    // по названию не видно, что первое про страницы сайта, а второе про
    // посты в мессенджерах. Подпись снимает вопрос без наведения мыши.
    $note = isset($n['note']) ? $n['note'] : '';
    $items .= '<a class="sfa-nav__item' . ($on ? ' is-on' : '') . '" href="' . $esc($n['href']) . '"'
            . ($on ? ' aria-current="page"' : '')
            . ($note !== '' ? ' title="' . $esc($n['title'] . ' — ' . $note) . '"' : '') . '>'
            . '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' . $esc($n['icon']) . '"/></svg>'
            . '<span class="sfa-nav__text"><b>' . $esc($n['title']) . '</b>'
            . ($note !== '' ? '<i>' . $esc($note) . '</i>' : '')
            . '</span></a>';
  }

  // Имя для подписи профиля: до собаки, чтобы не растягивать панель.
  $name = $user !== '' ? $user : 'вход не настроен';
  $short = $user !== '' ? preg_replace('/@.*$/', '', $user) : 'админ';

  return '<aside class="sfa" id="sfaPanel">'
    . '<a class="sfa__logo" href="/admin/svodka/">'
    . '<svg width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden="true">'
    . '<circle cx="16" cy="16" r="13" stroke="#ff5a1f" stroke-width="2.6"/>'
    . '<path d="M9 20c4.5-3 9.5-6 14-8" stroke="#ff5a1f" stroke-width="2.6" stroke-linecap="round"/>'
    . '</svg><span>сфера</span><b>кабинет</b></a>'
    . '<nav class="sfa-nav">' . $items . '</nav>'
    . '<div class="sfa__foot">'
    . '<a class="sfa__site" href="/" target="_blank" rel="noopener">Сайт ↗</a>'
    . '<div class="sfa__user" title="' . $esc($name) . '">'
    . '<i>' . $esc(mb_strtoupper(mb_substr($short, 0, 1))) . '</i>'
    . '<span>' . $esc($short) . '</span>'
    . '<a href="/admin/auth.php?do=out" title="Выйти">⏻</a>'
    . '</div></div></aside>'
    . '<button class="sfa-burger" id="sfaBurger" type="button" aria-label="Разделы кабинета">☰</button>'
    . '<div class="sfa-veil" id="sfaVeil" hidden></div>';
}

/**
 * Отдать страницу раздела вместе с оболочкой.
 * Вставляем ссылку на стили в <head> и панель сразу после <body>.
 */
function sfera_admin_page_shell($file, $active = '') {
  sfera_admin_guard();
  if (!is_readable($file)) { http_response_code(404); exit('Страница не найдена.'); }
  $html = (string)file_get_contents($file);

  $head = '<link rel="stylesheet" href="/admin/shell.css?v=6" />';
  if (strpos($html, '</head>') !== false) {
    $html = preg_replace('~</head>~', $head . "\n</head>", $html, 1);
  }
  $panel = sfera_admin_shell_html($active);
  if (preg_match('~<body[^>]*>~i', $html, $m)) {
    $html = preg_replace('~<body([^>]*)>~i', '<body$1 data-sfa="' . $active . '">' . "\n" . $panel, $html, 1);
  } else {
    $html = $panel . $html;
  }
  $html = str_replace('</body>', '<script src="/admin/shell.js?v=5"></script></body>', $html);

  header('Content-Type: text/html; charset=utf-8');
  header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
  header('X-Robots-Tag: noindex, nofollow');
  echo $html;
  exit;
}
