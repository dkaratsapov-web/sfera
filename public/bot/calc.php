<?php
/**
 * Расчёт бюджета объекта в боте.
 *
 * Считает по тем же ставкам, что страница расчёта на сайте
 * (content/calc-budget.json → bot/calc-rates.json), чтобы бот и сайт
 * не называли разные цифры по одному объекту.
 *
 * В боте спрашиваем только три вещи: тип, площадь и тёплое ли здание.
 * Остальное берём по умолчанию и говорим об этом прямо — иначе разговор
 * превращается в анкету из восьми вопросов, которую никто не дослушивает.
 * Полный расчёт с доками, мощностью и участком — на странице сайта.
 */

if (!function_exists('sfera_calc_rates')) {

function sfera_calc_rates() {
  static $r = null;
  if ($r !== null) return $r;
  $f = __DIR__ . '/calc-rates.json';
  $r = is_readable($f) ? json_decode((string)file_get_contents($f), true) : array();
  if (!is_array($r)) $r = array();
  return $r;
}

/** Типы объектов: ключ → название. */
function sfera_calc_types() {
  $r = sfera_calc_rates();
  $out = array();
  if (!empty($r['types']) && is_array($r['types'])) {
    foreach ($r['types'] as $k => $t) $out[$k] = isset($t['title']) ? $t['title'] : $k;
  }
  return $out;
}

/**
 * Расчёт. Возвращает строки сметы и итог вилкой.
 * $warm — тёплое здание (дороже коробка), $area — площадь здания в м².
 */
function sfera_calc($type, $area, $warm = true) {
  $r = sfera_calc_rates();
  if (empty($r['types'][$type]) || empty($r['common'])) return null;
  $area = (float)$area;
  if ($area <= 0) return null;
  $t = $r['types'][$type];
  $c = $r['common'];

  // Участок по умолчанию — вдвое больше здания: типичная посадка
  // коммерческого объекта с проездами и парковкой.
  $plot = $area * 2;
  $ha = $plot / 10000;
  $pave = round($area * (isset($t['yard_share']) ? $t['yard_share'] : 1.4));
  $shell = ($warm && !empty($t['shell'])) ? $t['shell'] : (!empty($t['shell_cold']) ? $t['shell_cold'] : $t['shell']);

  $rows = array();
  $add = function ($name, $lo, $hi) use (&$rows) { $rows[] = array('n' => $name, 'lo' => $lo, 'hi' => $hi); };

  $add('Изыскания', $c['survey_base'][0] + $ha * $c['survey_per_ha'][0],
                    $c['survey_base'][1] + $ha * $c['survey_per_ha'][1]);
  $add('Проект', $area * $shell[0] * $c['project_share'][0], $area * $shell[1] * $c['project_share'][1]);
  $add('Коробка здания', $area * $shell[0], $area * $shell[1]);
  $add('Пол под нагрузку', $area * $t['floor'][0], $area * $t['floor'][1]);
  $add('Пожаротушение', $c['fire_project'][0] + $area * $t['fire'][0],
                        $c['fire_project'][1] + $area * $t['fire'][1]);
  $add('Площадка и проезды', $pave * $c['paving'][0], $pave * $c['paving'][1]);
  $add('Технический план', $c['tech_plan'][0], $c['tech_plan'][1]);

  $lo = 0; $hi = 0;
  foreach ($rows as $x) { $lo += $x['lo']; $hi += $x['hi']; }
  return array('rows' => $rows, 'lo' => $lo, 'hi' => $hi, 'area' => $area,
               'type' => isset($t['title']) ? $t['title'] : $type, 'warm' => $warm, 'pave' => $pave);
}

/** Деньги в человеческом виде: миллионы, без копеек и хвостов. */
function sfera_calc_money($v) {
  $v = (float)$v;
  if ($v >= 1000000) {
    $m = $v / 1000000;
    return str_replace('.', ',', (string)round($m, $m < 10 ? 1 : 0)) . ' млн ₽';
  }
  if ($v >= 1000) return number_format($v / 1000, 0, ',', ' ') . ' тыс. ₽';
  return number_format($v, 0, ',', ' ') . ' ₽';
}

/** Текст расчёта для сообщения в боте. */
function sfera_calc_text($res) {
  if (!$res) return '';
  $t = $res['type'] . ', ' . number_format($res['area'], 0, ',', ' ') . " м²"
     . ($res['warm'] ? ', тёплое' : ', холодное') . "\n\n";
  foreach ($res['rows'] as $r) {
    $t .= '• ' . $r['n'] . ': ' . sfera_calc_money($r['lo']) . ' — ' . sfera_calc_money($r['hi']) . "\n";
  }
  $t .= "\nИтого: " . sfera_calc_money($res['lo']) . ' — ' . sfera_calc_money($res['hi']) . "\n";
  $t .= 'За метр: ' . sfera_calc_money($res['lo'] / $res['area']) . ' — '
      . sfera_calc_money($res['hi'] / $res['area']) . "\n\n";
  $t .= "Это ориентир по рыночным ставкам, а не коммерческое предложение. "
      . "В расчёте участок принят вдвое больше здания, доки и подключение мощности не учтены: "
      . "их считают по конкретному объекту.";
  return $t;
}

}
