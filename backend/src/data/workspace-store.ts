import { database } from "../utils/database";

type StudentRequestStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "approved"
  | "rejected";
type DocumentStatus = "uploaded" | "validated" | "pending_review";
type ReportStatus = "draft" | "submitted" | "reviewed";
type AttendanceStatus = "present" | "remote" | "absent";

export type StudentRequestRecord = {
  id: number;
  studentId: number;
  studentName: string;
  email: string;
  phone: string;
  university: string;
  specialty: string;
  academicYear: string;
  internshipType: string;
  startDate: string;
  endDate: string;
  status: StudentRequestStatus;
  submittedAt: string;
  documentsRequired: number;
  documentsUploaded: number;
};

export type StudentDocumentRecord = {
  id: number;
  studentId: number;
  category: string;
  title: string;
  fileName: string;
  mimeType: string;
  size: number;
  status: DocumentStatus;
  uploadedAt: string;
  url: string;
};

export type StudentReportRecord = {
  id: number;
  studentId: number;
  title: string;
  summary: string;
  comments: string;
  fileName: string;
  mimeType: string;
  size: number;
  status: ReportStatus;
  submittedAt: string;
  url: string;
};

export type ChatMessageRecord = {
  id: number;
  channel: string;
  fromUserId: number;
  fromRole: string;
  toRole: string;
  author: string;
  message: string;
  sentAt: string;
};

export type SupervisorSubjectRecord = {
  id: number;
  supervisorId: number;
  title: string;
  department: string;
  seats: number;
  status: "open" | "assigned" | "closed";
  createdAt: string;
};

export type SupervisorEvaluationRecord = {
  id: number;
  supervisorId: number;
  studentId: number;
  studentName: string;
  score: number;
  status: "completed" | "pending";
  notes: string;
  updatedAt: string;
};

export type SupervisorAttendanceRecord = {
  id: number;
  supervisorId: number;
  studentId: number;
  studentName: string;
  date: string;
  status: AttendanceStatus;
  updatedAt: string;
};

function createUrl(relativePath: string) {
  const normalizedPath = relativePath.replace(/\\/g, "/");
  const uploadsMarker = "/uploads/";
  const uploadsIndex = normalizedPath.toLowerCase().lastIndexOf(uploadsMarker);
  const publicPath = (
    uploadsIndex >= 0
      ? normalizedPath.slice(uploadsIndex + uploadsMarker.length)
      : normalizedPath
  )
    .replace(/^uploads\//i, "")
    .replace(/^\/+/, "");
  return `/uploads/${publicPath}`;
}

function fullName(firstName: string, lastName: string) {
  return `${firstName} ${lastName}`.trim();
}

function fallbackStudentName(studentId: number) {
  return `Student ${studentId}`;
}

export async function getStudentRequest(studentId: number) {
  const rows = (await database.query(
    "SELECT * FROM student_requests WHERE student_id = ?",
    [studentId],
  )) as any[];
  if (rows.length === 0) return null;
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

export async function upsertStudentRequest(
  studentId: number,
  studentName: string,
  email: string,
  payload: Omit<
    StudentRequestRecord,
    | "id"
    | "studentId"
    | "studentName"
    | "email"
    | "status"
    | "submittedAt"
    | "documentsUploaded"
  >,
) {
  const existing = await getStudentRequest(studentId);
  const submittedAt = new Date().toISOString();
  const uploadedCount = (await getStudentDocuments(studentId)).length;
  const status =
    payload.documentsRequired > uploadedCount ? "under_review" : "submitted";

  if (existing) {
    await database.query(
      `UPDATE student_requests 
       SET student_name = ?, email = ?, phone = ?, university = ?, specialty = ?, 
           academic_year = ?, internship_type = ?, start_date = ?, end_date = ?, 
           status = ?, documents_required = ?, documents_uploaded = ?, updated_at = CURRENT_TIMESTAMP
       WHERE student_id = ?`,
      [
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
      ],
    );
    return await getStudentRequest(studentId);
  }

  const result = (await database.query(
    `INSERT INTO student_requests 
     (student_id, student_name, email, phone, university, specialty, academic_year, 
      internship_type, start_date, end_date, status, documents_required, documents_uploaded, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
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
    ],
  )) as any;

  return await getStudentRequest(studentId);
}

export async function getStudentDocuments(studentId: number) {
  const rows = (await database.query(
    "SELECT * FROM student_documents WHERE student_id = ? ORDER BY uploaded_at DESC",
    [studentId],
  )) as any[];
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

export async function findStudentDocument(
  studentId: number,
  documentId: number,
) {
  const rows = (await database.query(
    "SELECT * FROM student_documents WHERE student_id = ? AND id = ?",
    [studentId, documentId],
  )) as any[];
  if (rows.length === 0) return null;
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

export async function addStudentDocument(
  studentId: number,
  category: string,
  title: string,
  file: {
    filename: string;
    originalname: string;
    mimetype: string;
    size: number;
    path: string;
  },
) {
  const url = createUrl(file.path);
  const result = (await database.query(
    `INSERT INTO student_documents 
     (student_id, category, title, file_name, mime_type, size, status, uploaded_at, url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      studentId,
      category,
      title,
      file.originalname,
      file.mimetype,
      file.size,
      "uploaded",
      new Date().toISOString(),
      url,
    ],
  )) as any;

  const request = await getStudentRequest(studentId);
  if (request) {
    const uploadedCount = (await getStudentDocuments(studentId)).length;
    const status =
      uploadedCount >= request.documentsRequired ? "submitted" : "under_review";
    await database.query(
      "UPDATE student_requests SET documents_uploaded = ?, status = ? WHERE student_id = ?",
      [uploadedCount, status, studentId],
    );
  }

  return await findStudentDocument(studentId, result.insertId);
}

export async function getStudentReports(studentId: number) {
  const rows = (await database.query(
    "SELECT * FROM student_reports WHERE student_id = ? ORDER BY submitted_at DESC",
    [studentId],
  )) as any[];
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

export async function findStudentReport(studentId: number, reportId: number) {
  const rows = (await database.query(
    "SELECT * FROM student_reports WHERE student_id = ? AND id = ?",
    [studentId, reportId],
  )) as any[];
  if (rows.length === 0) return null;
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

export async function addStudentReport(
  studentId: number,
  payload: { title: string; summary: string; comments: string },
  file: { originalname: string; mimetype: string; size: number; path: string },
) {
  const url = createUrl(file.path);
  const result = (await database.query(
    `INSERT INTO student_reports 
     (student_id, title, summary, comments, file_name, mime_type, size, status, submitted_at, url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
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
    ],
  )) as any;

  return await findStudentReport(studentId, result.insertId);
}

async function ensureDefaultConversation(
  channel: string,
  studentId: number,
  studentName: string,
) {
  const rows = (await database.query(
    "SELECT * FROM chat_messages WHERE channel = ?",
    [channel],
  )) as any[];
  if (rows.length > 0) return;

  await database.query(
    `INSERT INTO chat_messages (channel, from_user_id, from_role, to_role, author, message, sent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      channel,
      0,
      "supervisor",
      "student",
      "Encadreur",
      `Bonjour ${studentName}, n'oubliez pas de televerser vos documents et de partager votre progression.`,
      new Date().toISOString(),
    ],
  );
}

export async function getChatMessages(
  channel: string,
  studentId: number,
  studentName: string,
) {
  await ensureDefaultConversation(channel, studentId, studentName);
  const rows = (await database.query(
    "SELECT * FROM chat_messages WHERE channel = ? ORDER BY sent_at ASC",
    [channel],
  )) as any[];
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

export async function addChatMessage(
  channel: string,
  fromUserId: number,
  fromRole: string,
  toRole: string,
  author: string,
  message: string,
) {
  const result = (await database.query(
    `INSERT INTO chat_messages (channel, from_user_id, from_role, to_role, author, message, sent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      channel,
      fromUserId,
      fromRole,
      toRole,
      author,
      message,
      new Date().toISOString(),
    ],
  )) as any;

  const rows = (await database.query(
    "SELECT * FROM chat_messages WHERE id = ?",
    [result.insertId],
  )) as any[];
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

export async function listSubmittedStudentRequests() {
  const rows = (await database.query(
    "SELECT * FROM student_requests ORDER BY submitted_at DESC",
  )) as any[];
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

export async function getStudentAssignment(studentId: number) {
  const rows = (await database.query(
    `SELECT a.id, a.student_id as studentId, a.supervisor_id as supervisorId, a.status,
            u.first_name as firstName, u.last_name as lastName, u.email
     FROM assignments a
     LEFT JOIN users u ON a.supervisor_id = u.id
     WHERE a.student_id = ? AND a.status = 'active'
     ORDER BY a.created_at DESC
     LIMIT 1`,
    [studentId],
  )) as any[];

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

export async function getAssignedStudentIds(supervisorId: number) {
  const rows = (await database.query(
    "SELECT student_id as studentId FROM assignments WHERE supervisor_id = ? AND status = 'active'",
    [supervisorId],
  )) as Array<{ studentId: number }>;
  return rows.map((row) => Number(row.studentId));
}

export async function isStudentAssignedToSupervisor(
  supervisorId: number,
  studentId: number,
) {
  const rows = (await database.query(
    "SELECT id FROM assignments WHERE supervisor_id = ? AND student_id = ? AND status = 'active' LIMIT 1",
    [supervisorId, studentId],
  )) as any[];
  return rows.length > 0;
}

export async function getSupervisorSubjects(supervisorId: number) {
  let rows = (await database.query(
    "SELECT * FROM supervisor_subjects WHERE supervisor_id = ? ORDER BY created_at DESC",
    [supervisorId],
  )) as any[];

  if (rows.length === 0) {
    await database.query(
      `INSERT INTO supervisor_subjects (supervisor_id, title, department, seats, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        supervisorId,
        "Optimisation reseau fibre",
        "Direction Technique",
        2,
        "open",
        new Date().toISOString(),
      ],
    );
    rows = (await database.query(
      "SELECT * FROM supervisor_subjects WHERE supervisor_id = ? ORDER BY created_at DESC",
      [supervisorId],
    )) as any[];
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

export async function addSupervisorSubject(
  supervisorId: number,
  payload: { title: string; department: string; seats: number },
) {
  const result = (await database.query(
    `INSERT INTO supervisor_subjects (supervisor_id, title, department, seats, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      supervisorId,
      payload.title,
      payload.department,
      payload.seats,
      "open",
      new Date().toISOString(),
    ],
  )) as any;

  const rows = (await database.query(
    "SELECT * FROM supervisor_subjects WHERE id = ?",
    [result.insertId],
  )) as any[];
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

export async function getSupervisorInterns(supervisorId: number) {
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
      studentName:
        request.studentName || fallbackStudentName(request.studentId),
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

export async function getSupervisorEvaluations(supervisorId: number) {
  const interns = await getSupervisorInterns(supervisorId);
  if (interns.length === 0) return [];

  for (const intern of interns) {
    const rows = (await database.query(
      "SELECT * FROM supervisor_evaluations WHERE supervisor_id = ? AND student_id = ?",
      [supervisorId, intern.studentId],
    )) as any[];

    if (rows.length === 0) {
      await database.query(
        `INSERT INTO supervisor_evaluations (supervisor_id, student_id, student_name, score, status, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          supervisorId,
          intern.studentId,
          intern.studentName,
          0,
          "pending",
          "Evaluation a completer",
          new Date().toISOString(),
        ],
      );
    }
  }

  const rows = (await database.query(
    "SELECT * FROM supervisor_evaluations WHERE supervisor_id = ? ORDER BY updated_at DESC",
    [supervisorId],
  )) as any[];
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

export async function saveSupervisorEvaluation(
  supervisorId: number,
  payload: {
    studentId: number;
    studentName: string;
    score: number;
    notes: string;
  },
) {
  const rows = (await database.query(
    "SELECT * FROM supervisor_evaluations WHERE supervisor_id = ? AND student_id = ?",
    [supervisorId, payload.studentId],
  )) as any[];

  if (rows.length > 0) {
    await database.query(
      `UPDATE supervisor_evaluations 
       SET score = ?, notes = ?, status = 'completed', updated_at = CURRENT_TIMESTAMP
       WHERE supervisor_id = ? AND student_id = ?`,
      [payload.score, payload.notes, supervisorId, payload.studentId],
    );
  } else {
    await database.query(
      `INSERT INTO supervisor_evaluations (supervisor_id, student_id, student_name, score, status, notes, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        supervisorId,
        payload.studentId,
        payload.studentName,
        payload.score,
        "completed",
        payload.notes,
        new Date().toISOString(),
      ],
    );
  }

  const result = (await database.query(
    "SELECT * FROM supervisor_evaluations WHERE supervisor_id = ? AND student_id = ?",
    [supervisorId, payload.studentId],
  )) as any[];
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

export async function getSupervisorAttendance(supervisorId: number) {
  const interns = await getSupervisorInterns(supervisorId);
  if (interns.length === 0) return [];

  for (const intern of interns) {
    const rows = (await database.query(
      "SELECT * FROM supervisor_attendance WHERE supervisor_id = ? AND student_id = ?",
      [supervisorId, intern.studentId],
    )) as any[];

    if (rows.length === 0) {
      await database.query(
        `INSERT INTO supervisor_attendance (supervisor_id, student_id, student_name, date, status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          supervisorId,
          intern.studentId,
          intern.studentName,
          new Date().toISOString().slice(0, 10),
          "present",
          new Date().toISOString(),
        ],
      );
    }
  }

  const rows = (await database.query(
    "SELECT * FROM supervisor_attendance WHERE supervisor_id = ? ORDER BY date DESC",
    [supervisorId],
  )) as any[];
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

export async function saveSupervisorAttendance(
  supervisorId: number,
  payload: {
    studentId: number;
    studentName: string;
    date: string;
    status: AttendanceStatus;
  },
) {
  const rows = (await database.query(
    "SELECT * FROM supervisor_attendance WHERE supervisor_id = ? AND student_id = ? AND date = ?",
    [supervisorId, payload.studentId, payload.date],
  )) as any[];

  if (rows.length > 0) {
    await database.query(
      `UPDATE supervisor_attendance 
       SET status = ?, updated_at = CURRENT_TIMESTAMP
       WHERE supervisor_id = ? AND student_id = ? AND date = ?`,
      [payload.status, supervisorId, payload.studentId, payload.date],
    );
  } else {
    await database.query(
      `INSERT INTO supervisor_attendance (supervisor_id, student_id, student_name, date, status, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        supervisorId,
        payload.studentId,
        payload.studentName,
        payload.date,
        payload.status,
        new Date().toISOString(),
      ],
    );
  }

  const result = (await database.query(
    "SELECT * FROM supervisor_attendance WHERE supervisor_id = ? AND student_id = ? AND date = ?",
    [supervisorId, payload.studentId, payload.date],
  )) as any[];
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

export async function seedStudentWorkspace(
  studentId: number,
  firstName: string,
  lastName: string,
  email: string,
) {
  return {
    studentId,
    studentName: fullName(firstName, lastName) || fallbackStudentName(studentId),
    email,
  };
}
