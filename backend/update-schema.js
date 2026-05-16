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
    // Update role enum to include super_admin
    await conn.query("ALTER TABLE users MODIFY COLUMN role ENUM('student','supervisor','admin','super_admin') DEFAULT 'student'");
    console.log('✅ Schema updated - added super_admin role');

    // Update admin accounts with correct roles
    const updates = [
      { email: 'adminrh@mystagedz.com', role: 'super_admin' },
      { email: 'sajida@mystagedz.com', role: 'super_admin' },
      { email: 'hana@mystagedz.com', role: 'super_admin' },
      { email: 'etudiant@mystagedz.com', role: 'admin' },
      { email: 'encadreur@mystagedz.com', role: 'admin' }
    ];

    for (const u of updates) {
      await conn.query('UPDATE users SET role = ? WHERE email = ?', [u.role, u.email]);
      console.log(`✅ Updated ${u.email} -> ${u.role}`);
    }

    // Verify
    const [rows] = await conn.query('SELECT email, role FROM users WHERE email LIKE ?', ['%@mystagedz.com']);
    console.log('\n📋 Current admin accounts:');
    rows.forEach(r => console.log(`   ${r.email}: ${r.role}`));

  } catch (e) {
    console.error('❌ Error:', e.message);
  }

  await conn.end();
})();
