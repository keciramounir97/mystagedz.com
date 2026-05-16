"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const multer_1 = __importDefault(require("multer"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const database_1 = require("../utils/database");
const workspace_store_1 = require("../data/workspace-store");
const roles_1 = require("../utils/roles");
const router = (0, express_1.Router)();
const siteUploadsRoot = path_1.default.join(process.cwd(), "uploads", "site-content");
fs_1.default.mkdirSync(siteUploadsRoot, { recursive: true });
const siteContentStorage = multer_1.default.diskStorage({
    destination: (_req, _file, cb) => cb(null, siteUploadsRoot),
    filename: (_req, file, cb) => {
        const safeName = path_1.default
            .basename(file.originalname)
            .replace(/[^a-zA-Z0-9._-]/g, "_");
        cb(null, `${Date.now()}-${safeName}`);
    },
});
const siteContentUpload = (0, multer_1.default)({
    storage: siteContentStorage,
    limits: { fileSize: 10 * 1024 * 1024 },
});
const adminOnly = (req, res, next) => {
    if (!(0, roles_1.isAdminRole)(req.user?.role)) {
        res.status(403).json({
            success: false,
            message: "Admin access required",
            error: "ADMIN_ACCESS_REQUIRED",
        });
        return;
    }
    next();
};
router.use(auth_middleware_1.authenticateToken, adminOnly);
async function getSettingsMap() {
    const rows = (await database_1.database.query("SELECT setting_key as settingKey, setting_value as settingValue FROM admin_settings"));
    return rows.reduce((acc, row) => {
        acc[row.settingKey] = row.settingValue;
        return acc;
    }, {});
}
async function getUserById(id) {
    const rows = (await database_1.database.query(`SELECT id, email, username, first_name as firstName, last_name as lastName, phone, role,
            is_active as isActive, email_verified as emailVerified, last_login as lastLogin,
            created_at as createdAt, updated_at as updatedAt
     FROM users
     WHERE id = ?`, [id]));
    if (!rows[0]) {
        return null;
    }
    return {
        ...rows[0],
        role: (0, roles_1.toPublicRole)(rows[0].role),
    };
}
function publicAssetPath(fileName) {
    return `/uploads/site-content/${fileName}`;
}
router.get("/stats", async (_req, res) => {
    try {
        const roleStatsRows = (await database_1.database
            .query("SELECT role, COUNT(*) as count FROM users GROUP BY role")
            .catch(() => []));
        const usersByRole = roleStatsRows.reduce((acc, row) => {
            const role = (0, roles_1.toPublicRole)(row.role);
            acc[role] = (acc[role] || 0) + Number(row.count || 0);
            return acc;
        }, {});
        const [totalUsers, activeUsers, pendingUsers, recentLogins, offersStats, applicationsStats,] = await Promise.all([
            count("SELECT COUNT(*) as count FROM users"),
            count("SELECT COUNT(*) as count FROM users WHERE is_active = TRUE"),
            count("SELECT COUNT(*) as count FROM users WHERE is_active = TRUE AND email_verified = FALSE"),
            count("SELECT COUNT(*) as count FROM login_attempts WHERE success = TRUE AND attempted_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)"),
            count("SELECT COUNT(*) as count FROM admin_offers WHERE status = 'active'"),
            count("SELECT COUNT(*) as count FROM assignments WHERE status = 'active'"),
        ]);
        res.json({
            success: true,
            data: {
                totalUsers,
                activeUsers,
                pendingUsers,
                approvedUsers: activeUsers - pendingUsers,
                recentLogins,
                usersByRole,
                activeOffers: offersStats,
                totalApplications: await count("SELECT COUNT(*) as count FROM student_requests"),
                internsInStage: applicationsStats,
            },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load stats",
        });
    }
});
router.get("/users", async (_req, res) => {
    try {
        const users = await database_1.database.query(`SELECT id, email, username, first_name as firstName, last_name as lastName, phone, role,
              is_active as isActive, email_verified as emailVerified, last_login as lastLogin,
              created_at as createdAt, updated_at as updatedAt
       FROM users
       ORDER BY created_at DESC`);
        res.json({
            success: true,
            message: "Users loaded successfully",
            data: users.map((user) => ({
                ...user,
                role: (0, roles_1.toPublicRole)(user.role),
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load users",
        });
    }
});
router.get("/users/pending", async (_req, res) => {
    try {
        const users = await database_1.database.query(`SELECT id, email, username, first_name as firstName, last_name as lastName, phone, role,
              is_active as isActive, email_verified as emailVerified, created_at as createdAt
       FROM users
       WHERE is_active = TRUE AND email_verified = FALSE
       ORDER BY created_at DESC`);
        res.json({
            success: true,
            message: "Pending users loaded successfully",
            data: users.map((user) => ({
                ...user,
                role: (0, roles_1.toPublicRole)(user.role),
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load pending users",
        });
    }
});
router.post("/users/:id/approve", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({
                success: false,
                message: "Invalid user id",
                error: "INVALID_USER_ID",
            });
            return;
        }
        const result = await database_1.database.query("UPDATE users SET email_verified = TRUE, is_active = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
        if (!result?.affectedRows) {
            res.status(404).json({
                success: false,
                message: "User not found",
                error: "USER_NOT_FOUND",
            });
            return;
        }
        await database_1.database.query(`INSERT INTO notifications (user_id, type, title, message, created_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [
            id,
            "account_validated",
            "Compte validé",
            "Votre compte MyStageDZ a été validé par l’équipe RH.",
        ]);
        res.json({
            success: true,
            message: "User approved successfully",
            data: { id },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to approve user",
        });
    }
});
router.post("/users/:id/reject", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({
                success: false,
                message: "Invalid user id",
                error: "INVALID_USER_ID",
            });
            return;
        }
        const result = await database_1.database.query("UPDATE users SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
        if (!result?.affectedRows) {
            res.status(404).json({
                success: false,
                message: "User not found",
                error: "USER_NOT_FOUND",
            });
            return;
        }
        res.json({
            success: true,
            message: "User rejected successfully",
            data: { id },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to reject user",
        });
    }
});
router.get("/offers", async (_req, res) => {
    try {
        const rows = (await database_1.database.query(`SELECT o.*, u.first_name as supervisorFirstName, u.last_name as supervisorLastName
       FROM admin_offers o
       LEFT JOIN users u ON o.supervisor_id = u.id
       ORDER BY o.created_at DESC`));
        res.json({
            success: true,
            data: rows.map((row) => ({
                id: row.id,
                title: row.title,
                department: row.department,
                location: row.location,
                type: row.type,
                duration: row.duration,
                applications: row.applications,
                status: row.status,
                published: row.published,
                supervisorId: row.supervisor_id,
                supervisorName: row.supervisorFirstName && row.supervisorLastName
                    ? `${row.supervisorFirstName} ${row.supervisorLastName}`
                    : "",
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load offers",
        });
    }
});
router.post("/offers", async (req, res) => {
    try {
        const result = (await database_1.database.query(`INSERT INTO admin_offers (title, department, location, type, duration, applications, status, published, supervisor_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
            req.body.title,
            req.body.department,
            req.body.location,
            req.body.type,
            req.body.duration,
            0,
            "active",
            "Aujourd'hui",
            req.body.supervisorId || null,
            new Date().toISOString(),
        ]));
        const rows = (await database_1.database.query(`SELECT o.*, u.first_name as supervisorFirstName, u.last_name as supervisorLastName
       FROM admin_offers o
       LEFT JOIN users u ON o.supervisor_id = u.id
       WHERE o.id = ?`, [result.insertId]));
        res.status(201).json({ success: true, data: rows[0] });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to create offer",
        });
    }
});
router.put("/offers/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        const result = await database_1.database.query(`UPDATE admin_offers
       SET title = ?, department = ?, location = ?, type = ?, duration = ?, status = ?, supervisor_id = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`, [
            req.body.title,
            req.body.department,
            req.body.location,
            req.body.type,
            req.body.duration,
            req.body.status || "active",
            req.body.supervisorId || null,
            id,
        ]);
        if (!result?.affectedRows) {
            res.status(404).json({ success: false, message: "Offer not found" });
            return;
        }
        res.json({ success: true, message: "Offer updated", data: { id } });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to update offer",
        });
    }
});
router.delete("/offers/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        const result = await database_1.database.query("DELETE FROM admin_offers WHERE id = ?", [id]);
        if (!result?.affectedRows) {
            res.status(404).json({ success: false, message: "Offer not found" });
            return;
        }
        res.json({ success: true, message: "Offer deleted", data: { id } });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to delete offer",
        });
    }
});
router.get("/applications", async (_req, res) => {
    try {
        const rows = (await database_1.database.query("SELECT * FROM admin_applications ORDER BY date_applied DESC"));
        res.json({
            success: true,
            data: rows.map((row) => ({
                id: row.id,
                candidate: row.candidate,
                specialty: row.specialty,
                date: row.date_applied,
                status: row.status,
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load applications",
        });
    }
});
router.get("/supervisors", async (_req, res) => {
    try {
        const rows = (await database_1.database.query("SELECT * FROM admin_supervisors ORDER BY created_at DESC"));
        res.json({
            success: true,
            data: rows.map((row) => ({
                id: row.id,
                name: row.name,
                department: row.department,
                interns: row.interns,
                status: row.status,
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load supervisors",
        });
    }
});
router.get("/conventions", async (_req, res) => {
    try {
        const rows = (await database_1.database.query("SELECT * FROM admin_conventions ORDER BY created_at DESC"));
        res.json({
            success: true,
            data: rows.map((row) => ({
                id: row.id,
                student: row.student,
                university: row.university,
                status: row.status,
                date: row.convention_date,
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load conventions",
        });
    }
});
router.get("/notifications", async (_req, res) => {
    try {
        const rows = (await database_1.database.query("SELECT * FROM admin_notifications ORDER BY created_at DESC"));
        res.json({
            success: true,
            data: rows.map((row) => ({
                id: row.id,
                title: row.title,
                channel: row.channel,
                status: row.status,
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load notifications",
        });
    }
});
router.get("/reports", async (_req, res) => {
    try {
        const rows = (await database_1.database.query("SELECT * FROM admin_reports ORDER BY created_at DESC"));
        res.json({
            success: true,
            data: rows.map((row) => ({
                id: row.id,
                title: row.title,
                type: row.type,
                status: row.status,
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load reports",
        });
    }
});
router.get("/tasks", async (_req, res) => {
    try {
        const rows = (await database_1.database.query("SELECT * FROM admin_tasks ORDER BY created_at DESC"));
        res.json({
            success: true,
            data: rows.map((row) => ({
                id: row.id,
                title: row.title,
                priority: row.priority,
                due: row.due_date,
                status: row.status,
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load tasks",
        });
    }
});
router.post("/tasks", async (req, res) => {
    try {
        const result = (await database_1.database.query(`INSERT INTO admin_tasks (title, priority, due_date, status, created_at)
       VALUES (?, ?, ?, ?, ?)`, [
            req.body.title || "Nouvelle tache",
            req.body.priority || "medium",
            req.body.due || null,
            "pending",
            new Date().toISOString(),
        ]));
        const rows = (await database_1.database.query("SELECT * FROM admin_tasks WHERE id = ?", [result.insertId]));
        res.status(201).json({ success: true, data: rows[0] });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to create task",
        });
    }
});
router.post("/tasks/:id/complete", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({
                success: false,
                message: "Invalid task id",
                errors: [
                    { field: "id", message: "Task id must be a positive integer" },
                ],
            });
            return;
        }
        const result = await database_1.database.query("UPDATE admin_tasks SET status = 'completed' WHERE id = ?", [id]);
        if (!result?.affectedRows) {
            res.status(404).json({
                success: false,
                message: "Task not found",
                errors: [{ field: "id", message: "Task not found" }],
            });
            return;
        }
        res.json({
            success: true,
            message: "Task completed successfully",
            data: { id },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to complete task",
            errors: [],
        });
    }
});
router.delete("/tasks/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({
                success: false,
                message: "Invalid task id",
                errors: [
                    { field: "id", message: "Task id must be a positive integer" },
                ],
            });
            return;
        }
        const result = await database_1.database.query("DELETE FROM admin_tasks WHERE id = ?", [id]);
        if (!result?.affectedRows) {
            res.status(404).json({
                success: false,
                message: "Task not found",
                errors: [{ field: "id", message: "Task not found" }],
            });
            return;
        }
        res.json({
            success: true,
            message: "Task deleted successfully",
            data: { id },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to delete task",
            errors: [],
        });
    }
});
router.get("/student-requests", async (_req, res) => {
    try {
        const submitted = await (0, workspace_store_1.listSubmittedStudentRequests)();
        const mapped = submitted.map((request) => ({
            id: request.id,
            studentId: request.studentId,
            requester: request.studentName,
            type: request.internshipType,
            date: request.submittedAt,
            status: request.status,
            university: request.university,
        }));
        res.json({
            success: true,
            message: "Student requests loaded successfully",
            data: mapped.length ? mapped : [],
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load student requests",
        });
    }
});
router.post("/student-requests/:id/approve", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({
                success: false,
                message: "Invalid request id",
                errors: [
                    { field: "id", message: "Request id must be a positive integer" },
                ],
            });
            return;
        }
        const requestRows = (await database_1.database.query("SELECT student_id as studentId, student_name as studentName FROM student_requests WHERE id = ?", [id]));
        const studentRequest = requestRows[0];
        if (!studentRequest) {
            res.status(404).json({
                success: false,
                message: "Student request not found",
                errors: [{ field: "id", message: "Student request not found" }],
            });
            return;
        }
        const result = await database_1.database.query("UPDATE student_requests SET status = 'approved', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
        if (!result?.affectedRows) {
            res.status(404).json({
                success: false,
                message: "Student request not found",
                errors: [{ field: "id", message: "Student request not found" }],
            });
            return;
        }
        await database_1.database.query(`INSERT INTO notifications (user_id, type, title, message, created_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [
            studentRequest.studentId,
            "request_approved",
            "Demande approuvée",
            "Votre demande de stage a été approuvée par l'équipe RH.",
        ]);
        res.json({
            success: true,
            message: "Student request approved",
            data: { id },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to approve student request",
            errors: [],
        });
    }
});
router.post("/student-requests/:id/reject", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({
                success: false,
                message: "Invalid request id",
                errors: [
                    { field: "id", message: "Request id must be a positive integer" },
                ],
            });
            return;
        }
        const requestRows = (await database_1.database.query("SELECT student_id as studentId, student_name as studentName FROM student_requests WHERE id = ?", [id]));
        const studentRequest = requestRows[0];
        if (!studentRequest) {
            res.status(404).json({
                success: false,
                message: "Student request not found",
                errors: [{ field: "id", message: "Student request not found" }],
            });
            return;
        }
        const result = await database_1.database.query("UPDATE student_requests SET status = 'rejected', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
        if (!result?.affectedRows) {
            res.status(404).json({
                success: false,
                message: "Student request not found",
                errors: [{ field: "id", message: "Student request not found" }],
            });
            return;
        }
        await database_1.database.query(`INSERT INTO notifications (user_id, type, title, message, created_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [
            studentRequest.studentId,
            "request_rejected",
            "Demande rejetée",
            "Votre demande de stage a été rejetée. Veuillez vérifier votre dossier puis le mettre à jour.",
        ]);
        res.json({
            success: true,
            message: "Student request rejected",
            data: { id },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to reject student request",
            errors: [],
        });
    }
});
router.get("/supervisor-requests", async (_req, res) => {
    try {
        const submitted = await (0, workspace_store_1.listSubmittedStudentRequests)();
        const mapped = submitted.map((request) => ({
            id: request.id,
            requester: `Affectation ${request.studentName}`,
            type: "supervisor_assignment",
            date: request.submittedAt,
            status: request.status === "approved" ? "accepted" : "review",
            specialty: request.specialty,
        }));
        res.json({ success: true, data: mapped.length ? mapped : [] });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load supervisor requests",
        });
    }
});
router.get("/verification-queue", async (_req, res) => {
    res.json({ success: true, data: [] });
});
router.get("/password-reset-requests", async (_req, res) => {
    res.json({ success: true, data: [] });
});
router.get("/account-deletion-requests", async (_req, res) => {
    res.json({ success: true, data: [] });
});
router.get("/otp-mail", async (_req, res) => {
    try {
        const rows = (await database_1.database.query("SELECT * FROM otp_mail_queue ORDER BY queued_at DESC"));
        res.json({
            success: true,
            data: rows.map((row) => ({
                id: row.id,
                email: row.email,
                status: row.status,
                date: row.sent_at || row.queued_at,
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load OTP mail queue",
        });
    }
});
router.post("/otp-mail", async (req, res) => {
    try {
        const result = (await database_1.database.query(`INSERT INTO otp_mail_queue (email, status, queued_at, sent_at)
       VALUES (?, ?, ?, ?)`, [req.body.email || "", "queued", new Date().toISOString(), null]));
        const rows = (await database_1.database.query("SELECT * FROM otp_mail_queue WHERE id = ?", [result.insertId]));
        res
            .status(201)
            .json({ success: true, data: rows[0], message: "OTP email queued" });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to queue OTP email",
        });
    }
});
router.get("/settings", async (_req, res) => {
    try {
        const rows = (await database_1.database.query("SELECT * FROM admin_settings"));
        const settings = {};
        rows.forEach((row) => {
            settings[row.setting_key] = row.setting_value;
        });
        res.json({
            success: true,
            data: {
                platformName: settings.platformName || "MyStage",
                supportEmail: settings.supportEmail || "support@mystagedz.com",
                contactEmail: settings.contactEmail || "contact@mystagedz.dz",
                contactPhone: settings.contactPhone || "+213 21 00 00 00",
                contactAddress: settings.contactAddress || "Alger, Algeria",
                slaHours: parseInt(settings.slaHours || "72"),
                defaultLanguage: settings.defaultLanguage || "fr",
                updatedAt: new Date().toISOString(),
            },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load settings",
        });
    }
});
router.put("/settings", async (req, res) => {
    try {
        const updates = [
            { key: "platformName", value: req.body?.platformName },
            { key: "supportEmail", value: req.body?.supportEmail },
            { key: "contactEmail", value: req.body?.contactEmail },
            { key: "contactPhone", value: req.body?.contactPhone },
            { key: "contactAddress", value: req.body?.contactAddress },
            { key: "slaHours", value: req.body?.slaHours },
            { key: "defaultLanguage", value: req.body?.defaultLanguage },
        ];
        for (const update of updates) {
            if (update.value !== undefined) {
                await database_1.database.query(`INSERT INTO admin_settings (setting_key, setting_value, updated_at) 
           VALUES (?, ?, CURRENT_TIMESTAMP) 
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = CURRENT_TIMESTAMP`, [update.key, String(update.value)]);
            }
        }
        const rows = (await database_1.database.query("SELECT * FROM admin_settings"));
        const settings = {};
        rows.forEach((row) => {
            settings[row.setting_key] = row.setting_value;
        });
        res.json({
            success: true,
            data: {
                platformName: settings.platformName || "MyStage",
                supportEmail: settings.supportEmail || "support@mystagedz.com",
                contactEmail: settings.contactEmail || "contact@mystagedz.dz",
                contactPhone: settings.contactPhone || "+213 21 00 00 00",
                contactAddress: settings.contactAddress || "Alger, Algeria",
                slaHours: parseInt(settings.slaHours || "72"),
                defaultLanguage: settings.defaultLanguage || "fr",
            },
            message: "Settings updated",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to update settings",
        });
    }
});
router.get("/site-content", async (_req, res) => {
    try {
        const settings = await getSettingsMap();
        const [partners, faqs] = await Promise.all([
            database_1.database.query(`SELECT id, image_url as imageUrl, alt_text as altText, sort_order as sortOrder
         FROM site_partners
         ORDER BY sort_order ASC, id ASC`),
            database_1.database.query(`SELECT id, question_fr as questionFr, answer_fr as answerFr,
                question_en as questionEn, answer_en as answerEn,
                question_ar as questionAr, answer_ar as answerAr,
                sort_order as sortOrder, is_active as isActive
         FROM site_faq_entries
         ORDER BY sort_order ASC, id ASC`),
        ]);
        res.json({
            success: true,
            data: {
                contactEmail: settings.contactEmail || "contact@mystagedz.dz",
                contactPhone: settings.contactPhone || "+213 21 00 00 00",
                contactAddress: settings.contactAddress || "Alger, Algeria",
                supportEmail: settings.supportEmail || "support@mystagedz.dz",
                partners,
                faqs,
            },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load site content",
        });
    }
});
router.put("/site-content/contact", async (req, res) => {
    try {
        const updates = [
            ["contactEmail", req.body?.contactEmail],
            ["contactPhone", req.body?.contactPhone],
            ["contactAddress", req.body?.contactAddress],
            ["supportEmail", req.body?.supportEmail],
        ];
        for (const [key, value] of updates) {
            if (value !== undefined) {
                await database_1.database.query(`INSERT INTO admin_settings (setting_key, setting_value, updated_at)
           VALUES (?, ?, CURRENT_TIMESTAMP)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = CURRENT_TIMESTAMP`, [key, String(value)]);
            }
        }
        const settings = await getSettingsMap();
        res.json({
            success: true,
            data: {
                contactEmail: settings.contactEmail || "contact@mystagedz.dz",
                contactPhone: settings.contactPhone || "+213 21 00 00 00",
                contactAddress: settings.contactAddress || "Alger, Algeria",
                supportEmail: settings.supportEmail || "support@mystagedz.dz",
            },
            message: "Contact information updated",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to update contact information",
        });
    }
});
router.get("/contact-messages", async (_req, res) => {
    try {
        const rows = await database_1.database.query(`SELECT id, name, email, subject, message, status, created_at as createdAt
       FROM contact_messages
       ORDER BY created_at DESC`);
        res.json({ success: true, data: rows });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load contact messages",
        });
    }
});
router.get("/newsletter-subscribers", async (_req, res) => {
    try {
        const rows = await database_1.database.query(`SELECT id, email, status, created_at as createdAt, updated_at as updatedAt
       FROM newsletter_subscribers
       ORDER BY created_at DESC`);
        res.json({ success: true, data: rows });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load newsletter subscribers",
        });
    }
});
router.post("/site-content/partners", siteContentUpload.single("imageFile"), async (req, res) => {
    try {
        const imageUrl = req.file
            ? publicAssetPath(req.file.filename)
            : String(req.body?.imageUrl || "").trim();
        if (!imageUrl) {
            res.status(400).json({ success: false, message: "Partner image is required" });
            return;
        }
        const result = (await database_1.database.query(`INSERT INTO site_partners (image_url, alt_text, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`, [
            imageUrl,
            req.body?.altText || "",
            Number(req.body?.sortOrder || 0),
        ]));
        const rows = (await database_1.database.query(`SELECT id, image_url as imageUrl, alt_text as altText, sort_order as sortOrder
         FROM site_partners WHERE id = ?`, [result.insertId]));
        res.status(201).json({ success: true, data: rows[0] });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to create partner",
        });
    }
});
router.put("/site-content/partners/:id", siteContentUpload.single("imageFile"), async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ success: false, message: "Invalid partner id" });
            return;
        }
        const existingRows = (await database_1.database.query("SELECT image_url as imageUrl FROM site_partners WHERE id = ?", [id]));
        if (!existingRows[0]) {
            res.status(404).json({ success: false, message: "Partner not found" });
            return;
        }
        const imageUrl = req.file
            ? publicAssetPath(req.file.filename)
            : String(req.body?.imageUrl || existingRows[0].imageUrl || "").trim();
        await database_1.database.query(`UPDATE site_partners
         SET image_url = ?, alt_text = ?, sort_order = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`, [
            imageUrl,
            req.body?.altText || "",
            Number(req.body?.sortOrder || 0),
            id,
        ]);
        const rows = (await database_1.database.query(`SELECT id, image_url as imageUrl, alt_text as altText, sort_order as sortOrder
         FROM site_partners WHERE id = ?`, [id]));
        res.json({ success: true, data: rows[0] });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to update partner",
        });
    }
});
router.delete("/site-content/partners/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ success: false, message: "Invalid partner id" });
            return;
        }
        const result = await database_1.database.query("DELETE FROM site_partners WHERE id = ?", [id]);
        if (!result?.affectedRows) {
            res.status(404).json({ success: false, message: "Partner not found" });
            return;
        }
        res.json({ success: true, data: { id }, message: "Partner removed successfully" });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to delete partner",
        });
    }
});
router.post("/site-content/faqs", async (req, res) => {
    try {
        const result = (await database_1.database.query(`INSERT INTO site_faq_entries (
        question_fr, answer_fr, question_en, answer_en, question_ar, answer_ar, sort_order, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`, [
            req.body?.questionFr || "",
            req.body?.answerFr || "",
            req.body?.questionEn || "",
            req.body?.answerEn || "",
            req.body?.questionAr || "",
            req.body?.answerAr || "",
            Number(req.body?.sortOrder || 0),
            req.body?.isActive !== false,
        ]));
        const rows = (await database_1.database.query(`SELECT id, question_fr as questionFr, answer_fr as answerFr,
              question_en as questionEn, answer_en as answerEn,
              question_ar as questionAr, answer_ar as answerAr,
              sort_order as sortOrder, is_active as isActive
       FROM site_faq_entries WHERE id = ?`, [result.insertId]));
        res.status(201).json({ success: true, data: rows[0] });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to create FAQ entry",
        });
    }
});
router.put("/site-content/faqs/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ success: false, message: "Invalid FAQ id" });
            return;
        }
        const result = await database_1.database.query(`UPDATE site_faq_entries
       SET question_fr = ?, answer_fr = ?, question_en = ?, answer_en = ?,
           question_ar = ?, answer_ar = ?, sort_order = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`, [
            req.body?.questionFr || "",
            req.body?.answerFr || "",
            req.body?.questionEn || "",
            req.body?.answerEn || "",
            req.body?.questionAr || "",
            req.body?.answerAr || "",
            Number(req.body?.sortOrder || 0),
            req.body?.isActive !== false,
            id,
        ]);
        if (!result?.affectedRows) {
            res.status(404).json({ success: false, message: "FAQ entry not found" });
            return;
        }
        const rows = (await database_1.database.query(`SELECT id, question_fr as questionFr, answer_fr as answerFr,
              question_en as questionEn, answer_en as answerEn,
              question_ar as questionAr, answer_ar as answerAr,
              sort_order as sortOrder, is_active as isActive
       FROM site_faq_entries WHERE id = ?`, [id]));
        res.json({ success: true, data: rows[0] });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to update FAQ entry",
        });
    }
});
router.delete("/site-content/faqs/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ success: false, message: "Invalid FAQ id" });
            return;
        }
        const result = await database_1.database.query("DELETE FROM site_faq_entries WHERE id = ?", [id]);
        if (!result?.affectedRows) {
            res.status(404).json({ success: false, message: "FAQ entry not found" });
            return;
        }
        res.json({ success: true, data: { id }, message: "FAQ entry deleted successfully" });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to delete FAQ entry",
        });
    }
});
router.get("/statistics", async (_req, res) => {
    try {
        const totalUsers = await count("SELECT COUNT(*) as count FROM users");
        const pendingUsers = await count("SELECT COUNT(*) as count FROM users WHERE is_active = TRUE AND email_verified = FALSE");
        const totalApplications = await count("SELECT COUNT(*) as count FROM admin_applications");
        const acceptedApplications = await count("SELECT COUNT(*) as count FROM admin_applications WHERE status = 'accepted'");
        const reportsReady = await count("SELECT COUNT(*) as count FROM admin_reports WHERE status = 'ready'");
        res.json({
            success: true,
            data: {
                applications: totalApplications,
                acceptanceRate: totalApplications
                    ? Math.round((acceptedApplications / totalApplications) * 100)
                    : 0,
                attendance: 94,
                reportsReady,
                totalUsers,
                pendingUsers,
                monthlySeries: [65, 88, 54, 94, 72, 81],
            },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load statistics",
        });
    }
});
router.get("/control-center", async (_req, res) => {
    try {
        const controlRows = (await database_1.database.query("SELECT * FROM admin_control_state"));
        const controlState = {};
        controlRows.forEach((row) => {
            controlState[row.control_key] = Boolean(row.enabled);
        });
        const emailQueueCount = await count("SELECT COUNT(*) as count FROM otp_mail_queue WHERE status = 'queued'");
        res.json({
            success: true,
            data: {
                maintenance_mode: controlState.maintenance_mode || false,
                registrations_open: controlState.registrations_open !== false,
                email_queue: emailQueueCount,
                active_sessions: 12,
                generatedAt: new Date().toISOString(),
            },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load control center",
        });
    }
});
router.patch("/control-center/toggle", async (req, res) => {
    try {
        const key = String(req.body?.key || "");
        if (!key) {
            res.status(400).json({ success: false, message: "Missing key" });
            return;
        }
        const allowedControlKeys = new Set([
            "maintenance_mode",
            "registrations_open",
        ]);
        if (!allowedControlKeys.has(key)) {
            res.status(400).json({
                success: false,
                message: "Unknown control key",
                error: "UNKNOWN_CONTROL_KEY",
            });
            return;
        }
        await database_1.database.query(`INSERT INTO admin_control_state (control_key, enabled, updated_at) 
       VALUES (?, ?, CURRENT_TIMESTAMP) 
       ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), updated_at = CURRENT_TIMESTAMP`, [key, Boolean(req.body?.enabled)]);
        const controlRows = (await database_1.database.query("SELECT * FROM admin_control_state"));
        const controlState = {};
        controlRows.forEach((row) => {
            controlState[row.control_key] = Boolean(row.enabled);
        });
        res.json({ success: true, data: controlState });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to toggle control",
        });
    }
});
router.post("/users", async (req, res) => {
    try {
        const { email, username, firstName, lastName, phone, password, role } = req.body;
        if (!email || !username || !firstName || !lastName || !password || !role) {
            return res.status(400).json({
                success: false,
                message: "All fields are required",
                error: "MISSING_FIELDS",
            });
        }
        const existingUser = (await database_1.database.query("SELECT id FROM users WHERE email = ? OR username = ?", [email, username]));
        if (existingUser.length > 0) {
            return res.status(400).json({
                success: false,
                message: "User with this email or username already exists",
                error: "USER_EXISTS",
            });
        }
        const passwordHash = await bcryptjs_1.default.hash(password, 10);
        const result = (await database_1.database.query(`INSERT INTO users (email, username, first_name, last_name, phone, password_hash, role, is_active, email_verified, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`, [
            email,
            username,
            firstName,
            lastName,
            phone || null,
            passwordHash,
            (0, roles_1.toStoredRole)(role),
        ]));
        const newUser = (await database_1.database.query("SELECT id, email, username, first_name as firstName, last_name as lastName, phone, role, is_active as isActive, email_verified as emailVerified, created_at as createdAt FROM users WHERE id = ?", [result.insertId]));
        res.status(201).json({
            success: true,
            message: "User created successfully",
            data: { ...(newUser[0] || {}), role: (0, roles_1.toPublicRole)(newUser[0]?.role) },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to create user",
            error: "USER_CREATION_FAILED",
        });
    }
});
router.put("/users/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ success: false, message: "Invalid user id" });
            return;
        }
        const currentUser = await getUserById(id);
        if (!currentUser) {
            res.status(404).json({ success: false, message: "User not found" });
            return;
        }
        const { email, username, firstName, lastName, phone, role, isActive, emailVerified, password, } = req.body || {};
        const updates = [];
        const values = [];
        if (email !== undefined) {
            updates.push("email = ?");
            values.push(email);
        }
        if (username !== undefined) {
            updates.push("username = ?");
            values.push(username);
        }
        if (firstName !== undefined) {
            updates.push("first_name = ?");
            values.push(firstName);
        }
        if (lastName !== undefined) {
            updates.push("last_name = ?");
            values.push(lastName);
        }
        if (phone !== undefined) {
            updates.push("phone = ?");
            values.push(phone || null);
        }
        if (role !== undefined) {
            updates.push("role = ?");
            values.push((0, roles_1.toStoredRole)(role));
        }
        if (isActive !== undefined) {
            updates.push("is_active = ?");
            values.push(Boolean(isActive));
        }
        if (emailVerified !== undefined) {
            updates.push("email_verified = ?");
            values.push(Boolean(emailVerified));
        }
        if (password) {
            updates.push("password_hash = ?");
            values.push(await bcryptjs_1.default.hash(String(password), 10));
        }
        if (!updates.length) {
            res.status(400).json({ success: false, message: "No user updates provided" });
            return;
        }
        updates.push("updated_at = CURRENT_TIMESTAMP");
        values.push(id);
        await database_1.database.query(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, values);
        const updatedUser = await getUserById(id);
        res.json({ success: true, data: updatedUser, message: "User updated successfully" });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to update user",
        });
    }
});
router.delete("/users/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ success: false, message: "Invalid user id" });
            return;
        }
        if (req.user?.userId === id) {
            res.status(400).json({
                success: false,
                message: "You cannot delete your own account from this page",
            });
            return;
        }
        const result = await database_1.database.query("DELETE FROM users WHERE id = ?", [id]);
        if (!result?.affectedRows) {
            res.status(404).json({ success: false, message: "User not found" });
            return;
        }
        res.json({ success: true, data: { id }, message: "User deleted successfully" });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to delete user",
        });
    }
});
router.patch("/users/:id/status", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ success: false, message: "Invalid user id" });
            return;
        }
        await database_1.database.query("UPDATE users SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [Boolean(req.body?.isActive), id]);
        const user = await getUserById(id);
        if (!user) {
            res.status(404).json({ success: false, message: "User not found" });
            return;
        }
        res.json({ success: true, data: user, message: "User status updated" });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to update user status",
        });
    }
});
router.patch("/users/:id/validation", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ success: false, message: "Invalid user id" });
            return;
        }
        const emailVerified = Boolean(req.body?.emailVerified);
        await database_1.database.query("UPDATE users SET email_verified = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [emailVerified, id]);
        await database_1.database.query(`INSERT INTO notifications (user_id, type, title, message, created_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [
            id,
            emailVerified ? "account_validated" : "account_unvalidated",
            emailVerified ? "Compte validÃ©" : "Compte dÃ©sactivÃ©",
            emailVerified
                ? "Votre compte a Ã©tÃ© validÃ© par l'Ã©quipe RH."
                : "La validation de votre compte a Ã©tÃ© retirÃ©e par l'Ã©quipe RH.",
        ]);
        const user = await getUserById(id);
        if (!user) {
            res.status(404).json({ success: false, message: "User not found" });
            return;
        }
        res.json({ success: true, data: user, message: "User validation updated" });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to update validation status",
        });
    }
});
router.post("/users/:id/message", async (req, res) => {
    try {
        const id = Number(req.params.id);
        const message = String(req.body?.message || "").trim();
        if (!Number.isInteger(id) || id <= 0 || !message) {
            res.status(400).json({ success: false, message: "Missing message or invalid user id" });
            return;
        }
        await database_1.database.query(`INSERT INTO notifications (user_id, type, title, message, created_at)
       VALUES (?, 'admin_message', ?, ?, CURRENT_TIMESTAMP)`, [id, req.body?.title || "Message RH", message]);
        res.status(201).json({ success: true, message: "Message sent successfully" });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to send message",
        });
    }
});
router.get("/users/:id/detail", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({ success: false, message: "Invalid user id" });
            return;
        }
        const user = await getUserById(id);
        if (!user) {
            res.status(404).json({ success: false, message: "User not found" });
            return;
        }
        const [requests, documents, reports, attestations, assignments, assignedStudents] = await Promise.all([
            database_1.database.query(`SELECT id, university, specialty, internship_type as internshipType, status, submitted_at as submittedAt
           FROM student_requests WHERE student_id = ? ORDER BY submitted_at DESC`, [id]),
            database_1.database.query(`SELECT id, category, title, file_name as fileName, status, uploaded_at as uploadedAt, url
           FROM student_documents WHERE student_id = ? ORDER BY uploaded_at DESC`, [id]),
            database_1.database.query(`SELECT id, title, summary, comments, file_name as fileName, status, submitted_at as submittedAt, url
           FROM student_reports WHERE student_id = ? ORDER BY submitted_at DESC`, [id]),
            database_1.database.query(`SELECT id, title, file_name as fileName, status, uploaded_at as uploadedAt, url
           FROM attestations WHERE student_id = ? ORDER BY uploaded_at DESC`, [id]),
            database_1.database.query(`SELECT a.id, a.status, a.offer_id as offerId, a.created_at as createdAt,
                  u.first_name as supervisorFirstName, u.last_name as supervisorLastName,
                  s.first_name as studentFirstName, s.last_name as studentLastName
           FROM assignments a
           LEFT JOIN users u ON a.supervisor_id = u.id
           LEFT JOIN users s ON a.student_id = s.id
           WHERE a.student_id = ? OR a.supervisor_id = ?
           ORDER BY a.created_at DESC`, [id, id]),
            database_1.database.query(`SELECT a.id as assignmentId, a.status, a.created_at as assignedAt,
                  s.id, s.first_name as firstName, s.last_name as lastName, s.email, s.phone,
                  sr.university, sr.specialty
           FROM assignments a
           INNER JOIN users s ON a.student_id = s.id
           LEFT JOIN student_requests sr ON sr.student_id = s.id
           WHERE a.supervisor_id = ?
           ORDER BY a.created_at DESC`, [id]),
        ]);
        res.json({
            success: true,
            data: {
                user,
                requests,
                documents,
                reports,
                attestations,
                assignments,
                assignedStudents,
            },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load user details",
        });
    }
});
router.get("/search/users", async (req, res) => {
    try {
        const query = `%${String(req.query.q || "").trim()}%`;
        const rows = (await database_1.database.query(`SELECT id, email, username, first_name as firstName, last_name as lastName, phone, role,
              is_active as isActive, email_verified as emailVerified
       FROM users
       WHERE email LIKE ? OR phone LIKE ? OR first_name LIKE ? OR last_name LIKE ?
       ORDER BY created_at DESC
       LIMIT 50`, [query, query, query, query]));
        res.json({
            success: true,
            data: rows.map((row) => ({ ...row, role: (0, roles_1.toPublicRole)(row.role) })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to search users",
        });
    }
});
router.get("/verified-users", async (_req, res) => {
    try {
        const users = await database_1.database.query(`SELECT id, email, username, first_name as firstName, last_name as lastName, phone, role,
              is_active as isActive, email_verified as emailVerified, created_at as createdAt
       FROM users
       WHERE email_verified = TRUE AND is_active = TRUE
       ORDER BY created_at DESC`);
        res.json({
            success: true,
            message: "Verified users loaded successfully",
            data: users.map((user) => ({
                ...user,
                role: (0, roles_1.toPublicRole)(user.role),
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load verified users",
        });
    }
});
router.get("/encadreurs/options", async (_req, res) => {
    try {
        const roles = (0, roles_1.getStoredRolesForPublicRole)("ENCADREUR");
        const placeholders = roles.map(() => "?").join(", ");
        const users = (await database_1.database.query(`SELECT id, email, username, first_name as firstName, last_name as lastName, phone, role
       FROM users
       WHERE role IN (${placeholders}) AND is_active = TRUE AND email_verified = TRUE
       ORDER BY first_name ASC, last_name ASC`, roles));
        res.json({
            success: true,
            data: users.map((user) => ({
                ...user,
                role: (0, roles_1.toPublicRole)(user.role),
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load encadreur options",
        });
    }
});
router.get("/user-validation", async (_req, res) => {
    try {
        const users = await database_1.database.query(`SELECT id, email, username, first_name as firstName, last_name as lastName, phone, role,
              is_active as isActive, email_verified as emailVerified, created_at as createdAt
       FROM users
       WHERE is_active = TRUE AND email_verified = FALSE
       ORDER BY created_at DESC`);
        res.json({
            success: true,
            message: "Pending users loaded successfully",
            data: users.map((user) => ({
                ...user,
                role: (0, roles_1.toPublicRole)(user.role),
            })),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load pending users",
        });
    }
});
router.post("/assignments", async (req, res) => {
    try {
        const { studentId, supervisorId, offerId } = req.body;
        if (!studentId || !supervisorId) {
            return res.status(400).json({
                success: false,
                message: "Student ID and Supervisor ID are required",
                error: "MISSING_IDS",
            });
        }
        const existingAssignment = (await database_1.database.query("SELECT id FROM assignments WHERE student_id = ?", [studentId]));
        if (existingAssignment.length > 0) {
            return res.status(400).json({
                success: false,
                message: "Student already assigned to a supervisor",
                error: "ASSIGNMENT_EXISTS",
            });
        }
        const result = (await database_1.database.query(`INSERT INTO assignments (student_id, supervisor_id, offer_id, status, created_at, updated_at)
       VALUES (?, ?, ?, 'active', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`, [studentId, supervisorId, offerId || null]));
        const newAssignment = (await database_1.database.query("SELECT * FROM assignments WHERE id = ?", [result.insertId]));
        await database_1.database.query(`INSERT INTO notifications (user_id, type, title, message, created_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP), (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [
            studentId,
            "assignment_created",
            "Encadreur affecté",
            "Un encadreur a été affecté à votre dossier.",
            supervisorId,
            "assignment_created",
            "Nouvel étudiant affecté",
            "Un étudiant vous a été affecté.",
        ]);
        res.status(201).json({
            success: true,
            data: newAssignment[0],
            message: "Assignment created successfully",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to create assignment",
            error: "ASSIGNMENT_CREATION_FAILED",
        });
    }
});
router.get("/assignments", async (_req, res) => {
    try {
        const assignments = await database_1.database.query(`SELECT a.id, a.student_id, a.supervisor_id, a.offer_id, a.status, a.created_at,
              a.offer_id as offerId,
              s.first_name as studentFirstName, s.last_name as studentLastName, s.email as studentEmail,
              sup.first_name as supervisorFirstName, sup.last_name as supervisorLastName, sup.email as supervisorEmail
       FROM assignments a
       LEFT JOIN users s ON a.student_id = s.id
       LEFT JOIN users sup ON a.supervisor_id = sup.id
       ORDER BY a.created_at DESC`);
        res.json({ success: true, data: assignments });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load assignments",
        });
    }
});
router.delete("/assignments/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid assignment id",
                error: "INVALID_ASSIGNMENT_ID",
            });
        }
        const result = await database_1.database.query("DELETE FROM assignments WHERE id = ?", [id]);
        if (!result?.affectedRows) {
            return res.status(404).json({
                success: false,
                message: "Assignment not found",
                error: "ASSIGNMENT_NOT_FOUND",
            });
        }
        res.json({ success: true, message: "Assignment deleted successfully" });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to delete assignment",
        });
    }
});
router.get("/documents", async (_req, res) => {
    try {
        if (String(_req.query?.scope || "") === "all") {
            const [sharedDocuments, workDocuments, studentDocuments, reports] = await Promise.all([
                database_1.database.query(`SELECT id, title, type, status, uploaded_at as uploadedAt, uploaded_by as uploadedBy, url
             FROM admin_documents
             ORDER BY uploaded_at DESC`),
                database_1.database.query(`SELECT id, title, 'work_document' as type, status, uploaded_at as uploadedAt, supervisor_id as uploadedBy, url
             FROM supervisor_work_documents
             ORDER BY uploaded_at DESC`),
                database_1.database.query(`SELECT id, title, category as type, status, uploaded_at as uploadedAt, student_id as uploadedBy, url
             FROM student_documents
             ORDER BY uploaded_at DESC`),
                database_1.database.query(`SELECT id, title, 'student_report' as type, status, submitted_at as uploadedAt, student_id as uploadedBy, url
             FROM student_reports
             ORDER BY submitted_at DESC`),
            ]);
            res.json({
                success: true,
                data: [
                    ...sharedDocuments,
                    ...workDocuments,
                    ...studentDocuments,
                    ...reports,
                ].sort((a, b) => String(b.uploadedAt || "").localeCompare(String(a.uploadedAt || ""))),
            });
            return;
        }
        const documents = await database_1.database.query(`SELECT id, title, type, status, uploaded_at as uploadedAt, uploaded_by as uploadedBy
       FROM admin_documents
       ORDER BY uploaded_at DESC`);
        res.json({ success: true, data: documents });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to load documents",
        });
    }
});
router.post("/documents", async (req, res) => {
    try {
        const { title, type, url } = req.body;
        if (!title || !type || !url) {
            return res.status(400).json({
                success: false,
                message: "Title, type, and URL are required",
                error: "MISSING_FIELDS",
            });
        }
        const result = (await database_1.database.query(`INSERT INTO admin_documents (title, type, url, status, uploaded_at, uploaded_by)
       VALUES (?, ?, ?, 'active', CURRENT_TIMESTAMP, ?)`, [title, type, url, req.user?.userId || null]));
        const newDocument = (await database_1.database.query("SELECT * FROM admin_documents WHERE id = ?", [result.insertId]));
        res.status(201).json({
            success: true,
            data: newDocument[0],
            message: "Document uploaded successfully",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to upload document",
            error: "DOCUMENT_UPLOAD_FAILED",
        });
    }
});
async function count(sql) {
    const rows = (await database_1.database
        .query(sql)
        .catch(() => [{ count: 0 }]));
    return Number(rows[0]?.count || 0);
}
router.post("/users/:id/validate", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            res.status(400).json({
                success: false,
                message: "Invalid user id",
                error: "INVALID_USER_ID",
            });
            return;
        }
        const result = await database_1.database.query("UPDATE users SET email_verified = TRUE, is_active = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
        if (!result?.affectedRows) {
            res.status(404).json({
                success: false,
                message: "User not found",
                error: "USER_NOT_FOUND",
            });
            return;
        }
        res.json({
            success: true,
            message: "User approved successfully",
            data: { id },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to approve user",
            errors: [],
        });
    }
});
exports.default = router;
