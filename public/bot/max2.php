<?php
/**
 * Второй бот в MAX: консультант компании «Сфера».
 *
 * Чем отличается от первого (bot/max.php): тот работает на посевы — отдаёт
 * лид-магнит за подписку и ничего больше. Этот разговаривает: отвечает по
 * базе знаний сайта, показывает кейсы и услуги, считает бюджет объекта,
 * принимает заявку и зовёт менеджера. Владельцу и менеджерам он же
 * показывает сводку по заявкам и очередь автопубликации.
 *
 * Два бота намеренно разведены. У первого одна задача и один сценарий,
 * ломать его разговорной логикой незачем, а токены и каналы у них разные.
 *
 * Отвечает бот только по базе знаний (public/chat-kb.json) — той же, что
 * у ассистента на сайте. Чего в базе нет, того бот не выдумывает: он
 * говорит, что уточнит инженер, и предлагает оставить телефон.
 *
 * Адрес вебхука:  https://ДОМЕН/bot/max2.php?s=<max2_webhook_secret>
 * Мост Telegram:  https://ДОМЕН/bot/max2.php?tg=1   (ответ менеджера reply)
 * Диагностика:    https://ДОМЕН/bot/max2.php?diag=<ключ>
 */

require_once __DIR__ . '/magnets.php';
require_once __DIR__ . '/notify.php';
require_once __DIR__ . '/ai.php';
require_once __DIR__ . '/catalog.php';
require_once __DIR__ . '/calc.php';
require_once __DIR__ . '/queue.php';
require_once __DIR__ . '/post.php';
require_once __DIR__ . '/stats.php';

$cfg = sfera_post_cfg();

$TOKEN  = !empty($cfg['max2_token']) ? (string)$cfg['max2_token'] : '';
$BASE   = sfera_post_max_base($cfg);
$SECRET = isset($cfg['max2_webhook_secret']) ? (string)$cfg['max2_webhook_secret'] : '';
$SITE   = sfera_cat_site();
$PHONE  = !empty($cfg['phone']) ? (string)$cfg['phone'] : '+7 (910) 531-95-08';
$PLAT   = 'max2';

/** Журнал второго бота — отдельный, чтобы разборы не путались. */
function m2_log($label, $data = null) {
  $f = dirname($_SERVER['DOCUMENT_ROOT']) . '/max2-bot.log';
  $line = date('Y-m-d H:i:s') . '  ' . $label;
  if ($data !== null) $line .= '  ' . (is_string($data) ? $data : json_encode($data, JSON_UNESCAPED_UNICODE));
  @file_put_contents($f, $line . "\n", FILE_APPEND);
  if (@filesize($f) > 512000) { $t = @file($f); if ($t) @file_put_contents($f, implode('', array_slice($t, -1500))); }
}

function m2_req($method, $path, $query = array(), $body = null) {
  global $BASE, $TOKEN;
  $url = $BASE . $path;
  if ($query) $url .= (strpos($url, '?') === false ? '?' : '&') . http_build_query($query);
  $r = sfera_post_req($TOKEN, $method, $url, $body);
  if ($r['code'] >= 400) m2_log('API ' . $path . ' → ' . $r['code'], mb_substr($r['raw'], 0, 300));
  return $r['json'];
}

/* ── клавиатуры ─────────────────────────────────────────────────────────── */

/**
 * Меню бота. Кнопки — callback, но у каждой есть текстовый двойник:
 * в первом боте выяснилось, что нажатия кнопок доходят до бота не всегда,
 * и человек не должен из-за этого остаться без ответа. Поэтому «1», «2»
 * или слово «кейсы» работают так же, как нажатие.
 */
function m2_menu($role = 'guest') {
  $rows = array(
    array(array('type' => 'callback', 'text' => '💬 Задать вопрос', 'payload' => 'ask')),
    array(array('type' => 'callback', 'text' => '🧮 Посчитать бюджет', 'payload' => 'calc')),
    array(array('type' => 'callback', 'text' => '🏗 Наши объекты', 'payload' => 'cases')),
    array(array('type' => 'callback', 'text' => '📋 Услуги', 'payload' => 'services')),
    array(array('type' => 'callback', 'text' => '📞 Связаться с инженером', 'payload' => 'lead')),
  );
  if ($role !== 'guest') {
    $rows[] = array(array('type' => 'callback', 'text' => '📊 Сводка', 'payload' => 'stats'),
                    array('type' => 'callback', 'text' => '🗓 Очередь', 'payload' => 'queue'));
  }
  return array(array('type' => 'inline_keyboard', 'payload' => array('buttons' => $rows)));
}

function m2_back() {
  return array(array('type' => 'inline_keyboard', 'payload' => array('buttons' => array(
    array(array('type' => 'callback', 'text' => '← Меню', 'payload' => 'menu')),
  ))));
}

function m2_link_kb($text, $url) {
  return array(array('type' => 'inline_keyboard', 'payload' => array('buttons' => array(
    array(array('type' => 'link', 'text' => $text, 'url' => $url)),
    array(array('type' => 'callback', 'text' => '← Меню', 'payload' => 'menu')),
  ))));
}

/* ── отправка ───────────────────────────────────────────────────────────── */

function m2_send($uid, $text, $att = array()) {
  $body = array('text' => mb_substr($text, 0, 3800));
  if ($att) $body['attachments'] = $att;
  $r = m2_req('POST', '/messages', array('user_id' => $uid), $body);
  return isset($r['message']['body']['mid']) ? $r['message']['body']['mid'] : '';
}

/* ── тексты ─────────────────────────────────────────────────────────────── */

function m2_hello($role) {
  $t = "Здравствуйте! Это бот проектной компании «Сфера».\n\n"
     . "Проектируем коммерческую недвижимость и получаем разрешения на строительство: "
     . "склады, магазины, производства, объекты сферы услуг. Москва, Московская и Тверская области.\n\n"
     . "Что я умею:\n"
     . "1. Ответить на вопрос по проектированию и разрешениям\n"
     . "2. Посчитать ориентировочный бюджет объекта\n"
     . "3. Показать наши реализованные объекты\n"
     . "4. Рассказать об услугах\n"
     . "5. Передать вопрос инженеру\n\n"
     . "Нажмите кнопку или просто напишите вопрос своими словами.";
  if ($role !== 'guest') $t .= "\n\nДля вас есть ещё сводка по заявкам и очередь публикаций.";
  return $t;
}

/* ── состояние разговора ────────────────────────────────────────────────── */

function m2_state($uid) {
  $u = sfera_user_get('max2', $uid);
  return isset($u['step']) ? (string)$u['step'] : '';
}

function m2_set($uid, $fields) { sfera_user_set('max2', $uid, $fields); }

/* ── разделы ────────────────────────────────────────────────────────────── */

function m2_cases($uid) {
  $list = sfera_cat_cases(6);
  if (!$list) {
    m2_send($uid, 'Список объектов временно недоступен. Все кейсы — на сайте: '
      . sfera_cat_url('/proekty/', 'bot-cases'), m2_back());
    return;
  }
  $t = "Наши реализованные объекты:\n\n";
  foreach ($list as $x) {
    $t .= '• ' . $x['title'] . "\n";
    if (!empty($x['tag'])) $t .= '  ' . $x['tag'] . "\n";
    $t .= '  ' . sfera_cat_url($x['url'], 'bot-case') . "\n\n";
  }
  $t .= 'Все объекты: ' . sfera_cat_url('/proekty/', 'bot-cases');
  m2_send($uid, $t, m2_back());
}

function m2_services($uid) {
  $proc = sfera_cat_services('услуга', 8);
  $types = sfera_cat_services('тип объекта', 6);
  $t = "Что мы делаем\n\nОтдельные процедуры:\n";
  foreach ($proc as $x) $t .= '• ' . $x['title'] . "\n";
  if ($types) {
    $t .= "\nПо типам объектов — разрешение на строительство:\n";
    foreach ($types as $x) $t .= '• ' . $x['title'] . "\n";
  }
  $t .= "\nПолный список с ценами и сроками: " . sfera_cat_url('/uslugi/', 'bot-services')
      . "\n\nНапишите, что именно нужно, — пришлю страницу с разбором процедуры.";
  m2_send($uid, $t, m2_back());
}

function m2_calc_start($uid) {
  m2_set($uid, array('step' => 'calc_type', 'calc' => array()));
  $types = sfera_calc_types();
  $btns = array();
  foreach ($types as $k => $title) {
    $btns[] = array(array('type' => 'callback', 'text' => $title, 'payload' => 'calct:' . $k));
  }
  $btns[] = array(array('type' => 'callback', 'text' => '← Меню', 'payload' => 'menu'));
  m2_send($uid, "Посчитаем ориентировочный бюджет объекта.\n\nЧто строите?",
          array(array('type' => 'inline_keyboard', 'payload' => array('buttons' => $btns))));
}

function m2_calc_area($uid, $type) {
  $types = sfera_calc_types();
  if (!isset($types[$type])) { m2_calc_start($uid); return; }
  m2_set($uid, array('step' => 'calc_area', 'calc' => array('type' => $type)));
  m2_send($uid, $types[$type] . ". Какая площадь здания в квадратных метрах?\n\nНапишите число, например: 1200");
}

function m2_calc_warm($uid, $area) {
  $u = sfera_user_get('max2', $uid);
  $calc = isset($u['calc']) ? $u['calc'] : array();
  $calc['area'] = $area;
  m2_set($uid, array('step' => 'calc_warm', 'calc' => $calc));
  m2_send($uid, "Здание тёплое или холодное?",
    array(array('type' => 'inline_keyboard', 'payload' => array('buttons' => array(
      array(array('type' => 'callback', 'text' => 'Тёплое', 'payload' => 'calcw:1'),
            array('type' => 'callback', 'text' => 'Холодное', 'payload' => 'calcw:0')),
      array(array('type' => 'callback', 'text' => '← Меню', 'payload' => 'menu')),
    )))));
}

function m2_calc_done($uid, $warm) {
  $u = sfera_user_get('max2', $uid);
  $calc = isset($u['calc']) ? $u['calc'] : array();
  $res = sfera_calc(isset($calc['type']) ? $calc['type'] : '', isset($calc['area']) ? $calc['area'] : 0, $warm);
  m2_set($uid, array('step' => '', 'calc' => array()));
  if (!$res) { m2_send($uid, 'Не получилось посчитать — начнём заново.', m2_menu()); return; }
  m2_send($uid, sfera_calc_text($res),
          m2_link_kb('Полный расчёт на сайте', sfera_cat_url('/max/', 'bot-calc')));
  // Расчёт — это намерение строить. Менеджеру о нём знать полезно,
  // человека при этом не дёргаем.
  global $cfg;
  sfera_notify($cfg, "Расчёт в боте-консультанте\n" . $res['type'] . ', '
    . round($res['area']) . " м²\nНомер в MAX: " . $uid);
}

function m2_lead_start($uid) {
  m2_set($uid, array('step' => 'lead_name'));
  m2_send($uid, "Передам ваш вопрос инженеру. Как к вам обращаться?");
}

function m2_lead_phone($uid, $name) {
  m2_set($uid, array('step' => 'lead_phone', 'name' => $name));
  m2_send($uid, "Спасибо, " . $name . ". Оставьте номер телефона — инженер позвонит в рабочее время.\n\n"
    . "Если удобнее переписываться, напишите «в чате» — продолжим здесь.");
}

/**
 * Заявка уходит менеджеру карточкой в Telegram, а id сообщения
 * запоминается: ответ reply на эту карточку вернётся человеку в MAX.
 */
function m2_lead_done($uid, $phone, $update) {
  global $cfg, $PHONE;
  $u = sfera_user_get('max2', $uid);
  $name = isset($u['name']) ? $u['name'] : '';
  $chat = isset($u['last_q']) ? $u['last_q'] : '';
  m2_set($uid, array('step' => '', 'phone' => $phone));

  /* Ключи латиницей и те же, что у форм сайта: заявка из бота должна
     лечь в leads.log так же, как любая другая, иначе она выпадет
     из отчётов и из подсчёта стоимости заявки. */
  sfera_bot_lead($cfg, array(
    'form' => 'max-bot',
    'name' => $name,
    'phone' => $phone !== '' ? $phone : 'не оставил, просил писать в чат',
    'object' => mb_substr($chat, 0, 200),
    'page' => '/bot/max2/',
    'referrer' => 'MAX, номер собеседника ' . $uid,
    'utm_source' => 'max',
    'utm_medium' => 'bot',
    'utm_campaign' => 'max2-consultant',
  ));

  $card = "Заявка из бота-консультанта MAX\n"
        . 'Имя: ' . ($name !== '' ? $name : '—') . "\n"
        . 'Телефон: ' . ($phone !== '' ? $phone : 'не оставил') . "\n"
        . ($chat !== '' ? 'О чём спрашивал: ' . mb_substr($chat, 0, 400) . "\n" : '')
        . 'Номер в MAX: ' . $uid . "\n\n"
        . 'Ответьте на это сообщение — человек получит ответ прямо в боте.';
  $mid = sfera_notify_tg_id($cfg, $card);
  if ($mid) m2_bind($mid, $uid);

  m2_send($uid, "Передал инженеру. Он свяжется с вами в рабочее время — с 9:00 до 19:00, по будням.\n\n"
    . "Если вопрос срочный: " . $PHONE . "\n\nМожете продолжать писать сюда — ответ придёт в этот же чат.",
    m2_menu(sfera_stats_role($cfg, $uid)));
}

/* ── мост с менеджером ──────────────────────────────────────────────────── */

function m2_bind($msgId, $uid) {
  $ix = sfera_state_read('max2-bridge.json');
  $ix[(string)$msgId] = (string)$uid;
  if (count($ix) > 500) $ix = array_slice($ix, -500, null, true);
  sfera_state_write('max2-bridge.json', $ix);
}

function m2_bound($msgId) {
  $ix = sfera_state_read('max2-bridge.json');
  return isset($ix[(string)$msgId]) ? $ix[(string)$msgId] : '';
}

/** Отправка в Telegram с возвратом id сообщения — чтобы связать ответ. */
function sfera_notify_tg_id($cfg, $text) {
  $token = isset($cfg['tg_token']) ? (string)$cfg['tg_token'] : '';
  $chat = '';
  foreach (array('tg_notify_chat', 'tg_chat_id') as $k) {
    if (!empty($cfg[$k])) { $chat = (string)$cfg[$k]; break; }
  }
  if ($token === '' || $chat === '') {
    // Запасной путь: карточка уходит хотя бы в MAX, иначе заявка потеряется.
    sfera_notify($cfg, $text);
    return 0;
  }
  $r = sfera_post_req('', 'POST', 'https://api.telegram.org/bot' . $token . '/sendMessage',
    array('chat_id' => $chat, 'text' => $text, 'disable_web_page_preview' => true));
  return isset($r['json']['result']['message_id']) ? (int)$r['json']['result']['message_id'] : 0;
}

/* ── ответ по базе знаний ───────────────────────────────────────────────── */

/**
 * Кусок базы знаний в вид, пригодный для мессенджера: без разметки и без
 * обрыва на середине слова. Без этого в чат приезжает хвост вроде
 * «…разрешение на строительство(/articles/razreshenie-na» — так выглядит
 * markdown-ссылка, разрезанная пополам.
 */
function m2_trim($text, $limit = 700) {
  $t = (string)$text;
  $t = preg_replace('/\[([^\]]+)\]\((?:[^)]*)\)/u', '$1', $t);   // ссылки — текстом
  // Подстраховка: адрес без скобок разметки не должен приехать в чат хвостом.
  $t = preg_replace('/\\((\\/[A-Za-z0-9_\\-\\/]*)\\)/u', '', $t);
  $t = preg_replace('/^#{1,6}\s+/mu', '', $t);
  $t = str_replace(array('**', '`'), '', $t);
  $t = preg_replace('/\n{3,}/u', "\n\n", trim($t));
  if (mb_strlen($t) <= $limit) return $t;
  $cut = mb_substr($t, 0, $limit);
  // Режем по концу предложения, а если его нет — по последнему пробелу.
  $pos = max(mb_strrpos($cut, '. '), mb_strrpos($cut, "\n"));
  if ($pos !== false && $pos > $limit * 0.5) return rtrim(mb_substr($cut, 0, $pos + 1));
  $sp = mb_strrpos($cut, ' ');
  return rtrim($sp ? mb_substr($cut, 0, $sp) : $cut) . '…';
}

function m2_answer($uid, $text) {
  global $cfg, $PHONE;
  m2_set($uid, array('last_q' => mb_substr($text, 0, 400)));

  $found = sfera_cat_find($text, 3);
  $ai = bot_ai_understand($cfg, $text);
  $reply = isset($ai['reply']) ? trim($ai['reply']) : '';

  if ($reply === '') {
    $kb = bot_kb_find($text, 1);
    if ($kb) {
      $reply = m2_trim($kb[0]['it']['a'], 650);
    } else {
      $reply = "Такого в моей базе нет — не буду выдумывать. Передам вопрос инженеру: "
             . "он ответит точно, по вашему объекту. Оставьте номер, и мы позвоним, "
             . "или звоните сами: " . $PHONE;
    }
  }

  $t = m2_trim($reply, 900);
  if ($found) {
    $t .= "\n\nГде это разобрано подробно:\n";
    foreach ($found as $x) {
      $t .= '• ' . $x['title'] . "\n  " . sfera_cat_url($x['url'], 'bot-answer') . "\n";
    }
  }
  $t .= "\nНужен ответ по вашему объекту — нажмите «Связаться с инженером».";
  m2_send($uid, $t, m2_menu(sfera_stats_role($cfg, $uid)));
}

/* ── служебные разделы ──────────────────────────────────────────────────── */

function m2_stats($uid, $role, $period = 'week') {
  global $cfg;
  if ($role === 'guest') { m2_send($uid, 'Такой команды у меня нет.', m2_menu()); return; }
  m2_send($uid, sfera_stats_text($cfg, $role, $period), m2_menu($role));
}

function m2_queue($uid, $role) {
  global $cfg;
  if ($role === 'guest') { m2_send($uid, 'Такой команды у меня нет.', m2_menu()); return; }
  $s = sfera_q_stats();
  $t = "Очередь публикаций в MAX\n\n"
     . 'Ждёт выхода: ' . $s['waiting'] . "\n"
     . 'Опубликовано: ' . $s['posted'] . "\n"
     . ($s['error'] ? 'С ошибкой: ' . $s['error'] . "\n" : '')
     . ($s['draft'] ? 'Черновиков: ' . $s['draft'] . "\n" : '');
  if ($s['next'] !== '') $t .= "\nСледующий пост: " . $s['next'] . ' МСК';
  $next = array();
  foreach (sfera_q_all() as $it) {
    if ((isset($it['status']) ? $it['status'] : '') !== 'waiting') continue;
    $next[] = '• ' . $it['at'] . ' — ' . mb_substr(str_replace("\n", ' ', $it['text']), 0, 60) . '…';
    if (count($next) >= 5) break;
  }
  if ($next) $t .= "\n\nБлижайшие:\n" . implode("\n", $next);
  if ($s['waiting'] === 0) {
    $t .= "\n\nОчередь пуста — контент на следующий месяц не загружен.";
  }
  $t .= "\n\nЗагрузить и поправить: " . sfera_cat_site() . '/admin/max/';
  m2_send($uid, $t, m2_menu($role));
}

/* ── разбор входящего ───────────────────────────────────────────────────── */

function m2_text($u) {
  if (isset($u['message']['body']['text'])) return trim((string)$u['message']['body']['text']);
  if (isset($u['message']['text'])) return trim((string)$u['message']['text']);
  return '';
}

function m2_uid($u) {
  foreach (array(
    isset($u['message']['sender']['user_id']) ? $u['message']['sender']['user_id'] : null,
    isset($u['user']['user_id']) ? $u['user']['user_id'] : null,
    isset($u['callback']['user']['user_id']) ? $u['callback']['user']['user_id'] : null,
    isset($u['message']['recipient']['user_id']) ? $u['message']['recipient']['user_id'] : null,
  ) as $v) { if ($v) return (string)$v; }
  return '';
}

function m2_payload($u) {
  if (isset($u['callback']['payload'])) return (string)$u['callback']['payload'];
  if (isset($u['message']['body']['payload'])) return (string)$u['message']['body']['payload'];
  return '';
}

/** Текстовые двойники кнопок: бот должен понимать и слово, и цифру. */
function m2_guess($text) {
  $t = mb_strtolower(trim($text));
  if ($t === '' ) return '';
  if (preg_match('/^(\/start|старт|меню|menu|начать)/u', $t)) return 'menu';
  if ($t === '1' || preg_match('/^(вопрос|спросить)/u', $t)) return 'ask';
  if ($t === '2' || preg_match('/^(расч[её]т|посчита|бюджет|стоимость|цена)/u', $t)) return 'calc';
  if ($t === '3' || preg_match('/^(кейс|объект|проект)ы?$/u', $t)) return 'cases';
  if ($t === '4' || preg_match('/^(услуг)/u', $t)) return 'services';
  if ($t === '5' || preg_match('/^(менеджер|инженер|связат|перезвон|звон)/u', $t)) return 'lead';
  if (preg_match('/^(сводка|аналитика|статистика|отч[её]т)/u', $t)) return 'stats';
  if (preg_match('/^(сводка|аналитика).*(месяц)/u', $t)) return 'stats_month';
  if (preg_match('/^(очередь|публикации|контент)/u', $t)) return 'queue';
  return '';
}

/* ─────────────────────────────────────────────────────────────────────────
   Точки входа
   ───────────────────────────────────────────────────────────────────────── */

/* Диагностика: что видит бот и всё ли настроено. */
if (isset($_GET['diag'])) {
  $key = !empty($cfg['max2_diag_key']) ? (string)$cfg['max2_diag_key']
       : (!empty($cfg['max_diag_key']) ? (string)$cfg['max_diag_key'] : '');
  header('Content-Type: text/plain; charset=utf-8');
  if ($key === '' || !hash_equals($key, (string)$_GET['diag'])) { http_response_code(403); echo "нет доступа\n"; exit; }
  $me = m2_req('GET', '/me');
  $cat = sfera_cat();
  $q = sfera_q_stats();
  echo "БОТ-КОНСУЛЬТАНТ MAX\n\n";
  echo 'токен: ' . ($TOKEN !== '' ? 'задан' : 'НЕТ (max2_token)') . "\n";
  echo 'бот: ' . (isset($me['name']) ? $me['name'] : '—')
     . (isset($me['username']) ? ' @' . $me['username'] : '') . "\n";
  echo 'секрет вебхука: ' . ($SECRET !== '' ? 'задан' : 'не задан') . "\n";
  echo 'база знаний: ' . (is_readable(dirname(__DIR__) . '/chat-kb.json') ? 'на месте' : 'НЕТ') . "\n";
  echo 'ставки расчёта: ' . (is_readable(__DIR__ . '/calc-rates.json') ? 'на месте' : 'НЕТ') . "\n";
  echo 'каталог: услуг ' . count($cat['services']) . ', кейсов ' . count($cat['cases'])
     . ', статей ' . count($cat['articles']) . "\n";
  echo 'ключ YandexGPT: ' . (!empty($cfg['yagpt_key']) ? 'задан' : 'НЕТ — отвечаю только базой') . "\n";
  echo 'очередь публикаций: ждёт ' . $q['waiting'] . ', опубликовано ' . $q['posted']
     . ($q['next'] !== '' ? ', следующий ' . $q['next'] : '') . "\n";
  echo 'канал публикации: ' . (!empty($cfg['max_chat_id']) ? $cfg['max_chat_id'] : 'НЕ ЗАДАН') . "\n";
  echo 'владелец: ' . (!empty($cfg['max2_admin_id']) ? $cfg['max2_admin_id']
       : (!empty($cfg['max_admin_id']) ? $cfg['max_admin_id'] . ' (из первого бота)' : 'НЕ ЗАДАН')) . "\n";
  exit;
}

$raw = file_get_contents('php://input');
$update = json_decode((string)$raw, true);
if (!is_array($update)) $update = array();

/* Мост: ответ менеджера из Telegram возвращается человеку в бот. */
if (isset($_GET['tg'])) {
  header('Content-Type: application/json; charset=utf-8');
  $secret = isset($cfg['tg_hook_secret']) ? (string)$cfg['tg_hook_secret'] : '';
  $got = isset($_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN']) ? $_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN'] : '';
  if ($secret === '' || !hash_equals($secret, $got)) { http_response_code(403); echo '{"ok":false}'; exit; }
  $msg = isset($update['message']) ? $update['message'] : array();
  $text = isset($msg['text']) ? trim((string)$msg['text']) : '';
  $reply = isset($msg['reply_to_message']['message_id']) ? (int)$msg['reply_to_message']['message_id'] : 0;
  if ($text === '' || !$reply) { echo '{"ok":true}'; exit; }
  $uid = m2_bound($reply);
  if ($uid === '') { echo '{"ok":true}'; exit; }
  m2_send($uid, "Инженер «Сферы»:\n\n" . $text);
  // Ответ менеджера привязываем к тому же человеку: переписка идёт
  // дальше без повторной заявки.
  m2_log('ответ менеджера', $uid);
  echo '{"ok":true}';
  exit;
}

/* Вебхук MAX. */
/* Пустой секрет означал «проверять не будем» — то есть вебхук принимал
   события от кого угодно. Теперь наоборот: нет секрета — нет приёма.
   Если бот замолчал после обновления, задайте секрет в разделе «Ключи»
   и переустановите вебхук тем же адресом. */
$got = isset($_GET['s']) ? (string)$_GET['s'] : '';
if ($SECRET === '' || !hash_equals($SECRET, $got)) {
  http_response_code(403);
  echo 'нет доступа: вебхук закрыт, пока не задан max2_webhook_secret';
  exit;
}
header('Content-Type: application/json; charset=utf-8');
echo '{"ok":true}';
// Отвечаем площадке сразу: MAX ждёт быстрый ответ, а разговор с моделью
// занимает секунды. Остальное дорабатываем после закрытия соединения.
if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();

if (!$update) exit;
if (!empty($cfg['max2_debug'])) m2_log('апдейт', mb_substr($raw, 0, 900));

/* Номер канала взять больше неоткуда: метода «список чатов» у MAX нет
   с июня 2026, а на экране «Информация о канале» числа не показывают.
   Остаётся ловить его из событий — бот состоит в канале администратором,
   и каждое событие несёт chat_id. Записываем до разбора автора: у события
   из канала автора нет, и строкой ниже оно отсеивается. */
sfera_seen_chat($update);

$uid = m2_uid($update);
if ($uid === '') exit;

$role = sfera_stats_role($cfg, $uid);
$text = m2_text($update);
$pay = m2_payload($update);
$cmd = $pay !== '' ? $pay : m2_guess($text);
$step = m2_state($uid);

/* Шаги разговора идут раньше команд: человек, которого спросили про
   площадь, пишет число — и это ответ, а не новая команда. */
if ($cmd === '' && $step !== '') {
  if ($step === 'calc_area') {
    $n = (float)str_replace(array(' ', ','), array('', '.'), preg_replace('/[^\d,.\s]/u', '', $text));
    if ($n >= 20 && $n <= 200000) { m2_calc_warm($uid, $n); exit; }
    m2_send($uid, 'Нужна площадь здания числом, например 1200. Сколько метров?');
    exit;
  }
  if ($step === 'lead_name') {
    $name = mb_substr(trim($text), 0, 60);
    if ($name === '') { m2_send($uid, 'Как к вам обращаться?'); exit; }
    m2_lead_phone($uid, $name);
    exit;
  }
  if ($step === 'lead_phone') {
    $digits = preg_replace('/\D+/', '', $text);
    if (mb_strlen($digits) >= 10) {
      m2_lead_done($uid, sfera_phone_clean($text), $update);
    } elseif (preg_match('/чат|переписк|здесь|тут/u', mb_strtolower($text))) {
      m2_lead_done($uid, '', $update);
    } else {
      m2_send($uid, 'Не разобрал номер. Напишите его цифрами, например 9001234567 — '
        . 'или «в чате», если звонить не нужно.');
    }
    exit;
  }
}

/* Кнопки расчёта приходят с данными в payload. */
if (strpos($cmd, 'calct:') === 0) { m2_calc_area($uid, substr($cmd, 6)); exit; }
if (strpos($cmd, 'calcw:') === 0) { m2_calc_done($uid, substr($cmd, 6) === '1'); exit; }

switch ($cmd) {
  case 'menu':
    m2_set($uid, array('step' => ''));
    m2_send($uid, m2_hello($role), m2_menu($role));
    exit;
  case 'ask':
    m2_set($uid, array('step' => ''));
    m2_send($uid, "Напишите вопрос своими словами — отвечу по нашей базе: проектирование, "
      . "разрешение на строительство, сроки, состав документов, ввод в эксплуатацию.\n\n"
      . "Чего в базе нет, выдумывать не буду — передам инженеру.", m2_back());
    exit;
  case 'calc':     m2_calc_start($uid); exit;
  case 'cases':    m2_cases($uid); exit;
  case 'services': m2_services($uid); exit;
  case 'lead':     m2_lead_start($uid); exit;
  case 'stats':    m2_stats($uid, $role, 'week'); exit;
  case 'stats_month': m2_stats($uid, $role, 'month'); exit;
  case 'queue':    m2_queue($uid, $role); exit;
}

/* Свободный вопрос. Пустые сообщения и стикеры не трогаем. */
if ($text === '') { exit; }
if (mb_strlen($text) < 3) { m2_send($uid, m2_hello($role), m2_menu($role)); exit; }
m2_answer($uid, $text);
