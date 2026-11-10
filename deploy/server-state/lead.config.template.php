<?php
// Конфиг «Сферы». Лежит ВЫШЕ корня сайта: /var/www/sfera/lead.config.php
// Код ищет его как dirname(DOCUMENT_ROOT) . '/lead.config.php'.
//
// Пустое значение = функция выключена, сайт при этом работает.
// Поэтому заполнять можно по частям, начиная с заявок.
//
// ПРАВИТЬ НА СЕРВЕРЕ (nano), а не в Блокноте Windows: тот добавляет
// метку BOM, из-за неё формы начинают возвращать битый ответ, и в самом
// файле этого не видно.

return array(

  // ─── 1. ЗАЯВКИ С ФОРМ. Без этого не работает главное ───
  // Токен бота: @BotFather → /mybots → выбрать бота → API Token
  'tg_token'      => '',
  // Куда слать заявки. Узнать свой id: написать боту @userinfobot
  'tg_chat_id'    => '',
  'mail_to'       => 'sfera.eng@yandex.ru',
  'mail_from'     => 'zayavka@xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai',
  'phone'         => '+7 (910) 531-95-08',
  'site_url'      => 'https://xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai',
  'lead_throttle' => 15,

  // ─── 2. ВХОД В КАБИНЕТ /admin/ ───
  // Яндекс OAuth: oauth.yandex.ru → ваше приложение → ID и пароль.
  // Redirect URI должен быть https://домен/admin/auth.php
  'ya_client_id'     => '',
  'ya_client_secret' => '',
  'ya_allowed'       => array('d.karatsapov@yandex.ru'),
  // Любая длинная случайная строка, придумайте сами
  'ya_cookie_secret' => '',

  // ─── 3. ЧАТ-АССИСТЕНТ НА САЙТЕ ───
  // Яндекс Облако → сервисный аккаунт → API-ключ. Старый посмотреть
  // нельзя, выпускается новый.
  'yagpt_key'        => '',
  'yagpt_folder'     => '',
  'yagpt_model'      => 'yandexgpt-lite',
  'chat_daily_limit' => 25,
  // Секрет вебхука «ответ менеджера из Telegram». Придумайте строку и
  // пропишите её же при настройке вебхука.
  'tg_hook_secret'   => '',

  // ─── 4. АНАЛИТИКА РЕКЛАМЫ ───
  // ВАЖНО: значение должно совпадать с секретом ANALYTICS_KEY в GitHub.
  // Посмотреть старое нельзя — задайте новое и обновите секрет.
  'analytics_key'   => '',
  'direct_token'    => '',
  'direct_login'    => '',
  'metrika_token'   => '',
  'metrika_counter' => '',
  'webmaster_token' => '',
  'webmaster_host'  => '',

  // ─── 5. ДИАГНОСТИКА ───
  'max_diag_key' => '',
);
