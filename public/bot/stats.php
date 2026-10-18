<?php
/**
 * Сводка по объекту для бота: заявки, реклама, поиск, очередь публикаций.
 *
 * Данные те же, что в /admin/analytics/, но читаются напрямую из файлов
 * в домашней папке. Пересказывать сюда всю аналитику незачем: в мессенджере
 * нужен короткий ответ «что происходит», а разбор по кампаниям и фразам
 * остаётся в админке, где для него есть таблицы.
 *
 * Права разделены намеренно. Менеджер видит работу — заявки и диалоги;
 * деньги, расход рекламы и стоимость заявки видит только владелец.
 * Это не вопрос доверия, а вопрос того, кому эти цифры нужны для решений.
 */

if (!function_exists('sfera_stats_home')) {

function sfera_stats_home() {
  $root = isset($_SERVER['DOCUMENT_ROOT']) ? $_SERVER['DOCUMENT_ROOT'] : dirname(dirname(__DIR__));
  return dirname($root);
}

/** Кто этот человек для бота: owner, manager или guest. */
function sfera_stats_role($cfg, $uid) {
  $uid = (string)$uid;
  if ($uid === '') return 'guest';
  $owner = array();
  foreach (array('max2_admin_id', 'max_admin_id') as $k) {
    if (!empty($cfg[$k])) $owner[] = (string)$cfg[$k];
  }
  if (in_array($uid, $owner, true)) return 'owner';
  $mgr = isset($cfg['max2_managers']) ? $cfg['max2_managers'] : array();
  if (is_string($mgr)) $mgr = preg_split('/[\s,;]+/', $mgr, -1, PREG_SPLIT_NO_EMPTY);
  if (is_array($mgr)) {
    foreach ($mgr as $m) if ((string)$m === $uid) return 'manager';
  }
  return 'guest';
}

/** Заявки за период из leads.log. Формат строки — как у аналитики сайта. */
function sfera_stats_leads($from, $to) {
  $f = sfera_stats_home() . '/leads.log';
  $out = array('total' => 0, 'by_form' => array(), 'by_source' => array(), 'last' => array());
  if (!is_readable($f)) return $out;
  $fh = @fopen($f, 'r');
  if (!$fh) return $out;
  while (($line = fgets($fh)) !== false) {
    if (!preg_match('/^\[(\d{4}-\d{2}-\d{2}) ([\d:]+)\]\s*(.*)$/u', trim($line), $m)) continue;
    if ($m[1] < $from || $m[1] > $to) continue;
    $rec = array('date' => $m[1], 'time' => $m[2], 'form' => '', 'source' => '', 'phone' => '');
    foreach (explode('|', $m[3]) as $part) {
      $part = trim($part);
      if (strpos($part, ':') === false) continue;
      $kv = explode(':', $part, 2);
      $k = trim($kv[0]); $v = trim($kv[1]);
      if ($k === 'Форма') $rec['form'] = $v;
      elseif ($k === 'utm_source') $rec['source'] = $v;
      elseif ($k === 'Телефон') $rec['phone'] = $v;
    }
    $out['total']++;
    $key = $rec['form'] !== '' ? $rec['form'] : 'без формы';
    if (!isset($out['by_form'][$key])) $out['by_form'][$key] = 0;
    $out['by_form'][$key]++;
    $src = $rec['source'] !== '' ? $rec['source'] : 'прямой';
    if (!isset($out['by_source'][$src])) $out['by_source'][$src] = 0;
    $out['by_source'][$src]++;
    $out['last'][] = $rec;
  }
  fclose($fh);
  arsort($out['by_form']);
  arsort($out['by_source']);
  $out['last'] = array_slice($out['last'], -5);
  return $out;
}

/** Реклама и посещаемость за период из накопленного daily.json. */
function sfera_stats_daily($from, $to) {
  $f = sfera_stats_home() . '/analytics/daily.json';
  $out = array('ok' => false, 'clicks' => 0, 'cost' => 0.0, 'impressions' => 0,
               'visits' => 0, 'users' => 0, 'days' => 0, 'top' => array());
  if (!is_readable($f)) return $out;
  $d = json_decode((string)file_get_contents($f), true);
  if (!is_array($d)) return $out;
  $out['ok'] = true;
  foreach ($d as $date => $row) {
    if (!is_string($date) || $date < $from || $date > $to) continue;
    $out['days']++;
    if (!empty($row['direct'])) {
      $out['clicks'] += (int)$row['direct']['clicks'];
      $out['cost'] += (float)$row['direct']['cost'];
      $out['impressions'] += (int)$row['direct']['impressions'];
      if (!empty($row['direct']['campaigns'])) {
        foreach ($row['direct']['campaigns'] as $name => $n) {
          if (!isset($out['top'][$name])) $out['top'][$name] = array('clicks' => 0, 'cost' => 0.0);
          $out['top'][$name]['clicks'] += (int)$n['clicks'];
          $out['top'][$name]['cost'] += (float)$n['cost'];
        }
      }
    }
    if (!empty($row['metrika'])) {
      $out['visits'] += (int)$row['metrika']['visits'];
      $out['users'] += (int)$row['metrika']['users'];
    }
  }
  uasort($out['top'], 'sfera_stats_cmp_cost');
  $out['top'] = array_slice($out['top'], 0, 4, true);
  return $out;
}

function sfera_stats_cmp_cost($a, $b) {
  if ($a['cost'] == $b['cost']) return 0;
  return ($a['cost'] < $b['cost']) ? 1 : -1;
}

/** Диалоги чат-ассистента на сайте: сколько и сколько из них с контактом. */
function sfera_stats_dialogs($from) {
  $dir = sfera_stats_home() . '/chat-dialogs';
  $out = array('total' => 0, 'with_phone' => 0);
  if (!is_dir($dir)) return $out;
  $files = @scandir($dir);
  if (!$files) return $out;
  foreach ($files as $name) {
    if (substr($name, 0, 1) === '.' || substr($name, -5) !== '.json') continue;
    $p = $dir . '/' . $name;
    if (@filemtime($p) < strtotime($from)) continue;
    $out['total']++;
    $j = json_decode((string)@file_get_contents($p), true);
    if (is_array($j) && !empty($j['phone'])) $out['with_phone']++;
  }
  return $out;
}

/** Расход YandexGPT: он платный, и бот должен уметь о нём напомнить. */
function sfera_stats_tokens() {
  $f = sfera_stats_home() . '/analytics/tokens.json';
  if (!is_readable($f)) return null;
  $j = json_decode((string)file_get_contents($f), true);
  return is_array($j) ? $j : null;
}

/**
 * Готовый текст сводки. Период — «неделя» или «месяц».
 * Роль решает, что в тексте окажется.
 */
function sfera_stats_text($cfg, $role, $period = 'week') {
  $days = ($period === 'month') ? 30 : 7;
  $to = gmdate('Y-m-d', time() + 3 * 3600);
  $from = gmdate('Y-m-d', time() + 3 * 3600 - $days * 86400);

  $leads = sfera_stats_leads($from, $to);
  $dial = sfera_stats_dialogs($from);

  $t = ($days === 30 ? 'За 30 дней' : 'За неделю') . ' (' . $from . ' — ' . $to . ")\n\n";
  $t .= 'Заявки: ' . $leads['total'] . "\n";
  if ($leads['by_form']) {
    $i = 0;
    foreach ($leads['by_form'] as $form => $n) {
      $t .= '  • ' . $form . ': ' . $n . "\n";
      if (++$i >= 4) break;
    }
  }
  if ($leads['by_source']) {
    $parts = array();
    $i = 0;
    foreach ($leads['by_source'] as $src => $n) { $parts[] = $src . ' ' . $n; if (++$i >= 4) break; }
    $t .= 'Источники: ' . implode(', ', $parts) . "\n";
  }
  $t .= 'Диалоги с ассистентом: ' . $dial['total']
      . ($dial['with_phone'] ? ', с контактом ' . $dial['with_phone'] : '') . "\n";

  if ($role === 'owner') {
    $d = sfera_stats_daily($from, $to);
    if ($d['ok'] && ($d['clicks'] || $d['cost'])) {
      $t .= "\nДирект: " . number_format($d['clicks'], 0, ',', ' ') . ' кликов, '
          . number_format($d['cost'], 0, ',', ' ') . " ₽\n";
      if ($leads['total'] > 0 && $d['cost'] > 0) {
        $t .= 'Заявка обходится в ' . number_format($d['cost'] / $leads['total'], 0, ',', ' ') . " ₽\n";
      }
      foreach ($d['top'] as $name => $n) {
        $t .= '  • ' . mb_substr($name, 0, 34) . ': ' . $n['clicks'] . ' кл., '
            . number_format($n['cost'], 0, ',', ' ') . " ₽\n";
      }
    }
    if ($d['ok'] && $d['visits']) {
      $t .= 'Сайт: ' . number_format($d['visits'], 0, ',', ' ') . ' визитов, '
          . number_format($d['users'], 0, ',', ' ') . " посетителей\n";
    }
    $tok = sfera_stats_tokens();
    if ($tok && !empty($tok['total'])) {
      $sum = is_array($tok['total']) && isset($tok['total']['rub']) ? $tok['total']['rub'] : $tok['total'];
      if (is_numeric($sum)) $t .= 'Расход на ИИ накопительно: ' . number_format((float)$sum, 0, ',', ' ') . " ₽\n";
    }
  }

  if (function_exists('sfera_q_stats')) {
    $q = sfera_q_stats();
    $t .= "\nОчередь публикаций: ждёт " . $q['waiting'] . ', опубликовано ' . $q['posted']
        . ($q['error'] ? ', с ошибкой ' . $q['error'] : '')
        . ($q['next'] !== '' ? "\nСледующий пост: " . $q['next'] : '') . "\n";
  }

  if ($role !== 'owner') {
    $t .= "\nДеньги и расход рекламы показываются только владельцу.";
  }
  return $t;
}

}
