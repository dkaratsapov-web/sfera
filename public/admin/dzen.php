<?php
/**
 * Этапы статей Дзена: согласование и отметка о выходе.
 *
 * Текст статьи живёт в репозитории, а решение «эту берём» принимает
 * владелец в кабинете — и это решение должно переживать выкладку сайта.
 * Поэтому оно лежит вне корня: <домашняя папка>/dzen-plan/state.json.
 *
 * Зачем вообще этап. Обложки рисуются через Higgsfield и стоят денег и
 * времени, поэтому их делают только для согласованных статей. Пока
 * статья в черновике — это тема и текст, и ничего больше.
 *
 *   GET                       состояние по всем статьям
 *   POST slug=…&stage=…       черновик | согласована | опубликована
 *   POST slug=…&note=…        замечание к статье
 */
require_once __DIR__ . '/auth-lib.php';
sfera_admin_api_guard();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

$dir = dirname($_SERVER['DOCUMENT_ROOT']) . '/dzen-plan';
$file = $dir . '/state.json';

function sfera_dzen_state($file) {
  if (!is_readable($file)) return array();
  $d = json_decode((string)file_get_contents($file), true);
  return is_array($d) ? $d : array();
}

$STAGES = array('черновик', 'согласована', 'опубликована');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  echo json_encode(array('ok' => true, 'state' => sfera_dzen_state($file)), JSON_UNESCAPED_UNICODE);
  exit;
}

$slug = isset($_POST['slug']) ? trim((string)$_POST['slug']) : '';
if (!preg_match('~^[a-z0-9][a-z0-9-]{0,80}$~', $slug)) {
  http_response_code(400);
  echo json_encode(array('ok' => false, 'error' => 'Неверное имя статьи.'), JSON_UNESCAPED_UNICODE);
  exit;
}

$state = sfera_dzen_state($file);
$rec = isset($state[$slug]) && is_array($state[$slug]) ? $state[$slug] : array();

if (isset($_POST['stage'])) {
  $stage = trim((string)$_POST['stage']);
  if (!in_array($stage, $STAGES, true)) {
    http_response_code(400);
    echo json_encode(array('ok' => false, 'error' => 'Неизвестный этап.'), JSON_UNESCAPED_UNICODE);
    exit;
  }
  $rec['stage'] = $stage;
  $rec['at'] = date('d.m.Y H:i');
  $rec['by'] = sfera_admin_user();
}
if (isset($_POST['note'])) {
  // Замечание — это то, что нужно поправить в тексте до обложки.
  $rec['note'] = mb_substr(trim((string)$_POST['note']), 0, 2000);
}

$state[$slug] = $rec;

if (!is_dir($dir) && !@mkdir($dir, 0775, true)) {
  http_response_code(500);
  echo json_encode(array('ok' => false,
    'error' => 'Не удалось создать папку состояния рядом с сайтом.'), JSON_UNESCAPED_UNICODE);
  exit;
}
$tmp = $file . '.tmp';
$json = json_encode($state, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
if (@file_put_contents($tmp, $json) === false || !@rename($tmp, $file)) {
  // Молча «принято» отвечать нельзя: так уже терялись заявки. Если php
  // не может писать, человек должен узнать об этом сразу.
  @unlink($tmp);
  http_response_code(500);
  echo json_encode(array('ok' => false,
    'error' => 'Состояние не сохранилось: у php нет прав на запись в dzen-plan.'), JSON_UNESCAPED_UNICODE);
  exit;
}

echo json_encode(array('ok' => true, 'slug' => $slug, 'rec' => $rec), JSON_UNESCAPED_UNICODE);
