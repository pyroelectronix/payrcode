<?php
declare(strict_types=1);

/**
 * Database migrations. Add a new entry at the end of $MIGRATIONS and raise
 * nothing else: the app detects the stored version on every request and applies
 * anything missing automatically ("database updates itself").
 */
function schema_migrations(): array
{
    return [
        1 => [
            "CREATE TABLE IF NOT EXISTS app_meta (
                k VARCHAR(64) NOT NULL PRIMARY KEY,
                v VARCHAR(255) NOT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",

            "CREATE TABLE IF NOT EXISTS users (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                badge_no VARCHAR(40) NOT NULL,
                full_name VARCHAR(120) NOT NULL,
                email VARCHAR(160) NOT NULL,
                office VARCHAR(120) NOT NULL DEFAULT '',
                role ENUM('inspector','admin') NOT NULL DEFAULT 'inspector',
                status ENUM('invited','active','disabled') NOT NULL DEFAULT 'invited',
                password_hash VARCHAR(255) NULL,
                created_at DATETIME NOT NULL,
                activated_at DATETIME NULL,
                last_login_at DATETIME NULL,
                UNIQUE KEY uq_badge (badge_no),
                UNIQUE KEY uq_email (email)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",

            "CREATE TABLE IF NOT EXISTS login_attempts (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                ip VARCHAR(45) NOT NULL,
                ident VARCHAR(160) NOT NULL,
                created_at DATETIME NOT NULL,
                KEY idx_ip (ip, created_at),
                KEY idx_ident (ident, created_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",

            "CREATE TABLE IF NOT EXISTS inspections (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                ref_no VARCHAR(30) NOT NULL DEFAULT '',
                user_id INT UNSIGNED NOT NULL,
                project_name VARCHAR(160) NOT NULL,
                address VARCHAR(255) NOT NULL DEFAULT '',
                occupancy VARCHAR(30) NOT NULL,
                inspection_date DATE NOT NULL,
                storeys SMALLINT NOT NULL DEFAULT 0,
                total_area DECIMAL(12,1) NOT NULL DEFAULT 0,
                total_load INT NOT NULL DEFAULT 0,
                checks_pass SMALLINT NOT NULL DEFAULT 0,
                checks_fail SMALLINT NOT NULL DEFAULT 0,
                input_json MEDIUMTEXT NOT NULL,
                result_json MEDIUMTEXT NOT NULL,
                created_at DATETIME NOT NULL,
                updated_at DATETIME NOT NULL,
                KEY idx_user (user_id, created_at),
                CONSTRAINT fk_insp_user FOREIGN KEY (user_id) REFERENCES users(id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        ],
        // 2 => ["ALTER TABLE inspections ADD COLUMN ..."],
    ];
}

function schema_current_version(PDO $pdo): int
{
    try {
        $v = $pdo->query("SELECT v FROM app_meta WHERE k='schema_version'")->fetchColumn();
        return $v === false ? 0 : (int)$v;
    } catch (PDOException $e) {
        return 0; // app_meta missing -> not installed yet
    }
}

function schema_migrate(PDO $pdo): int
{
    $current = schema_current_version($pdo);
    foreach (schema_migrations() as $version => $statements) {
        if ($version <= $current) continue;
        foreach ($statements as $sql) $pdo->exec($sql);
        $stmt = $pdo->prepare("REPLACE INTO app_meta (k, v) VALUES ('schema_version', ?)");
        $stmt->execute([(string)$version]);
        $current = $version;
    }
    return $current;
}

function schema_latest_version(): int
{
    return (int)max(array_keys(schema_migrations()));
}
