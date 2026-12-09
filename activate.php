<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
ensure_schema();
if (current_user()) redirect('app.php');

$error = null;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $email = strtolower(trim((string)($_POST['email'] ?? '')));
    $badge = strtolower(trim((string)($_POST['badge_no'] ?? '')));
    $pw = (string)($_POST['password'] ?? '');
    $pw2 = (string)($_POST['password2'] ?? '');
    $ident = 'activate:' . $email;

    if (throttled($ident)) {
        $error = 'Too many attempts. Please wait 15 minutes and try again.';
    } elseif ($pw !== $pw2) {
        $error = 'Passwords do not match.';
    } elseif ($p = password_problem($pw)) {
        $error = $p;
    } else {
        $s = db()->prepare("SELECT * FROM users WHERE LOWER(email) = ? AND LOWER(badge_no) = ? AND status = 'invited' LIMIT 1");
        $s->execute([$email, $badge]);
        $u = $s->fetch();
        if (!$u) {
            record_failure($ident);
            // Same message whether the person is unregistered or already activated.
            $error = 'No pending registration matches that email and ID number. Ask your administrator to register you, or log in if you already created a password.';
        } else {
            db()->prepare("UPDATE users SET password_hash = ?, status = 'active', activated_at = NOW() WHERE id = ?")
                ->execute([password_hash($pw, PASSWORD_DEFAULT), $u['id']]);
            clear_failures($ident);
            $u['status'] = 'active';
            login_user($u);
            flash('Welcome, ' . $u['full_name'] . '. Your password has been created.');
            redirect('app.php');
        }
    }
}

page_head('Create password', ['user' => null, 'bodyClass' => 'auth']);
?>
<section class="card narrow">
    <h1>Create your password</h1>
    <p class="muted">Only inspectors registered by an administrator can do this. Enter the email and ID number the administrator registered for you.</p>
    <?php if ($error): ?><div class="flash flash-err" role="alert"><?= h($error) ?></div><?php endif; ?>
    <form method="post" class="stack" autocomplete="off">
        <?= csrf_field() ?>
        <label>Registered email <input type="email" name="email" required value="<?= h($_POST['email'] ?? '') ?>"></label>
        <label>Inspector ID / badge number <input name="badge_no" required value="<?= h($_POST['badge_no'] ?? '') ?>"></label>
        <label>New password <span class="hint">(8+ characters, letters and a number)</span>
            <input type="password" name="password" required autocomplete="new-password"></label>
        <label>Confirm password <input type="password" name="password2" required autocomplete="new-password"></label>
        <button class="btn" type="submit">Create password &amp; log in</button>
    </form>
    <hr>
    <p><a href="login.php">← Back to log in</a></p>
</section>
<?php page_foot();
