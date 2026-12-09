<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
ensure_schema();
$me = require_login();
$pdo = db();

if ($me['role'] === 'admin') {
    $rows = $pdo->query("SELECT i.*, u.full_name AS inspector FROM inspections i JOIN users u ON u.id=i.user_id ORDER BY i.created_at DESC LIMIT 500")->fetchAll();
} else {
    $s = $pdo->prepare("SELECT i.*, u.full_name AS inspector FROM inspections i JOIN users u ON u.id=i.user_id WHERE i.user_id=? ORDER BY i.created_at DESC LIMIT 500");
    $s->execute([$me['id']]);
    $rows = $s->fetchAll();
}
$labels = [
    'assembly' => 'Assembly', 'educational' => 'Educational', 'daycare' => 'Day care', 'healthcare' => 'Health care',
    'boardcare' => 'Board & care', 'detention' => 'Detention', 'hotel' => 'Hotel / dormitory', 'apartment' => 'Apartment',
    'dwelling' => 'Dwelling', 'mercantile' => 'Mercantile', 'business' => 'Business', 'industrial' => 'Industrial', 'storage' => 'Storage',
];
page_head('Records', ['user' => $me, 'active' => 'history']);
?>
<h1>Inspection records</h1>
<section class="card">
<?php if (!$rows): ?>
    <p>No saved inspections yet. <a href="app.php"><strong>Start a new inspection</strong></a>.</p>
<?php else: ?>
    <div class="table-wrap"><table class="table" id="records">
        <thead><tr><th>Ref. no.</th><th>Establishment</th><th>Occupancy</th><th>Date</th><th>Floors</th><th>Total load</th><th>Checks</th>
            <?php if ($me['role'] === 'admin'): ?><th>Inspector</th><?php endif; ?><th></th></tr></thead>
        <tbody>
        <?php foreach ($rows as $r): ?>
            <tr data-id="<?= (int)$r['id'] ?>">
                <td><?= h($r['ref_no']) ?></td>
                <td><strong><?= h($r['project_name']) ?></strong><br><span class="muted"><?= h($r['address']) ?></span></td>
                <td><?= h($labels[$r['occupancy']] ?? $r['occupancy']) ?></td>
                <td><?= h(date('M j, Y', strtotime($r['inspection_date']))) ?></td>
                <td><?= (int)$r['storeys'] ?></td>
                <td><?= (int)$r['total_load'] ?> persons</td>
                <td><span class="pill pill-pass"><?= (int)$r['checks_pass'] ?> pass</span> <span class="pill <?= $r['checks_fail'] ? 'pill-fail' : 'pill-info' ?>"><?= (int)$r['checks_fail'] ?> fail</span></td>
                <?php if ($me['role'] === 'admin'): ?><td><?= h($r['inspector']) ?></td><?php endif; ?>
                <td class="actions"><a class="btn btn-sm" href="app.php?id=<?= (int)$r['id'] ?>">Open</a>
                    <button class="btn btn-sm btn-danger js-del" type="button">Delete</button></td>
            </tr>
        <?php endforeach; ?>
        </tbody>
    </table></div>
<?php endif; ?>
</section>
<script>
document.querySelectorAll('.js-del').forEach(function (b) {
    b.addEventListener('click', function () {
        var tr = b.closest('tr');
        if (!confirm('Delete this inspection record permanently?')) return;
        fetch('api.php', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'delete', id: +tr.dataset.id, csrf: <?= json_encode(csrf_token()) ?> }) })
            .then(function (r) { return r.json(); })
            .then(function (d) { if (d.ok) tr.remove(); else alert(d.error || 'Could not delete'); })
            .catch(function () { alert('Network error'); });
    });
});
</script>
<?php page_foot();
