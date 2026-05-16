"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.database = void 0;
const promise_1 = __importDefault(require("mysql2/promise"));
const dotenv_1 = __importDefault(require("dotenv"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
dotenv_1.default.config({ override: false });
const getConfig = () => ({
    host: process.env.DB_HOST || "localhost",
    port: parseInt(process.env.DB_PORT || "3306"),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "prototype_db",
    connectTimeout: parseInt(process.env.DB_CONNECT_TIMEOUT_MS || "5000"),
    connectionLimit: 10,
    waitForConnections: true,
    queueLimit: 0,
});
class Database {
    constructor() {
        this.isConnected = false;
        this.pool = promise_1.default.createPool(getConfig());
    }
    static getInstance() {
        if (!Database.instance) {
            Database.instance = new Database();
        }
        return Database.instance;
    }
    async getConnection() {
        try {
            const connection = await this.pool.getConnection();
            if (!this.isConnected) {
                console.log("✅ Database connected successfully");
                this.isConnected = true;
            }
            return connection;
        }
        catch (error) {
            console.error("❌ Database connection failed:", error);
            this.isConnected = false;
            throw error;
        }
    }
    async query(sql, params) {
        const connection = await this.getConnection();
        try {
            const [rows] = await connection.execute(sql, params);
            return rows;
        }
        catch (error) {
            console.error("❌ Database query error:", error);
            throw error;
        }
        finally {
            connection.release();
        }
    }
    async transaction(callback) {
        const connection = await this.getConnection();
        try {
            await connection.beginTransaction();
            const result = await callback(connection);
            await connection.commit();
            return result;
        }
        catch (error) {
            await connection.rollback();
            throw error;
        }
        finally {
            connection.release();
        }
    }
    async close() {
        await this.pool.end();
        this.isConnected = false;
        console.log("🔌 Database connection closed");
    }
    async initialize() {
        try {
            const cfg = getConfig();
            const connection = await promise_1.default.createConnection({
                host: cfg.host,
                port: cfg.port,
                user: cfg.user,
                password: cfg.password,
            });
            await connection.execute(`CREATE DATABASE IF NOT EXISTS \`${cfg.database}\``);
            await connection.end();
            const tablesExist = await this.checkTablesExist();
            if (tablesExist) {
                console.log("📦 Database tables already exist, skipping creation");
            }
            else {
                await this.createTables();
            }
            await this.ensureSchema();
            console.log("🎯 Database initialized successfully");
        }
        catch (error) {
            console.error("❌ Database initialization failed:", error);
            throw error;
        }
    }
    async checkTablesExist() {
        try {
            const result = (await this.query("SHOW TABLES LIKE 'users'"));
            return result.length > 0;
        }
        catch {
            return false;
        }
    }
    async createTables() {
        const tables = [
            `
        CREATE TABLE IF NOT EXISTS users (
          id INT AUTO_INCREMENT PRIMARY KEY,
          email VARCHAR(255) UNIQUE NOT NULL,
          username VARCHAR(100) UNIQUE NOT NULL,
          first_name VARCHAR(100) NOT NULL,
          last_name VARCHAR(100) NOT NULL,
          password_hash VARCHAR(255) NOT NULL,
          role ENUM('super_admin', 'admin', 'supervisor', 'student', 'user', 'moderator') DEFAULT 'student',
          is_active BOOLEAN DEFAULT TRUE,
          email_verified BOOLEAN DEFAULT FALSE,
          email_verification_token VARCHAR(255),
          password_reset_token VARCHAR(255),
          password_reset_expires DATETIME,
          last_login DATETIME,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_email (email),
          INDEX idx_username (username),
          INDEX idx_role (role),
          INDEX idx_is_active (is_active)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
            `
        CREATE TABLE IF NOT EXISTS refresh_tokens (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NOT NULL,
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
      `,
            `
        CREATE TABLE IF NOT EXISTS login_attempts (
          id INT AUTO_INCREMENT PRIMARY KEY,
          email VARCHAR(255) NOT NULL,
          ip_address VARCHAR(45) NOT NULL,
          user_agent TEXT,
          success BOOLEAN NOT NULL,
          attempted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_email (email),
          INDEX idx_ip_address (ip_address),
          INDEX idx_attempted_at (attempted_at),
          INDEX idx_success (success)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
            `
        CREATE TABLE IF NOT EXISTS assignments (
          id INT AUTO_INCREMENT PRIMARY KEY,
          student_id INT NOT NULL,
          supervisor_id INT NOT NULL,
          offer_id INT,
          status ENUM('active', 'inactive', 'completed') DEFAULT 'active',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
          FOREIGN KEY (supervisor_id) REFERENCES users(id) ON DELETE CASCADE,
          INDEX idx_student_id (student_id),
          INDEX idx_supervisor_id (supervisor_id),
          INDEX idx_status (status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
            `
        CREATE TABLE IF NOT EXISTS admin_documents (
          id INT AUTO_INCREMENT PRIMARY KEY,
          title VARCHAR(255) NOT NULL,
          type VARCHAR(100) NOT NULL,
          url TEXT NOT NULL,
          status ENUM('active', 'inactive', 'archived') DEFAULT 'active',
          uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          uploaded_by INT,
          FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL,
          INDEX idx_type (type),
          INDEX idx_status (status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
        ];
        for (const tableSQL of tables) {
            await this.query(tableSQL);
        }
        await this.insertDefaultAdmin();
        await this.createTestAccounts();
    }
    async ensureSchema() {
        const tables = [
            `CREATE TABLE IF NOT EXISTS admin_offers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        department VARCHAR(120),
        location VARCHAR(120),
        type VARCHAR(80),
        duration VARCHAR(80),
        applications INT DEFAULT 0,
        status VARCHAR(40) DEFAULT 'active',
        published VARCHAR(80),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS assignments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id INT NOT NULL,
        supervisor_id INT NOT NULL,
        offer_id INT,
        status VARCHAR(40) DEFAULT 'active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_assignment_student (student_id),
        INDEX idx_assignment_supervisor (supervisor_id),
        INDEX idx_assignment_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS admin_documents (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        type VARCHAR(100) NOT NULL,
        url TEXT,
        status VARCHAR(40) DEFAULT 'active',
        uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        uploaded_by INT,
        INDEX idx_admin_documents_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS student_requests (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id INT NOT NULL,
        student_name VARCHAR(255),
        email VARCHAR(255),
        phone VARCHAR(80),
        university VARCHAR(255),
        specialty VARCHAR(255),
        academic_year VARCHAR(80),
        internship_type VARCHAR(120),
        start_date VARCHAR(80),
        end_date VARCHAR(80),
        status VARCHAR(40) DEFAULT 'draft',
        documents_required INT DEFAULT 4,
        documents_uploaded INT DEFAULT 0,
        submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_student_request (student_id),
        INDEX idx_student_request_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS student_documents (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id INT NOT NULL,
        category VARCHAR(100),
        title VARCHAR(255),
        file_name VARCHAR(255),
        mime_type VARCHAR(120),
        size INT DEFAULT 0,
        status VARCHAR(40) DEFAULT 'uploaded',
        uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        url TEXT,
        INDEX idx_student_documents_student (student_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS student_reports (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id INT NOT NULL,
        title VARCHAR(255),
        summary TEXT,
        comments TEXT,
        file_name VARCHAR(255),
        mime_type VARCHAR(120),
        size INT DEFAULT 0,
        status VARCHAR(40) DEFAULT 'submitted',
        submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        url TEXT,
        INDEX idx_student_reports_student (student_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS chat_messages (
        id INT AUTO_INCREMENT PRIMARY KEY,
        channel VARCHAR(120) NOT NULL,
        from_user_id INT NOT NULL,
        from_role VARCHAR(60),
        to_role VARCHAR(60),
        author VARCHAR(255),
        message TEXT NOT NULL,
        sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_chat_channel (channel)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS supervisor_subjects (
        id INT AUTO_INCREMENT PRIMARY KEY,
        supervisor_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        department VARCHAR(120),
        seats INT DEFAULT 1,
        status VARCHAR(40) DEFAULT 'open',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_subject_supervisor (supervisor_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS supervisor_evaluations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        supervisor_id INT NOT NULL,
        student_id INT NOT NULL,
        student_name VARCHAR(255),
        score INT DEFAULT 0,
        status VARCHAR(40) DEFAULT 'pending',
        notes TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_supervisor_student_eval (supervisor_id, student_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS supervisor_attendance (
        id INT AUTO_INCREMENT PRIMARY KEY,
        supervisor_id INT NOT NULL,
        student_id INT NOT NULL,
        student_name VARCHAR(255),
        date VARCHAR(40),
        status VARCHAR(40) DEFAULT 'present',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_attendance_supervisor (supervisor_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS attestations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id INT NOT NULL,
        supervisor_id INT,
        title VARCHAR(255) DEFAULT 'Attestation de stage',
        file_name VARCHAR(255),
        mime_type VARCHAR(120),
        size INT DEFAULT 0,
        status VARCHAR(40) DEFAULT 'available',
        uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        url TEXT,
        INDEX idx_attestation_student (student_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT,
        role VARCHAR(60),
        type VARCHAR(100),
        title VARCHAR(255),
        message TEXT,
        is_read BOOLEAN DEFAULT FALSE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_notifications_user (user_id),
        INDEX idx_notifications_role (role)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS admin_settings (
        setting_key VARCHAR(120) PRIMARY KEY,
        setting_value TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS admin_control_state (
        control_key VARCHAR(120) PRIMARY KEY,
        enabled BOOLEAN DEFAULT TRUE,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS contact_messages (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        subject VARCHAR(255),
        message TEXT NOT NULL,
        status VARCHAR(40) DEFAULT 'new',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_contact_messages_status (status),
        INDEX idx_contact_messages_email (email)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS newsletter_subscribers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        status VARCHAR(40) DEFAULT 'subscribed',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_newsletter_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS site_partners (
        id INT AUTO_INCREMENT PRIMARY KEY,
        image_url TEXT NOT NULL,
        alt_text VARCHAR(255),
        sort_order INT DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_site_partners_sort (sort_order)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS site_faq_entries (
        id INT AUTO_INCREMENT PRIMARY KEY,
        question_fr TEXT NOT NULL,
        answer_fr TEXT NOT NULL,
        question_en TEXT NOT NULL,
        answer_en TEXT NOT NULL,
        question_ar TEXT NOT NULL,
        answer_ar TEXT NOT NULL,
        sort_order INT DEFAULT 0,
        is_active BOOLEAN DEFAULT TRUE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_site_faq_sort (sort_order),
        INDEX idx_site_faq_active (is_active)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS student_offer_applications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id INT NOT NULL,
        offer_id INT NOT NULL,
        motivation TEXT,
        status VARCHAR(40) DEFAULT 'pending',
        assigned_supervisor_id INT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_student_offer_application (student_id, offer_id),
        INDEX idx_offer_application_offer (offer_id),
        INDEX idx_offer_application_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS supervisor_offer_applications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        supervisor_id INT NOT NULL,
        offer_id INT NOT NULL,
        message TEXT,
        status VARCHAR(40) DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_supervisor_offer_interest (supervisor_id, offer_id),
        INDEX idx_supervisor_offer_interest_offer (offer_id),
        INDEX idx_supervisor_offer_interest_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            `CREATE TABLE IF NOT EXISTS supervisor_work_documents (
        id INT AUTO_INCREMENT PRIMARY KEY,
        supervisor_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        file_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(120),
        size INT DEFAULT 0,
        status VARCHAR(40) DEFAULT 'uploaded',
        uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        url TEXT,
        INDEX idx_supervisor_work_documents_supervisor (supervisor_id),
        INDEX idx_supervisor_work_documents_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
        ];
        for (const table of tables) {
            await this.query(table);
        }
        await this.query(`
      CREATE TABLE IF NOT EXISTS login_attempts (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) NOT NULL,
        ip_address VARCHAR(45) NOT NULL,
        user_agent TEXT,
        success BOOLEAN NOT NULL,
        attempted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_email (email),
        INDEX idx_ip_address (ip_address),
        INDEX idx_attempted_at (attempted_at),
        INDEX idx_success (success)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
        await this.ensureColumn("login_attempts", "attempted_at", "DATETIME DEFAULT CURRENT_TIMESTAMP");
        await this.ensureColumn("notifications", "role", "VARCHAR(60)");
        await this.ensureColumn("notifications", "is_read", "BOOLEAN DEFAULT FALSE");
        await this.ensureColumn("notifications", "type", "VARCHAR(100)");
        await this.ensureColumn("notifications", "title", "VARCHAR(255)");
        await this.ensureColumn("notifications", "message", "TEXT");
        await this.ensureColumn("notifications", "created_at", "DATETIME DEFAULT CURRENT_TIMESTAMP");
        await this.ensureColumn("users", "phone", "VARCHAR(80) NULL");
        await this.ensureColumn("admin_offers", "supervisor_id", "INT NULL");
        await this.ensureIndex("login_attempts", "idx_attempted_at", "attempted_at");
        const defaultSettings = [
            ["platformName", "MyStageDZ"],
            ["supportEmail", "support@mystagedz.dz"],
            ["contactEmail", "contact@mystagedz.dz"],
            ["contactPhone", "+213 21 00 00 00"],
            ["contactAddress", "Alger, Algeria"],
            ["defaultLanguage", "fr"],
            ["slaHours", "72"],
        ];
        for (const [key, value] of defaultSettings) {
            await this.query(`INSERT INTO admin_settings (setting_key, setting_value, updated_at)
         VALUES (?, ?, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE setting_value = setting_value`, [key, value]);
        }
        const partnerRows = (await this.query("SELECT COUNT(*) as count FROM site_partners"));
        if (!Number(partnerRows[0]?.count || 0)) {
            const defaultPartners = [
                ["/assets/logo-partenaire_files/Logo_AlgÃ©rie_TÃ©lÃ©com.svg.png", "AlgÃ©rie TÃ©lÃ©com", 1],
                ["/assets/logo-partenaire_files/MESRS_LOGO.svg", "MESRS", 2],
                ["/assets/logo-partenaire_files/Logo_USTHB.svg.png", "USTHB", 3],
                ["/assets/logo-partenaire_files/Logo_ESI.svg.png", "ESI", 4],
                ["/assets/logo-partenaire_files/Logo_ENSI.svg.png", "ENSI", 5],
            ];
            for (const [imageUrl, altText, sortOrder] of defaultPartners) {
                await this.query(`INSERT INTO site_partners (image_url, alt_text, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`, [imageUrl, altText, sortOrder]);
            }
        }
        const faqRows = (await this.query("SELECT COUNT(*) as count FROM site_faq_entries"));
        if (!Number(faqRows[0]?.count || 0)) {
            const defaultFaqs = [
                [
                    "Comment soumettre une demande de stage ?",
                    "CrÃ©ez votre espace Ã©tudiant, complÃ©tez le dossier puis envoyez votre demande depuis le tableau de bord.",
                    "How do I submit an internship request?",
                    "Create your student account, complete your file, then submit the request from your dashboard.",
                    "كيف يمكنني إرسال طلب تدريب؟",
                    "أنشئ حساب الطالب، أكمل الملف ثم أرسل الطلب من لوحة التحكم.",
                    1,
                ],
                [
                    "Comment un encadreur est-il affectÃ© ?",
                    "L'Ã©quipe RH valide la demande puis affecte un encadreur selon le sujet, la disponibilitÃ© et le dÃ©partement.",
                    "How is a supervisor assigned?",
                    "The HR team validates the request, then assigns a supervisor based on topic, availability, and department.",
                    "كيف يتم تعيين المؤطر؟",
                    "يقوم فريق الموارد البشرية بمراجعة الطلب ثم يعيّن مؤطرًا حسب الموضوع والتوفر والقسم.",
                    2,
                ],
                [
                    "OÃ¹ trouver mes documents et mon attestation ?",
                    "Tous les documents, rapports, notes et attestations sont disponibles dans votre espace de suivi.",
                    "Where can I find my documents and certificate?",
                    "All documents, reports, notes, and certificates are available in your tracking workspace.",
                    "أين أجد الوثائق وشهادة التدريب؟",
                    "جميع الوثائق والتقارير والملاحظات والشهادات متوفرة في مساحة المتابعة الخاصة بك.",
                    3,
                ],
            ];
            for (const faq of defaultFaqs) {
                await this.query(`INSERT INTO site_faq_entries (
            question_fr, answer_fr, question_en, answer_en, question_ar, answer_ar, sort_order, is_active, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`, faq);
            }
        }
    }
    async ensureColumn(table, column, definition) {
        const cfg = getConfig();
        const rows = (await this.query(`
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?
      `, [cfg.database, table, column]));
        if (rows.length === 0) {
            await this.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
            console.log(`Added missing column ${table}.${column}`);
        }
    }
    async ensureIndex(table, index, column) {
        const cfg = getConfig();
        const rows = (await this.query(`
        SELECT INDEX_NAME
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?
      `, [cfg.database, table, index]));
        if (rows.length === 0) {
            await this.query(`CREATE INDEX \`${index}\` ON \`${table}\` (\`${column}\`)`);
            console.log(`Added missing index ${table}.${index}`);
        }
    }
    async insertDefaultAdmin() {
        const bcrypt = require("bcryptjs");
        const defaultAdmin = {
            email: process.env.DEFAULT_ADMIN_EMAIL || "adminrh@mystagedz.com",
            username: process.env.DEFAULT_ADMIN_USERNAME || "adminrh",
            firstName: process.env.DEFAULT_ADMIN_FIRSTNAME || "RH",
            lastName: process.env.DEFAULT_ADMIN_LASTNAME || "Super Admin",
            password: process.env.DEFAULT_ADMIN_PASSWORD || "admin2026$",
            role: process.env.DEFAULT_ADMIN_ROLE || "super_admin",
        };
        try {
            const existingAdmin = await this.query("SELECT id FROM users WHERE email = ? OR username = ?", [defaultAdmin.email, defaultAdmin.username]);
            if (existingAdmin.length === 0) {
                const hashedPassword = await bcrypt.hash(defaultAdmin.password, 12);
                await this.query(`
            INSERT INTO users (email, username, first_name, last_name, password_hash, role, email_verified)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `, [
                    defaultAdmin.email,
                    defaultAdmin.username,
                    defaultAdmin.firstName,
                    defaultAdmin.lastName,
                    hashedPassword,
                    defaultAdmin.role,
                    true,
                ]);
                console.log("👤 Default admin user created:", defaultAdmin.email);
                console.log("🔑 Default admin password:", defaultAdmin.password);
            }
        }
        catch (error) {
            console.error("❌ Failed to create default admin user:", error);
        }
    }
    async createTestAccounts() {
        const testAccounts = [
            {
                email: "student@mystagedz.com",
                username: "student_test",
                firstName: "Student",
                lastName: "Test",
                password: "student2026$",
                role: "user",
            },
            {
                email: "supervisor@mystagedz.com",
                username: "supervisor_test",
                firstName: "Encadreur",
                lastName: "Test",
                password: "supervisor2026$",
                role: "admin",
            },
            {
                email: "admin@mystagedz.com",
                username: "admin_test",
                firstName: "RH",
                lastName: "Test",
                password: "admin2026$",
                role: "super_admin",
            },
        ];
        for (const account of testAccounts) {
            try {
                const existing = await this.query("SELECT id FROM users WHERE email = ? OR username = ?", [account.email, account.username]);
                if (existing.length === 0) {
                    const hashedPassword = await bcryptjs_1.default.hash(account.password, 12);
                    await this.query(`
              INSERT INTO users (email, username, first_name, last_name, password_hash, role, email_verified, is_active)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                        account.email,
                        account.username,
                        account.firstName,
                        account.lastName,
                        hashedPassword,
                        account.role,
                        true,
                        true,
                    ]);
                    console.log(`👤 Test ${account.role} account created:`, account.email);
                    console.log(`🔑 Test ${account.role} password:`, account.password);
                }
            }
            catch (error) {
                console.error(`❌ Failed to create test ${account.role} account:`, error);
            }
        }
    }
}
exports.database = Database.getInstance();
