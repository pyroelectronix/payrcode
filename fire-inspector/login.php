<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
ensure_schema();
if (current_user()) redirect('app.php');

$error = null;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $ident = strtolower(trim((string)($_POST['ident'] ?? '')));
    $pw = (string)($_POST['password'] ?? '');
    if ($ident === '' || $pw === '') {
        $error = 'Enter your email (or ID number) and password.';
    } elseif (throttled($ident)) {
        $error = 'Too many failed attempts. Please wait 15 minutes and try again.';
    } else {
        $s = db()->prepare("SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(badge_no) = ? LIMIT 1");
        $s->execute([$ident, $ident]);
        $u = $s->fetch();
        // Always run a hash check so timing does not reveal whether the account exists.
        $hash = $u['password_hash'] ?? password_hash('x', PASSWORD_DEFAULT);
        $ok = password_verify($pw, $hash) && $u && $u['status'] === 'active' && $u['password_hash'];
        if ($ok) {
            clear_failures($ident);
            if (password_needs_rehash($u['password_hash'], PASSWORD_DEFAULT)) {
                db()->prepare("UPDATE users SET password_hash=? WHERE id=?")->execute([password_hash($pw, PASSWORD_DEFAULT), $u['id']]);
            }
            login_user($u);
            redirect('app.php');
        }
        record_failure($ident);
        if ($u && $u['status'] === 'invited') {
            $error = 'Your account is registered but has no password yet. Use “Create your password” below.';
        } elseif ($u && $u['status'] === 'disabled') {
            $error = 'This account has been disabled. Contact your administrator.';
        } else {
            $error = 'Incorrect email/ID or password.';
        }
    }
}

page_head('Log in', ['user' => null, 'bodyClass' => 'auth']);
?>
<section class="card narrow">
    <h1>Inspector log in</h1>
    <p class="muted">Access is limited to registered fire safety inspectors.</p>
    <?php if ($error): ?><div class="flash flash-err" role="alert"><?= h($error) ?></div><?php endif; ?>
    <form method="post" class="stack">
        <?= csrf_field() ?>
        <label>Email or ID number
            <input name="ident" autocomplete="username" required autofocus value="<?= h($_POST['ident'] ?? '') ?>"></label>
        <label>Password
            <input type="password" name="password" autocomplete="current-password" required></label>
        <button class="btn" type="submit">Log in</button>
    </form>
    <hr>
    <p>First time here? Your administrator must register you first. <a href="activate.php"><strong>Create your password</strong></a></p>
</section>
<?php page_foot();
