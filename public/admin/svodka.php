<?php
/**
 * Данные для главной страницы кабинета.
 *
 * Собирает то, что уже считают другие части системы: заявки из leads.log,
 * очередь публикаций, реклама и посещаемость из накопленного daily.json,
 * диалоги ассистента. Своих вычислений здесь нет — только сборка в одну
 * короткую сводку, чтобы кабинет открывался ответом «что происходит»,
 * а не пустым экраном.
 */

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');

require_once __DIR__ . '/auth-lib.php';
$user = sfera_admin_user();
if ($user === '' && sfera_admin_enabled()) {
  http_response_code(403);
  echo json_encode(array('ok' => false, 'error' => 'нужен вход'), JSON_UNESCAPED_UNICODE);
  exit;
}

require_once dirname(__DIR__) . '/bot/queue.php';
require_once dirname(__DIR__) . '/bot/stats.php';

$days = isset($_GET['days']) ? max(1, min(90, (int)$_GET['days'])) : 7;
$to = gmdate('Y-m-d', time() + 3 * 3600);
$from = gmdate('Y-m-d', time() + 3 * 3600 - $days * 86400);
$prevFrom = gmdate('Y-m-d', time() + 3 * 3600 - 2 * $days * 86400);
$prevTo = gmdate('Y-m-d', time() + 3 * 3600 - ($days + 1) * 86400);

$leads = sfera_stats_leads($from, $to);
$leadsPrev = sfera_stats_leads($prevFrom, $prevTo);
$daily = sfera_stats_daily($from, $to);
$dial = sfera_stats_dialogs($from);
$q = sfera_q_stats();

/* Ближайшие публикации: не цифра, а список — владелец должен видеть,
   что именно выйдет и куда, не открывая раздел каналов. */
$next = array();
foreach (sfera_q_all() as $it) {
  if ((isset($it['status']) ? $it['status'] : '') !== 'waiting') continue;
  $next[] = array(
    'at' => isset($it['at']) ? $it['at'] : '',
    'text' => mb_substr(trim(str_replace("\n", ' ', isset($it['text']) ? $it['text'] : '')), 0, 90),
    'where' => sfera_ch_names($it),
  );
  if (count($next) >= 4) break;
}

/* Что опубликовано на сайте за последнее время — по карточкам календаря. */
$plan = array();
$dir = dirname(dirname(__DIR__)) . '/content/plan';
if (!is_dir($dir)) $dir = dirname(__DIR__) . '/content/plan';
if (is_dir($dir)) {
  $files = glob($dir . '/*.md');
  if ($files) {
    usort($files, 'sfera_svodka_newer');
    foreach (array_slice($files, 0, 5) as $f) {
      $raw = (string)@file_get_contents($f, false, null, 0, 1200);
      $get = function ($k) use ($raw) {
        return preg_match('/^' . $k . ':\s*"?(.*?)"?\s*$/m', $raw, $m) ? trim($m[1]) : '';
      };
      $plan[] = array('title' => $get('title'), 'platform' => $get('platform'),
                      'status' => $get('status'), 'date' => $get('date'));
    }
  }
}

function sfera_svodka_newer($a, $b) {
  $x = @filemtime($a); $y = @filemtime($b);
  if ($x === $y) return 0;
  return ($x < $y) ? 1 : -1;
}

$cpl = ($leads['total'] > 0 && !empty($daily['cost'])) ? $daily['cost'] / $leads['total'] : null;

echo json_encode(array(
  'ok' => true,
  'user' => $user !== '' ? $user : 'вход не настроен',
  'period' => array('days' => $days, 'from' => $from, 'to' => $to),
  'leads' => array('total' => $leads['total'], 'prev' => $leadsPrev['total'],
                   'by_form' => $leads['by_form'], 'by_source' => $leads['by_source'],
                   'last' => $leads['last']),
  'ads' => array('ok' => $daily['ok'], 'clicks' => $daily['clicks'], 'cost' => round($daily['cost']),
                 'visits' => $daily['visits'], 'users' => $daily['users'], 'cpl' => $cpl ? round($cpl) : null),
  'dialogs' => $dial,
  'queue' => $q,
  'next' => $next,
  'plan' => $plan,
), JSON_UNESCAPED_UNICODE);
