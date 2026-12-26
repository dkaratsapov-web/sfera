<?php
/**
 * Отправка готового поста в канал: MAX и Telegram.
 *
 * Вынесено отдельно от ботов, потому что пользуются этим трое: публикатор
 * по расписанию, админка (кнопка «Опубликовать сейчас») и бот-консультант,
 * когда владелец просит выложить пост немедленно. Держать один и тот же
 * код в трёх местах — верный способ получить три разных поведения.
 *
 * Токены берутся из bot.config.php вне корня сайта.
 */

if (!function_exists('sfera_post_cfg')) {

function sfera_post_cfg() {
  static $cfg = null;
  if ($cfg !== null) return $cfg;
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : dirname(dirname(__DIR__));
  $p = dirname($root) . '/bot.config.php';
  $cfg = is_readable($p) ? include $p : array();
  if (!is_array($cfg)) $cfg = array();
  return $cfg;
}

/** Журнал публикатора — рядом с журналом бота, вне корня сайта. */
function sfera_post_log($label, $data = null) {
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : dirname(dirname(__DIR__));
  $f = dirname($root) . '/max-publisher.log';
  $line = date('Y-m-d H:i:s') . '  ' . $label;
  if ($data !== null) $line .= '  ' . (is_string($data) ? $data : json_encode($data, JSON_UNESCAPED_UNICODE));
  @file_put_contents($f, $line . "\n", FILE_APPEND);
  if (@filesize($f) > 512000) { $t = @file($f); if ($t) @file_put_contents($f, implode('', array_slice($t, -1500))); }
}

/**
 * Какой токен публикует в MAX. Второй бот — консультант, админом канала
 * может быть любой из них, поэтому токен публикации задаётся отдельно
 * и только при его отсутствии берётся общий.
 */
function sfera_post_max_token($cfg) {
  if (!empty($cfg['max_post_token'])) return (string)$cfg['max_post_token'];
  if (!empty($cfg['max2_token'])) return (string)$cfg['max2_token'];
  return isset($cfg['max_token']) ? (string)$cfg['max_token'] : '';
}

/* Токен Telegram может лежать в двух конфигах: в bot.config.php — у
   публикатора, в lead.config.php — у заявок и чата. Бот обычно один и тот
   же, и раздел «Ключи» пишет его в lead. Без этого фолбэка выходило так:
   токен вписан, в кабинете он виден, а публикация падает «нет токена». */
function sfera_post_tg_token($cfg) {
  if (!empty($cfg['tg_token'])) return (string)$cfg['tg_token'];
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : dirname(dirname(__DIR__));
  $p = dirname($root) . '/lead.config.php';
  $lead = is_readable($p) ? include $p : array();
  if (is_array($lead) && !empty($lead['tg_token'])) return (string)$lead['tg_token'];
  return '';
}

function sfera_post_max_base($cfg) {
  return !empty($cfg['max_api_base']) ? rtrim($cfg['max_api_base'], '/') : 'https://botapi.max.ru';
}

/** Запрос к MAX. Токен — заголовком: параметр в адресе площадка отклоняет. */
function sfera_post_req($token, $method, $url, $body = null, $multipart = false) {
  $headers = array('Authorization: ' . $token);
  $ch = curl_init($url);
  curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
  curl_setopt($ch, CURLOPT_TIMEOUT, 40);
  curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
  if ($body !== null) {
    if ($multipart) {
      // Пустой Expect обязателен: curl при загрузке файла шлёт
      // «Expect: 100-continue», и сервер, который на это не отвечает,
      // держит соединение до таймаута — картинка не уходит вовсе.
      $headers[] = 'Expect:';
      curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    } else {
      $headers[] = 'Content-Type: application/json';
      curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
    }
  }
  curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
  $res = curl_exec($ch);
  $code = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  $err = curl_error($ch);
  curl_close($ch);
  if ($code >= 400 || $err !== '') {
    sfera_post_log($method . ' ' . $url . ' → ' . $code . ($err ? ' ' . $err : ''), mb_substr((string)$res, 0, 400));
  }
  $j = json_decode((string)$res, true);
  return array('code' => $code, 'json' => is_array($j) ? $j : array(), 'raw' => (string)$res);
}

/**
 * Поиск токена вложения в ответе загрузки. Поле называется по-разному
 * в зависимости от версии API (token, fileId, photo_id), а у картинок
 * лежит ещё и внутри словаря photos — поэтому ищем по всему ответу.
 */
function sfera_post_token($node, $depth = 0) {
  if ($depth > 6 || !is_array($node)) return '';
  foreach (array('token', 'fileId', 'file_id', 'photo_token') as $k) {
    if (!empty($node[$k]) && is_string($node[$k])) return $node[$k];
  }
  foreach ($node as $v) {
    if (is_array($v)) { $t = sfera_post_token($v, $depth + 1); if ($t !== '') return $t; }
  }
  return '';
}

/** Загрузка картинки в MAX. Возвращает вложение или null. */
function sfera_post_image($cfg, $path) {
  if (!is_readable($path)) return null;
  $token = sfera_post_max_token($cfg);
  $base = sfera_post_max_base($cfg);
  $u = sfera_post_req($token, 'POST', $base . '/uploads?type=image');
  if (empty($u['json']['url'])) { sfera_post_log('загрузка картинки: адрес не выдан', $u['raw']); return null; }
  $info = @getimagesize($path);
  $mime = $info && !empty($info['mime']) ? $info['mime'] : 'image/jpeg';
  $up = sfera_post_req($token, 'POST', $u['json']['url'],
                       array('data' => new CURLFile($path, $mime, basename($path))), true);
  $tok = sfera_post_token($up['json']);
  if ($tok === '') { sfera_post_log('загрузка картинки: токен не найден', $up['raw']); return null; }
  return array('type' => 'image', 'payload' => array('token' => $tok));
}

/** Режет длинный текст по абзацам, не разрывая слова. */
function sfera_post_chunks($text, $limit) {
  $out = array();
  $buf = '';
  foreach (explode("\n\n", (string)$text) as $para) {
    $try = $buf === '' ? $para : $buf . "\n\n" . $para;
    if (mb_strlen($try) > $limit) {
      if ($buf !== '') $out[] = $buf;
      $buf = mb_strlen($para) > $limit ? mb_substr($para, 0, $limit) : $para;
    } else {
      $buf = $try;
    }
  }
  if (trim($buf) !== '') $out[] = $buf;
  return $out ? $out : array('');
}

/**
 * Разметка для MAX.
 *
 * Раньше мы снимали её целиком: считалось, что площадка разметку не
 * понимает. Понимает — у метода отправки есть параметр format. Поэтому
 * текст уходит почти как написан, только заголовки превращаются в жирный:
 * решётки MAX не знает, и они остались бы видны как решётки.
 *
 * Если площадка всё же откажет, sfera_post_max повторит отправку простым
 * текстом через sfera_post_plain — пост выйдет без выделений, но выйдет.
 */
function sfera_post_md($md) {
  $t = preg_replace('/^#{1,6}\s+(.*)$/mu', '**$1**', (string)$md);
  $t = preg_replace('/\n{3,}/u', "\n\n", $t);
  return trim($t);
}

/** Разметка из админки → простой текст: запасной путь, если format не принят. */
function sfera_post_plain($md) {
  $t = preg_replace('/^#{1,6}\s+/mu', '', (string)$md);
  // Цитата без разметки — тире перед строкой: иначе «>» читается как опечатка.
  $t = preg_replace('/^>\s?(.*)$/mu', '— $1', $t);
  $t = preg_replace('/`([^`]+)`/su', '$1', $t);
  $t = preg_replace('/\*\*(.+?)\*\*/su', '$1', $t);
  $t = preg_replace('/(?<![\*\w])\*([^\*\n]+?)\*(?![\*\w])/su', '$1', $t);
  $t = preg_replace('/~~(.+?)~~/su', '$1', $t);
  $t = preg_replace('/\[(.+?)\]\((https?:[^)]+)\)/su', '$1 — $2', $t);
  $t = preg_replace('/\n{3,}/u', "\n\n", $t);
  return trim($t);
}

/**
 * Публикация в канал MAX.
 * Возвращает array('ok' => bool, 'mid' => '', 'error' => '').
 */
function sfera_post_max($cfg, $text, $files = array(), $chatId = '') {
  $token = sfera_post_max_token($cfg);
  if ($token === '') return array('ok' => false, 'mid' => '', 'error' => 'нет токена MAX в конфиге');
  $chat = $chatId !== '' ? $chatId : (isset($cfg['max_chat_id']) ? (string)$cfg['max_chat_id'] : '');
  if ($chat === '') return array('ok' => false, 'mid' => '', 'error' => 'не задан канал: max_chat_id');

  $att = array();
  foreach ($files as $f) {
    $a = sfera_post_image($cfg, $f);
    if ($a) $att[] = $a;
  }
  $base = sfera_post_max_base($cfg);
  $url = $base . '/messages?chat_id=' . rawurlencode($chat);
  /* Режем по размеченному тексту: если резать по голому, границы кусков
     разойдутся с тем, что увидит читатель. */
  $parts = sfera_post_chunks(sfera_post_md($text), 3800);
  $plain = sfera_post_chunks(sfera_post_plain($text), 3800);
  $mid = '';
  $first = true;
  $fmt = true;            // пока площадка не сказала обратного, шлём с разметкой
  foreach ($parts as $i => $part) {
    $body = $fmt ? array('text' => $part, 'format' => 'markdown') : array('text' => $part);
    // Картинки идут с первым сообщением: пост в ленте должен открываться
    // картинкой, а не хвостом текста.
    if ($first && $att) $body['attachments'] = $att;
    $r = sfera_post_req($token, 'POST', $url, $body);
    /* Нулевой код — оборванная связь, а не согласие площадки: curl отдаёт
       его, когда до MAX не достучались вовсе. Проверка «>= 400» такой
       ответ принимала за успех, и публикатор помечал пост вышедшим, хотя
       в канале его не было. Пост при этом терялся молча: повторять
       «опубликованное» никто не станет. */
    /* Разметку площадка может не принять — например, если в тексте
       встретилась звёздочка не парой. Текст важнее выделений: повторяем
       без формата, и пост всё равно выходит. */
    if ($fmt && $r['code'] >= 400 && $r['code'] < 500) {
      sfera_post_log('MAX не принял разметку, шлём простым текстом', $r['raw']);
      $fmt = false;
      $body = array('text' => isset($plain[$i]) ? $plain[$i] : sfera_post_plain($part));
      if ($first && $att) $body['attachments'] = $att;
      $r = sfera_post_req($token, 'POST', $url, $body);
    }
    if ($r['code'] < 200 || $r['code'] >= 400) {
      $msg = isset($r['json']['message']) ? $r['json']['message']
           : (isset($r['json']['error']) ? $r['json']['error']
           : ($r['code'] ? 'HTTP ' . $r['code'] : 'площадка не ответила'));
      // Картинка могла не понравиться площадке — текст важнее, пробуем без неё.
      if ($first && $att) {
        sfera_post_log('MAX отклонил вложение, шлём текстом', $msg);
        $r = sfera_post_req($token, 'POST', $url, array('text' => $part));
        if ($r['code'] >= 200 && $r['code'] < 400) { $att = array(); $first = false;
          $mid = isset($r['json']['message']['body']['mid']) ? $r['json']['message']['body']['mid'] : $mid;
          continue; }
      }
      return array('ok' => false, 'mid' => $mid, 'error' => 'MAX: ' . $msg);
    }
    if (isset($r['json']['message']['body']['mid'])) $mid = $r['json']['message']['body']['mid'];
    $first = false;
  }
  return array('ok' => true, 'mid' => $mid, 'error' => '');
}

/** Публикация в канал Telegram — тем же вызовом, если канал задан. */
/* Адрес Telegram вынесен в конфиг только ради стенда: на бою его никто
   не задаёт, и остаётся боевой. Без этого путь публикации в Telegram
   нельзя было проверить, не отправив сообщение в живой канал. */
function sfera_post_tg_base($cfg) {
  if (!empty($cfg['tg_api_base'])) return rtrim((string)$cfg['tg_api_base'], '/');
  if (!empty($cfg['tg_api'])) return rtrim((string)$cfg['tg_api'], '/');
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : dirname(dirname(__DIR__));
  $p = dirname($root) . '/lead.config.php';
  $lead = is_readable($p) ? include $p : array();
  if (is_array($lead) && !empty($lead['tg_api'])) return rtrim((string)$lead['tg_api'], '/');
  return 'https://api.telegram.org';
}

function sfera_post_tg($cfg, $text, $files = array(), $chatId = '') {
  $token = sfera_post_tg_token($cfg);
  $chat = $chatId !== '' ? $chatId : (isset($cfg['tg_channel']) ? (string)$cfg['tg_channel'] : '');
  if ($token === '' || $chat === '') return array('ok' => false, 'mid' => '', 'error' => 'нет токена или канала Telegram');
  $api = sfera_post_tg_base($cfg) . '/bot' . $token . '/';
  $html = sfera_post_tg_html($text);
  $photo = $files ? $files[0] : null;
  $parts = sfera_post_chunks($html, $photo ? 1000 : 4000);
  $mid = '';

  if ($photo) {
    $r = sfera_post_req('', 'POST', $api . 'sendPhoto',
      array('chat_id' => $chat, 'caption' => $parts[0], 'parse_mode' => 'HTML',
            'photo' => new CURLFile($photo, '', basename($photo))), true);
  } else {
    $r = sfera_post_req('', 'POST', $api . 'sendMessage',
      array('chat_id' => $chat, 'text' => $parts[0], 'parse_mode' => 'HTML',
            'disable_web_page_preview' => true));
  }
  if (empty($r['json']['ok'])) {
    return array('ok' => false, 'mid' => '',
                 'error' => 'Telegram: ' . (isset($r['json']['description']) ? $r['json']['description'] : $r['code']));
  }
  $mid = isset($r['json']['result']['message_id']) ? (string)$r['json']['result']['message_id'] : '';
  for ($i = 1; $i < count($parts); $i++) {
    sfera_post_req('', 'POST', $api . 'sendMessage',
      array('chat_id' => $chat, 'text' => $parts[$i], 'parse_mode' => 'HTML',
            'disable_web_page_preview' => true));
  }
  return array('ok' => true, 'mid' => $mid, 'error' => '');
}

/**
 * Разметка карточки → HTML, который понимает Telegram.
 *
 * Было только жирное и ссылки. Добавлены курсив, зачёркнутое, моноширинный
 * и цитата: в постах про сроки и отказы цитата из регламента читается
 * иначе, чем тот же текст в общем потоке.
 */
function sfera_post_tg_html($md) {
  $esc = function ($s) { return str_replace(array('&', '<', '>'), array('&amp;', '&lt;', '&gt;'), $s); };
  $lines = array();
  $quote = array();
  foreach (explode("\n", (string)$md) as $line) {
    // Цитата идёт блоком: подряд идущие строки с «> » — один blockquote.
    if (preg_match('/^>\s?(.*)$/u', $line, $m)) { $quote[] = $esc($m[1]); continue; }
    if ($quote) { $lines[] = '<blockquote>' . implode("\n", $quote) . '</blockquote>'; $quote = array(); }
    if (preg_match('/^#{2,4}\s+(.*)$/u', $line, $m)) { $lines[] = '<b>' . $esc($m[1]) . '</b>'; continue; }
    $lines[] = $esc($line);
  }
  if ($quote) $lines[] = '<blockquote>' . implode("\n", $quote) . '</blockquote>';

  $t = implode("\n", $lines);
  // Моноширинный — первым: внутри него звёздочки разметкой не считаются.
  $t = preg_replace('/`([^`]+)`/su', '<code>$1</code>', $t);
  $t = preg_replace('/\*\*(.+?)\*\*/su', '<b>$1</b>', $t);
  $t = preg_replace('/(?<![\*\w])\*([^\*\n]+?)\*(?![\*\w])/su', '<i>$1</i>', $t);
  $t = preg_replace('/~~(.+?)~~/su', '<s>$1</s>', $t);
  $t = preg_replace('/\[(.+?)\]\((https?:[^)]+)\)/su', '<a href="$2">$1</a>', $t);
  return preg_replace('/\n{3,}/u', "\n\n", $t);
}

}
