<?php
// Copy this file to inc/config.php on the server and fill in your InfinityFree details.
// inc/config.php is listed in .gitignore and is never committed or overwritten by deployment.
return [
    // From InfinityFree Control Panel > MySQL Databases
    'db_host' => 'sqlXXX.infinityfree.com',
    'db_name' => 'if0_XXXXXXXX_firesafe',
    'db_user' => 'if0_XXXXXXXX',
    'db_pass' => 'your-database-password',

    // One-time key typed into install.php to create the first administrator.
    // Use a long random string, e.g. from https://www.random.org/strings/
    'install_key' => 'change-me-to-a-long-random-string',

    'app_name'     => 'FireSafe Inspector',
    'timezone'     => 'Asia/Manila',
    'session_name' => 'FSI_SESS',
    'idle_timeout' => 7200, // seconds of inactivity before auto logout (2 hours)
];
