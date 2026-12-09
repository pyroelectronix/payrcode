<?php
declare(strict_types=1);

require_once __DIR__ . '/schema.php';

$cfgFile = __DIR__ . '/config.php';
if (!is_file($cfgFile)) {
    http_response_code(500);
    exit('Setup incomplete: copy inc/config.sample.php to inc/config.php and enter your database details.');
}
$CONFIG = require $cfgFile;
date_default_timezone_set($CONFIG['timezone'] ?? 'Asia/Manila');

/* ---------- session ---------- */
$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_name($CONFIG['session_name'] ?? 'FSI_SESS');
session_set_cookie_params([
    'lifetime' => 0, 'path' => '/', 'secure' => $isHttps, 'httponly' => true, 'samesite' => 'Lax',
]);
session_start();

header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

/* ---------- helpers ---------- */
function cfg(string $key, $default = null)
{
    global $CONFIG;
    return $CONFIG[$key] ?? $default;
}

function h($s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $dsn = 'mysql:host=' . cfg('db_host') . ';dbname=' . cfg('db_name') . ';charset=utf8mb4';
        $pdo = new PDO($dsn, cfg('db_user'), cfg('db_pass'), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $pdo->exec("SET time_zone = '+08:00'");
    }
    return $pdo;
}

/** Apply any pending database migrations (cheap: one SELECT per request). */
function ensure_schema(bool $redirectIfMissing = true): void
{
    try {
        $pdo = db();
    } catch (PDOException $e) {
        http_response_code(500);
        exit('Cannot connect to the database. Check inc/config.php. (' . h($e->getMessage()) . ')');
    }
    $v = schema_current_version($pdo);
    if ($v === 0 && $redirectIfMissing) {
        header('Location: install.php');
        exit;
    }
    if ($v < schema_latest_version()) schema_migrate($pdo);
}

function redirect(string $to): void
{
    header('Location: ' . $to);
    exit;
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}

function csrf_field(): string
{
    return '<input type="hidden" name="csrf" value="' . h(csrf_token()) . '">';
}

function csrf_check(?string $token = null): void
{
    $token = $token ?? ($_POST['csrf'] ?? '');
    if (!is_string($token) || !hash_equals($_SESSION['csrf'] ?? '', $token)) {
        http_response_code(400);
        exit('Security check failed. Go back, refresh the page and try again.');
    }
}

function flash(?string $msg = null, string $type = 'ok')
{
    if ($msg !== null) { $_SESSION['flash'] = ['m' => $msg, 't' => $type]; return null; }
    $f = $_SESSION['flash'] ?? null;
    unset($_SESSION['flash']);
    return $f;
}

function client_ip(): string
{
    return substr((string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 45);
}

/* ---------- auth ---------- */
function current_user(): ?array
{
    static $user = false;
    if ($user !== false) return $user;
    $user = null;
    if (!empty($_SESSION['uid'])) {
        $idle = (int)cfg('idle_timeout', 7200);
        if (time() - (int)($_SESSION['last'] ?? 0) > $idle) {
            $_SESSION = [];
            return $user;
        }
        $stmt = db()->prepare("SELECT id, badge_no, full_name, email, office, role, status FROM users WHERE id = ?");
        $stmt->execute([$_SESSION['uid']]);
        $row = $stmt->fetch();
        if ($row && $row['status'] === 'active') {
            $_SESSION['last'] = time();
            $user = $row;
        } else {
            $_SESSION = [];
        }
    }
    return $user;
}

function require_login(): array
{
    $u = current_user();
    if (!$u) redirect('login.php');
    return $u;
}

function require_admin(): array
{
    $u = require_login();
    if ($u['role'] !== 'admin') { http_response_code(403); exit('Administrators only.'); }
    return $u;
}

function login_user(array $user): void
{
    session_regenerate_id(true);
    $_SESSION['uid'] = (int)$user['id'];
    $_SESSION['last'] = time();
    unset($_SESSION['csrf']);
    db()->prepare("UPDATE users SET last_login_at = NOW() WHERE id = ?")->execute([$user['id']]);
}

function throttled(string $ident): bool
{
    $pdo = db();
    $pdo->exec("DELETE FROM login_attempts WHERE created_at < (NOW() - INTERVAL 1 DAY)");
    $s = $pdo->prepare("SELECT COUNT(*) FROM login_attempts WHERE ident = ? AND created_at > (NOW() - INTERVAL 15 MINUTE)");
    $s->execute([$ident]);
    if ((int)$s->fetchColumn() >= 6) return true;
    $s = $pdo->prepare("SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND created_at > (NOW() - INTERVAL 15 MINUTE)");
    $s->execute([client_ip()]);
    return (int)$s->fetchColumn() >= 25;
}

function record_failure(string $ident): void
{
    db()->prepare("INSERT INTO login_attempts (ip, ident, created_at) VALUES (?, ?, NOW())")
        ->execute([client_ip(), substr($ident, 0, 160)]);
}

function clear_failures(string $ident): void
{
    db()->prepare("DELETE FROM login_attempts WHERE ident = ?")->execute([$ident]);
}

/** Returns an error message, or null if the password is acceptable. */
function password_problem(string $pw): ?string
{
    if (strlen($pw) < 8) return 'Password must be at least 8 characters.';
    if (!preg_match('/[A-Za-z]/', $pw) || !preg_match('/\d/', $pw)) return 'Password must contain letters and at least one number.';
    if (strlen($pw) > 200) return 'Password is too long.';
    return null;
}

/* ---------- layout ---------- */
function page_head(string $title, array $opts = []): void
{
    $user = $opts['user'] ?? current_user();
    $app = cfg('app_name', 'FireSafe Inspector');
    $active = $opts['active'] ?? '';
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8">';
    echo '<meta name="viewport" content="width=device-width, initial-scale=1">';
    echo '<meta name="robots" content="noindex,nofollow">';
    echo '<title>' . h($title) . ' · ' . h($app) . '</title>';
    echo '<link rel="stylesheet" href="assets/css/style.css">';
    echo '</head><body class="' . h($opts['bodyClass'] ?? '') . '">';
    echo '<header class="topbar"><div class="wrap topbar-in">';
    echo '<a class="brand" href="' . ($user ? 'app.php' : 'login.php') . '"><span class="brand-mark" aria-hidden="true">'
        . '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 2c.5 3.2-1.3 4.6-2.6 6.2C8 9.9 7 11.4 7 13.5A5 5 0 0 0 12 18.5a5 5 0 0 0 5-5c0-1.6-.7-2.8-1.4-3.9-.3 1.1-1 1.8-1.8 2 .7-2.8-.3-6.6-1.8-9.6z"/><path d="M5 21h14v1.5H5z"/></svg></span>'
        . '<span>' . h($app) . '</span></a>';
    if ($user) {
        echo '<nav class="nav">';
        echo '<a href="app.php"' . ($active === 'new' ? ' class="on"' : '') . '>New inspection</a>';
        echo '<a href="history.php"' . ($active === 'history' ? ' class="on"' : '') . '>Records</a>';
        if ($user['role'] === 'admin') echo '<a href="admin.php"' . ($active === 'admin' ? ' class="on"' : '') . '>Inspectors</a>';
        echo '</nav><div class="who"><span class="who-name">' . h($user['full_name']) . '</span>'
            . '<a class="btn btn-ghost btn-sm" href="logout.php">Log out</a></div>';
    }
    echo '</div></header><main class="wrap main">';
    if ($f = flash()) echo '<div class="flash flash-' . h($f['t']) . '" role="status">' . h($f['m']) . '</div>';
}

function page_foot(): void
{
    echo '</main><footer class="foot wrap"><span>Based on RA 9514 – Revised IRR 2019 (Rule 10). Decision support only; the Fire Marshal’s determination governs.</span></footer></body></html>';
}
