<?php
// Раздел кабинета «Ключи»: правка токенов в конфигах вне корня сайта.
// Вход проверяется до показа страницы, разметка лежит рядом в page.html.
require_once __DIR__ . '/../shell.php';
sfera_admin_page_shell(__DIR__ . '/page.html', 'klyuchi');
