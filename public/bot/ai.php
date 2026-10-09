<?php
/**
 * ИИ в боте: понимает сообщение человека и отвечает по базе знаний.
 *
 * Чего ИИ здесь НЕ делает — не проверяет подписку. Подписка это факт
 * в API мессенджера, а не предмет рассуждения: модель про неё ничего
 * знать не может и, если её спросить, уверенно соврёт.
 *
 * Что он делает: разбирает свободное сообщение. Человек пишет «подписался»,
 * «где калькулятор», «а сколько стоит склад» — и бот отличает просьбу
 * выдать обещанное от вопроса по делу. Раньше любое сообщение означало
 * одно и то же, и на вопрос про цену человек получал приветствие.
 *
 * База знаний — та же, что у ассистента на сайте: public/chat-kb.json.
 */

/** Записи базы, подходящие к вопросу. Поиск простой, по словам: база
 *  небольшая, а тащить в промпт двести записей незачем. */
function bot_kb_find($text, $limit = 4) {
  $f = dirname(__DIR__) . '/chat-kb.json';
  if (!is_readable($f)) return array();
  $kb = json_decode((string)file_get_contents($f), true);
  $items = isset($kb['items']) ? $kb['items'] : (is_array($kb) ? $kb : array());
  if (!$items) return array();

  $words = preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower($text), -1, PREG_SPLIT_NO_EMPTY);
  $words = array_filter($words, 'bot_kb_word');
  if (!$words) return array();

  $scored = array();
  foreach ($items as $it) {
    $hay = mb_strtolower((isset($it['q']) ? $it['q'] : '') . ' ' . (isset($it['a']) ? $it['a'] : ''));
    $n = 0;
    foreach ($words as $w) if (mb_strpos($hay, $w) !== false) $n++;
    if ($n) $scored[] = array('n' => $n, 'it' => $it);
  }
  if (!$scored) return array();
  usort($scored, 'bot_kb_cmp');
  return array_slice($scored, 0, $limit);
}

function bot_kb_word($w) { return mb_strlen($w) >= 4; }
function bot_kb_cmp($a, $b) { return $b['n'] - $a['n']; }

/**
 * Разбор сообщения. Возвращает намерение и ответ.
 *
 * Намерения всего три, и этого достаточно:
 *   give  — просит обещанное («подписался», «где файл», «дайте расчёт»);
 *   ask   — спрашивает по делу, ответ берём из базы;
 *   other — всё остальное, отвечаем по-человечески и напоминаем про шаг.
 *
 * Если ключа YandexGPT нет или модель не ответила, намерение определяется
 * по словам. Бот не должен молчать из-за того, что не работает ИИ.
 */
function bot_ai_understand($cfg, $text) {
  $text = trim((string)$text);
  $simple = bot_intent_simple($text);
  if ($text === '' || empty($cfg['yagpt_key']) || empty($cfg['yagpt_folder'])) {
    return array('intent' => $simple, 'reply' => '', 'how' => 'по словам');
  }

  $found = bot_kb_find($text);
  $ref = '';
  foreach ($found as $i => $f) {
    $ref .= "\n[" . ($i + 1) . "] " . $f['it']['q'] . "\n" . mb_substr($f['it']['a'], 0, 700) . "\n";
  }
  if ($ref === '') $ref = "\n(подходящих записей не нашлось)\n";

  $system =
    "Ты — бот проектной компании «Сфера» в мессенджере. Компания проектирует коммерческую "
    . "недвижимость и получает разрешения на строительство.\n"
    . "Человек пришёл за бесплатным расчётом бюджета объекта. Условие — подписка на канал компании.\n\n"
    . "Определи НАМЕРЕНИЕ сообщения:\n"
    . "give — человек говорит, что подписался, или просит прислать расчёт, калькулятор, файл;\n"
    . "ask — задаёт вопрос по делу: проектирование, разрешение, сроки, состав документов, цена;\n"
    . "other — всё остальное: приветствие, благодарность, не по теме.\n\n"
    . "ПРАВИЛА ОТВЕТА:\n"
    . "1. Отвечай только по справке ниже. Нет ответа — скажи, что уточнит инженер, и предложи оставить телефон.\n"
    . "2. Не называй стоимость, сроки по объекту, номера законов и СП, которых нет в справке.\n"
    . "3. По-русски, на «вы», два-три коротких предложения. Без списков, разметки и эмодзи.\n"
    . "4. Для give ответ оставь пустым: расчёт отправит сам бот.\n\n"
    . "Верни строго JSON одной строкой: {\"intent\":\"give|ask|other\",\"reply\":\"текст\"}\n\n"
    . "СПРАВКА:" . $ref;

  $out = bot_yagpt($cfg, $system, array(array('role' => 'user', 'text' => mb_substr($text, 0, 600))));
  if ($out === '') return array('intent' => $simple, 'reply' => '', 'how' => 'модель молчит');

  $j = null;
  if (preg_match('/\{.*\}/su', $out, $m)) $j = json_decode($m[0], true);
  if (!is_array($j) || empty($j['intent'])) {
    // Модель ответила текстом вместо JSON — это не повод терять ответ.
    return array('intent' => $simple, 'reply' => mb_substr($out, 0, 700), 'how' => 'ответ не разобран');
  }
  $intent = in_array($j['intent'], array('give', 'ask', 'other'), true) ? $j['intent'] : $simple;
  // Слова человека весомее догадки модели: «подписался» значит подписался.
  if ($simple === 'give') $intent = 'give';
  return array('intent' => $intent,
               'reply' => isset($j['reply']) ? mb_substr((string)$j['reply'], 0, 700) : '',
               'how' => 'модель');
}

/** Запасной разбор по словам — работает всегда, даже без ключа. */
function bot_intent_simple($text) {
  $t = mb_strtolower($text);
  if (preg_match('/(подписал|подписан|готово|где .*(файл|расчёт|расчет|калькулятор)|дай|пришли|скинь|хочу расч)/u', $t)) {
    return 'give';
  }
  if (mb_strlen($t) > 12 || mb_strpos($t, '?') !== false) return 'ask';
  return 'other';
}

/** Запрос к YandexGPT. Ключ и каталог — из того же конфига, что у сайта. */
function bot_yagpt($cfg, $system, $msgs) {
  $url   = !empty($cfg['yagpt_url']) ? $cfg['yagpt_url']
         : 'https://llm.api.cloud.yandex.net/foundationModels/v1/completion';
  $model = !empty($cfg['yagpt_model']) ? $cfg['yagpt_model'] : 'yandexgpt-lite';
  $body = array(
    'modelUri' => 'gpt://' . $cfg['yagpt_folder'] . '/' . $model . '/latest',
    'completionOptions' => array('stream' => false, 'temperature' => 0.2, 'maxTokens' => '350'),
    'messages' => array_merge(array(array('role' => 'system', 'text' => $system)), $msgs),
  );
  $ch = curl_init($url);
  curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
  curl_setopt($ch, CURLOPT_TIMEOUT, 20);
  curl_setopt($ch, CURLOPT_POST, true);
  curl_setopt($ch, CURLOPT_HTTPHEADER, array(
    'Content-Type: application/json',
    'Authorization: Api-Key ' . $cfg['yagpt_key'],
    'x-folder-id: ' . $cfg['yagpt_folder'],
  ));
  curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
  $res = curl_exec($ch);
  $code = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  curl_close($ch);
  if ($code >= 400 || !$res) {
    if (function_exists('max_log')) max_log('ИИ: HTTP ' . $code, mb_substr((string)$res, 0, 200));
    return '';
  }
  $j = json_decode($res, true);
  if (isset($j['error'])) {
    if (function_exists('max_log')) max_log('ИИ: отказ', mb_substr(json_encode($j['error'], JSON_UNESCAPED_UNICODE), 0, 200));
    return '';
  }
  return isset($j['result']['alternatives'][0]['message']['text'])
       ? trim($j['result']['alternatives'][0]['message']['text']) : '';
}
