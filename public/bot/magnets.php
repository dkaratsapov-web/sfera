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
    'budget' => array(
      'file'  => 'magnit-budget.pdf',
      'title' => 'Бюджет объекта: рабочий лист расчёта',
      'as'    => 'Byudzhet-obekta-rabochiy-list.pdf',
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
    $list[$k]['path'] = $dir . '/' . $m['file'];
    $list[$k]['ready'] = is_file($list[$k]['path']);
  }
  return $list;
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
  $code = strtolower(trim((string)$code));
  $code = preg_replace('/^\/start\s+/', '', $code);
  if (!preg_match('/^([a-z0-9]{2,16})(?:[_\-]([a-z0-9\-]{2,24}))?$/', $code, $m)) {
    return array('magnet' => '', 'source' => '');
  }
  return array('magnet' => $m[1], 'source' => isset($m[2]) ? $m[2] : '');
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
function sfera_seed_hit($platform, $source, $magnet, $event) {
  if ($source === '' && $magnet === '') return;
  $all = sfera_state_read('bot-seeding.json');
  $k = $platform . '/' . ($source !== '' ? $source : 'без-кода') . '/' . ($magnet !== '' ? $magnet : '—');
  if (!isset($all[$k])) {
    $all[$k] = array('platform' => $platform, 'source' => $source, 'magnet' => $magnet,
                     'start' => 0, 'sent' => 0, 'first' => date('c'), 'last' => '');
  }
  if ($event === 'start') $all[$k]['start']++;
  if ($event === 'sent')  $all[$k]['sent']++;
  $all[$k]['last'] = date('c');
  sfera_state_write('bot-seeding.json', $all);
}
