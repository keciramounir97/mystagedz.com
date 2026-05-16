import { apiRequest } from "./api";

export const authService = {
  resetPassword: (email: string) =>
    apiRequest("/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }),
  updateProfile: (payload: Record<string, unknown>) =>
    apiRequest("/auth/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};

export const adminService = {
  getStats: () => apiRequest<any>("/admin/stats"),
  getUsers: () => apiRequest<any[]>("/admin/users"),
  searchUsers: (query: string) =>
    apiRequest<any[]>(`/admin/search/users?q=${encodeURIComponent(query)}`),
  getUserDetail: (id: number) => apiRequest<any>(`/admin/users/${id}/detail`),
  getPendingUsers: () => apiRequest<any[]>("/admin/user-validation"),
  approveUser: (id: number) =>
    apiRequest(`/admin/users/${id}/approve`, { method: "POST" }),
  rejectUser: (id: number) =>
    apiRequest(`/admin/users/${id}/reject`, { method: "POST" }),
  createUser: (payload: Record<string, unknown>) =>
    apiRequest("/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  updateUser: (id: number, payload: Record<string, unknown>) =>
    apiRequest(`/admin/users/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  deleteUser: (id: number) =>
    apiRequest(`/admin/users/${id}`, { method: "DELETE" }),
  updateUserStatus: (id: number, isActive: boolean) =>
    apiRequest(`/admin/users/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive }),
    }),
  updateUserValidation: (id: number, emailVerified: boolean) =>
    apiRequest(`/admin/users/${id}/validation`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emailVerified }),
    }),
  sendUserMessage: (id: number, payload: Record<string, unknown>) =>
    apiRequest(`/admin/users/${id}/message`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getStudentRequests: () => apiRequest<any[]>("/admin/student-requests"),
  approveStudentRequest: (id: number) =>
    apiRequest(`/admin/student-requests/${id}/approve`, { method: "POST" }),
  rejectStudentRequest: (id: number) =>
    apiRequest(`/admin/student-requests/${id}/reject`, { method: "POST" }),
  getAssignments: () => apiRequest<any[]>("/admin/assignments"),
  createAssignment: (payload: Record<string, unknown>) =>
    apiRequest("/admin/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  deleteAssignment: (id: number) =>
    apiRequest(`/admin/assignments/${id}`, { method: "DELETE" }),
  getEncadreurOptions: () => apiRequest<any[]>("/admin/encadreurs/options"),
  getDocuments: () => apiRequest<any[]>("/admin/documents"),
  getWorkDocuments: () => apiRequest<any[]>("/admin/documents?scope=all"),
  createDocument: (payload: Record<string, unknown>) =>
    apiRequest("/admin/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getSettings: () => apiRequest<any>("/admin/settings"),
  updateSettings: (payload: Record<string, unknown>) =>
    apiRequest("/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getSiteContent: () => apiRequest<any>("/admin/site-content"),
  updateContactContent: (payload: Record<string, unknown>) =>
    apiRequest("/admin/site-content/contact", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getContactMessages: () => apiRequest<any[]>("/admin/contact-messages"),
  getNewsletterSubscribers: () =>
    apiRequest<any[]>("/admin/newsletter-subscribers"),
  createPartner: (payload: FormData) =>
    apiRequest("/admin/site-content/partners", {
      method: "POST",
      body: payload,
    }),
  updatePartner: (id: number, payload: FormData) =>
    apiRequest(`/admin/site-content/partners/${id}`, {
      method: "PUT",
      body: payload,
    }),
  deletePartner: (id: number) =>
    apiRequest(`/admin/site-content/partners/${id}`, { method: "DELETE" }),
  createFaq: (payload: Record<string, unknown>) =>
    apiRequest("/admin/site-content/faqs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  updateFaq: (id: number, payload: Record<string, unknown>) =>
    apiRequest(`/admin/site-content/faqs/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  deleteFaq: (id: number) =>
    apiRequest(`/admin/site-content/faqs/${id}`, { method: "DELETE" }),
  getOffers: () => apiRequest<any[]>("/admin/offers"),
  createOffer: (payload: Record<string, unknown>) =>
    apiRequest("/admin/offers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  updateOffer: (id: number, payload: Record<string, unknown>) =>
    apiRequest(`/admin/offers/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  deleteOffer: (id: number) =>
    apiRequest(`/admin/offers/${id}`, { method: "DELETE" }),
  getNotifications: () => apiRequest<any[]>("/notifications"),
  getRoles: () => apiRequest<any[]>("/roles"),
  getPermissions: () => apiRequest<any[]>("/permissions"),
};

export const publicSiteService = {
  getContent: () => apiRequest<any>("/public/site-content"),
  submitContact: (payload: Record<string, unknown>) =>
    apiRequest("/public/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  subscribeNewsletter: (email: string) =>
    apiRequest("/public/newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }),
};

export const studentService = {
  getDashboard: () => apiRequest<any>("/student/dashboard"),
  getOffers: () => apiRequest<any[]>("/offers"),
  getOfferApplications: () => apiRequest<any[]>("/student/offers/applications"),
  applyToOffer: (offerId: number, payload: Record<string, unknown>) =>
    apiRequest(`/student/offers/${offerId}/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getRequest: () => apiRequest<any>("/student/requests"),
  saveRequest: (payload: Record<string, unknown>) =>
    apiRequest("/student/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getDocuments: () => apiRequest<any[]>("/student/documents"),
  uploadDocument: (payload: FormData) =>
    apiRequest("/student/documents", {
      method: "POST",
      body: payload,
    }),
  deleteDocument: (id: number) =>
    apiRequest(`/student/documents/${id}`, { method: "DELETE" }),
  getReports: () => apiRequest<any[]>("/student/reports"),
  uploadReport: (payload: FormData) =>
    apiRequest("/student/reports", {
      method: "POST",
      body: payload,
    }),
  getTracking: () => apiRequest<any[]>("/student/tracking"),
  getFeedback: () => apiRequest<any[]>("/student/feedback"),
  getSupervisor: () => apiRequest<any>("/student/assigned-supervisor"),
  searchSupervisors: (query = "") =>
    apiRequest<any[]>(
      `/student/search-encadreur?search=${encodeURIComponent(query)}`,
    ),
  getNotifications: () => apiRequest<any[]>("/notifications"),
  markNotificationsRead: () =>
    apiRequest("/notifications/read-all", { method: "POST" }),
  getAttestation: () => apiRequest<any>("/student/attestation"),
  getMessages: () => apiRequest<any[]>("/student/chat"),
  sendMessage: (message: string) =>
    apiRequest("/student/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    }),
};

export const supervisorService = {
  getDashboard: () => apiRequest<any>("/supervisor/dashboard"),
  getStudents: () => apiRequest<any[]>("/supervisor/interns"),
  getRequests: () => apiRequest<any[]>("/supervisor/requests"),
  acceptRequest: (applicationId: number) =>
    apiRequest(`/supervisor/requests/${applicationId}/accept`, {
      method: "POST",
    }),
  getEvaluations: () => apiRequest<any[]>("/supervisor/evaluations"),
  saveEvaluation: (payload: Record<string, unknown>) =>
    apiRequest("/supervisor/evaluations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getSubjects: () => apiRequest<any[]>("/supervisor/subjects"),
  createSubject: (payload: Record<string, unknown>) =>
    apiRequest("/supervisor/subjects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getThreads: () => apiRequest<any[]>("/supervisor/chat"),
  sendMessage: (payload: Record<string, unknown>) =>
    apiRequest("/supervisor/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getStudentDocuments: (studentId: number) =>
    apiRequest<any>(`/supervisor/interns/${studentId}/documents`),
  getOfferInterests: () => apiRequest<any[]>("/supervisor/offers/interests"),
  applyToOffer: (offerId: number, payload: Record<string, unknown>) =>
    apiRequest(`/supervisor/offers/${offerId}/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getWorkDocuments: () => apiRequest<any[]>("/supervisor/work-documents"),
  uploadWorkDocument: (payload: FormData) =>
    apiRequest("/supervisor/work-documents", {
      method: "POST",
      body: payload,
    }),
  uploadAttestation: (payload: FormData) =>
    apiRequest("/supervisor/attestations", {
      method: "POST",
      body: payload,
    }),
  getNotifications: () => apiRequest<any[]>("/notifications"),
};
