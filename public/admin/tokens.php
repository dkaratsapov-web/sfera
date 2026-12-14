<?php
/**
 * Ключи и токены: чтение состояния и запись в конфиги вне корня сайта.
 *
 * Правило проекта — секреты живут в lead.config.php и bot.config.php за
 * пределами публичной папки и никогда не попадают в репозиторий. Эта
 * страница ничего не меняет в правиле: она редактирует те же два файла,
 * просто без доступа по SSH.
 *
 * Чего здесь намеренно нет: значения наружу не отдаются. В браузер уходит
 * только признак «задано» и маска вида «y0_A…j8Qw». Если токен утёк бы
 * через кабинет, смысла хранить его вне корня не было бы.
 */

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');

require_once __DIR__ . '/auth-lib.php';
$user = sfera_admin_api_guard();

$HOME = dirname($_SERVER['DOCUMENT_ROOT']);
$FILES = array(
  'lead' => array('path' => $HOME . '/lead.config.php', 'title' => 'lead.config.php — сайт'),
  'bot'  => array('path' => $HOME . '/bot.config.php',  'title' => 'bot.config.php — боты и каналы'),
);

/**
 * Справочник полей. Порядок и группы — как человек о них думает, а не как
 * они лежат в файле. secret=true означает «не показывать целиком никогда».
 */
function t_fields() {
  return array(
    // ── аналитика ───────────────────────────────────────────────────────
    array('key' => 'metrika_token', 'file' => 'lead', 'group' => 'Аналитика', 'secret' => true,
          'title' => 'Токен Яндекс.Метрики',
          'hint' => 'OAuth с правом чтения Метрики. Без него не собираются визиты, источники и цели.'),
    array('key' => 'metrika_counter', 'file' => 'lead', 'group' => 'Аналитика', 'secret' => false,
          'title' => 'Номер счётчика Метрики',
          'hint' => 'Виден в интерфейсе Метрики, восемь-девять цифр.'),
    array('key' => 'direct_token', 'file' => 'lead', 'group' => 'Аналитика', 'secret' => true,
          'title' => 'Токен Яндекс.Директа',
          'hint' => 'OAuth с доступом к API Директа. Нужен для расхода, кликов и отчётов по кампаниям.'),
    array('key' => 'direct_login', 'file' => 'lead', 'group' => 'Аналитика', 'secret' => false,
          'title' => 'Логин клиента в Директе',
          'hint' => 'Заполняется, если доступ выдан через агентский аккаунт.'),
    array('key' => 'webmaster_token', 'file' => 'lead', 'group' => 'Аналитика', 'secret' => true,
          'title' => 'Токен Яндекс.Вебмастера',
          'hint' => 'OAuth с правом чтения Вебмастера. Показы, клики и позиции в поиске.'),
    array('key' => 'webmaster_host', 'file' => 'lead', 'group' => 'Аналитика', 'secret' => false,
          'title' => 'Сайт в Вебмастере',
          'hint' => 'Домен, если в аккаунте их несколько. По умолчанию берётся первый подтверждённый.'),
    array('key' => 'wordstat_token', 'file' => 'lead', 'group' => 'Аналитика', 'secret' => true,
          'title' => 'API-ключ Вордстата (Yandex Cloud)',
          'hint' => 'Ключ сервисного аккаунта Yandex Cloud Search API (начинается на AQVN…) с ролью search-api.webSearch.user.'),
    array('key' => 'wordstat_folder', 'file' => 'lead', 'group' => 'Аналитика', 'secret' => false,
          'title' => 'ID каталога Yandex Cloud (Вордстат)',
          'hint' => 'Вида b1g… из консоли Yandex Cloud. Если сервисный аккаунт в том же каталоге, что и YandexGPT, можно оставить пустым.'),
    array('key' => 'analytics_key', 'file' => 'lead', 'group' => 'Аналитика', 'secret' => true,
          'title' => 'Ключ доступа к аналитике',
          'hint' => 'Запасная дверь в раздел и пароль для сбора по расписанию. Вход через Яндекс его не отменяет.'),
    array('key' => 'ads_bridge_key', 'file' => 'lead', 'group' => 'Аналитика', 'secret' => true,
          'title' => 'Ключ ИИ-агента (Директ и Метрика API)',
          'hint' => 'Открывает /ads-bridge.php для ИИ-агента на ОС в Дубае: чтение отчётов Директа/Метрики, минус-слова и создание черновиков кампаний (запуск и модерация заблокированы на сервере). Очистите поле — доступ мгновенно закроется.'),

    // ── вход в кабинет ──────────────────────────────────────────────────
    // Логины и пароли здесь не правятся: пароли хранятся хешами в файле
    // вне корня (admin-users.json), и подбирать их через это поле было
    // бы странно. Свой пароль меняется на /admin/auth.php?do=pass.
    array('key' => 'ya_cookie_secret', 'file' => 'lead', 'group' => 'Вход в кабинет', 'secret' => true,
          'title' => 'Секрет подписи пропуска',
          'hint' => 'Любая длинная случайная строка. Смена немедленно разлогинивает всех — этим можно закрыть доступ, если пропуск утёк.'),

    // ── заявки ──────────────────────────────────────────────────────────
    array('key' => 'tg_token', 'file' => 'lead', 'group' => 'Заявки и уведомления', 'secret' => true,
          'title' => 'Токен Telegram-бота',
          'hint' => 'От @BotFather. Через него уходят заявки с сайта и работает ответ менеджера в чат.'),
    array('key' => 'tg_chat_id', 'file' => 'lead', 'group' => 'Заявки и уведомления', 'secret' => false,
          'title' => 'Чат для заявок',
          'hint' => 'Куда падают заявки с форм. Для группы — число со знаком минус.'),
    array('key' => 'tg_notify_chat', 'file' => 'lead', 'group' => 'Заявки и уведомления', 'secret' => false,
          'title' => 'Чат для служебных уведомлений',
          'hint' => 'Диалоги ассистента, ошибки публикатора. Можно оставить тем же, что и для заявок.'),
    array('key' => 'tg_hook_secret', 'file' => 'lead', 'group' => 'Заявки и уведомления', 'secret' => true,
          'title' => 'Секрет вебхука Telegram',
          'hint' => 'Проверяется при входящем запросе от Telegram: без него чужой запрос мог бы выдать себя за площадку.'),
    array('key' => 'tg_api', 'file' => 'lead', 'group' => 'Заявки и уведомления', 'secret' => false,
          'title' => 'Адрес пересылки в Telegram',
          'hint' => 'Хостинг не пускает к api.telegram.org, поэтому заявки идут через свой воркер Cloudflare. Когда провайдер откроет доступ, поле можно очистить — сайт снова будет обращаться к Telegram напрямую.'),
    array('key' => 'max_diag_key', 'file' => 'lead', 'group' => 'Боты MAX', 'secret' => true,
          'title' => 'Ключ диагностики ботов',
          'hint' => 'Им открываются страницы проверки ботов. Без ключа они закрыты — иначе показывали бы наружу состояние ботов и настройки.'),
    array('key' => 'mail_to', 'file' => 'lead', 'group' => 'Заявки и уведомления', 'secret' => false,
          'title' => 'Почта для заявок', 'hint' => 'Дублирование заявок письмом. Можно оставить пустым.'),

    // ── ИИ ──────────────────────────────────────────────────────────────
    array('key' => 'yagpt_key', 'file' => 'lead', 'group' => 'ИИ', 'secret' => true,
          'title' => 'Ключ YandexGPT',
          'hint' => 'Api-Key сервисного аккаунта. Работают чат-ассистент на сайте, бот и разбор в аналитике.'),
    array('key' => 'yagpt_folder', 'file' => 'lead', 'group' => 'ИИ', 'secret' => false,
          'title' => 'Каталог в Yandex Cloud', 'hint' => 'Идентификатор folder, в котором живёт ключ.'),
    array('key' => 'yagpt_model', 'file' => 'lead', 'group' => 'ИИ', 'secret' => false,
          'title' => 'Модель', 'hint' => 'По умолчанию yandexgpt-lite — консультант на сайте должен быть дешёвым.'),

    // ── каналы ──────────────────────────────────────────────────────────
    array('key' => 'max_token', 'file' => 'bot', 'group' => 'Каналы и боты', 'secret' => true,
          'title' => 'Токен бота MAX',
          'hint' => 'Первый бот: заявки и уведомления в MAX.'),
    array('key' => 'max_chat_id', 'file' => 'bot', 'group' => 'Каналы и боты', 'secret' => false,
          'title' => 'Канал в MAX', 'hint' => 'Идентификатор канала, куда публикуются посты.'),
    array('key' => 'max_post_token', 'file' => 'bot', 'group' => 'Каналы и боты', 'secret' => true,
          'title' => 'Токен для публикации в MAX',
          'hint' => 'Если админом канала сделан другой бот. Пусто — публикует основной.'),
    array('key' => 'tg_channel', 'file' => 'bot', 'group' => 'Каналы и боты', 'secret' => false,
          'title' => 'Канал в Telegram', 'hint' => '@имя канала или числовой идентификатор.'),
    array('key' => 'max2_token', 'file' => 'bot', 'group' => 'Каналы и боты', 'secret' => true,
          'title' => 'Токен бота-консультанта MAX', 'hint' => 'Второй бот: отвечает по базе, считает бюджет, принимает заявки.'),
    array('key' => 'max_webhook_secret', 'file' => 'bot', 'group' => 'Каналы и боты', 'secret' => true,
          'title' => 'Секрет вебхука первого бота MAX',
          'hint' => 'Пока поле пусто, вебхук не принимает события и бот молчит: без секрета '
                  . 'в него мог писать кто угодно. Задайте строку и переустановите вебхук '
                  . 'адресом /bot/max.php?s=<секрет>.'),
    array('key' => 'tg_webhook_secret', 'file' => 'bot', 'group' => 'Каналы и боты', 'secret' => true,
          'title' => 'Секрет вебхука бота Telegram',
          'hint' => 'Пока поле пусто, вебхук закрыт. Задайте строку и переустановите вебхук: '
                  . 'setWebhook с параметром secret_token.'),
    array('key' => 'max2_webhook_secret', 'file' => 'bot', 'group' => 'Каналы и боты', 'secret' => true,
          'title' => 'Секрет вебхука бота-консультанта',
          'hint' => 'Подставляется в адрес вебхука при подписке: /bot/max2.php?s=<секрет>. '
                  . 'Пока поле пусто, вебхук не принимает события и консультант молчит.'),
    array('key' => 'max_collect_secret', 'file' => 'bot', 'group' => 'Каналы и боты', 'secret' => true,
          'title' => 'Секрет приёмника событий',
          'hint' => 'Закрывает /bot/max-collect.php — приёмник, который только запоминает номера '
                  . 'чатов. Кабинет заводит секрет сам, когда вы нажимаете «Получать события '
                  . 'на сайт» на вкладке «Каналы»; руками его менять нужно разве что при утечке — '
                  . 'тогда подписку придётся поставить заново.'),
    array('key' => 'max2_admin_id', 'file' => 'bot', 'group' => 'Каналы и боты', 'secret' => false,
          'title' => 'Владелец в боте', 'hint' => 'Кому бот показывает деньги и полную сводку.'),
    array('key' => 'max2_managers', 'file' => 'bot', 'group' => 'Каналы и боты', 'secret' => false,
          'title' => 'Менеджеры в боте', 'hint' => 'Идентификаторы через запятую: сводка без денег.'),
    array('key' => 'max_publish_key', 'file' => 'bot', 'group' => 'Каналы и боты', 'secret' => true,
          'title' => 'Ключ публикатора', 'hint' => 'Им подписан вызов по расписанию, который выкладывает очередь.'),

    // ── креативы ────────────────────────────────────────────────────────
    array('key' => 'higgs_key_id', 'file' => 'bot', 'group' => 'Креативы', 'secret' => false,
          'title' => 'Идентификатор ключа Higgsfield',
          'hint' => 'Пара ключей заводится в консоли Higgsfield (cloud.higgsfield.ai) и оплачивается '
                  . 'отдельно от подписки на сайте. Без неё кнопка «Креатив» в разделе «Каналы» не работает.'),
    array('key' => 'higgs_key_secret', 'file' => 'bot', 'group' => 'Креативы', 'secret' => true,
          'title' => 'Секрет ключа Higgsfield',
          'hint' => 'Показывается в консоли один раз при создании ключа. Потерян — заводится новый.'),
    array('key' => 'higgs_model', 'file' => 'bot', 'group' => 'Креативы', 'secret' => false,
          'title' => 'Модель картинок',
          'hint' => 'Пусто — higgsfield-ai/soul/v2/standard. Меняется, если понадобится другая модель.'),
  );
}

/** Маска значения: видно начало и конец, середина скрыта. */
function t_mask($v) {
  $v = (string)$v;
  $n = mb_strlen($v);
  if ($n === 0) return '';
  if ($n <= 8) return mb_substr($v, 0, 2) . str_repeat('·', max(1, $n - 2));
  return mb_substr($v, 0, 4) . str_repeat('·', 4) . mb_substr($v, -4);
}

function t_read($path) {
  if (!is_readable($path)) return array();
  $c = include $path;
  return is_array($c) ? $c : array();
}

/**
 * Запись конфига. Файл пересобирается целиком из массива — так синтаксис
 * корректен по построению и сломать сайт опечаткой нельзя. Перед заменой
 * откладывается копия: конфиг — единственное место, где живут токены,
 * и потерять его нельзя.
 */
function t_write($path, $cfg) {
  if (is_readable($path)) {
    $bak = $path . '.bak-' . date('Ymd-His');
    @copy($path, $bak);
    // храним последние пять копий, остальные убираем
    $old = glob($path . '.bak-*');
    if ($old && count($old) > 5) {
      sort($old);
      foreach (array_slice($old, 0, count($old) - 5) as $f) @unlink($f);
    }
  }
  $out = "<?php\n// Секреты проекта. Файл лежит ВНЕ корня сайта и не попадает в репозиторий.\n"
       . "// Последняя правка из кабинета: " . date('d.m.Y H:i') . "\n\nreturn "
       . var_export($cfg, true) . ";\n";
  $tmp = $path . '.tmp-' . getmypid();
  if (@file_put_contents($tmp, $out) === false) return false;
  return @rename($tmp, $path);
}

$raw = file_get_contents('php://input', false, null, 0, 200000);
$in = json_decode((string)$raw, true);
if (!is_array($in)) $in = array();
$action = isset($in['action']) ? (string)$in['action'] : (isset($_GET['action']) ? (string)$_GET['action'] : 'list');

if ($action === 'list') {
  $cfgs = array();
  $files = array();
  foreach ($FILES as $k => $f) {
    $cfgs[$k] = t_read($f['path']);
    $files[$k] = array('title' => $f['title'], 'exists' => is_readable($f['path']),
                       'writable' => is_writable($f['path']) || (!file_exists($f['path']) && is_writable(dirname($f['path']))));
  }
  $out = array();
  foreach (t_fields() as $fl) {
    $v = isset($cfgs[$fl['file']][$fl['key']]) ? $cfgs[$fl['file']][$fl['key']] : '';
    if (is_array($v)) $v = implode(', ', $v);
    $out[] = array(
      'key' => $fl['key'], 'file' => $fl['file'], 'group' => $fl['group'],
      'title' => $fl['title'], 'hint' => $fl['hint'], 'secret' => !empty($fl['secret']),
      'filled' => ((string)$v !== ''),
      'shown' => !empty($fl['secret']) ? t_mask($v) : (string)$v,
    );
  }
  // то, что лежит в конфигах, но не описано здесь, — чтобы не потерять
  $known = array();
  foreach (t_fields() as $fl) $known[$fl['key']] = true;
  $extra = array();
  foreach ($cfgs as $fk => $c) {
    foreach ($c as $k => $v) if (!isset($known[$k])) $extra[] = $fk . ' · ' . $k;
  }
  echo json_encode(array('ok' => true, 'fields' => $out, 'files' => $files,
                         'extra' => $extra, 'user' => $user), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'save') {
  $vals = isset($in['values']) && is_array($in['values']) ? $in['values'] : array();
  $clear = isset($in['clear']) && is_array($in['clear']) ? $in['clear'] : array();
  $known = array();
  foreach (t_fields() as $fl) $known[$fl['key']] = $fl['file'];

  $changed = array();
  $byFile = array();
  foreach ($vals as $k => $v) {
    $k = (string)$k;
    if (!isset($known[$k])) continue;
    $v = trim((string)$v);
    if ($v === '') continue;                   // пустое поле ничего не затирает
    $byFile[$known[$k]][$k] = $v;
    $changed[] = $k;
  }
  foreach ($clear as $k) {
    $k = (string)$k;
    if (!isset($known[$k])) continue;
    $byFile[$known[$k]][$k] = null;            // null — пометка «убрать ключ»
    $changed[] = $k . ' (очищен)';
  }
  if (!$byFile) {
    echo json_encode(array('ok' => true, 'changed' => array(), 'note' => 'менять нечего'),
                     JSON_UNESCAPED_UNICODE);
    exit;
  }

  $errors = array();
  foreach ($byFile as $fk => $pairs) {
    $path = $FILES[$fk]['path'];
    $cfg = t_read($path);
    foreach ($pairs as $k => $v) {
      if ($v === null) unset($cfg[$k]); else $cfg[$k] = $v;
    }
    if (!t_write($path, $cfg)) $errors[] = $FILES[$fk]['title'] . ': не удалось записать';
  }
  echo json_encode(array('ok' => !$errors, 'changed' => $changed,
                         'error' => $errors ? implode('; ', $errors) : ''),
                   JSON_UNESCAPED_UNICODE);
  exit;
}

http_response_code(400);
echo json_encode(array('ok' => false, 'error' => 'неизвестное действие'), JSON_UNESCAPED_UNICODE);
