<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';

/* One-time setup: creates the tables and the first administrator. */
ensure_schema(false);
$pdo = db();
$installed = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role='admin'")->fetchColumn() > 0;
$error = null;
$done = false;

if (!$installed && $_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $key   = (string)($_POST['key'] ?? '');
    $name  = trim((string)($_POST['full_name'] ?? ''));
    $badge = trim((string)($_POST['badge_no'] ?? ''));
    $email = strtolower(trim((string)($_POST['email'] ?? '')));
    $pw    = (string)($_POST['password'] ?? '');
    $pw2   = (string)($_POST['password2'] ?? '');

    if (!hash_equals((string)cfg('install_key', ''), $key) || cfg('install_key') === 'change-me-to-a-long-random-string') {
        $error = 'Wrong setup key. Set install_key in inc/config.php to your own secret and enter it here.';
    } elseif ($name === '' || $badge === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $error = 'Enter your full name, ID/badge number and a valid email.';
    } elseif ($pw !== $pw2) {
        $error = 'Passwords do not match.';
    } elseif ($p = password_problem($pw)) {
        $error = $p;
    } else {
        $pdo->prepare("INSERT INTO users (badge_no, full_name, email, role, status, password_hash, created_at, activated_at)
                       VALUES (?, ?, ?, 'admin', 'active', ?, NOW(), NOW())")
            ->execute([$badge, $name, $email, password_hash($pw, PASSWORD_DEFAULT)]);
        $done = true;
        $installed = true;
    }
}

page_head('Setup', ['user' => null]);
echo '<section class="card narrow">';
if ($done) {
    echo '<h1>Setup complete</h1><p>The database tables were created and your administrator account is ready.</p>'
       . '<p class="warn-box"><strong>Important:</strong> delete <code>install.php</code> from your hosting (File Manager / FTP) now.</p>'
       . '<p><a class="btn" href="login.php">Go to login</a></p>';
} elseif ($installed) {
    echo '<h1>Already installed</h1><p>An administrator already exists, so setup is locked.</p>'
       . '<p class="muted">For safety, delete <code>install.php</code> from the server.</p><p><a class="btn" href="login.php">Go to login</a></p>';
} else {
    echo '<h1>First-time setup</h1><p class="muted">Creates the database tables and the first administrator. Database version: '
       . schema_latest_version() . '.</p>';
    if ($error) echo '<div class="flash flash-err">' . h($error) . '</div>';
    ?>
    <form method="post" autocomplete="off" class="stack">
        <?= csrf_field() ?>
        <label>Setup key <span class="hint">(the <code>install_key</code> in inc/config.php)</span>
            <input type="password" name="key" required></label>
        <label>Administrator full name <input name="full_name" required value="<?= h($_POST['full_name'] ?? '') ?>"></label>
        <label>ID / badge number <input name="badge_no" required value="<?= h($_POST['badge_no'] ?? '') ?>"></label>
        <label>Email <input type="email" name="email" required value="<?= h($_POST['email'] ?? '') ?>"></label>
        <label>Password <span class="hint">(8+ characters, letters and a number)</span>
            <input type="password" name="password" required autocomplete="new-password"></label>
        <label>Confirm password <input type="password" name="password2" required autocomplete="new-password"></label>
        <button class="btn" type="submit">Create tables &amp; administrator</button>
    </form>
    <?php
}
echo '</section>';
page_foot();
