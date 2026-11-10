<?php
// Диагностика отправки в Telegram: берёт токен и чат из конфига и
// спрашивает у Telegram напрямую, что не так. lead-send.php ответ API
// не сохраняет, поэтому причина молчания иначе не видна.

$cfg = require '/var/www/sfera/lead.config.php';
$t   = isset($cfg['tg_token']) ? $cfg['tg_token'] : '';
$c   = isset($cfg['tg_chat_id']) ? (string)$cfg['tg_chat_id'] : '';
// Тот же адрес, по которому отправляет сайт: на reg.ru сам Telegram
// закрыт, и запросы идут через пересылку. Проверять надо тот путь,
// который работает, а не тот, который должен был бы работать.
$api = !empty($cfg['tg_api']) ? rtrim($cfg['tg_api'], '/') : 'https://api.telegram.org';

if ($t === '') { echo "в конфиге нет tg_token\n"; exit(1); }
if ($c === '') { echo "в конфиге нет tg_chat_id\n"; exit(1); }
echo "чат в конфиге: $c\n";
echo "путь отправки: $api\n\n";

function tg($token, $method, $params = array()) {
  global $api;
  $url = $api . '/bot' . $token . '/' . $method;
  $ch = curl_init($url);
  curl_setopt_array($ch, array(
    CURLOPT_POST => !empty($params),
    CURLOPT_POSTFIELDS => http_build_query($params),
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 20,
  ));
  $r = curl_exec($ch);
  $e = curl_error($ch);
  curl_close($ch);
  if ($r === false) return array('ok' => false, 'description' => 'сеть: ' . $e);
  $j = json_decode($r, true);
  return is_array($j) ? $j : array('ok' => false, 'description' => 'не разобрался в ответе: ' . substr($r, 0, 200));
}

$me = tg($t, 'getMe');
if (empty($me['ok'])) {
  echo "ТОКЕН НЕ РАБОТАЕТ: " . (isset($me['description']) ? $me['description'] : '?') . "\n";
  exit(1);
}
echo "бот: @" . $me['result']['username'] . " (" . $me['result']['first_name'] . ")\n";

$chat = tg($t, 'getChat', array('chat_id' => $c));
if (empty($chat['ok'])) {
  echo "ЧАТ НЕДОСТУПЕН: " . (isset($chat['description']) ? $chat['description'] : '?') . "\n";
  echo "\nЧаще всего это значит одно из двух:\n";
  echo "  — бот не состоит в этой группе;\n";
  echo "  — идентификатор чата изменился (группа стала супергруппой).\n";
  echo "\nЧто видел бот в последнее время:\n";
  $up = tg($t, 'getUpdates');
  if (!empty($up['ok']) && $up['result']) {
    foreach ($up['result'] as $u) {
      foreach (array('message','my_chat_member','channel_post') as $k) {
        if (isset($u[$k]['chat'])) {
          $x = $u[$k]['chat'];
          printf("  %-16s %-12s %s\n", $x['id'], $x['type'],
                 isset($x['title']) ? $x['title'] : (isset($x['first_name']) ? $x['first_name'] : ''));
        }
      }
    }
  } else {
    echo "  ничего (события забирает вебхук либо их не было)\n";
  }
  exit(1);
}
echo "чат: " . (isset($chat['result']['title']) ? $chat['result']['title'] : $chat['result']['type']) . "\n";

$send = tg($t, 'sendMessage', array(
  'chat_id' => $c,
  'text' => "Проверка связи с сервером.\nЕсли вы видите это сообщение — заявки с сайта будут приходить сюда.",
));
if (empty($send['ok'])) {
  echo "ОТПРАВКА НЕ ПРОШЛА: " . (isset($send['description']) ? $send['description'] : '?') . "\n";
  exit(1);
}
echo "\nСООБЩЕНИЕ ОТПРАВЛЕНО — проверьте группу\n";
