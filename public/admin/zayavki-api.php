<?php
/**
 * API раздела «Заявки и спам-карантин» (/admin/zayavki/).
 * Доступ строго по сессии кабинета (sfera_admin_api_guard).
 */

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');

require_once __DIR__ . '/auth-lib.php';
require_once __DIR__ . '/../lead-send.php';
require_once __DIR__ . '/../lead-guard.php';

$user = sfera_admin_api_guard();
$cfg  = sfera_lead_config();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  http_response_code(405);
  echo json_encode(array('ok' => false, 'error' => 'method_not_allowed'));
  exit;
}

$raw = file_get_contents('php://input', false, null, 0, 20000);
$req = json_decode($raw, true);
if (!is_array($req)) $req = $_POST;
$action = isset($req['action']) ? (string)$req['action'] : 'list';

if ($action === 'list') {
  $filter = isset($req['filter']) ? (string)$req['filter'] : 'ok';
  $all = sfera_leads_db_load(null, 1000);
  $blocked = sfera_blocked_ips_load();

  $cntOk = 0;
  $cntSpam = 0;
  foreach ($all as $r) {
    if (isset($r['status']) && $r['status'] === 'spam') $cntSpam++;
    else $cntOk++;
  }

  $out = array();
  for ($i = count($all) - 1; $i >= 0; $i--) {
    $r = $all[$i];
    $st = (isset($r['status']) && $r['status'] === 'spam') ? 'spam' : 'ok';
    if ($filter === 'ok' && $st !== 'ok') continue;
    if ($filter === 'spam' && $st !== 'spam') continue;
    $out[] = array(
      'id'           => isset($r['id']) ? $r['id'] : '',
      'at'           => isset($r['at']) ? $r['at'] : '',
      'status'       => $st,
      'score'        => isset($r['score']) ? (int)$r['score'] : 0,
      'reasons'      => isset($r['reasons']) ? $r['reasons'] : array(),
      'delivered'    => !empty($r['delivered']),
      'ip'           => isset($r['ip']) ? $r['ip'] : '',
      'subnet24'     => isset($r['subnet24']) ? $r['subnet24'] : '',
      'phone'        => isset($r['phone']) ? $r['phone'] : '',
      'name'         => isset($r['name']) ? $r['name'] : '',
      'form'         => isset($r['form']) ? $r['form'] : '',
      'page'         => isset($r['page']) ? $r['page'] : '/',
      'screen'       => isset($r['screen']) ? $r['screen'] : '',
      'ym_client_id' => isset($r['ym_client_id']) ? $r['ym_client_id'] : '',
      'utm_source'   => isset($r['utm_source']) ? $r['utm_source'] : '',
      'yclid'        => isset($r['yclid']) ? $r['yclid'] : '',
      'referrer'     => isset($r['referrer']) ? $r['referrer'] : '',
      'signals'      => isset($r['signals']) ? $r['signals'] : array(),
    );
    if (count($out) >= 200) break;
  }

  echo json_encode(array(
    'ok'      => true,
    'counts'  => array('ok' => $cntOk, 'spam' => $cntSpam, 'all' => $cntOk + $cntSpam),
    'items'   => $out,
    'blocked' => $blocked,
  ), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'block_ip') {
  $ip = isset($req['ip']) ? trim((string)$req['ip']) : '';
  $mode = isset($req['mode']) ? (string)$req['mode'] : 'ip';
  if ($ip === '' || filter_var($ip, FILTER_VALIDATE_IP) === false) {
    http_response_code(400);
    echo json_encode(array('ok' => false, 'error' => 'invalid_ip'));
    exit;
  }
  $blocked = sfera_blocked_ips_load();
  if ($mode === 'subnet24') {
    $sub = sfera_ip_to_subnet24($ip);
    if ($sub === '') {
      http_response_code(400);
      echo json_encode(array('ok' => false, 'error' => 'invalid_ipv4_for_subnet'));
      exit;
    }
    $blocked['subnets'][] = $sub;
  } else {
    $blocked['ips'][] = $ip;
  }
  sfera_blocked_ips_save($blocked);
  echo json_encode(array('ok' => true, 'blocked' => sfera_blocked_ips_load()), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'unblock_ip') {
  $val = isset($req['value']) ? trim((string)$req['value']) : '';
  $mode = isset($req['mode']) ? (string)$req['mode'] : 'ip';
  $blocked = sfera_blocked_ips_load();
  if ($mode === 'subnet24') {
    $blocked['subnets'] = array_values(array_filter($blocked['subnets'], function ($x) use ($val) { return $x !== $val; }));
  } else {
    $blocked['ips'] = array_values(array_filter($blocked['ips'], function ($x) use ($val) { return $x !== $val; }));
  }
  sfera_blocked_ips_save($blocked);
  echo json_encode(array('ok' => true, 'blocked' => sfera_blocked_ips_load()), JSON_UNESCAPED_UNICODE);
  exit;
}

if ($action === 'mark_not_spam' || $action === 'mark_spam') {
  $id = isset($req['id']) ? trim((string)$req['id']) : '';
  if ($id === '') {
    http_response_code(400);
    echo json_encode(array('ok' => false, 'error' => 'missing_id'));
    exit;
  }
  $rows = sfera_leads_db_load(null, 0);
  $found = false;
  $sent = false;
  for ($i = 0; $i < count($rows); $i++) {
    if (isset($rows[$i]['id']) && $rows[$i]['id'] === $id) {
      $found = true;
      if ($action === 'mark_not_spam') {
        $rows[$i]['status'] = 'ok';
        $rows[$i]['unmarked_by'] = $user;
        $rows[$i]['unmarked_at'] = date('Y-m-d H:i:s');
        if (empty($rows[$i]['delivered']) && isset($rows[$i]['data']) && is_array($rows[$i]['data'])) {
          sfera_lead_send($cfg, $rows[$i]['data']);
          $rows[$i]['delivered'] = true;
          $sent = true;
        }
      } else {
        $rows[$i]['status'] = 'spam';
      }
      break;
    }
  }
  if (!$found) {
    http_response_code(404);
    echo json_encode(array('ok' => false, 'error' => 'not_found'));
    exit;
  }
  sfera_leads_db_save_all($rows);
  echo json_encode(array('ok' => true, 'sent' => $sent), JSON_UNESCAPED_UNICODE);
  exit;
}

http_response_code(400);
echo json_encode(array('ok' => false, 'error' => 'unknown_action'));
