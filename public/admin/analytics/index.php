<?php
// Раздел кабинета: вход проверяется до показа страницы, разметка лежит
// рядом в page.html, боковая панель добавляется общей оболочкой.
require_once __DIR__ . '/../shell.php';
sfera_admin_page_shell(__DIR__ . '/page.html', 'analytics');
