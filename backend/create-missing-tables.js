require('dotenv').config({ path: '.env' });
const mysql = require('mysql2/promise');

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  try {
    // refresh_tokens (use BIGINT UNSIGNED to match users.id)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS refresh_tokens (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        token_hash VARCHAR(255) NOT NULL,
        expires_at DATETIME NOT NULL,
        is_revoked BOOLEAN DEFAULT FALSE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        INDEX idx_user_id (user_id),
        INDEX idx_token_hash (token_hash),
        INDEX idx_expires_at (expires_at),
        INDEX idx_is_revoked (is_revoked)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ refresh_tokens table created');

    // login_attempts
    await conn.query(`
      CREATE TABLE IF NOT EXISTS login_attempts (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) NOT NULL,
        ip_address VARCHAR(45),
        user_agent TEXT,
        success BOOLEAN DEFAULT FALSE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_email (email),
        INDEX idx_ip_address (ip_address),
        INDEX idx_created_at (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ login_attempts table created');

    // Check is_active column on users
    const [cols] = await conn.query("SHOW COLUMNS FROM users LIKE 'is_active'");
    if (cols.length === 0) {
      await conn.query('ALTER TABLE users ADD COLUMN is_active BOOLEAN DEFAULT TRUE');
      console.log('✅ Added is_active column to users');
    } else {
      console.log('ℹ️  is_active column already exists');
    }

    // Ensure all admin accounts are active
    await conn.query("UPDATE users SET is_active = TRUE WHERE email LIKE '%@mystagedz.com'");
    console.log('✅ All admin accounts activated');

  } catch (e) {
    console.error('❌ Error:', e.message);
  }

  await conn.end();
})();
