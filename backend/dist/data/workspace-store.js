"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getStudentRequest = getStudentRequest;
exports.upsertStudentRequest = upsertStudentRequest;
exports.getStudentDocuments = getStudentDocuments;
exports.findStudentDocument = findStudentDocument;
exports.addStudentDocument = addStudentDocument;
exports.getStudentReports = getStudentReports;
exports.findStudentReport = findStudentReport;
exports.addStudentReport = addStudentReport;
exports.getChatMessages = getChatMessages;
exports.addChatMessage = addChatMessage;
exports.listSubmittedStudentRequests = listSubmittedStudentRequests;
exports.getStudentAssignment = getStudentAssignment;
exports.getAssignedStudentIds = getAssignedStudentIds;
exports.isStudentAssignedToSupervisor = isStudentAssignedToSupervisor;
exports.getSupervisorSubjects = getSupervisorSubjects;
exports.addSupervisorSubject = addSupervisorSubject;
exports.getSupervisorInterns = getSupervisorInterns;
exports.getSupervisorEvaluations = getSupervisorEvaluations;
exports.saveSupervisorEvaluation = saveSupervisorEvaluation;
exports.getSupervisorAttendance = getSupervisorAttendance;
exports.saveSupervisorAttendance = saveSupervisorAttendance;
exports.seedStudentWorkspace = seedStudentWorkspace;
const database_1 = require("../utils/database");
function createUrl(relativePath) {
    const normalizedPath = relativePath.replace(/\\/g, "/");
    const uploadsMarker = "/uploads/";
    const uploadsIndex = normalizedPath.toLowerCase().lastIndexOf(uploadsMarker);
    const publicPath = (uploadsIndex >= 0
        ? normalizedPath.slice(uploadsIndex + uploadsMarker.length)
        : normalizedPath)
        .replace(/^uploads\//i, "")
        .replace(/^\/+/, "");
    return `/uploads/${publicPath}`;
}
function fullName(firstName, lastName) {
    return `${firstName} ${lastName}`.trim();
}
function fallbackStudentName(studentId) {
    return `Student ${studentId}`;
}
async function getStudentRequest(studentId) {
    const rows = (await database_1.database.query("SELECT * FROM student_requests WHERE student_id = ?", [studentId]));
    if (rows.length === 0)
        return null;
    const row = rows[0];
    return {
        id: row.id,
        studentId: row.student_id,
        studentName: row.student_name,
        email: row.email,
        phone: row.phone,
        university: row.university,
        specialty: row.specialty,
        academicYear: row.academic_year,
        internshipType: row.internship_type,
        startDate: row.start_date,
        endDate: row.end_date,
        status: row.status,
        submittedAt: row.submitted_at,
        documentsRequired: row.documents_required,
        documentsUploaded: row.documents_uploaded,
    };
}
async function upsertStudentRequest(studentId, studentName, email, payload) {
    const existing = await getStudentRequest(studentId);
    const submittedAt = new Date().toISOString();
    const uploadedCount = (await getStudentDocuments(studentId)).length;
    const status = payload.documentsRequired > uploadedCount ? "under_review" : "submitted";
    if (existing) {
        await database_1.database.query(`UPDATE student_requests 
       SET student_name = ?, email = ?, phone = ?, university = ?, specialty = ?, 
           academic_year = ?, internship_type = ?, start_date = ?, end_date = ?, 
           status = ?, documents_required = ?, documents_uploaded = ?, updated_at = CURRENT_TIMESTAMP
       WHERE student_id = ?`, [
            studentName,
            email,
            payload.phone,
            payload.university,
            payload.specialty,
            payload.academicYear,
            payload.internshipType,
            payload.startDate,
            payload.endDate,
            status,
            payload.documentsRequired,
            uploadedCount,
            studentId,
        ]);
        return await getStudentRequest(studentId);
    }
    const result = (await database_1.database.query(`INSERT INTO student_requests 
     (student_id, student_name, email, phone, university, specialty, academic_year, 
      internship_type, start_date, end_date, status, documents_required, documents_uploaded, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        studentId,
        studentName,
        email,
        payload.phone,
        payload.university,
        payload.specialty,
        payload.academicYear,
        payload.internshipType,
        payload.startDate,
        payload.endDate,
        status,
        payload.documentsRequired,
        uploadedCount,
        submittedAt,
    ]));
    return await getStudentRequest(studentId);
}
async function getStudentDocuments(studentId) {
    const rows = (await database_1.database.query("SELECT * FROM student_documents WHERE student_id = ? ORDER BY uploaded_at DESC", [studentId]));
    return rows.map((row) => ({
        id: row.id,
        studentId: row.student_id,
        category: row.category,
        title: row.title,
        fileName: row.file_name,
        mimeType: row.mime_type,
        size: row.size,
        status: row.status,
        uploadedAt: row.uploaded_at,
        url: row.url,
    }));
}
async function findStudentDocument(studentId, documentId) {
    const rows = (await database_1.database.query("SELECT * FROM student_documents WHERE student_id = ? AND id = ?", [studentId, documentId]));
    if (rows.length === 0)
        return null;
    const row = rows[0];
    return {
        id: row.id,
        studentId: row.student_id,
        category: row.category,
        title: row.title,
        fileName: row.file_name,
        mimeType: row.mime_type,
        size: row.size,
        status: row.status,
        uploadedAt: row.uploaded_at,
        url: row.url,
    };
}
async function addStudentDocument(studentId, category, title, file) {
    const url = createUrl(file.path);
    const result = (await database_1.database.query(`INSERT INTO student_documents 
     (student_id, category, title, file_name, mime_type, size, status, uploaded_at, url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        studentId,
        category,
        title,
        file.originalname,
        file.mimetype,
        file.size,
        "uploaded",
        new Date().toISOString(),
        url,
    ]));
    const request = await getStudentRequest(studentId);
    if (request) {
        const uploadedCount = (await getStudentDocuments(studentId)).length;
        const status = uploadedCount >= request.documentsRequired ? "submitted" : "under_review";
        await database_1.database.query("UPDATE student_requests SET documents_uploaded = ?, status = ? WHERE student_id = ?", [uploadedCount, status, studentId]);
    }
    return await findStudentDocument(studentId, result.insertId);
}
async function getStudentReports(studentId) {
    const rows = (await database_1.database.query("SELECT * FROM student_reports WHERE student_id = ? ORDER BY submitted_at DESC", [studentId]));
    return rows.map((row) => ({
        id: row.id,
        studentId: row.student_id,
        title: row.title,
        summary: row.summary,
        comments: row.comments,
        fileName: row.file_name,
        mimeType: row.mime_type,
        size: row.size,
        status: row.status,
        submittedAt: row.submitted_at,
        url: row.url,
    }));
}
async function findStudentReport(studentId, reportId) {
    const rows = (await database_1.database.query("SELECT * FROM student_reports WHERE student_id = ? AND id = ?", [studentId, reportId]));
    if (rows.length === 0)
        return null;
    const row = rows[0];
    return {
        id: row.id,
        studentId: row.student_id,
        title: row.title,
        summary: row.summary,
        comments: row.comments,
        fileName: row.file_name,
        mimeType: row.mime_type,
        size: row.size,
        status: row.status,
        submittedAt: row.submitted_at,
        url: row.url,
    };
}
async function addStudentReport(studentId, payload, file) {
    const url = createUrl(file.path);
    const result = (await database_1.database.query(`INSERT INTO student_reports 
     (student_id, title, summary, comments, file_name, mime_type, size, status, submitted_at, url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        studentId,
        payload.title,
        payload.summary,
        payload.comments,
        file.originalname,
        file.mimetype,
        file.size,
        "submitted",
        new Date().toISOString(),
        url,
    ]));
    return await findStudentReport(studentId, result.insertId);
}
async function ensureDefaultConversation(channel, studentId, studentName) {
    const rows = (await database_1.database.query("SELECT * FROM chat_messages WHERE channel = ?", [channel]));
    if (rows.length > 0)
        return;
    await database_1.database.query(`INSERT INTO chat_messages (channel, from_user_id, from_role, to_role, author, message, sent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`, [
        channel,
        0,
        "supervisor",
        "student",
        "Encadreur",
        `Bonjour ${studentName}, n'oubliez pas de televerser vos documents et de partager votre progression.`,
        new Date().toISOString(),
    ]);
}
async function getChatMessages(channel, studentId, studentName) {
    await ensureDefaultConversation(channel, studentId, studentName);
    const rows = (await database_1.database.query("SELECT * FROM chat_messages WHERE channel = ? ORDER BY sent_at ASC", [channel]));
    return rows.map((row) => ({
        id: row.id,
        channel: row.channel,
        fromUserId: row.from_user_id,
        fromRole: row.from_role,
        toRole: row.to_role,
        author: row.author,
        message: row.message,
        sentAt: row.sent_at,
    }));
}
async function addChatMessage(channel, fromUserId, fromRole, toRole, author, message) {
    const result = (await database_1.database.query(`INSERT INTO chat_messages (channel, from_user_id, from_role, to_role, author, message, sent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`, [
        channel,
        fromUserId,
        fromRole,
        toRole,
        author,
        message,
        new Date().toISOString(),
    ]));
    const rows = (await database_1.database.query("SELECT * FROM chat_messages WHERE id = ?", [result.insertId]));
    const row = rows[0];
    return {
        id: row.id,
        channel: row.channel,
        fromUserId: row.from_user_id,
        fromRole: row.from_role,
        toRole: row.to_role,
        author: row.author,
        message: row.message,
        sentAt: row.sent_at,
    };
}
async function listSubmittedStudentRequests() {
    const rows = (await database_1.database.query("SELECT * FROM student_requests ORDER BY submitted_at DESC"));
    return rows.map((row) => ({
        id: row.id,
        studentId: row.student_id,
        studentName: row.student_name,
        email: row.email,
        phone: row.phone,
        university: row.university,
        specialty: row.specialty,
        academicYear: row.academic_year,
        internshipType: row.internship_type,
        startDate: row.start_date,
        endDate: row.end_date,
        status: row.status,
        submittedAt: row.submitted_at,
        documentsRequired: row.documents_required,
        documentsUploaded: row.documents_uploaded,
    }));
}
async function getStudentAssignment(studentId) {
    const rows = (await database_1.database.query(`SELECT a.id, a.student_id as studentId, a.supervisor_id as supervisorId, a.status,
            u.first_name as firstName, u.last_name as lastName, u.email
     FROM assignments a
     LEFT JOIN users u ON a.supervisor_id = u.id
     WHERE a.student_id = ? AND a.status = 'active'
     ORDER BY a.created_at DESC
     LIMIT 1`, [studentId]));
    if (rows.length === 0) {
        return null;
    }
    const row = rows[0];
    return {
        id: row.id,
        studentId: row.studentId,
        supervisorId: row.supervisorId,
        status: row.status,
        fullName: `${row.firstName || ""} ${row.lastName || ""}`.trim(),
        email: row.email || "",
    };
}
async function getAssignedStudentIds(supervisorId) {
    const rows = (await database_1.database.query("SELECT student_id as studentId FROM assignments WHERE supervisor_id = ? AND status = 'active'", [supervisorId]));
    return rows.map((row) => Number(row.studentId));
}
async function isStudentAssignedToSupervisor(supervisorId, studentId) {
    const rows = (await database_1.database.query("SELECT id FROM assignments WHERE supervisor_id = ? AND student_id = ? AND status = 'active' LIMIT 1", [supervisorId, studentId]));
    return rows.length > 0;
}
async function getSupervisorSubjects(supervisorId) {
    let rows = (await database_1.database.query("SELECT * FROM supervisor_subjects WHERE supervisor_id = ? ORDER BY created_at DESC", [supervisorId]));
    if (rows.length === 0) {
        await database_1.database.query(`INSERT INTO supervisor_subjects (supervisor_id, title, department, seats, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`, [
            supervisorId,
            "Optimisation reseau fibre",
            "Direction Technique",
            2,
            "open",
            new Date().toISOString(),
        ]);
        rows = (await database_1.database.query("SELECT * FROM supervisor_subjects WHERE supervisor_id = ? ORDER BY created_at DESC", [supervisorId]));
    }
    return rows.map((row) => ({
        id: row.id,
        supervisorId: row.supervisor_id,
        title: row.title,
        department: row.department,
        seats: row.seats,
        status: row.status,
        createdAt: row.created_at,
    }));
}
async function addSupervisorSubject(supervisorId, payload) {
    const result = (await database_1.database.query(`INSERT INTO supervisor_subjects (supervisor_id, title, department, seats, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`, [
        supervisorId,
        payload.title,
        payload.department,
        payload.seats,
        "open",
        new Date().toISOString(),
    ]));
    const rows = (await database_1.database.query("SELECT * FROM supervisor_subjects WHERE id = ?", [result.insertId]));
    const row = rows[0];
    return {
        id: row.id,
        supervisorId: row.supervisor_id,
        title: row.title,
        department: row.department,
        seats: row.seats,
        status: row.status,
        createdAt: row.created_at,
    };
}
async function getSupervisorInterns(supervisorId) {
    const assignedStudentIds = await getAssignedStudentIds(supervisorId);
    if (assignedStudentIds.length === 0) {
        return [];
    }
    const requests = await listSubmittedStudentRequests();
    const interns = [];
    for (const request of requests) {
        if (!assignedStudentIds.includes(request.studentId)) {
            continue;
        }
        const reports = await getStudentReports(request.studentId);
        const documents = await getStudentDocuments(request.studentId);
        interns.push({
            studentId: request.studentId,
            studentName: request.studentName || fallbackStudentName(request.studentId),
            email: request.email,
            university: request.university,
            specialty: request.specialty,
            internshipType: request.internshipType,
            requestStatus: request.status,
            documentsCount: documents.length,
            reportStatus: reports[0]?.status || "draft",
            supervisorId,
        });
    }
    return interns;
}
async function getSupervisorEvaluations(supervisorId) {
    const interns = await getSupervisorInterns(supervisorId);
    if (interns.length === 0)
        return [];
    for (const intern of interns) {
        const rows = (await database_1.database.query("SELECT * FROM supervisor_evaluations WHERE supervisor_id = ? AND student_id = ?", [supervisorId, intern.studentId]));
        if (rows.length === 0) {
            await database_1.database.query(`INSERT INTO supervisor_evaluations (supervisor_id, student_id, student_name, score, status, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`, [
                supervisorId,
                intern.studentId,
                intern.studentName,
                0,
                "pending",
                "Evaluation a completer",
                new Date().toISOString(),
            ]);
        }
    }
    const rows = (await database_1.database.query("SELECT * FROM supervisor_evaluations WHERE supervisor_id = ? ORDER BY updated_at DESC", [supervisorId]));
    return rows.map((row) => ({
        id: row.id,
        supervisorId: row.supervisor_id,
        studentId: row.student_id,
        studentName: row.student_name,
        score: row.score,
        status: row.status,
        notes: row.notes,
        updatedAt: row.updated_at,
    }));
}
async function saveSupervisorEvaluation(supervisorId, payload) {
    const rows = (await database_1.database.query("SELECT * FROM supervisor_evaluations WHERE supervisor_id = ? AND student_id = ?", [supervisorId, payload.studentId]));
    if (rows.length > 0) {
        await database_1.database.query(`UPDATE supervisor_evaluations 
       SET score = ?, notes = ?, status = 'completed', updated_at = CURRENT_TIMESTAMP
       WHERE supervisor_id = ? AND student_id = ?`, [payload.score, payload.notes, supervisorId, payload.studentId]);
    }
    else {
        await database_1.database.query(`INSERT INTO supervisor_evaluations (supervisor_id, student_id, student_name, score, status, notes, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`, [
            supervisorId,
            payload.studentId,
            payload.studentName,
            payload.score,
            "completed",
            payload.notes,
            new Date().toISOString(),
        ]);
    }
    const result = (await database_1.database.query("SELECT * FROM supervisor_evaluations WHERE supervisor_id = ? AND student_id = ?", [supervisorId, payload.studentId]));
    const row = result[0];
    return {
        id: row.id,
        supervisorId: row.supervisor_id,
        studentId: row.student_id,
        studentName: row.student_name,
        score: row.score,
        status: row.status,
        notes: row.notes,
        updatedAt: row.updated_at,
    };
}
async function getSupervisorAttendance(supervisorId) {
    const interns = await getSupervisorInterns(supervisorId);
    if (interns.length === 0)
        return [];
    for (const intern of interns) {
        const rows = (await database_1.database.query("SELECT * FROM supervisor_attendance WHERE supervisor_id = ? AND student_id = ?", [supervisorId, intern.studentId]));
        if (rows.length === 0) {
            await database_1.database.query(`INSERT INTO supervisor_attendance (supervisor_id, student_id, student_name, date, status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`, [
                supervisorId,
                intern.studentId,
                intern.studentName,
                new Date().toISOString().slice(0, 10),
                "present",
                new Date().toISOString(),
            ]);
        }
    }
    const rows = (await database_1.database.query("SELECT * FROM supervisor_attendance WHERE supervisor_id = ? ORDER BY date DESC", [supervisorId]));
    return rows.map((row) => ({
        id: row.id,
        supervisorId: row.supervisor_id,
        studentId: row.student_id,
        studentName: row.student_name,
        date: row.date,
        status: row.status,
        updatedAt: row.updated_at,
    }));
}
async function saveSupervisorAttendance(supervisorId, payload) {
    const rows = (await database_1.database.query("SELECT * FROM supervisor_attendance WHERE supervisor_id = ? AND student_id = ? AND date = ?", [supervisorId, payload.studentId, payload.date]));
    if (rows.length > 0) {
        await database_1.database.query(`UPDATE supervisor_attendance 
       SET status = ?, updated_at = CURRENT_TIMESTAMP
       WHERE supervisor_id = ? AND student_id = ? AND date = ?`, [payload.status, supervisorId, payload.studentId, payload.date]);
    }
    else {
        await database_1.database.query(`INSERT INTO supervisor_attendance (supervisor_id, student_id, student_name, date, status, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`, [
            supervisorId,
            payload.studentId,
            payload.studentName,
            payload.date,
            payload.status,
            new Date().toISOString(),
        ]);
    }
    const result = (await database_1.database.query("SELECT * FROM supervisor_attendance WHERE supervisor_id = ? AND student_id = ? AND date = ?", [supervisorId, payload.studentId, payload.date]));
    const row = result[0];
    return {
        id: row.id,
        supervisorId: row.supervisor_id,
        studentId: row.student_id,
        studentName: row.student_name,
        date: row.date,
        status: row.status,
        updatedAt: row.updated_at,
    };
}
async function seedStudentWorkspace(studentId, firstName, lastName, email) {
    return {
        studentId,
        studentName: fullName(firstName, lastName) || fallbackStudentName(studentId),
        email,
    };
}
