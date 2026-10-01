<?php
// Раздел админки отдаётся через PHP, чтобы проверить вход до показа страницы.
// Сама разметка лежит рядом в page.html и напрямую по HTTP не отдаётся.
require_once __DIR__ . '/../auth-lib.php';
sfera_admin_page(__DIR__ . '/page.html');
