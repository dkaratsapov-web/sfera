<?php
/**
 * Материалы внешних площадок для кабинета.
 *
 * Данные собирает сборка сайта в admin/platforms.json, но отдавать их
 * статикой нельзя: кабинет закрыт целиком, а в списке видно, что и когда
 * компания публикует. Поэтому файл закрыт в nginx, а наружу он уходит
 * только здесь — после проверки входа.
 *
 * Два режима:
 *   без параметров          список материалов (platforms.json)
 *   ?text=<слаг>            текст одной статьи Дзена целиком
 *
 * Текст лежит отдельным файлом на каждую статью: согласовывают не
 * заголовок, а текст, но тащить все тексты в общий список — это сотни
 * килобайт на каждое открытие раздела.
 */
require_once __DIR__ . '/auth-lib.php';
sfera_admin_api_guard();

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

$slug = isset($_GET['text']) ? (string)$_GET['text'] : '';
if ($slug !== '') {
  // Слаг приходит из браузера, а значит может быть любым. Пускаем только
  // имя файла: ни слешей, ни точек, иначе параметром можно прочитать
  // чужой файл.
  if (!preg_match('~^[a-z0-9][a-z0-9-]{0,80}$~', $slug)) {
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(array('ok' => false, 'error' => 'Неверное имя статьи.'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  // Площадка указывается явно: слаги у Дзена и VC могут совпасть.
  $kind = isset($_GET['kind']) ? (string)$_GET['kind'] : 'dzen';
  if (!in_array($kind, array('dzen', 'vc', 'instagram'), true)) $kind = 'dzen';
  $f = __DIR__ . '/' . $kind . '-text/' . $slug . '.md';
  header('Content-Type: application/json; charset=utf-8');
  if (!is_readable($f)) {
    http_response_code(404);
    echo json_encode(array('ok' => false, 'error' => 'Текст статьи не собран.'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  echo json_encode(array('ok' => true, 'slug' => $slug, 'kind' => $kind,
    'text' => (string)file_get_contents($f)), JSON_UNESCAPED_UNICODE);
  exit;
}

header('Content-Type: application/json; charset=utf-8');
$f = __DIR__ . '/platforms.json';
if (!is_readable($f)) {
  // Сборка ещё не проходила после добавления раздела — честно говорим
  // об этом, а не отдаём пустой список как готовый результат.
  http_response_code(404);
  echo json_encode(array(
    'ok' => false,
    'error' => 'Список площадок не собран: он появляется при выкладке сайта.',
    'dzen' => array(), 'instagram' => array(),
  ), JSON_UNESCAPED_UNICODE);
  exit;
}
readfile($f);
