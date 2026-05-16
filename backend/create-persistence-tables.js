const mysql = require('mysql2/promise');
require('dotenv').config();

async function createPersistenceTables() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'stagehub',
  });

  console.log('✅ Connected to database');

  // Student requests table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS student_requests (
      id INT AUTO_INCREMENT PRIMARY KEY,
      student_id INT NOT NULL,
      student_name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      phone VARCHAR(50),
      university VARCHAR(255),
      specialty VARCHAR(255),
      academic_year VARCHAR(50),
      internship_type VARCHAR(50),
      start_date DATE,
      end_date DATE,
      status ENUM('draft', 'submitted', 'under_review', 'approved') DEFAULT 'draft',
      submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      documents_required INT DEFAULT 0,
      documents_uploaded INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_student_id (student_id),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created student_requests table');

  // Student documents table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS student_documents (
      id INT AUTO_INCREMENT PRIMARY KEY,
      student_id INT NOT NULL,
      category VARCHAR(100),
      title VARCHAR(255),
      file_name VARCHAR(255) NOT NULL,
      mime_type VARCHAR(100),
      size BIGINT,
      status ENUM('uploaded', 'validated', 'pending_review') DEFAULT 'uploaded',
      uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      url VARCHAR(500),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_student_id (student_id),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created student_documents table');

  // Student reports table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS student_reports (
      id INT AUTO_INCREMENT PRIMARY KEY,
      student_id INT NOT NULL,
      title VARCHAR(255),
      summary TEXT,
      comments TEXT,
      file_name VARCHAR(255) NOT NULL,
      mime_type VARCHAR(100),
      size BIGINT,
      status ENUM('draft', 'submitted', 'reviewed') DEFAULT 'draft',
      submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      url VARCHAR(500),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_student_id (student_id),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created student_reports table');

  // Chat messages table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id INT AUTO_INCREMENT PRIMARY KEY,
      channel VARCHAR(100) NOT NULL,
      from_user_id INT,
      from_role VARCHAR(50),
      to_role VARCHAR(50),
      author VARCHAR(255),
      message TEXT NOT NULL,
      sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_channel (channel),
      INDEX idx_from_user (from_user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created chat_messages table');

  // Supervisor subjects table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS supervisor_subjects (
      id INT AUTO_INCREMENT PRIMARY KEY,
      supervisor_id INT NOT NULL,
      title VARCHAR(255) NOT NULL,
      department VARCHAR(255),
      seats INT DEFAULT 1,
      status ENUM('open', 'assigned', 'closed') DEFAULT 'open',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_supervisor_id (supervisor_id),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created supervisor_subjects table');

  // Supervisor evaluations table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS supervisor_evaluations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      supervisor_id INT NOT NULL,
      student_id INT NOT NULL,
      student_name VARCHAR(255),
      score DECIMAL(5,2) DEFAULT 0,
      status ENUM('completed', 'pending') DEFAULT 'pending',
      notes TEXT,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_supervisor_student (supervisor_id, student_id),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created supervisor_evaluations table');

  // Supervisor attendance table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS supervisor_attendance (
      id INT AUTO_INCREMENT PRIMARY KEY,
      supervisor_id INT NOT NULL,
      student_id INT NOT NULL,
      student_name VARCHAR(255),
      date DATE,
      status ENUM('present', 'remote', 'absent') DEFAULT 'present',
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_supervisor_student (supervisor_id, student_id),
      INDEX idx_date (date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created supervisor_attendance table');

  // Admin offers table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS admin_offers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      department VARCHAR(255),
      location VARCHAR(255),
      type VARCHAR(50),
      duration VARCHAR(50),
      applications INT DEFAULT 0,
      status ENUM('active', 'archived', 'closed') DEFAULT 'active',
      published VARCHAR(100),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created admin_offers table');

  // Admin applications table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS admin_applications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      candidate VARCHAR(255) NOT NULL,
      specialty VARCHAR(255),
      date_applied TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      status ENUM('pending', 'review', 'accepted', 'rejected') DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_status (status),
      INDEX idx_date (date_applied)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created admin_applications table');

  // Admin supervisors table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS admin_supervisors (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      department VARCHAR(255),
      interns INT DEFAULT 0,
      status ENUM('active', 'available', 'inactive') DEFAULT 'active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created admin_supervisors table');

  // Admin conventions table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS admin_conventions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      student VARCHAR(255) NOT NULL,
      university VARCHAR(255),
      status ENUM('signed', 'pending', 'rejected') DEFAULT 'pending',
      convention_date DATE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created admin_conventions table');

  // Admin notifications table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS admin_notifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      channel VARCHAR(50),
      status ENUM('sent', 'pending', 'failed') DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created admin_notifications table');

  // Admin reports table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS admin_reports (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      type VARCHAR(50),
      status ENUM('ready', 'generating', 'failed') DEFAULT 'generating',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created admin_reports table');

  // Admin tasks table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS admin_tasks (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      priority ENUM('high', 'medium', 'low') DEFAULT 'medium',
      due_date DATE,
      status ENUM('pending', 'in_progress', 'completed') DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_status (status),
      INDEX idx_priority (priority)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created admin_tasks table');

  // OTP mail queue table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS otp_mail_queue (
      id INT AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(255) NOT NULL,
      status ENUM('queued', 'sent', 'failed') DEFAULT 'queued',
      queued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      sent_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_status (status),
      INDEX idx_email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created otp_mail_queue table');

  // Settings table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS admin_settings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      setting_key VARCHAR(100) UNIQUE NOT NULL,
      setting_value TEXT,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_key (setting_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created admin_settings table');

  // Control state table
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS admin_control_state (
      id INT AUTO_INCREMENT PRIMARY KEY,
      control_key VARCHAR(100) UNIQUE NOT NULL,
      enabled BOOLEAN DEFAULT TRUE,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_key (control_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ Created admin_control_state table');

  // Seed initial data
  await seedInitialData(connection);

  await connection.end();
  console.log('✅ Database connection closed');
  console.log('✅ All persistence tables created successfully');
}

async function seedInitialData(connection) {
  // Seed admin offers
  const [offers] = await connection.execute('SELECT COUNT(*) as count FROM admin_offers');
  if (offers[0].count === 0) {
    await connection.execute(`
      INSERT INTO admin_offers (title, department, location, type, duration, applications, status, published) VALUES
      ('Développeur Fullstack React/Node', 'Direction des Systèmes d''Information', 'Alger', 'PFE', '6 mois', 12, 'active', 'Publié il y a 2 jours'),
      ('Technicien Réseaux & Télécoms', 'Direction Technique', 'Oran', 'Pratique', '3 mois', 8, 'active', 'Publié il y a 5 jours'),
      ('Assistant RH', 'DRH', 'Alger', 'Imprégnation', '1 mois', 45, 'archived', 'Expiré')
    `);
    console.log('✅ Seeded admin_offers');
  }

  // Seed admin applications
  const [applications] = await connection.execute('SELECT COUNT(*) as count FROM admin_applications');
  if (applications[0].count === 0) {
    await connection.execute(`
      INSERT INTO admin_applications (candidate, specialty, status) VALUES
      ('Yacine B.', 'Informatique', 'pending'),
      ('Amel K.', 'Marketing', 'review'),
      ('Karim S.', 'Réseaux', 'accepted')
    `);
    console.log('✅ Seeded admin_applications');
  }

  // Seed admin supervisors
  const [supervisors] = await connection.execute('SELECT COUNT(*) as count FROM admin_supervisors');
  if (supervisors[0].count === 0) {
    await connection.execute(`
      INSERT INTO admin_supervisors (name, department, interns, status) VALUES
      ('Mourad T.', 'DSI', 6, 'active'),
      ('Samira B.', 'Réseaux', 4, 'active'),
      ('Nabil H.', 'Commercial', 2, 'available')
    `);
    console.log('✅ Seeded admin_supervisors');
  }

  // Seed admin conventions
  const [conventions] = await connection.execute('SELECT COUNT(*) as count FROM admin_conventions');
  if (conventions[0].count === 0) {
    await connection.execute(`
      INSERT INTO admin_conventions (student, university, status, convention_date) VALUES
      ('Yacine B.', 'USTHB', 'signed', '2026-03-01'),
      ('Amel K.', 'ESI', 'pending', '2026-03-04')
    `);
    console.log('✅ Seeded admin_conventions');
  }

  // Seed admin notifications
  const [notifications] = await connection.execute('SELECT COUNT(*) as count FROM admin_notifications');
  if (notifications[0].count === 0) {
    await connection.execute(`
      INSERT INTO admin_notifications (title, channel, status) VALUES
      ('Nouvelle candidature', 'email', 'sent'),
      ('Relance convention', 'system', 'pending')
    `);
    console.log('✅ Seeded admin_notifications');
  }

  // Seed admin reports
  const [reports] = await connection.execute('SELECT COUNT(*) as count FROM admin_reports');
  if (reports[0].count === 0) {
    await connection.execute(`
      INSERT INTO admin_reports (title, type, status) VALUES
      ('Rapport mensuel RH', 'PDF', 'ready'),
      ('Export candidatures', 'XLSX', 'ready')
    `);
    console.log('✅ Seeded admin_reports');
  }

  // Seed admin tasks
  const [tasks] = await connection.execute('SELECT COUNT(*) as count FROM admin_tasks');
  if (tasks[0].count === 0) {
    await connection.execute(`
      INSERT INTO admin_tasks (title, priority, due_date, status) VALUES
      ('Valider sujets PFE', 'high', DATE_ADD(CURRENT_DATE, INTERVAL 2 DAY), 'pending'),
      ('Relancer conventions', 'medium', CURRENT_DATE, 'pending')
    `);
    console.log('✅ Seeded admin_tasks');
  }

  // Seed OTP mail queue
  const [otpMail] = await connection.execute('SELECT COUNT(*) as count FROM otp_mail_queue');
  if (otpMail[0].count === 0) {
    await connection.execute(`
      INSERT INTO otp_mail_queue (email, status, sent_at) VALUES
      ('sajida@mystagedz.com', 'sent', CURRENT_TIMESTAMP),
      ('hana@mystagedz.com', 'pending', NULL)
    `);
    console.log('✅ Seeded otp_mail_queue');
  }

  // Seed admin settings
  const [settings] = await connection.execute('SELECT COUNT(*) as count FROM admin_settings');
  if (settings[0].count === 0) {
    await connection.execute(`
      INSERT INTO admin_settings (setting_key, setting_value) VALUES
      ('platformName', 'MyStage'),
      ('supportEmail', 'support@mystagedz.com'),
      ('slaHours', '72'),
      ('defaultLanguage', 'fr')
    `);
    console.log('✅ Seeded admin_settings');
  }

  // Seed admin control state
  const [controlState] = await connection.execute('SELECT COUNT(*) as count FROM admin_control_state');
  if (controlState[0].count === 0) {
    await connection.execute(`
      INSERT INTO admin_control_state (control_key, enabled) VALUES
      ('maintenance_mode', FALSE),
      ('registrations_open', TRUE)
    `);
    console.log('✅ Seeded admin_control_state');
  }
}

createPersistenceTables().catch(console.error);
