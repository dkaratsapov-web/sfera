<?php
// Общая отправка заявок: лог вне корня сайта + e-mail + MAX + Telegram.
// Подключается приёмом форм (lead.php) и чат-ассистентом (chat.php),
// чтобы формат уведомлений и настройки были в одном месте.
// Секреты (токены, почта) НЕ здесь, а в <домашняя папка>/lead.config.php ВНЕ корня сайта.

if (!function_exists('sfera_lead_config')) {

/** Читает конфиг вне корня сайта и подставляет несекретные значения по умолчанию. */
function sfera_lead_config() {
  $cfgPath = dirname($_SERVER['DOCUMENT_ROOT']) . '/lead.config.php';
  $cfg = file_exists($cfgPath) ? (include $cfgPath) : array();
  if (!is_array($cfg)) $cfg = array();
  // Значения по умолчанию для почты (не секретны). Заявки на почту работают сразу.
  if (empty($cfg['mail_to']))    $cfg['mail_to']    = 'sfera-vitamin@yandex.ru';
  if (empty($cfg['mail_from']))  $cfg['mail_from']  = 'zayavka@xn-----6kchmccvcqimtidgflhe4b3i2g.xn--p1ai';
  if (empty($cfg['tg_chat_id'])) $cfg['tg_chat_id'] = '-5596867756';
  // ТОКЕН Telegram-бота в коде НЕ хранится (безопасность). Берётся ТОЛЬКО из
  // lead.config.php ВНЕ корня сайта: 'tg_token' => '...'.
  // Если токена нет — заявки в Telegram просто не отправляются, почта продолжает работать.
  return $cfg;
}

/**
 * Человекочитаемое имя формы из её ключа: «rns-warehouse-final» →
 * «РНС склада · заявка на расчёт». Нужно, чтобы в Telegram было видно,
 * с какой страницы и с какого блока пришла заявка, а не сырой идентификатор.
 */
function sfera_form_title($key) {
  if ($key === '') return 'Заявка';
  $objects = array(
    'warehouse' => 'склад', 'shop' => 'магазин', 'factory' => 'производство',
    'service-station' => 'автосервис', 'service' => 'автосервис', 'office' => 'офис',
    'hotel' => 'отель', 'design' => 'проектирование',
  );
  $cities = array(
    'klin' => 'Клин', 'istra' => 'Истра', 'lyubertsy' => 'Люберцы', 'egorievsk' => 'Егорьевск',
    'kashin' => 'Кашин', 'chehov' => 'Чехов', 'solnechnogorsk' => 'Солнечногорск',
    'kolyubakino' => 'Колюбакино',
  );
  $spots = array(
    'hero' => 'первый экран', 'price' => 'блок цен', 'stages' => 'этапы работы',
    'final' => 'заявка на расчёт', 'types' => 'типы объектов', 'checks' => 'что проверяют',
    'steps' => 'этапы получения', 'terms' => 'сроки', 'audit' => 'анализ участка',
    'callback' => 'обратный звонок', 'hub' => 'хаб направлений',
  );
  $rns = false;
  $k = $key;
  if (strpos($k, 'rns-') === 0) { $rns = true; $k = substr($k, 4); }

  $where = '';
  foreach ($spots as $suffix => $ru) {
    if (substr($k, -strlen($suffix) - 1) === '-' . $suffix || $k === $suffix) {
      $where = $ru;
      $k = ($k === $suffix) ? '' : substr($k, 0, -strlen($suffix) - 1);
      break;
    }
  }

  $what = '';
  if ($k !== '') {
    if (isset($cities[$k])) $what = $cities[$k];
    elseif (isset($objects[$k])) $what = $objects[$k];
    else $what = $k;
  }

  if ($rns) $what = $what === '' ? 'получение РНС' : 'РНС · ' . $what;
  if ($what === '' && $where === '') return $key;
  $out = $what === '' ? $where : $what . ($where ? ' · ' . $where : '');
  return mb_strtoupper(mb_substr($out, 0, 1), 'UTF-8') . mb_substr($out, 1, null, 'UTF-8');
}

/**
 * Отправка в Telegram одним сообщением с вложенным файлом. Нужна для итогов
 * диалога в чате: переписка уходит отдельным .txt, а карточка заявки — подписью
 * к нему. Иначе длинный диалог либо режется, либо распухает в ленте.
 * Тело multipart собирается вручную, чтобы работал и запасной путь без curl.
 */
function sfera_tg_document($cfg, $caption, $filename, $content) {
  if (empty($cfg['tg_token']) || empty($cfg['tg_chat_id'])) return false;
  $api = !empty($cfg['tg_api']) ? rtrim($cfg['tg_api'], '/') : 'https://api.telegram.org';
  $url = $api . '/bot' . $cfg['tg_token'] . '/sendDocument';
  $b = '----sfera' . md5(uniqid('', true));
  $eol = "\r\n";
  $body = '';
  foreach (array('chat_id' => (string)$cfg['tg_chat_id'], 'caption' => $caption,
                 'parse_mode' => 'HTML', 'disable_web_page_preview' => 'true') as $k => $v) {
    $body .= '--' . $b . $eol . 'Content-Disposition: form-data; name="' . $k . '"' . $eol . $eol . $v . $eol;
  }
  $body .= '--' . $b . $eol
        . 'Content-Disposition: form-data; name="document"; filename="' . $filename . '"' . $eol
        . 'Content-Type: text/plain; charset=utf-8' . $eol . $eol
        . $content . $eol
        . '--' . $b . '--' . $eol;
  $type = 'multipart/form-data; boundary=' . $b;

  if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt_array($ch, array(
      CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body,
      CURLOPT_HTTPHEADER => array('Content-Type: ' . $type),
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_CONNECTTIMEOUT => 3,
      CURLOPT_TIMEOUT => 5,
    ));
    $res = curl_exec($ch);
    $ok = ($res !== false && curl_getinfo($ch, CURLINFO_HTTP_CODE) == 200 && strpos((string)$res, '"ok":true') !== false);
    curl_close($ch);
    return $ok;
  }
  if (ini_get('allow_url_fopen')) {
    $res = @file_get_contents($url, false, stream_context_create(array('http' => array(
      'method' => 'POST', 'header' => 'Content-Type: ' . $type . "\r\n",
      'content' => $body, 'timeout' => 5, 'ignore_errors' => true))));
    $j = json_decode((string)$res, true);
    if (isset($j['ok']) && $j['ok']) return true;
  }
  return false;
}

/** Собирает и рассылает уведомление о заявке. Ничего не выводит. */
function sfera_lead_send($cfg, $data) {
  date_default_timezone_set('Europe/Moscow');

  // Обрезка длины полей и удаление переводов строк (защита от инъекций).
  $clean = function ($v) {
    $v = is_scalar($v) ? (string)$v : json_encode($v, JSON_UNESCAPED_UNICODE);
    $v = str_replace(array("\r", "\n"), ' ', $v);
    return mb_substr(trim($v), 0, 500);
  };
  $esc = function ($s) { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); };

  // Человекочитаемые названия форм
  $formNames = array(
    'hero'     => 'Быстрая заявка (главный экран)',
    'lead'     => 'Заявка — кнопка «Оставить заявку»',
    'services' => 'Заявка из блока «Услуги»',
    'types'    => 'Заявка из блока «Типы объектов»',
    'audit'    => 'Бесплатный анализ участка',
    'final'    => 'Заявка на расчёт проекта',
    'quiz'     => 'Заявка после квиза',
    'project-price' => 'Калькулятор проектирования · отправлен расчёт',
    'project-contact' => 'Калькулятор проектирования · обратный звонок',
    'calc-budget' => 'Калькулятор бюджета · проверить расчёт',
    'max-miniapp' => 'MAX · расчёт из мини-приложения',
    'case'     => 'Запрос по проекту (портфолио)',
    'lead-catcher' => '🎯 Ловец лидов (авто-консультация, 90 сек)',
    'klin-hero'  => 'Клин · Бесплатная консультация (первый экран)',
    'klin-types' => 'Клин · Заявка из блока «Типы объектов»',
    'klin-final' => 'Клин · Заявка на расчёт',
    'chat'       => '💬 Чат-ассистент на сайте',
    'chat-dialog' => '💬 Диалог в чате (итог)',
    'voprosy'    => 'Вопросы и ответы · форма внизу страницы',
    'contacts'   => 'Страница контактов',
    'contacts-callback' => 'Контакты · обратный звонок',
    'design-hub' => 'Хаб направлений проектирования',
    'uslugi-head' => 'Услуги — форма вверху страницы',
    'uslugi-hub' => 'Услуги — форма внизу страницы',
    'max-bot'    => '🤖 Бот-консультант в MAX',
  );
  $formKey  = isset($data['form']) ? (string)$data['form'] : '';
  $formName = isset($formNames[$formKey]) ? $formNames[$formKey] : sfera_form_title($formKey);

  // Основные поля (иконка, подпись, значение)
  $fields = array();
  $fmap = array(
    'name'   => array('👤', 'Имя'),
    'phone'  => array('📞', 'Телефон'),
    'object' => array('🏗', 'Объект'),
    'area'   => array('📐', 'Площадь'),
    'egrn'   => array('📄', 'Выписка ЕГРН'),
    'time'   => array('⏰', 'Удобное время'),
  );
  foreach ($fmap as $k => $m) { if (!empty($data[$k])) $fields[] = array($m[0], $m[1], $clean($data[$k])); }
  if (!empty($data['answers'])) $fields[] = array('📝', 'Ответы квиза', mb_substr(json_encode($data['answers'], JSON_UNESCAPED_UNICODE), 0, 1000));

  // Доп. данные (форма, страница, источник, UTM, дата)
  $page = !empty($data['page']) ? $clean($data['page']) : '/';
  $meta = array();
  $meta[] = array('📋', 'Форма', $formName);
  $meta[] = array('🔗', 'Страница', 'https://проектирование-под-ключ.рф' . $page);
  if (!empty($data['referrer'])) $meta[] = array('↩️', 'Источник перехода', $clean($data['referrer']));
  foreach (array('utm_source','utm_medium','utm_campaign','utm_content','utm_term','yclid','ysclid','gclid') as $u) {
    if (!empty($data[$u])) $meta[] = array('🎯', $u, $clean($data[$u]));
  }
  // Первый источник приходит только когда он отличается от последнего:
  // видно, какой канал человека привёл, даже если заявку закрыл другой.
  if (!empty($data['ym_client_id'])) {
    $meta[] = array('🆔', 'Номер в Метрике', $clean($data['ym_client_id']));
  }
  if (!empty($data['first_source'])) {
    $meta[] = array('🌱', 'Впервые пришёл с', $clean($data['first_source']));
  }
  // Расчёт из калькулятора или мини-приложения — чтобы менеджер видел цифры
  // сразу, а не выспрашивал их заново.
  if (!empty($data['raschet'])) {
    $meta[] = array('🧮', 'Расчёт', $clean(mb_substr((string)$data['raschet'], 0, 900)));
  }
  $meta[] = array('🕐', 'Дата', date('d.m.Y H:i'));

  // Переписка с ассистентом — отдельным блоком, она длиннее обычного поля.
  $dialog = '';
  if (!empty($data['dialog'])) {
    $d = is_scalar($data['dialog']) ? (string)$data['dialog'] : json_encode($data['dialog'], JSON_UNESCAPED_UNICODE);
    $dialog = mb_substr(trim($d), 0, 2500);
  }
  // Полная расшифровка диалога: в Telegram уходит вложенным файлом, в почту и
  // лог — текстом. Так в чате остаётся одна карточка вместо простыни реплик.
  $dialogFile = !empty($data['dialog_file']) ? (string)$data['dialog_file'] : '';
  $dialogName = !empty($data['dialog_name']) ? preg_replace('/[^A-Za-z0-9._-]/', '', (string)$data['dialog_name']) : '';
  if ($dialogFile !== '' && $dialogName === '') $dialogName = 'dialog.txt';

  //Плоский текст (e-mail + лог)
  $plain = array('Новая заявка с сайта', '');
  foreach ($fields as $f) $plain[] = $f[1] . ': ' . $f[2];
  $plain[] = '';
  foreach ($meta as $m) $plain[] = $m[1] . ': ' . $m[2];
  if ($dialog !== '') { $plain[] = ''; $plain[] = $dialog; }
  if ($dialogFile !== '') { $plain[] = ''; $plain[] = 'Переписка с ассистентом:'; $plain[] = $dialogFile; }
  $text = implode("\n", $plain);

  // HTML-версия для Telegram
  $html = "🔔 <b>Новая заявка с сайта</b>\n";
  foreach ($fields as $f) $html .= "\n" . $f[0] . ' <b>' . $esc($f[1]) . ':</b> ' . $esc($f[2]);
  $html .= "\n";
  foreach ($meta as $m) $html .= "\n" . $m[0] . ' <b>' . $esc($m[1]) . ':</b> ' . $esc($m[2]);
  if ($dialog !== '') $html .= "\n\n💬 " . $esc($dialog);
  if ($dialogFile !== '') $html .= "\n\n📎 <b>Переписка — во вложенном файле.</b>";

  // Safety-net: пишем заявку в лог ВНЕ корня сайта (на случай сбоя почты/мессенджеров).
  @file_put_contents(dirname($_SERVER['DOCUMENT_ROOT']) . '/leads.log',
    '[' . date('Y-m-d H:i:s') . '] ' . str_replace("\n", ' | ', $text) . "\n", FILE_APPEND | LOCK_EX);

  // 1) E-mail
  if (!empty($cfg['mail_to'])) {
    $subject = '=?UTF-8?B?' . base64_encode('Новая заявка с сайта — ' . $formName) . '?=';
    $from = !empty($cfg['mail_from']) ? $cfg['mail_from'] : ('zayavka@' . (isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : 'localhost'));
    $headers  = "MIME-Version: 1.0\r\n";
    $headers .= "Content-Type: text/plain; charset=UTF-8\r\n";
    $headers .= 'From: =?UTF-8?B?' . base64_encode('Сайт «Сфера»') . '?= <' . $from . ">\r\n";
    $headers .= 'Reply-To: ' . $from . "\r\n";
    // -f (envelope sender) резко повышает доставляемость на Яндекс/Mail с хостинга Beget.
    @mail($cfg['mail_to'], $subject, $text, $headers, '-f' . $from);
  }

  // 2) MAX (бот)
  if (!empty($cfg['max_token']) && !empty($cfg['max_chat_id'])) {
    $api = isset($cfg['max_api']) ? $cfg['max_api'] : 'https://botapi.max.ru';
    $url = $api . '/messages?access_token=' . urlencode($cfg['max_token']) . '&chat_id=' . urlencode($cfg['max_chat_id']);
    if (function_exists('curl_init')) {
      $ch = curl_init($url);
      curl_setopt_array($ch, array(
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => array('Content-Type: application/json'),
        CURLOPT_POSTFIELDS => json_encode(array('text' => $text), JSON_UNESCAPED_UNICODE),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
      ));
      curl_exec($ch);
      curl_close($ch);
    }
  }

  // 3) Telegram (бот). Токен от @BotFather, chat_id — личный чат/группа/канал.
  // Отправка через curl, а если он недоступен/не сработал — через file_get_contents.
  if (!empty($cfg['tg_token']) && !empty($cfg['tg_chat_id'])) {
    // Есть расшифровка диалога — уходит одним сообщением с вложением: карточка
    // заявки становится подписью к файлу. Подпись в Telegram ограничена
    // 1024 знаками, поэтому при перекосе режем по границе строки: теги в
    // карточке не переносятся между строками, разметка остаётся целой.
    if ($dialogFile !== '') {
      $cap = $html;
      if (mb_strlen($cap, 'UTF-8') > 1024) {
        $cap = mb_substr($cap, 0, 1020, 'UTF-8');
        $cut = mb_strrpos($cap, "\n", 0, 'UTF-8');
        if ($cut !== false) $cap = mb_substr($cap, 0, $cut, 'UTF-8');
        $cap .= "\n…";
      }
      if (sfera_tg_document($cfg, $cap, $dialogName, $dialogFile)) return;
      // Файл не ушёл — не теряем заявку, отправляем обычным сообщением.
    }
    // Адрес API вынесен в конфиг: по умолчанию Telegram, но можно указать свой
    // (прокси на стороне хостинга или заглушку для проверки отправки).
    $tgApi = !empty($cfg['tg_api']) ? rtrim($cfg['tg_api'], '/') : 'https://api.telegram.org';
    $url = $tgApi . '/bot' . $cfg['tg_token'] . '/sendMessage';
    $post = http_build_query(array(
      'chat_id' => $cfg['tg_chat_id'],
      'text' => $html,
      'parse_mode' => 'HTML',
      'disable_web_page_preview' => 'true',
    ));
    $done = false;
    if (function_exists('curl_init')) {
      $ch = curl_init($url);
      curl_setopt_array($ch, array(
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $post,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 4,
      ));
      $res = curl_exec($ch);
      $done = ($res !== false && curl_getinfo($ch, CURLINFO_HTTP_CODE) == 200 && strpos((string)$res, '"ok":true') !== false);
      curl_close($ch);
    } elseif (ini_get('allow_url_fopen')) {
      $r = @file_get_contents($url, false, stream_context_create(array('http' => array(
        'method' => 'POST',
        'header' => "Content-Type: application/x-www-form-urlencoded\r\n",
        'content' => $post,
        'timeout' => 4,
      ))));
      $done = ($r !== false && strpos((string)$r, '"ok":true') !== false);
    }

    // Telegram не ответил — складываем заявку в очередь, её заберёт и
    // отправит GitHub Actions. На reg.ru api.telegram.org закрыт со
    // стороны дата-центра, и без этого заявки пропадали молча: php
    // отвечал «принято», а сообщение не уходило никуда.
    if (!$done) sfera_lead_queue($cfg, $html);
  }
}

/**
 * Отложить заявку, которую не удалось отправить.
 *
 * Пишем готовый текст, а не исходные поля: отправлять будет сторона,
 * которая про формат заявки ничего не знает. Имя файла — время с
 * точностью до микросекунд, чтобы две заявки в одну секунду не затёрли
 * друг друга.
 */
function sfera_lead_queue($cfg, $html) {
  $dir = dirname($_SERVER['DOCUMENT_ROOT']) . '/lead-queue';
  if (!is_dir($dir)) @mkdir($dir, 0775, true);
  if (!is_dir($dir)) return false;
  $name = date('Y-m-d_His') . '_' . substr(md5(uniqid('', true)), 0, 6) . '.json';
  $data = json_encode(array(
    'at'      => date('c'),
    'chat_id' => isset($cfg['tg_chat_id']) ? (string)$cfg['tg_chat_id'] : '',
    'text'    => $html,
  ), JSON_UNESCAPED_UNICODE);
  return @file_put_contents($dir . '/' . $name, $data, LOCK_EX) !== false;
}

}
