<?php
/**
 * Приёмник событий MAX, который только запоминает номера чатов.
 *
 * Зачем отдельный файл. Номер канала в MAX взять негде: метод «список
 * чатов» площадка убрала, на экране «Информация о канале» числа нет.
 * Остаются события — но у бота, которым публикуем, вебхук может уже вести
 * в чужой обработчик (у нас так и было: Яндекс Облако). Переставлять его
 * на max2.php нельзя дважды: во-первых, сломается то, что работает в
 * облаке, во-вторых, max2 — консультант, он начнёт отвечать людям чужим
 * токеном.
 *
 * Поэтому здесь приёмник, который ничего не отвечает и ничего не шлёт:
 * принял событие, запомнил chat_id, закрыл соединение. MAX разрешает
 * несколько подписок, так что этот адрес добавляется рядом с имеющимся,
 * не трогая его.
 *
 * Адрес: /bot/max-collect.php?s=<max_collect_secret из bot.config.php>
 * Пустой секрет означает «не принимать»: открытый приёмник позволил бы
 * кому угодно засорять список чатов.
 */

require_once __DIR__ . '/magnets.php';   // sfera_state_read/write
require_once __DIR__ . '/notify.php';    // sfera_seen_chat
require_once __DIR__ . '/post.php';      // sfera_post_cfg

$cfg = sfera_post_cfg();
$secret = isset($cfg['max_collect_secret']) ? (string)$cfg['max_collect_secret'] : '';
$got = isset($_GET['s']) ? (string)$_GET['s'] : '';

header('Content-Type: application/json; charset=utf-8');
if ($secret === '' || !hash_equals($secret, $got)) {
  http_response_code(403);
  echo '{"ok":false}';
  exit;
}

echo '{"ok":true}';
if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();

$raw = file_get_contents('php://input', false, null, 0, 300000);
$update = json_decode((string)$raw, true);
if (!is_array($update)) exit;

sfera_seen_chat($update);
