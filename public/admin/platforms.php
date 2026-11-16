<?php
/**
 * Материалы внешних площадок для кабинета.
 *
 * Данные собирает сборка сайта в admin/platforms.json, но отдавать их
 * статикой нельзя: кабинет закрыт целиком, а в списке видно, что и когда
 * компания публикует. Поэтому файл закрыт в nginx, а наружу он уходит
 * только здесь — после проверки входа.
 */
require_once __DIR__ . '/auth-lib.php';
sfera_admin_api_guard();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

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
