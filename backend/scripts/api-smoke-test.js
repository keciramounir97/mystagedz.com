const baseUrl = process.env.API_BASE_URL || "http://127.0.0.1:5000";

const results = [];

function uniqueId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function shortUsername(prefix) {
  return `${prefix}${Math.random().toString(36).slice(2, 10)}`.slice(0, 24);
}

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  return { response, body };
}

function record(name, ok, details) {
  results.push({ name, ok, details });
  const prefix = ok ? "[PASS]" : "[FAIL]";
  console.log(`${prefix} ${name}${details ? ` - ${details}` : ""}`);
}

function assertStatus(name, actual, expected, body) {
  const ok = actual === expected;
  record(name, ok, `expected ${expected}, got ${actual}${body?.message ? ` (${body.message})` : ""}`);
  if (!ok) {
    throw new Error(`${name}: expected ${expected}, got ${actual}`);
  }
}

async function expectJsonGet(path, expectedStatus = 200) {
  const { response, body } = await request(path, { method: "GET" });
  assertStatus(`GET ${path}`, response.status, expectedStatus, body);
  return body;
}

async function main() {
  const publicPaths = ["/", "/api", "/health", "/api/health"];
  for (const path of publicPaths) {
    await expectJsonGet(path, 200);
  }

  for (const path of ["/api/error/400", "/api/error/401", "/api/error/403", "/api/error/404", "/api/error/500"]) {
    const expected = Number(path.split("/").pop());
    await expectJsonGet(path, expected);
  }

  const unknown = await request("/api/does-not-exist", { method: "GET" });
  assertStatus("GET /api/does-not-exist", unknown.response.status, 404, unknown.body);

  const analytics = await request("/api/analytics/performance", {
    method: "POST",
    body: JSON.stringify({ metrics: { pageLoadTime: 123 } }),
  });
  assertStatus("POST /api/analytics/performance", analytics.response.status, 202, analytics.body);

  const security = await request("/api/security/log", {
    method: "POST",
    body: JSON.stringify({ type: "login_success" }),
  });
  assertStatus("POST /api/security/log", security.response.status, 202, security.body);

  const errorReport = await request("/api/errors/report", {
    method: "POST",
    body: JSON.stringify({ errorId: uniqueId("report") }),
  });
  assertStatus("POST /api/errors/report", errorReport.response.status, 202, errorReport.body);

  const tempUserEmail = `${uniqueId("student")}@example.com`;
  const tempUserUsername = shortUsername("student");
  const tempUserPassword = "test1234";
  const registerUser = await request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: tempUserEmail,
      username: tempUserUsername,
      firstName: "Smoke",
      lastName: "Student",
      password: tempUserPassword,
      confirmPassword: tempUserPassword,
      role: "student",
    }),
  });
  assertStatus("POST /api/auth/register student", registerUser.response.status, 201, registerUser.body);

  const studentLogin = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: tempUserEmail,
      password: tempUserPassword,
    }),
  });
  assertStatus("POST /api/auth/login student", studentLogin.response.status, 200, studentLogin.body);
  const studentAccessToken = studentLogin.body?.data?.accessToken;
  const studentRefreshToken = studentLogin.body?.data?.refreshToken;

  const studentMe = await request("/api/auth/me", {
    method: "GET",
    headers: { Authorization: `Bearer ${studentAccessToken}` },
  });
  assertStatus("GET /api/auth/me", studentMe.response.status, 200, studentMe.body);

  const checkNoToken = await request("/api/auth/check-token", { method: "GET" });
  assertStatus("GET /api/auth/check-token (no token)", checkNoToken.response.status, 200, checkNoToken.body);

  const checkWithToken = await request("/api/auth/check-token", {
    method: "GET",
    headers: { Authorization: `Bearer ${studentAccessToken}` },
  });
  assertStatus("GET /api/auth/check-token (with token)", checkWithToken.response.status, 200, checkWithToken.body);

  const updatedUsername = shortUsername("updated");
  const profileUpdate = await request("/api/auth/profile", {
    method: "PUT",
    headers: { Authorization: `Bearer ${studentAccessToken}` },
    body: JSON.stringify({ username: updatedUsername }),
  });
  assertStatus("PUT /api/auth/profile", profileUpdate.response.status, 200, profileUpdate.body);

  const refresh = await request("/api/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken: studentRefreshToken }),
  });
  assertStatus("POST /api/auth/refresh", refresh.response.status, 200, refresh.body);

  const changedPassword = "test5678";
  const passwordChange = await request("/api/auth/change-password", {
    method: "PUT",
    headers: { Authorization: `Bearer ${studentAccessToken}` },
    body: JSON.stringify({
      currentPassword: tempUserPassword,
      newPassword: changedPassword,
      confirmNewPassword: changedPassword,
    }),
  });
  assertStatus("PUT /api/auth/change-password", passwordChange.response.status, 200, passwordChange.body);

  const resetPassword = await request("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ email: tempUserEmail }),
  });
  assertStatus("POST /api/auth/reset-password", resetPassword.response.status, 202, resetPassword.body);

  const invalidConfirm = await request("/api/auth/confirm-reset-password", {
    method: "POST",
    body: JSON.stringify({
      token: "invalid-token",
      newPassword: "test9999",
      confirmNewPassword: "test9999",
    }),
  });
  assertStatus("POST /api/auth/confirm-reset-password (invalid token)", invalidConfirm.response.status, 400, invalidConfirm.body);

  const relogin = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: tempUserEmail,
      password: changedPassword,
    }),
  });
  assertStatus("POST /api/auth/login student with changed password", relogin.response.status, 200, relogin.body);
  const studentToken = relogin.body?.data?.accessToken;

  const studentRequest = await request("/api/student/requests", {
    method: "POST",
    headers: { Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({
      phone: "+213555123456",
      email: tempUserEmail,
      university: "USTHB",
      specialty: "Informatique",
      academicYear: "M2",
      internshipType: "PFE",
      startDate: "2026-06-01",
      endDate: "2026-08-31",
      documentsRequired: 2,
    }),
  });
  assertStatus("POST /api/student/requests", studentRequest.response.status, 201, studentRequest.body);

  const studentDashboard = await request("/api/student/dashboard", {
    method: "GET",
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  assertStatus("GET /api/student/dashboard", studentDashboard.response.status, 200, studentDashboard.body);

  const tracking = await request("/api/student/tracking", {
    method: "GET",
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  assertStatus("GET /api/student/tracking", tracking.response.status, 200, tracking.body);

  const documentForm = new FormData();
  documentForm.append("category", "cv");
  documentForm.append("title", "Smoke CV");
  documentForm.append("documentFile", new Blob(["student-cv"], { type: "application/pdf" }), "cv.pdf");
  const studentDocument = await fetch(`${baseUrl}/api/student/documents`, {
    method: "POST",
    headers: { Authorization: `Bearer ${studentToken}` },
    body: documentForm,
  });
  const studentDocumentBody = await studentDocument.json();
  assertStatus("POST /api/student/documents", studentDocument.status, 201, studentDocumentBody);
  const studentDocumentId = studentDocumentBody?.data?.id;

  const documentsList = await request("/api/student/documents", {
    method: "GET",
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  assertStatus("GET /api/student/documents", documentsList.response.status, 200, documentsList.body);

  const documentDownload = await fetch(`${baseUrl}/api/student/documents/${studentDocumentId}/download`, {
    method: "GET",
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  record("GET /api/student/documents/:id/download", documentDownload.status === 200, `expected 200, got ${documentDownload.status}`);
  if (documentDownload.status !== 200) {
    throw new Error("GET /api/student/documents/:id/download failed");
  }

  const reportForm = new FormData();
  reportForm.append("title", "Rapport Smoke");
  reportForm.append("summary", "Resume de test");
  reportForm.append("comments", "Commentaires de test");
  reportForm.append("reportFile", new Blob(["student-report"], { type: "application/pdf" }), "report.pdf");
  const reportUpload = await fetch(`${baseUrl}/api/student/reports`, {
    method: "POST",
    headers: { Authorization: `Bearer ${studentToken}` },
    body: reportForm,
  });
  const reportUploadBody = await reportUpload.json();
  assertStatus("POST /api/student/reports", reportUpload.status, 201, reportUploadBody);
  const reportId = reportUploadBody?.data?.id;

  const reportsList = await request("/api/student/reports", {
    method: "GET",
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  assertStatus("GET /api/student/reports", reportsList.response.status, 200, reportsList.body);

  const reportDownload = await fetch(`${baseUrl}/api/student/reports/${reportId}/download`, {
    method: "GET",
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  record("GET /api/student/reports/:id/download", reportDownload.status === 200, `expected 200, got ${reportDownload.status}`);
  if (reportDownload.status !== 200) {
    throw new Error("GET /api/student/reports/:id/download failed");
  }

  const studentChat = await request("/api/student/chat", {
    method: "POST",
    headers: { Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({ message: "Bonjour encadreur" }),
  });
  assertStatus("POST /api/student/chat", studentChat.response.status, 201, studentChat.body);

  const studentChatList = await request("/api/student/chat", {
    method: "GET",
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  assertStatus("GET /api/student/chat", studentChatList.response.status, 200, studentChatList.body);

  const logout = await request("/api/auth/logout", {
    method: "POST",
    headers: { Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({}),
  });
  assertStatus("POST /api/auth/logout", logout.response.status, 204, logout.body);

  const supervisorEmail = `${uniqueId("supervisor")}@example.com`;
  const supervisorUsername = shortUsername("supervisor");
  const supervisorPassword = "test1234";
  const supervisorRegister = await request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: supervisorEmail,
      username: supervisorUsername,
      firstName: "Smoke",
      lastName: "Supervisor",
      password: supervisorPassword,
      confirmPassword: supervisorPassword,
      role: "supervisor",
    }),
  });
  assertStatus("POST /api/auth/register supervisor", supervisorRegister.response.status, 201, supervisorRegister.body);

  const supervisorLogin = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: supervisorEmail,
      password: supervisorPassword,
    }),
  });
  assertStatus("POST /api/auth/login supervisor", supervisorLogin.response.status, 200, supervisorLogin.body);
  const supervisorToken = supervisorLogin.body?.data?.accessToken;
  const supervisorId = supervisorLogin.body?.data?.user?.id;
  const studentId = registerUser.body?.data?.user?.id;

  const adminForAssignmentLogin = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: "adminrh@mystagedz.com",
      password: "admin2026$",
    }),
  });
  assertStatus("POST /api/auth/login admin for assignment", adminForAssignmentLogin.response.status, 200, adminForAssignmentLogin.body);
  const adminForAssignmentToken = adminForAssignmentLogin.body?.data?.accessToken;

  const smokeAssignment = await request("/api/admin/assignments", {
    method: "POST",
    headers: { Authorization: `Bearer ${adminForAssignmentToken}` },
    body: JSON.stringify({ studentId, supervisorId }),
  });
  assertStatus("POST /api/admin/assignments smoke", smokeAssignment.response.status, 201, smokeAssignment.body);

  const supervisorDashboard = await request("/api/supervisor/dashboard", {
    method: "GET",
    headers: { Authorization: `Bearer ${supervisorToken}` },
  });
  assertStatus("GET /api/supervisor/dashboard", supervisorDashboard.response.status, 200, supervisorDashboard.body);

  const supervisorInterns = await request("/api/supervisor/interns", {
    method: "GET",
    headers: { Authorization: `Bearer ${supervisorToken}` },
  });
  assertStatus("GET /api/supervisor/interns", supervisorInterns.response.status, 200, supervisorInterns.body);

  const internStudentId = supervisorInterns.body?.data?.[0]?.studentId || studentRequest.body?.data?.studentId || registerUser.body?.data?.user?.id;
  const internStudentName = supervisorInterns.body?.data?.[0]?.studentName || "Smoke Student";

  const evaluationsGet = await request("/api/supervisor/evaluations", {
    method: "GET",
    headers: { Authorization: `Bearer ${supervisorToken}` },
  });
  assertStatus("GET /api/supervisor/evaluations", evaluationsGet.response.status, 200, evaluationsGet.body);

  const evaluationSave = await request("/api/supervisor/evaluations", {
    method: "POST",
    headers: { Authorization: `Bearer ${supervisorToken}` },
    body: JSON.stringify({ studentId: internStudentId, studentName: internStudentName, score: 16, notes: "Tres bon suivi" }),
  });
  assertStatus("POST /api/supervisor/evaluations", evaluationSave.response.status, 201, evaluationSave.body);

  const attendanceGet = await request("/api/supervisor/attendance", {
    method: "GET",
    headers: { Authorization: `Bearer ${supervisorToken}` },
  });
  assertStatus("GET /api/supervisor/attendance", attendanceGet.response.status, 200, attendanceGet.body);

  const attendanceSave = await request("/api/supervisor/attendance", {
    method: "POST",
    headers: { Authorization: `Bearer ${supervisorToken}` },
    body: JSON.stringify({ studentId: internStudentId, studentName: internStudentName, date: "2026-05-15", status: "present" }),
  });
  assertStatus("POST /api/supervisor/attendance", attendanceSave.response.status, 201, attendanceSave.body);

  const subjectsGet = await request("/api/supervisor/subjects", {
    method: "GET",
    headers: { Authorization: `Bearer ${supervisorToken}` },
  });
  assertStatus("GET /api/supervisor/subjects", subjectsGet.response.status, 200, subjectsGet.body);

  const subjectCreate = await request("/api/supervisor/subjects", {
    method: "POST",
    headers: { Authorization: `Bearer ${supervisorToken}` },
    body: JSON.stringify({ title: "Sujet smoke", department: "DSI", seats: 1 }),
  });
  assertStatus("POST /api/supervisor/subjects", subjectCreate.response.status, 201, subjectCreate.body);

  const supervisorChatGet = await request("/api/supervisor/chat", {
    method: "GET",
    headers: { Authorization: `Bearer ${supervisorToken}` },
  });
  assertStatus("GET /api/supervisor/chat", supervisorChatGet.response.status, 200, supervisorChatGet.body);

  const supervisorChatPost = await request("/api/supervisor/chat", {
    method: "POST",
    headers: { Authorization: `Bearer ${supervisorToken}` },
    body: JSON.stringify({ studentId: internStudentId, message: "Merci pour votre rapport." }),
  });
  assertStatus("POST /api/supervisor/chat", supervisorChatPost.response.status, 201, supervisorChatPost.body);

  const adminLogin = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: "adminrh@mystagedz.com",
      password: "admin2026$",
    }),
  });
  assertStatus("POST /api/auth/login admin", adminLogin.response.status, 200, adminLogin.body);
  const adminToken = adminLogin.body?.data?.accessToken;

  const adminGetRoutes = [
    "/api/admin/stats",
    "/api/admin/users",
    "/api/admin/users/pending",
    "/api/admin/offers",
    "/api/admin/applications",
    "/api/admin/supervisors",
    "/api/admin/conventions",
    "/api/admin/notifications",
    "/api/admin/reports",
    "/api/admin/tasks",
    "/api/admin/student-requests",
    "/api/admin/supervisor-requests",
    "/api/admin/verification-queue",
    "/api/admin/password-reset-requests",
    "/api/admin/account-deletion-requests",
    "/api/admin/otp-mail",
    "/api/admin/control-center",
    "/api/admin/settings",
    "/api/admin/statistics",
  ];

  for (const path of adminGetRoutes) {
    const result = await request(path, {
      method: "GET",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assertStatus(`GET ${path}`, result.response.status, 200, result.body);
  }

  const newOffer = await request("/api/admin/offers", {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      title: "Smoke Test Offer",
      department: "QA",
      location: "Algiers",
      type: "PFE",
      duration: "1 month",
    }),
  });
  assertStatus("POST /api/admin/offers", newOffer.response.status, 201, newOffer.body);

  const newTask = await request("/api/admin/tasks", {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      title: "Smoke admin task",
      priority: "high",
      due: "Aujourd'hui",
    }),
  });
  assertStatus("POST /api/admin/tasks", newTask.response.status, 201, newTask.body);

  const updateSettings = await request("/api/admin/settings", {
    method: "PUT",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      platformName: "MyStage Smoke",
      supportEmail: "smoke-support@example.com",
      slaHours: 48,
      defaultLanguage: "fr",
    }),
  });
  assertStatus("PUT /api/admin/settings", updateSettings.response.status, 200, updateSettings.body);

  const queueOtp = await request("/api/admin/otp-mail", {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      email: "otp-smoke@example.com",
    }),
  });
  assertStatus("POST /api/admin/otp-mail", queueOtp.response.status, 201, queueOtp.body);

  const toggles = [
    { key: "maintenance_mode", enabled: false },
    { key: "registrations_open", enabled: true },
  ];
  for (const toggle of toggles) {
    const result = await request("/api/admin/control-center/toggle", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify(toggle),
    });
    assertStatus(`PATCH /api/admin/control-center/toggle (${toggle.key})`, result.response.status, 200, result.body);
  }

  const invalidToggle = await request("/api/admin/control-center/toggle", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ key: "unknown_flag", enabled: true }),
  });
  assertStatus("PATCH /api/admin/control-center/toggle (unknown key)", invalidToggle.response.status, 400, invalidToggle.body);

  const approveUserEmail = `${uniqueId("approve")}@example.com`;
  const approveUsername = shortUsername("approve");
  const approveRegister = await request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: approveUserEmail,
      username: approveUsername,
      firstName: "Approve",
      lastName: "Me",
      password: "test1234",
      confirmPassword: "test1234",
      role: "student",
    }),
  });
  assertStatus("POST /api/auth/register approve user", approveRegister.response.status, 201, approveRegister.body);
  const approveUserId = approveRegister.body?.data?.user?.id;

  const approve = await request(`/api/admin/users/${approveUserId}/approve`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({}),
  });
  assertStatus("POST /api/admin/users/:id/approve", approve.response.status, 200, approve.body);

  const rejectUserEmail = `${uniqueId("reject")}@example.com`;
  const rejectUsername = shortUsername("reject");
  const rejectRegister = await request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: rejectUserEmail,
      username: rejectUsername,
      firstName: "Reject",
      lastName: "Me",
      password: "test1234",
      confirmPassword: "test1234",
      role: "student",
    }),
  });
  assertStatus("POST /api/auth/register reject user", rejectRegister.response.status, 201, rejectRegister.body);
  const rejectUserId = rejectRegister.body?.data?.user?.id;

  const reject = await request(`/api/admin/users/${rejectUserId}/reject`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({}),
  });
  assertStatus("POST /api/admin/users/:id/reject", reject.response.status, 200, reject.body);

  const failed = results.filter((result) => !result.ok);
  console.log(`\nSmoke test complete: ${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("[FATAL]", error);
  process.exit(1);
});
