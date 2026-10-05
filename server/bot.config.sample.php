<?php
/**
 * ОБРАЗЕЦ конфига для ботов (Telegram + MAX).
 *
 * Куда положить: в ДОМАШНЮЮ папку на Beget, НА ОДИН УРОВЕНЬ ВЫШЕ корня сайта,
 * рядом с lead.config.php. Итоговое имя файла — bot.config.php (без .sample).
 * Например, если корень сайта: /home/u12345/proektirovanie-pod-klyuch.rf/public_html
 * то путь к конфигу:            /home/u12345/proektirovanie-pod-klyuch.rf/bot.config.php
 *
 * Этот файл НЕ должен попадать в git и НЕ должен лежать в корне сайта.
 */
return array(
  // ===================== Telegram =====================
  'tg_token'           => 'ВСТАВЬТЕ_ТОКЕН_ОТ_BOTFATHER',      // 123456:AA...
  'tg_channel'         => '@ProektSfera',                     // @username канала ИЛИ числовой -100xxxxxxxxxx
  'tg_channel_url'     => 'https://t.me/ProektSfera',
  'tg_webhook_secret'  => 'ПРИДУМАЙТЕ_СЛУЧАЙНУЮ_СТРОКУ_32+',   // тот же передать в setWebhook (secret_token)

  // ===================== MAX ===========================
  'max_token'          => 'ВСТАВЬТЕ_ТОКЕН_MAX_БОТА',
  'max_chat_id'        => '',                                 // числовой id канала в MAX (см. инструкцию)
  'max_channel_url'    => 'https://max.ru/join/j13ka_jgcGihHoYc5Y40kgrVJoskLXqreTKbJA2M5J4',
  'max_api_base'       => 'https://botapi.max.ru',            // сверьте с dev.max.ru при необходимости
  'max_delivery'       => 'file',                             // 'file' — файлом; 'link' — ссылкой (нужен pdf_url)
  'max_webhook_secret' => 'ПРИДУМАЙТЕ_СЛУЧАЙНУЮ_СТРОКУ_32+',   // добавить в URL вебхука как ?s=...
  // Ключ для экрана диагностики /bot/max.php?diag=<ключ>: он показывает,
  // что отвечает API, какие каналы видит бот и виден ли в них человек.
  // Пустое значение выключает диагностику целиком.
  'max_diag_key'       => 'ПРИДУМАЙТЕ_СЛУЧАЙНУЮ_СТРОКУ_32+',
  'max_debug'          => false,                              // true — писать в журнал все ответы API

  // ===================== Общее =========================
  // Папка с PDF лид-магнитов ВНЕ корня сайта: файлы никто не скачает напрямую,
  // а бот выдаёт тот, за которым человек пришёл по ссылке из поста посева.
  // Имена файлов — как в public/bot/magnets.php (там же их названия).
  'magnets_dir'        => '/home/USER/lead-magnets',
  // Что выдавать, когда код в ссылке не пришёл, а выбор человек не сделал.
  'magnet_default'     => 'plan',

  // Абсолютный путь к PDF ВНЕ корня сайта (файл никто не скачает напрямую):
  'pdf_path'           => '/home/USER/lead-magnets/plan-rns.pdf',
  // Запасной способ выдачи (ссылкой). Заполните, если хотите фолбэк или max_delivery='link':
  'pdf_url'            => '',
);
