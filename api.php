<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
ensure_schema();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function out(array $data, int $code = 200): void
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

$user = current_user();
if (!$user) out(['ok' => false, 'error' => 'Your session expired. Please log in again.'], 401);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['ok' => false, 'error' => 'POST only'], 405);

$raw = file_get_contents('php://input');
if (strlen($raw) > 2_000_000) out(['ok' => false, 'error' => 'Payload too large'], 413);
$body = json_decode($raw, true);
if (!is_array($body)) out(['ok' => false, 'error' => 'Invalid request'], 400);
if (!hash_equals($_SESSION['csrf'] ?? '', (string)($body['csrf'] ?? ''))) out(['ok' => false, 'error' => 'Security token expired. Refresh the page.'], 400);

$pdo = db();
$action = (string)($body['action'] ?? '');

if ($action === 'save') {
    $input = $body['input'] ?? null;
    $result = $body['result'] ?? null;
    if (!is_array($input) || !is_array($result)) out(['ok' => false, 'error' => 'Missing inspection data'], 400);

    $project = trim((string)($input['meta']['project'] ?? ''));
    if ($project === '') out(['ok' => false, 'error' => 'Enter the establishment / project name before saving.'], 422);
    $project = mb_substr($project, 0, 160);
    $address = mb_substr(trim((string)($input['meta']['address'] ?? '')), 0, 255);
    $occ = preg_replace('/[^a-z]/', '', strtolower((string)($input['occupancy'] ?? '')));
    $date = (string)($input['meta']['date'] ?? '');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) $date = date('Y-m-d');

    $b = $result['building'] ?? [];
    $sum = $result['summary'] ?? [];
    $storeys = (int)($b['floorsTotal'] ?? 0);
    $area = (float)($b['totalArea'] ?? 0);
    $load = (int)($b['totalLoad'] ?? 0);
    $pass = (int)($sum['pass'] ?? 0);
    $fail = (int)($sum['fail'] ?? 0);
    $inJson = json_encode($input, JSON_UNESCAPED_UNICODE);
    $resJson = json_encode($result, JSON_UNESCAPED_UNICODE);

    $id = (int)($body['id'] ?? 0);
    if ($id) {
        $q = $pdo->prepare("SELECT user_id FROM inspections WHERE id = ?");
        $q->execute([$id]);
        $row = $q->fetch();
        if (!$row || ((int)$row['user_id'] !== (int)$user['id'] && $user['role'] !== 'admin')) out(['ok' => false, 'error' => 'Record not found'], 404);
        $pdo->prepare("UPDATE inspections SET project_name=?, address=?, occupancy=?, inspection_date=?, storeys=?, total_area=?, total_load=?,
                       checks_pass=?, checks_fail=?, input_json=?, result_json=?, updated_at=NOW() WHERE id=?")
            ->execute([$project, $address, $occ, $date, $storeys, $area, $load, $pass, $fail, $inJson, $resJson, $id]);
        $ref = $pdo->query("SELECT ref_no FROM inspections WHERE id=" . $id)->fetchColumn();
        out(['ok' => true, 'id' => $id, 'ref' => $ref, 'updated' => true]);
    }

    $pdo->prepare("INSERT INTO inspections (user_id, project_name, address, occupancy, inspection_date, storeys, total_area, total_load,
                   checks_pass, checks_fail, input_json, result_json, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,NOW(),NOW())")
        ->execute([$user['id'], $project, $address, $occ, $date, $storeys, $area, $load, $pass, $fail, $inJson, $resJson]);
    $id = (int)$pdo->lastInsertId();
    $ref = sprintf('FSI-%s-%05d', date('Y'), $id);
    $pdo->prepare("UPDATE inspections SET ref_no=? WHERE id=?")->execute([$ref, $id]);
    out(['ok' => true, 'id' => $id, 'ref' => $ref, 'updated' => false]);
}

if ($action === 'delete') {
    $id = (int)($body['id'] ?? 0);
    $q = $pdo->prepare("SELECT user_id FROM inspections WHERE id = ?");
    $q->execute([$id]);
    $row = $q->fetch();
    if (!$row || ((int)$row['user_id'] !== (int)$user['id'] && $user['role'] !== 'admin')) out(['ok' => false, 'error' => 'Record not found'], 404);
    $pdo->prepare("DELETE FROM inspections WHERE id=?")->execute([$id]);
    out(['ok' => true]);
}

out(['ok' => false, 'error' => 'Unknown action'], 400);
