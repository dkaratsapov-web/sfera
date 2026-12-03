<?php
/**
 * Лид-магниты и учёт посевов — общая часть обоих ботов.
 *
 * Зачем отдельный файл. Посев устроен так: в чужом канале выходит пост,
 * обещающий конкретный файл, человек идёт по ссылке в бота, подписывается
 * на наш канал и получает обещанное. Чтобы это работало, бот должен знать
 * две вещи: за каким файлом пришли и из какого канала. Обе приезжают
 * в стартовом коде ссылки — «budget_dirclub»: магнит и источник.
 *
 * Без кода бот не ломается: спросит кнопками, что прислать. Посев без кода
 * мы просто не сможем посчитать, и это честнее, чем записать его наугад.
 *
 * Файлы состояния лежат рядом с конфигом, ВНЕ корня сайта:
 *   bot-users.json    — кто за каким файлом пришёл (чтобы помнить до подписки);
 *   bot-seeding.json  — счётчики по кодам: сколько пришло и сколько получили.
 */

/** Адрес сайта в punycode: кириллический домен в мессенджерах ломается. */
function sfera_site($cfg) {
  return !empty($cfg['site_url'])
       ? rtrim($cfg['site_url'], '/')
       : 'https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai';
}

/**
 * Адрес страницы расчёта для MAX.
 *
 * Мини-приложение к боту намеренно не подключено: кнопка «Открыть» внизу
 * чата видна всем и всегда, то есть открывает расчёт мимо проверки
 * подписки. Поэтому расчёт отдаётся обычной ссылкой из сообщения бота,
 * а оно приходит только тому, чья подписка подтверждена.
 *
 * Раз совпадать больше не с чем, домен пишем в punycode: кириллический
 * адрес во встроенных браузерах разрешается не везде.
 */
function sfera_app_base($cfg) {
  return !empty($cfg['max_app_url'])
       ? rtrim($cfg['max_app_url'], '/') . '/'
       : sfera_site($cfg) . '/max/';
}

/** Папка с PDF — вне корня сайта, прямой ссылкой файл не скачать. */
function sfera_magnets_dir($cfg) {
  if (!empty($cfg['magnets_dir'])) return rtrim($cfg['magnets_dir'], '/');
  if (!empty($cfg['pdf_path'])) return rtrim(dirname($cfg['pdf_path']), '/');
  return dirname($_SERVER['DOCUMENT_ROOT']) . '/lead-magnets';
}

/**
 * Справочник магнитов. Ключ — то, что стоит в начале стартового кода.
 * Имя файла при отправке делаем человеческим: в загрузках у человека
 * должно лежать не «magnit-budget.pdf», а понятное название.
 */
function sfera_magnets($cfg) {
  $list = array(
    'plan' => array(
      'file'  => 'plan-rns.pdf',
      'title' => 'Пошаговый план получения разрешения на строительство',
      'as'    => 'Plan-polucheniya-RNS.pdf',
    ),
    /* Бюджет отдаём не файлом, а расчётом: считать в живом калькуляторе
       удобнее, чем вписывать цифры в PDF, а в конце есть кнопка сохранить.
       PDF рядом остаётся запасным вариантом — если страница не откроется. */
    'budget' => array(
      'kind'  => 'link',
      // В MAX открываем мини-приложение — оно под тёмную тему мессенджера
      // и считает там же, не выкидывая человека в браузер. На сайте и в
      // Telegram — обычная страница калькулятора.
      'path_url' => '/kalkulyator-byudzheta/',
      'file'  => 'magnit-budget.pdf',
      'title' => 'Бюджет объекта: расчёт по статьям',
      'as'    => 'Byudzhet-obekta-rabochiy-list.pdf',
      'btn'   => 'Открыть расчёт',
    ),
    'retail' => array(
      'file'  => 'magnit-ritejl.pdf',
      'title' => 'Стрит-ритейл с нуля: план от участка до арендатора',
      'as'    => 'Strit-riteyl-s-nulya.pdf',
    ),
    'compare' => array(
      'file'  => 'magnit-sklad-vybor.pdf',
      'title' => 'Строить, купить или арендовать: таблица сравнения',
      'as'    => 'Stroit-kupit-ili-arendovat.pdf',
    ),
    'sklad' => array(
      'file'  => 'magnit-sklad.pdf',
      'title' => 'Склад: от участка до первой паллеты',
      'as'    => 'Sklad-ot-uchastka-do-pallety.pdf',
    ),
    'shop' => array(
      'file'  => 'magnit-magazin.pdf',
      'title' => 'Магазин под ключ: из чего складывается бюджет и срок',
      'as'    => 'Magazin-pod-klyuch.pdf',
    ),
    'docs' => array(
      'file'  => 'magnit-docs.pdf',
      'title' => 'Документы на объект: чек-лист для покупки и продажи',
      'as'    => 'Dokumenty-na-obekt-cheklist.pdf',
    ),
  );
  if (!empty($cfg['magnets']) && is_array($cfg['magnets'])) {
    foreach ($cfg['magnets'] as $k => $m) {
      $list[$k] = isset($list[$k]) ? array_merge($list[$k], (array)$m) : (array)$m;
    }
  }
  $dir = sfera_magnets_dir($cfg);
  foreach ($list as $k => $m) {
    $list[$k]['key'] = $k;
    $list[$k]['kind'] = isset($m['kind']) ? $m['kind'] : 'file';
    $list[$k]['btn'] = isset($m['btn']) ? $m['btn'] : 'Открыть';
    $list[$k]['path'] = !empty($m['file']) ? $dir . '/' . $m['file'] : '';
    $hasFile = $list[$k]['path'] !== '' && is_file($list[$k]['path']);
    $hasLink = !empty($m['url']) || !empty($m['path_url']) || !empty($m['app_url']);
    // Готов тот магнит, который есть чем отдать. У ссылки файла может
    // не быть вовсе, и это не поломка.
    $list[$k]['ready'] = $list[$k]['kind'] === 'link' ? $hasLink : $hasFile;
    $list[$k]['has_file'] = $hasFile;
  }
  return $list;
}

/**
 * Ссылка магнита с метками источника. Метки те же, что ловит main.js на
 * сайте, поэтому заявка из расчёта приходит с названием канала посева —
 * и в отчёте видно не просто «пришли из MAX», а из какого именно канала.
 */
function sfera_magnet_url($cfg, $m, $platform, $source, $extra = array()) {
  $app = $platform === 'max' && !empty($m['app_url']);
  if ($app) $url = sfera_app_base($cfg);
  elseif (!empty($m['url'])) $url = $m['url'];
  elseif (!empty($m['path_url'])) $url = sfera_site($cfg) . $m['path_url'];
  else return '';
  $q = array('utm_source' => $platform, 'utm_medium' => 'posev',
             'utm_campaign' => $source !== '' ? $source : 'bez-koda',
             'utm_content' => $m['key']);
  if (is_array($extra)) {
    foreach ($extra as $ek => $ev) {
      if ($ev !== '' && $ev !== null) $q[$ek] = $ev;
    }
  }
  return $url . (strpos($url, '?') === false ? '?' : '&') . http_build_query($q);
}

/** Магнит по умолчанию: с ним бот работал до посевов, им и остаётся. */
function sfera_magnet_default($cfg) {
  return !empty($cfg['magnet_default']) ? (string)$cfg['magnet_default'] : 'plan';
}

/**
 * Разбор стартового кода «магнит_источник». Источник необязателен: ссылка
 * с сайта или из нашего же канала приходит без него, и это нормально.
 */
function sfera_code_parse($code) {
  $code = trim((string)$code);
  $code = preg_replace('/^\/start\s+/u', '', $code);
  $code = mb_strtolower($code, 'UTF-8');
  if ($code === '') return array('magnet' => '', 'source' => '');

  // Известные ключи магнитов: если код начинается с одного из них, отделяем хвост как источник.
  $known = array('budget', 'plan', 'retail', 'compare', 'sklad', 'shop', 'docs');
  if (preg_match('/^([a-z0-9]{2,16})(?:[_\-](.+))?$/u', $code, $m) && in_array($m[1], $known, true)) {
    $src = isset($m[2]) ? trim($m[2]) : '';
    $src = preg_replace('/[^\p{L}\p{N}_\-\.]+/u', '-', $src);
    $src = trim((string)$src, '-_.');
    if (mb_strlen($src, 'UTF-8') > 48) $src = mb_substr($src, 0, 48, 'UTF-8');
    return array('magnet' => $m[1], 'source' => $src);
  }

  // Если в посеве указали только имя канала без префикса «budget_» — не теряем источник.
  $clean = preg_replace('/[^\p{L}\p{N}_\-\.]+/u', '-', $code);
  $clean = trim((string)$clean, '-_.');
  if ($clean !== '') {
    if (mb_strlen($clean, 'UTF-8') > 48) $clean = mb_substr($clean, 0, 48, 'UTF-8');
    return array('magnet' => 'budget', 'source' => $clean);
  }
  return array('magnet' => '', 'source' => '');
}

/** Чтение небольшого JSON-состояния рядом с конфигом. */
function sfera_state_path($name) {
  return dirname($_SERVER['DOCUMENT_ROOT']) . '/' . $name;
}

function sfera_state_read($name) {
  $f = sfera_state_path($name);
  if (!is_file($f)) return array();
  $j = json_decode((string)@file_get_contents($f), true);
  return is_array($j) ? $j : array();
}

function sfera_state_write($name, $data) {
  @file_put_contents(sfera_state_path($name), json_encode($data, JSON_UNESCAPED_UNICODE), LOCK_EX);
}

/**
 * Память о пришедшем. Между переходом по ссылке и нажатием «проверить
 * подписку» человек уходит подписываться — если не запомнить, за каким
 * файлом он шёл, вернётся он уже «ниоткуда» и получит не то.
 */
function sfera_user_set($platform, $uid, $fields) {
  $all = sfera_state_read('bot-users.json');
  $k = $platform . ':' . $uid;
  $was = isset($all[$k]) ? $all[$k] : array();
  $all[$k] = array_merge($was, $fields, array('at' => date('c')));
  // Файл не должен расти бесконечно: держим последние две тысячи.
  if (count($all) > 2000) $all = array_slice($all, -2000, null, true);
  sfera_state_write('bot-users.json', $all);
}

function sfera_user_get($platform, $uid) {
  $all = sfera_state_read('bot-users.json');
  $k = $platform . ':' . $uid;
  return isset($all[$k]) ? $all[$k] : array();
}

/**
 * Учёт посевов. Считаем два события: «пришёл по ссылке» и «получил файл».
 * Их отношение и есть ответ на вопрос, стоил ли канал своих денег, —
 * просмотры в чужом канале об этом не говорят ничего.
 */
function sfera_seed_hit($platform, $source, $magnet, $event, $uid = '') {
  // Считаем ВСЕ входящие, включая переходы без кода (попадут в строку «bez-koda»).
  $all = sfera_state_read('bot-seeding.json');
  $k = $platform . '/' . ($source !== '' ? $source : 'без-кода') . '/' . ($magnet !== '' ? $magnet : '—');
  if (!isset($all[$k])) {
    $all[$k] = array('platform' => $platform, 'source' => $source, 'magnet' => $magnet,
                     'start' => 0, 'sent' => 0, 'clicks' => 0, 'seen' => array(),
                     'first' => date('c'), 'last' => '');
  }
  if (!isset($all[$k]['clicks'])) $all[$k]['clicks'] = $all[$k]['start'];
  if (!isset($all[$k]['seen']) || !is_array($all[$k]['seen'])) $all[$k]['seen'] = array();

  if ($event === 'start') {
    $all[$k]['clicks']++;
    /* Людей считаем по одному разу. Один человек легко нажимает ссылку
       дважды — с телефона и с компьютера, — и если считать нажатия,
       отдача канала окажется завышенной ровно на эту разницу. Нажатия
       тоже храним: по ним видно, насколько пост переоткрывают. */
    $u = (string)$uid;
    if ($u === '' || !in_array($u, $all[$k]['seen'], true)) {
      $all[$k]['start']++;
      if ($u !== '') $all[$k]['seen'][] = $u;
      if (count($all[$k]['seen']) > 2000) $all[$k]['seen'] = array_slice($all[$k]['seen'], -2000);
    }
  }
  if ($event === 'sent') $all[$k]['sent']++;
  $all[$k]['last'] = date('c');
  sfera_state_write('bot-seeding.json', $all);
}
