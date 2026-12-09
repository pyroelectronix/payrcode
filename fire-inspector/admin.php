<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
ensure_schema();
$me = require_admin();
$pdo = db();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $action = (string)($_POST['action'] ?? '');
    $id = (int)($_POST['id'] ?? 0);

    if ($action === 'add') {
        $name = trim((string)($_POST['full_name'] ?? ''));
        $badge = trim((string)($_POST['badge_no'] ?? ''));
        $email = strtolower(trim((string)($_POST['email'] ?? '')));
        $office = trim((string)($_POST['office'] ?? ''));
        $role = ($_POST['role'] ?? '') === 'admin' ? 'admin' : 'inspector';
        if ($name === '' || $badge === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            flash('Enter full name, ID/badge number and a valid email.', 'err');
        } else {
            try {
                $pdo->prepare("INSERT INTO users (badge_no, full_name, email, office, role, status, created_at) VALUES (?,?,?,?,?, 'invited', NOW())")
                    ->execute([$badge, $name, $email, $office, $role]);
                flash("$name registered. Tell them to open “Create your password” on the login page using this email and ID number.");
            } catch (PDOException $e) {
                flash('That email or ID number is already registered.', 'err');
            }
        }
    } elseif ($id && $id !== (int)$me['id'] && in_array($action, ['disable', 'enable', 'reset', 'delete'], true)) {
        if ($action === 'disable') {
            $pdo->prepare("UPDATE users SET status='disabled' WHERE id=?")->execute([$id]);
            flash('Account disabled. They can no longer log in.');
        } elseif ($action === 'enable') {
            $pdo->prepare("UPDATE users SET status = IF(password_hash IS NULL, 'invited', 'active') WHERE id=?")->execute([$id]);
            flash('Account enabled.');
        } elseif ($action === 'reset') {
            $pdo->prepare("UPDATE users SET password_hash=NULL, status='invited', activated_at=NULL WHERE id=?")->execute([$id]);
            flash('Password cleared. The inspector can create a new one from “Create your password”.');
        } elseif ($action === 'delete') {
            $has = $pdo->prepare("SELECT COUNT(*) FROM inspections WHERE user_id=?");
            $has->execute([$id]);
            if ((int)$has->fetchColumn() > 0) flash('This inspector has saved inspection records, so they cannot be deleted. Disable the account instead.', 'err');
            else { $pdo->prepare("DELETE FROM users WHERE id=?")->execute([$id]); flash('Inspector removed.'); }
        }
    } elseif ($id === (int)$me['id']) {
        flash('You cannot change your own account here.', 'err');
    }
    redirect('admin.php');
}

$users = $pdo->query("SELECT u.*, (SELECT COUNT(*) FROM inspections i WHERE i.user_id=u.id) AS n_insp FROM users u ORDER BY u.role='admin' DESC, u.full_name")->fetchAll();

page_head('Inspectors', ['user' => $me, 'active' => 'admin']);
?>
<h1>Registered inspectors</h1>
<section class="card">
    <h2>Register a new inspector</h2>
    <p class="muted">Only people listed here can create a password and use the app.</p>
    <form method="post" class="grid-form">
        <?= csrf_field() ?><input type="hidden" name="action" value="add">
        <label>Full name <input name="full_name" required></label>
        <label>ID / badge number <input name="badge_no" required></label>
        <label>Email <input type="email" name="email" required></label>
        <label>Office / station <input name="office" placeholder="optional"></label>
        <label>Role <select name="role"><option value="inspector">Inspector</option><option value="admin">Administrator</option></select></label>
        <div class="form-actions"><button class="btn" type="submit">Register</button></div>
    </form>
</section>

<section class="card">
    <h2>All accounts (<?= count($users) ?>)</h2>
    <div class="table-wrap"><table class="table">
        <thead><tr><th>Name</th><th>ID</th><th>Email</th><th>Role</th><th>Status</th><th>Records</th><th>Last login</th><th></th></tr></thead>
        <tbody>
        <?php foreach ($users as $u): $self = (int)$u['id'] === (int)$me['id']; ?>
            <tr>
                <td><strong><?= h($u['full_name']) ?></strong><?php if ($u['office']): ?><br><span class="muted"><?= h($u['office']) ?></span><?php endif; ?></td>
                <td><?= h($u['badge_no']) ?></td>
                <td><?= h($u['email']) ?></td>
                <td><?= h(ucfirst($u['role'])) ?></td>
                <td><span class="pill pill-<?= h($u['status']) ?>"><?= $u['status'] === 'invited' ? 'Awaiting password' : h(ucfirst($u['status'])) ?></span></td>
                <td><?= (int)$u['n_insp'] ?></td>
                <td><?= $u['last_login_at'] ? h(date('M j, Y g:i A', strtotime($u['last_login_at']))) : '—' ?></td>
                <td class="actions">
                    <?php if ($self): ?><span class="muted">You</span><?php else: ?>
                    <form method="post" class="inline"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int)$u['id'] ?>">
                        <?php if ($u['status'] === 'disabled'): ?>
                            <button name="action" value="enable" class="btn btn-sm btn-ghost">Enable</button>
                        <?php else: ?>
                            <button name="action" value="disable" class="btn btn-sm btn-ghost" onclick="return confirm('Disable this account?')">Disable</button>
                        <?php endif; ?>
                        <button name="action" value="reset" class="btn btn-sm btn-ghost" onclick="return confirm('Clear this password so the inspector can create a new one?')">Reset password</button>
                        <button name="action" value="delete" class="btn btn-sm btn-danger" onclick="return confirm('Remove this inspector permanently?')">Remove</button>
                    </form>
                    <?php endif; ?>
                </td>
            </tr>
        <?php endforeach; ?>
        </tbody>
    </table></div>
    <p class="muted">Database version <?= (int)schema_current_version($pdo) ?> (updates apply automatically).</p>
</section>
<?php page_foot();
