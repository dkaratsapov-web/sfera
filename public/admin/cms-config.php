<?php
/**
 * Конфиг Decap CMS — через PHP, а не файлом.
 *
 * `config.yml` лежал в корне сайта и отдавался кому угодно: имя
 * репозитория, рабочая ветка и вся структура контента. Секретов там нет,
 * но кабинет не должен показывать постороннему вообще ничего. Теперь файл
 * закрыт в .htaccess, а CMS берёт настройки отсюда — после проверки входа.
 */

require_once __DIR__ . '/auth-lib.php';
sfera_admin_guard();

$file = __DIR__ . '/config.yml';
if (!is_readable($file)) {
  http_response_code(404);
  exit('config.yml не найден');
}
header('Content-Type: text/yaml; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
readfile($file);
