"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const auth_middleware_1 = require("../middleware/auth.middleware");
const database_1 = require("../utils/database");
function getIO() {
    try {
        return require("../server").io;
    }
    catch {
        return null;
    }
}
const workspace_store_1 = require("../data/workspace-store");
const roles_1 = require("../utils/roles");
const email_service_1 = __importDefault(require("../services/email.service"));
const router = (0, express_1.Router)();
const uploadRoot = path_1.default.join(process.cwd(), "uploads", "workspace");
const emailService = new email_service_1.default();
fs_1.default.mkdirSync(path_1.default.join(uploadRoot, "documents"), { recursive: true });
fs_1.default.mkdirSync(path_1.default.join(uploadRoot, "reports"), { recursive: true });
fs_1.default.mkdirSync(path_1.default.join(uploadRoot, "attestations"), { recursive: true });
fs_1.default.mkdirSync(path_1.default.join(uploadRoot, "work-documents"), { recursive: true });
const storage = multer_1.default.diskStorage({
    destination: (_req, file, cb) => {
        const destination = file.fieldname === "attestationFile"
            ? path_1.default.join(uploadRoot, "attestations")
            : file.fieldname === "workDocumentFile"
                ? path_1.default.join(uploadRoot, "work-documents")
                : file.fieldname === "reportFile"
                    ? path_1.default.join(uploadRoot, "reports")
                    : path_1.default.join(uploadRoot, "documents");
        cb(null, destination);
    },
    filename: (_req, file, cb) => {
        const safeBase = path_1.default
            .basename(file.originalname)
            .replace(/[^a-zA-Z0-9._-]/g, "_");
        cb(null, `${Date.now()}-${safeBase}`);
    },
});
const upload = (0, multer_1.default)({
    storage,
    limits: { fileSize: 25 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const lowerName = String(file.originalname || "").toLowerCase();
        const lowerType = String(file.mimetype || "").toLowerCase();
        const isPdf = lowerType === "application/pdf" ||
            (lowerType === "application/octet-stream" && lowerName.endsWith(".pdf")) ||
            lowerName.endsWith(".pdf");
        if (!isPdf) {
            cb(new Error("Only PDF files are allowed"));
            return;
        }
        cb(null, true);
    },
});
function getDisplayName(req) {
    const first = String(req.user?.firstName || "");
    const last = String(req.user?.lastName || "");
    const username = String(req.user?.username || req.user?.email || "Utilisateur");
    return `${first} ${last}`.trim() || username;
}
function studentChannel(studentId) {
    return `student-${studentId}`;
}
async function getPublicSiteContent() {
    const settingRows = (await database_1.database.query("SELECT setting_key as settingKey, setting_value as settingValue FROM admin_settings").catch(() => []));
    const settings = settingRows.reduce((acc, row) => {
        acc[row.settingKey] = row.settingValue;
        return acc;
    }, {});
    const [partners, faqs] = await Promise.all([
        database_1.database
            .query(`SELECT id, image_url as imageUrl, alt_text as altText, sort_order as sortOrder
         FROM site_partners
         ORDER BY sort_order ASC, id ASC`)
            .catch(() => []),
        database_1.database
            .query(`SELECT id, question_fr as questionFr, answer_fr as answerFr,
                question_en as questionEn, answer_en as answerEn,
                question_ar as questionAr, answer_ar as answerAr,
                sort_order as sortOrder
         FROM site_faq_entries
         WHERE is_active = TRUE
         ORDER BY sort_order ASC, id ASC`)
            .catch(() => []),
    ]);
    return {
        contactEmail: settings.contactEmail || "contact@mystagedz.dz",
        contactPhone: settings.contactPhone || "+213 21 00 00 00",
        contactAddress: settings.contactAddress || "Alger, Algeria",
        supportEmail: settings.supportEmail || "support@mystagedz.dz",
        partners,
        faqs,
    };
}
const studentGuard = [auth_middleware_1.authenticateToken, (0, auth_middleware_1.authorize)(["STUDENT"])];
const supervisorGuard = [
    auth_middleware_1.authenticateToken,
    (0, auth_middleware_1.authorize)(["ENCADREUR"]),
];
async function sendStudentEmail(studentId, subject, text, html) {
    const rows = (await database_1.database.query("SELECT email, first_name as firstName FROM users WHERE id = ?", [studentId]).catch(() => []));
    const student = rows[0];
    if (!student?.email) {
        return false;
    }
    return emailService.sendEmail({
        to: student.email,
        subject,
        text: `Bonjour ${student.firstName || ""},\n\n${text}`,
        html: html ||
            `<p>Bonjour ${student.firstName || ""},</p><p>${text.replace(/\n/g, "<br>")}</p>`,
    });
}
async function ensureAssignedStudent(supervisorId, studentId, res) {
    const assigned = await (0, workspace_store_1.isStudentAssignedToSupervisor)(supervisorId, studentId);
    if (!assigned) {
        res.status(403).json({
            success: false,
            message: "Access denied: student is not assigned to this encadreur",
            errors: [{ field: "studentId", message: "Unassigned student" }],
        });
        return false;
    }
    return true;
}
router.use((req, _res, next) => {
    if (req.path.startsWith("/public") ||
        req.path.startsWith("/student") ||
        req.path.startsWith("/supervisor") ||
        req.path.startsWith("/offers") ||
        req.path.startsWith("/notifications") ||
        req.path.startsWith("/roles") ||
        req.path.startsWith("/permissions")) {
        next();
        return;
    }
    next("router");
});
router.get("/public/site-content", async (_req, res) => {
    const content = await getPublicSiteContent();
    res.json({ success: true, data: content });
});
router.post("/public/contact", async (req, res) => {
    try {
        const name = String(req.body?.name || "").trim();
        const email = String(req.body?.email || "").trim();
        const subject = String(req.body?.subject || "").trim();
        const message = String(req.body?.message || "").trim();
        if (!name || !email || !message) {
            res.status(400).json({
                success: false,
                message: "Name, email, and message are required",
            });
            return;
        }
        await database_1.database.query(`INSERT INTO contact_messages (name, email, subject, message, status, created_at)
       VALUES (?, ?, ?, ?, 'new', CURRENT_TIMESTAMP)`, [name, email, subject, message]);
        await database_1.database
            .query(`INSERT INTO notifications (role, type, title, message, created_at)
         VALUES ('ADMIN_RH', 'contact_message', 'Nouveau message contact', ?, CURRENT_TIMESTAMP)`, [`${name} (${email}) a envoyÃ© un nouveau message contact.`])
            .catch(() => undefined);
        res.status(201).json({
            success: true,
            message: "Contact message sent successfully",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to send contact message",
        });
    }
});
router.post("/public/newsletter", async (req, res) => {
    try {
        const email = String(req.body?.email || "").trim();
        if (!email) {
            res.status(400).json({ success: false, message: "Email is required" });
            return;
        }
        await database_1.database.query(`INSERT INTO newsletter_subscribers (email, status, created_at, updated_at)
       VALUES (?, 'subscribed', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON DUPLICATE KEY UPDATE status = 'subscribed', updated_at = CURRENT_TIMESTAMP`, [email]);
        await database_1.database
            .query(`INSERT INTO notifications (role, type, title, message, created_at)
         VALUES ('ADMIN_RH', 'newsletter_signup', 'Nouvelle inscription newsletter', ?, CURRENT_TIMESTAMP)`, [email])
            .catch(() => undefined);
        res.status(201).json({
            success: true,
            message: "Newsletter subscription saved successfully",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to save newsletter subscription",
        });
    }
});
router.get("/offers", auth_middleware_1.authenticateToken, async (_req, res) => {
    const rows = (await database_1.database.query(`SELECT o.id, o.title, o.department, o.location, o.type, o.duration, o.applications, o.status, o.published,
            o.supervisor_id as supervisorId, u.first_name as supervisorFirstName, u.last_name as supervisorLastName
     FROM admin_offers o
     LEFT JOIN users u ON o.supervisor_id = u.id
     WHERE o.status = 'active'
     ORDER BY o.created_at DESC`));
    res.json({
        success: true,
        data: rows.map((row) => ({
            ...row,
            supervisorName: row.supervisorFirstName && row.supervisorLastName
                ? `${row.supervisorFirstName} ${row.supervisorLastName}`
                : "",
        })),
    });
});
router.get("/student/offers/applications", ...studentGuard, async (req, res) => {
    const rows = (await database_1.database.query(`SELECT a.id, a.offer_id as offerId, a.motivation, a.status, a.created_at as createdAt,
              o.title as offerTitle, o.department, o.location, o.type,
              u.first_name as supervisorFirstName, u.last_name as supervisorLastName
       FROM student_offer_applications a
       INNER JOIN admin_offers o ON a.offer_id = o.id
       LEFT JOIN users u ON a.assigned_supervisor_id = u.id
       WHERE a.student_id = ?
       ORDER BY a.created_at DESC`, [req.user.userId]));
    res.json({
        success: true,
        data: rows.map((row) => ({
            ...row,
            assignedSupervisorName: row.supervisorFirstName && row.supervisorLastName
                ? `${row.supervisorFirstName} ${row.supervisorLastName}`
                : "",
        })),
    });
});
router.post("/student/offers/:offerId/apply", ...studentGuard, async (req, res) => {
    try {
        const offerId = Number(req.params.offerId);
        if (!Number.isInteger(offerId) || offerId <= 0) {
            res.status(400).json({
                success: false,
                message: "Invalid offer id",
                error: "INVALID_OFFER_ID",
            });
            return;
        }
        const result = (await database_1.database.query(`INSERT INTO student_offer_applications
         (student_id, offer_id, motivation, status, created_at, updated_at)
         VALUES (?, ?, ?, 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE motivation = VALUES(motivation), status = 'pending', updated_at = CURRENT_TIMESTAMP`, [req.user.userId, offerId, String(req.body?.motivation || "")]));
        await database_1.database.query(`UPDATE admin_offers
         SET applications = (
           SELECT COUNT(*)
           FROM student_offer_applications
           WHERE offer_id = ?
         ),
         updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`, [offerId, offerId]);
        const request = await (0, workspace_store_1.getStudentRequest)(req.user.userId);
        if (request && request.status !== "approved") {
            await database_1.database.query("UPDATE student_requests SET status = 'submitted', updated_at = CURRENT_TIMESTAMP WHERE student_id = ?", [req.user.userId]);
        }
        await database_1.database.query(`INSERT INTO notifications (role, type, title, message, created_at)
         VALUES ('ADMIN_RH', 'offer_application', 'Nouvelle candidature offre', ?, CURRENT_TIMESTAMP)`, [`${getDisplayName(req)} a postulé à une offre de stage.`]);
        res.status(201).json({
            success: true,
            data: { id: result.insertId || 0, offerId, status: "pending" },
            message: "Offer application submitted",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to apply to offer",
        });
    }
});
router.get("/supervisor/offers/interests", ...supervisorGuard, async (req, res) => {
    const rows = (await database_1.database.query(`SELECT i.id, i.offer_id as offerId, i.message, i.status, i.created_at as createdAt,
              o.title as offerTitle, o.department, o.location, o.type
       FROM supervisor_offer_applications i
       INNER JOIN admin_offers o ON i.offer_id = o.id
       WHERE i.supervisor_id = ?
       ORDER BY i.created_at DESC`, [req.user.userId]));
    res.json({ success: true, data: rows });
});
router.post("/supervisor/offers/:offerId/apply", ...supervisorGuard, async (req, res) => {
    try {
        const offerId = Number(req.params.offerId);
        if (!Number.isInteger(offerId) || offerId <= 0) {
            res.status(400).json({ success: false, message: "Invalid offer id" });
            return;
        }
        await database_1.database.query(`INSERT INTO supervisor_offer_applications
         (supervisor_id, offer_id, message, status, created_at, updated_at)
         VALUES (?, ?, ?, 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE message = VALUES(message), status = 'pending', updated_at = CURRENT_TIMESTAMP`, [req.user.userId, offerId, String(req.body?.message || "")]);
        await database_1.database.query(`INSERT INTO notifications (role, type, title, message, created_at)
         VALUES ('ADMIN_RH', 'supervisor_offer_interest', 'Candidature encadreur', ?, CURRENT_TIMESTAMP)`, [`${getDisplayName(req)} souhaite encadrer une offre de stage.`]);
        res.status(201).json({
            success: true,
            message: "Supervisor offer interest saved",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to save supervisor interest",
        });
    }
});
router.get("/notifications", auth_middleware_1.authenticateToken, async (req, res) => {
    const rows = (await database_1.database.query(`SELECT id, type, title, message, is_read as isRead, created_at as createdAt
     FROM notifications
     WHERE user_id = ? OR role = ?
     ORDER BY created_at DESC
     LIMIT 50`, [req.user.userId, req.user.role]));
    res.json({ success: true, data: rows });
});
router.post("/notifications/read-all", auth_middleware_1.authenticateToken, async (req, res) => {
    await database_1.database.query("UPDATE notifications SET is_read = TRUE WHERE user_id = ? OR role = ?", [req.user.userId, req.user.role]);
    res.json({ success: true, message: "All notifications marked as read" });
});
const permissions = [
    ["view_students", "Consulter les étudiants", "students"],
    ["manage_students", "Gérer les étudiants", "students"],
    ["validate_students", "Valider les nouveaux comptes", "students"],
    ["view_encadreurs", "Consulter les encadreurs", "encadreurs"],
    ["manage_encadreurs", "Gérer les encadreurs", "encadreurs"],
    ["view_offers", "Consulter les offres", "offers"],
    ["manage_offers", "Créer, modifier et supprimer les offres", "offers"],
    ["assign_encadreur", "Affecter un encadreur", "assignments"],
    ["view_assignments", "Consulter les affectations", "assignments"],
    ["manage_assignments", "Gérer les affectations", "assignments"],
    ["view_progress", "Consulter la progression", "progress"],
    ["manage_documents", "Gérer les documents", "documents"],
    ["upload_documents", "Téléverser des documents", "documents"],
    ["download_documents", "Télécharger des documents", "documents"],
    ["send_notes", "Envoyer des notes", "supervision"],
    ["send_attestation", "Envoyer une attestation", "supervision"],
    ["chat_access", "Accéder au chat", "communication"],
    ["manage_roles", "Gérer les rôles", "security"],
    ["manage_permissions", "Gérer les permissions", "security"],
    ["manage_admins", "Gérer les administrateurs", "security"],
];
router.get("/permissions", auth_middleware_1.authenticateToken, async (_req, res) => {
    res.json({
        success: true,
        data: permissions.map(([key, description, group]) => ({
            key,
            description,
            group,
        })),
    });
});
router.get("/roles", auth_middleware_1.authenticateToken, async (_req, res) => {
    res.json({
        success: true,
        data: [
            {
                key: "STUDENT",
                description: "Espace étudiant",
                permissions: ["upload_documents", "download_documents", "chat_access"],
            },
            {
                key: "ENCADREUR",
                description: "Espace encadreur",
                permissions: [
                    "view_students",
                    "send_notes",
                    "send_attestation",
                    "chat_access",
                ],
            },
            {
                key: "ADMIN_RH",
                description: "Super Admin RH",
                permissions: permissions.map(([key]) => key),
            },
        ],
    });
});
router.get("/student/dashboard", ...studentGuard, async (req, res) => {
    const currentRequest = await (0, workspace_store_1.getStudentRequest)(req.user.userId);
    const documents = await (0, workspace_store_1.getStudentDocuments)(req.user.userId);
    const reports = await (0, workspace_store_1.getStudentReports)(req.user.userId);
    const assignment = await (0, workspace_store_1.getStudentAssignment)(req.user.userId);
    const feedback = assignment
        ? (await (0, workspace_store_1.getSupervisorEvaluations)(assignment.supervisorId)).find((item) => item.studentId === req.user.userId)
        : null;
    const messages = await (0, workspace_store_1.getChatMessages)(studentChannel(req.user.userId), req.user.userId, getDisplayName(req));
    res.json({
        success: true,
        data: {
            requestStatus: currentRequest?.status || "draft",
            documentsUploaded: documents.length,
            documentsRequired: currentRequest?.documentsRequired || 4,
            latestReportStatus: reports[0]?.status || "draft",
            unreadMessages: Math.max(messages.length - 1, 0),
            request: currentRequest,
            assignedSupervisor: assignment,
            latestFeedback: feedback,
            recentDocuments: documents.slice(0, 4),
            recentMessages: messages.slice(-5),
        },
    });
});
router.get("/student/requests", ...studentGuard, async (req, res) => {
    res.json({ success: true, data: await (0, workspace_store_1.getStudentRequest)(req.user.userId) });
});
router.post("/student/requests", ...studentGuard, async (req, res) => {
    const studentName = getDisplayName(req);
    const record = await (0, workspace_store_1.upsertStudentRequest)(req.user.userId, studentName, req.user.email, {
        phone: String(req.body?.phone || ""),
        university: String(req.body?.university || ""),
        specialty: String(req.body?.specialty || ""),
        academicYear: String(req.body?.academicYear || ""),
        internshipType: String(req.body?.internshipType || ""),
        startDate: String(req.body?.startDate || ""),
        endDate: String(req.body?.endDate || ""),
        documentsRequired: Number(req.body?.documentsRequired || 4),
    });
    await database_1.database.query(`INSERT INTO notifications (role, type, title, message, created_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [
        "ADMIN_RH",
        "student_request",
        "Nouvelle demande de stage",
        `${studentName} a soumis une demande de stage.`,
    ]);
    const io = getIO();
    if (io) {
        io.to("role-ADMIN_RH").emit("notification", {
            type: "student_request",
            title: "Nouvelle demande de stage",
            message: `${studentName} a soumis une demande de stage.`,
            timestamp: new Date().toISOString(),
        });
    }
    res.status(201).json({
        success: true,
        message: "Internship request saved",
        data: record,
    });
});
router.get("/student/tracking", ...studentGuard, async (req, res) => {
    const request = await (0, workspace_store_1.getStudentRequest)(req.user.userId);
    const documents = await (0, workspace_store_1.getStudentDocuments)(req.user.userId);
    const reports = await (0, workspace_store_1.getStudentReports)(req.user.userId);
    const timeline = [
        {
            step: "Compte cree",
            status: "done",
            date: new Date().toISOString().slice(0, 10),
        },
        {
            step: "Demande de stage",
            status: request ? request.status : "draft",
            date: request?.submittedAt || null,
        },
        {
            step: "Documents",
            status: `${documents.length} televerses`,
            date: documents[0]?.uploadedAt || null,
        },
        {
            step: "Rapport final",
            status: reports[0]?.status || "non soumis",
            date: reports[0]?.submittedAt || null,
        },
    ];
    res.json({ success: true, data: timeline });
});
router.get("/student/documents", ...studentGuard, async (req, res) => {
    res.json({
        success: true,
        data: await (0, workspace_store_1.getStudentDocuments)(req.user.userId),
    });
});
router.get("/student/documents/:id/download", ...studentGuard, async (req, res) => {
    const record = await (0, workspace_store_1.findStudentDocument)(req.user.userId, Number(req.params.id));
    if (!record) {
        res.status(404).json({
            success: false,
            message: "Document not found",
            error: "DOCUMENT_NOT_FOUND",
        });
        return;
    }
    res.download(path_1.default.join(process.cwd(), record.url.replace(/^\/uploads\//, "uploads/")), record.fileName);
});
router.delete("/student/documents/:id", ...studentGuard, async (req, res) => {
    const record = await (0, workspace_store_1.findStudentDocument)(req.user.userId, Number(req.params.id));
    if (!record) {
        res.status(404).json({
            success: false,
            message: "Document not found",
            error: "DOCUMENT_NOT_FOUND",
        });
        return;
    }
    const filePath = path_1.default.join(process.cwd(), record.url.replace(/^\/uploads\//, "uploads/"));
    try {
        if (fs_1.default.existsSync(filePath)) {
            fs_1.default.unlinkSync(filePath);
        }
    }
    catch (error) {
        console.error("Failed to delete file:", error);
    }
    await database_1.database.query("DELETE FROM student_documents WHERE id = ? AND student_id = ?", [record.id, req.user.userId]);
    res.json({
        success: true,
        message: "Document deleted successfully",
    });
});
router.post("/student/documents", ...studentGuard, upload.single("documentFile"), async (req, res) => {
    if (!req.file) {
        res.status(400).json({
            success: false,
            message: "Document file is required",
            error: "MISSING_DOCUMENT_FILE",
        });
        return;
    }
    const record = await (0, workspace_store_1.addStudentDocument)(req.user.userId, String(req.body?.category || "general"), String(req.body?.title || req.file.originalname), req.file);
    await database_1.database.query(`INSERT INTO notifications (role, type, title, message, created_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [
        "ADMIN_RH",
        "document_uploaded",
        "Document téléversé",
        `${getDisplayName(req)} a téléversé un document PDF.`,
    ]);
    res.status(201).json({
        success: true,
        message: "Document uploaded successfully",
        data: record,
    });
});
router.get("/student/reports", ...studentGuard, async (req, res) => {
    res.json({ success: true, data: await (0, workspace_store_1.getStudentReports)(req.user.userId) });
});
router.get("/student/reports/:id/download", ...studentGuard, async (req, res) => {
    const record = await (0, workspace_store_1.findStudentReport)(req.user.userId, Number(req.params.id));
    if (!record) {
        res.status(404).json({
            success: false,
            message: "Report not found",
            error: "REPORT_NOT_FOUND",
        });
        return;
    }
    res.download(path_1.default.join(process.cwd(), record.url.replace(/^\/uploads\//, "uploads/")), record.fileName);
});
router.post("/student/reports", ...studentGuard, upload.single("reportFile"), async (req, res) => {
    if (!req.file) {
        res.status(400).json({
            success: false,
            message: "Report file is required",
            error: "MISSING_REPORT_FILE",
        });
        return;
    }
    const record = await (0, workspace_store_1.addStudentReport)(req.user.userId, {
        title: String(req.body?.title || "Rapport final"),
        summary: String(req.body?.summary || ""),
        comments: String(req.body?.comments || ""),
    }, req.file);
    const assignment = await (0, workspace_store_1.getStudentAssignment)(req.user.userId);
    if (assignment?.supervisorId) {
        await database_1.database.query(`INSERT INTO notifications (user_id, type, title, message, created_at)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [
            assignment.supervisorId,
            "report_uploaded",
            "Nouveau rapport étudiant",
            `${getDisplayName(req)} a déposé un rapport final.`,
        ]);
    }
    res.status(201).json({
        success: true,
        message: "Report submitted successfully",
        data: record,
    });
});
router.get("/student/chat", ...studentGuard, async (req, res) => {
    res.json({
        success: true,
        data: await (0, workspace_store_1.getChatMessages)(studentChannel(req.user.userId), req.user.userId, getDisplayName(req)),
    });
});
router.post("/student/chat", ...studentGuard, async (req, res) => {
    const text = String(req.body?.message || "").trim();
    if (!text) {
        res.status(400).json({
            success: false,
            message: "Message is required",
            error: "MISSING_MESSAGE",
        });
        return;
    }
    const message = await (0, workspace_store_1.addChatMessage)(studentChannel(req.user.userId), req.user.userId, "student", "supervisor", getDisplayName(req), text);
    const assignment = await (0, workspace_store_1.getStudentAssignment)(req.user.userId);
    if (assignment?.supervisorId) {
        await database_1.database.query(`INSERT INTO notifications (user_id, type, title, message, created_at)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [assignment.supervisorId, "message", "Nouveau message étudiant", text]);
        const io = getIO();
        if (io) {
            io.to(studentChannel(req.user.userId)).emit("chat:message", message);
            io.to(`user-${assignment.supervisorId}`).emit("notification", {
                type: "message",
                title: "Nouveau message étudiant",
                message: text,
                from: getDisplayName(req),
                timestamp: new Date().toISOString(),
            });
        }
    }
    res.status(201).json({ success: true, data: message });
});
router.get("/supervisor/dashboard", ...supervisorGuard, async (req, res) => {
    const interns = await (0, workspace_store_1.getSupervisorInterns)(req.user.userId);
    const evaluations = await (0, workspace_store_1.getSupervisorEvaluations)(req.user.userId);
    const attendance = await (0, workspace_store_1.getSupervisorAttendance)(req.user.userId);
    const subjects = await (0, workspace_store_1.getSupervisorSubjects)(req.user.userId);
    const messages = [];
    for (const intern of interns) {
        const msgs = await (0, workspace_store_1.getChatMessages)(studentChannel(intern.studentId), intern.studentId, intern.studentName);
        messages.push(...msgs.slice(-1));
    }
    res.json({
        success: true,
        data: {
            internsCount: interns.length,
            pendingEvaluations: evaluations.filter((evaluation) => evaluation.status === "pending").length,
            attendanceRate: attendance.length
                ? Math.round((attendance.filter((row) => row.status !== "absent").length /
                    attendance.length) *
                    100)
                : 100,
            activeSubjects: subjects.filter((subject) => subject.status === "open")
                .length,
            recentMessages: messages.slice(-5),
        },
    });
});
router.get("/supervisor/interns", ...supervisorGuard, async (req, res) => {
    res.json({
        success: true,
        data: await (0, workspace_store_1.getSupervisorInterns)(req.user.userId),
    });
});
router.get("/supervisor/requests", ...supervisorGuard, async (req, res) => {
    const rows = (await database_1.database.query(`SELECT a.id, a.student_id as studentId, a.offer_id as offerId, a.motivation, a.status,
              a.created_at as createdAt, o.title as offerTitle, o.department, o.location, o.type,
              s.first_name as studentFirstName, s.last_name as studentLastName, s.email, s.phone,
              r.university, r.specialty, r.status as requestStatus
       FROM student_offer_applications a
       INNER JOIN admin_offers o ON a.offer_id = o.id
       INNER JOIN users s ON a.student_id = s.id
       LEFT JOIN student_requests r ON r.student_id = s.id
       LEFT JOIN assignments ass ON ass.student_id = s.id AND ass.status = 'active'
       WHERE ass.id IS NULL OR ass.supervisor_id = ?
       ORDER BY a.created_at DESC`, [req.user.userId]));
    res.json({
        success: true,
        data: rows.map((row) => ({
            ...row,
            studentName: `${row.studentFirstName} ${row.studentLastName}`.trim(),
        })),
    });
});
router.post("/supervisor/requests/:applicationId/accept", ...supervisorGuard, async (req, res) => {
    try {
        const applicationId = Number(req.params.applicationId);
        if (!Number.isInteger(applicationId) || applicationId <= 0) {
            res.status(400).json({ success: false, message: "Invalid application id" });
            return;
        }
        const rows = (await database_1.database.query("SELECT * FROM student_offer_applications WHERE id = ?", [applicationId]));
        const application = rows[0];
        if (!application) {
            res.status(404).json({ success: false, message: "Application not found" });
            return;
        }
        const existingAssignment = (await database_1.database.query("SELECT id FROM assignments WHERE student_id = ? AND status = 'active'", [application.student_id]));
        if (existingAssignment[0]) {
            res.status(400).json({
                success: false,
                message: "Student is already assigned to an encadreur",
            });
            return;
        }
        await database_1.database.query(`INSERT INTO assignments (student_id, supervisor_id, offer_id, status, created_at, updated_at)
         VALUES (?, ?, ?, 'active', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`, [application.student_id, req.user.userId, application.offer_id]);
        await database_1.database.query(`UPDATE student_offer_applications
         SET status = 'accepted', assigned_supervisor_id = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`, [req.user.userId, applicationId]);
        await database_1.database.query(`UPDATE student_requests
         SET status = 'approved', updated_at = CURRENT_TIMESTAMP
         WHERE student_id = ?`, [application.student_id]);
        await database_1.database.query(`INSERT INTO notifications (user_id, type, title, message, created_at)
         VALUES (?, 'supervisor_assigned', 'Encadreur affecté', ?, CURRENT_TIMESTAMP)`, [
            application.student_id,
            "Votre demande d'encadrement a été acceptée par un encadreur.",
        ]);
        await sendStudentEmail(application.student_id, "Encadreur affecté", "Votre demande d'encadrement a été acceptée. Connectez-vous à votre espace pour voir votre encadreur assigné.");
        res.json({
            success: true,
            message: "Student supervision accepted successfully",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to accept supervision request",
        });
    }
});
router.get("/supervisor/interns/:studentId/documents", ...supervisorGuard, async (req, res) => {
    const studentId = Number(req.params.studentId);
    if (!(await ensureAssignedStudent(req.user.userId, studentId, res)))
        return;
    const [documents, reports] = await Promise.all([
        (0, workspace_store_1.getStudentDocuments)(studentId),
        (0, workspace_store_1.getStudentReports)(studentId),
    ]);
    res.json({ success: true, data: { documents, reports } });
});
router.get("/supervisor/evaluations", ...supervisorGuard, async (req, res) => {
    res.json({
        success: true,
        data: await (0, workspace_store_1.getSupervisorEvaluations)(req.user.userId),
    });
});
router.post("/supervisor/evaluations", ...supervisorGuard, async (req, res) => {
    const studentId = Number(req.body?.studentId || 0);
    const studentName = String(req.body?.studentName || `Student ${studentId}`);
    const score = Number(req.body?.score || 0);
    const notes = String(req.body?.notes || "");
    if (!studentId) {
        res.status(400).json({
            success: false,
            message: "studentId is required",
            error: "MISSING_STUDENT_ID",
        });
        return;
    }
    if (!(await ensureAssignedStudent(req.user.userId, studentId, res))) {
        return;
    }
    const record = await (0, workspace_store_1.saveSupervisorEvaluation)(req.user.userId, {
        studentId,
        studentName,
        score,
        notes,
    });
    await database_1.database.query(`INSERT INTO notifications (user_id, type, title, message, created_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [
        studentId,
        "note_sent",
        "Note envoyée",
        notes || "Votre encadreur a ajouté une évaluation.",
    ]);
    await database_1.database.query(`INSERT INTO notifications (role, type, title, message, created_at)
       VALUES ('ADMIN_RH', 'feedback_sent', 'Feedback encadreur envoyé', ?, CURRENT_TIMESTAMP)`, [`${studentName} a reçu une note de stage.`]);
    await sendStudentEmail(studentId, "Nouvelle note de stage", `Votre encadreur a envoyé une note/feedback.\n\nScore: ${score}/20\nCommentaire: ${notes || "Aucun commentaire."}`);
    res.status(201).json({ success: true, data: record });
});
router.get("/supervisor/attendance", ...supervisorGuard, async (req, res) => {
    res.json({
        success: true,
        data: await (0, workspace_store_1.getSupervisorAttendance)(req.user.userId),
    });
});
router.post("/supervisor/attendance", ...supervisorGuard, async (req, res) => {
    const studentId = Number(req.body?.studentId || 0);
    const studentName = String(req.body?.studentName || `Student ${studentId}`);
    const date = String(req.body?.date || new Date().toISOString().slice(0, 10));
    const status = String(req.body?.status || "present");
    if (!studentId) {
        res.status(400).json({
            success: false,
            message: "studentId is required",
            error: "MISSING_STUDENT_ID",
        });
        return;
    }
    if (!(await ensureAssignedStudent(req.user.userId, studentId, res))) {
        return;
    }
    const record = await (0, workspace_store_1.saveSupervisorAttendance)(req.user.userId, {
        studentId,
        studentName,
        date,
        status,
    });
    res.status(201).json({ success: true, data: record });
});
router.get("/supervisor/subjects", ...supervisorGuard, async (req, res) => {
    res.json({
        success: true,
        data: await (0, workspace_store_1.getSupervisorSubjects)(req.user.userId),
    });
});
router.post("/supervisor/subjects", ...supervisorGuard, async (req, res) => {
    const title = String(req.body?.title || "").trim();
    const department = String(req.body?.department || "").trim();
    const seats = Number(req.body?.seats || 1);
    if (!title || !department) {
        res.status(400).json({
            success: false,
            message: "title and department are required",
            error: "INVALID_SUBJECT_PAYLOAD",
        });
        return;
    }
    const record = await (0, workspace_store_1.addSupervisorSubject)(req.user.userId, {
        title,
        department,
        seats,
    });
    res.status(201).json({ success: true, data: record });
});
router.get("/supervisor/work-documents", ...supervisorGuard, async (req, res) => {
    const rows = (await database_1.database.query(`SELECT id, title, description, file_name as fileName, mime_type as mimeType, size,
              status, uploaded_at as uploadedAt, url
       FROM supervisor_work_documents
       WHERE supervisor_id = ?
       ORDER BY uploaded_at DESC`, [req.user.userId]));
    res.json({ success: true, data: rows });
});
router.post("/supervisor/work-documents", ...supervisorGuard, upload.single("workDocumentFile"), async (req, res) => {
    if (!req.file) {
        res.status(400).json({
            success: false,
            message: "Work document PDF is required",
        });
        return;
    }
    const url = `/uploads/workspace/work-documents/${req.file.filename}`;
    const result = (await database_1.database.query(`INSERT INTO supervisor_work_documents
       (supervisor_id, title, description, file_name, mime_type, size, status, uploaded_at, url)
       VALUES (?, ?, ?, ?, ?, ?, 'uploaded', CURRENT_TIMESTAMP, ?)`, [
        req.user.userId,
        String(req.body?.title || req.file.originalname),
        String(req.body?.description || ""),
        req.file.originalname,
        req.file.mimetype,
        req.file.size,
        url,
    ]));
    await database_1.database.query(`INSERT INTO notifications (role, type, title, message, created_at)
       VALUES ('ADMIN_RH', 'work_document_uploaded', 'Document de travail téléversé', ?, CURRENT_TIMESTAMP)`, [`${getDisplayName(req)} a téléversé un document de travail.`]);
    res.status(201).json({
        success: true,
        data: {
            id: result.insertId,
            title: String(req.body?.title || req.file.originalname),
            url,
            status: "uploaded",
        },
    });
});
router.get("/supervisor/chat", ...supervisorGuard, async (req, res) => {
    const interns = await (0, workspace_store_1.getSupervisorInterns)(req.user.userId);
    const threads = [];
    for (const intern of interns) {
        threads.push({
            studentId: intern.studentId,
            studentName: intern.studentName,
            messages: await (0, workspace_store_1.getChatMessages)(studentChannel(intern.studentId), intern.studentId, intern.studentName),
        });
    }
    res.json({ success: true, data: threads });
});
router.post("/supervisor/chat", ...supervisorGuard, async (req, res) => {
    const studentId = Number(req.body?.studentId || 0);
    const text = String(req.body?.message || "").trim();
    if (!studentId || !text) {
        res.status(400).json({
            success: false,
            message: "studentId and message are required",
            error: "INVALID_CHAT_PAYLOAD",
        });
        return;
    }
    if (!(await ensureAssignedStudent(req.user.userId, studentId, res))) {
        return;
    }
    const message = await (0, workspace_store_1.addChatMessage)(studentChannel(studentId), req.user.userId, "supervisor", "student", getDisplayName(req) || "Encadreur", text);
    await database_1.database.query(`INSERT INTO notifications (user_id, type, title, message, created_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [studentId, "message", "Nouveau message encadreur", text]);
    const io = getIO();
    if (io) {
        io.to(studentChannel(studentId)).emit("chat:message", message);
        io.to(`user-${studentId}`).emit("notification", {
            type: "message",
            title: "Nouveau message encadreur",
            message: text,
            from: getDisplayName(req) || "Encadreur",
            timestamp: new Date().toISOString(),
        });
    }
    res.status(201).json({ success: true, data: message });
});
router.post("/supervisor/attestations", ...supervisorGuard, upload.single("attestationFile"), async (req, res) => {
    const studentId = Number(req.body?.studentId || 0);
    if (!studentId || !req.file) {
        res.status(400).json({
            success: false,
            message: "studentId and attestation PDF are required",
            error: "INVALID_ATTESTATION_PAYLOAD",
        });
        return;
    }
    if (!(await ensureAssignedStudent(req.user.userId, studentId, res)))
        return;
    const url = `/uploads/workspace/attestations/${req.file.filename}`;
    const result = (await database_1.database.query(`INSERT INTO attestations (student_id, supervisor_id, title, file_name, mime_type, size, status, uploaded_at, url)
       VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`, [
        studentId,
        req.user.userId,
        "Attestation de stage",
        req.file.originalname,
        req.file.mimetype,
        req.file.size,
        "available",
        url,
    ]));
    await database_1.database.query(`INSERT INTO notifications (user_id, type, title, message, created_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [
        studentId,
        "attestation_uploaded",
        "Attestation disponible",
        "Votre attestation de stage est disponible en téléchargement.",
    ]);
    await sendStudentEmail(studentId, "Votre attestation de stage est disponible", "Votre encadreur a envoyé votre attestation de stage. Connectez-vous à votre espace pour la télécharger.");
    res.status(201).json({
        success: true,
        message: "Attestation uploaded",
        data: { id: result.insertId, studentId, url, status: "available" },
    });
});
router.get("/student/feedback", ...studentGuard, async (req, res) => {
    const assignment = await (0, workspace_store_1.getStudentAssignment)(req.user.userId);
    if (!assignment) {
        res.json({ success: true, data: [] });
        return;
    }
    const feedback = (await (0, workspace_store_1.getSupervisorEvaluations)(assignment.supervisorId)).filter((item) => item.studentId === req.user.userId);
    res.json({ success: true, data: feedback });
});
router.get("/student/assigned-supervisor", ...studentGuard, async (req, res) => {
    res.json({
        success: true,
        data: await (0, workspace_store_1.getStudentAssignment)(req.user.userId),
    });
});
router.get("/student/attestation", ...studentGuard, async (req, res) => {
    const rows = (await database_1.database.query(`SELECT id, title, file_name as fileName, mime_type as mimeType, size, status, uploaded_at as uploadedAt, url
       FROM attestations
       WHERE student_id = ?
       ORDER BY uploaded_at DESC
       LIMIT 1`, [req.user.userId]));
    res.json({ success: true, data: rows[0] || null });
});
router.get("/student/attestation/:id/download", ...studentGuard, async (req, res) => {
    const rows = (await database_1.database.query("SELECT * FROM attestations WHERE id = ? AND student_id = ?", [Number(req.params.id), req.user.userId]));
    if (!rows[0]) {
        res
            .status(404)
            .json({ success: false, message: "Attestation not found" });
        return;
    }
    res.download(path_1.default.join(process.cwd(), rows[0].url.replace(/^\/uploads\//, "uploads/")), rows[0].file_name);
});
router.get("/student/notifications", ...studentGuard, async (req, res) => {
    const request = await (0, workspace_store_1.getStudentRequest)(req.user.userId);
    const notifications = [];
    if (request && request.status === "approved") {
        notifications.push({
            type: "request_accepted",
            message: "Votre demande de stage a été acceptée",
            timestamp: request.submittedAt || new Date().toISOString(),
        });
    }
    const documents = await (0, workspace_store_1.getStudentDocuments)(req.user.userId);
    if (documents.length >= (request?.documentsRequired || 4)) {
        notifications.push({
            type: "documents_complete",
            message: "Tous les documents requis ont été téléversés",
            timestamp: documents[documents.length - 1]?.uploadedAt ||
                new Date().toISOString(),
        });
    }
    res.json({ success: true, data: notifications });
});
router.get("/student/profile/:id", ...studentGuard, async (req, res) => {
    const profileId = Number(req.params.id);
    const request = await (0, workspace_store_1.getStudentRequest)(req.user.userId);
    const documents = await (0, workspace_store_1.getStudentDocuments)(req.user.userId);
    const reports = await (0, workspace_store_1.getStudentReports)(req.user.userId);
    res.json({
        success: true,
        data: {
            firstName: req.user?.firstName || "",
            lastName: req.user?.lastName || "",
            email: req.user.email,
            username: req.user.username,
            isActive: true,
            university: request?.university || "",
            specialty: request?.specialty || "",
            academicYear: request?.academicYear || "",
            internshipType: request?.internshipType || "",
            requestStatus: request?.status || "pending",
            documentsUploaded: documents.length,
            documentsRequired: request?.documentsRequired || 4,
            reportStatus: reports[0]?.status || "not_submitted",
        },
    });
});
router.get("/student/search-encadreur", ...studentGuard, async (req, res) => {
    const search = String(req.query.search || "").toLowerCase();
    const department = String(req.query.department || "").toLowerCase();
    const encadreurRoles = (0, roles_1.getStoredRolesForPublicRole)("ENCADREUR");
    const placeholders = encadreurRoles.map(() => "?").join(", ");
    const supervisors = (await database_1.database.query(`SELECT id, first_name as firstName, last_name as lastName, email, role
       FROM users
       WHERE role IN (${placeholders}) AND is_active = TRUE AND email_verified = TRUE
       ORDER BY first_name ASC, last_name ASC`, encadreurRoles));
    let filtered = supervisors.map((sup) => ({
        id: sup.id,
        name: `${sup.firstName || ""} ${sup.lastName || ""}`.trim(),
        email: sup.email,
        department: "Encadrement",
        status: "active",
    }));
    if (search) {
        filtered = filtered.filter((sup) => sup.name.toLowerCase().includes(search) ||
            sup.email.toLowerCase().includes(search));
    }
    if (department) {
        filtered = filtered.filter((sup) => sup.department.toLowerCase().includes(department));
    }
    res.json({ success: true, data: filtered });
});
exports.default = router;
