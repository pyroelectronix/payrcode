<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
ensure_schema();
redirect(current_user() ? 'app.php' : 'login.php');
