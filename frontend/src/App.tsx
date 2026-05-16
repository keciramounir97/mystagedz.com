import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "./contexts/AuthContext";
import { LanguageProvider } from "./contexts/LanguageContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import ProtectedRoute from "./components/ProtectedRoute";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import DashboardLayout from "./components/DashboardLayout";
import AdminDashboard from "./pages/admin/AdminDashboard";
import UtilisateursPage from "./pages/admin/UtilisateursPage";
import StudentRequestsPage from "./pages/admin/StudentRequestsPage";
import AssignmentsPage from "./pages/admin/AssignmentsPage";
import AdminDocumentsPage from "./pages/admin/AdminDocumentsPage";
import AdminSettingsPage from "./pages/admin/AdminSettingsPage";
import OffresPage from "./pages/admin/OffresPage";
import AdminInboxPage from "./pages/admin/AdminInboxPage";
import AdminContentPage from "./pages/admin/AdminContentPage";
import StudentDashboard from "./pages/student/StudentDashboard";
import DemandePage from "./pages/student/DemandePage";
import DocumentsPage from "./pages/student/DocumentsPage";
import RapportPage from "./pages/student/RapportPage";
import SuiviPage from "./pages/student/SuiviPage";
import StudentMessagesPage from "./pages/student/StudentMessagesPage";
import StudentOffersPage from "./pages/student/StudentOffersPage";
import SupervisorDashboard from "./pages/supervisor/SupervisorDashboard";
import StagiairesPage from "./pages/supervisor/StagiairesPage";
import EvaluationsPage from "./pages/supervisor/EvaluationsPage";
import SujetsPage from "./pages/supervisor/SujetsPage";
import SupervisorMessagesPage from "./pages/supervisor/SupervisorMessagesPage";
import ProfilePage from "./pages/ProfilePage";
import {
  AdminEncadreursPage,
  AdminProgressPage,
  AdminStudentsPage,
  ProfileSettingsPage,
  RolesPermissionsPage,
  StudentAttestationPage,
  StudentNotesPage,
  StudentSupervisorPage,
  SupervisorAttestationsPage,
  SupervisorNotesPage,
  SupervisorReceivedDocumentsPage,
  SupervisorRequestsPage,
} from "./pages/WorkspaceDataPages";
import "./styles/app.css";
import "./styles/auth-pro.css";

const legacyRedirects: Array<[string, string]> = [
  ["/index.html", "/"],
  ["/login.html", "/login"],
  ["/register.html", "/register"],
  ["/forgot-password.html", "/forgot-password"],
  ["/pages/login.html", "/login"],
  ["/pages/register.html", "/register"],
  ["/pages/forgot-password.html", "/forgot-password"],
  ["/admin", "/admin/dashboard"],
  ["/admin/dashboard.html", "/admin/dashboard"],
  ["/student/dashboard.html", "/student/dashboard"],
  ["/student/demande.html", "/student/request"],
  ["/student/suivi.html", "/student/progress"],
  ["/student/documents.html", "/student/documents"],
  ["/student/rapport.html", "/student/report"],
  ["/supervisor/dashboard.html", "/encadreur/dashboard"],
  ["/supervisor/stagiaires.html", "/encadreur/students"],
  ["/supervisor/evaluations.html", "/encadreur/feedback"],
  ["/supervisor/sujets.html", "/encadreur/subjects"],
  ["/supervisor/dashboard", "/encadreur/dashboard"],
  ["/supervisor/stagiaires", "/encadreur/students"],
  ["/supervisor/evaluations", "/encadreur/feedback"],
  ["/supervisor/sujets", "/encadreur/subjects"],
  ["/supervisor/presence", "/encadreur/students"],
];

function UnauthorizedPage() {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <p className="eyebrow">Access denied</p>
        <h1>Unauthorized</h1>
        <p className="muted">
          Your account does not have permission to open this page.
        </p>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <ThemeProvider>
          <AuthProvider>
            <Toaster position="top-right" />
            <Routes>
              {legacyRedirects.map(([from, to]) => (
                <Route
                  key={from}
                  path={from}
                  element={<Navigate to={to} replace />}
                />
              ))}

              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />

              <Route
                path="/admin"
                element={
                  <ProtectedRoute roles={["ADMIN_RH"]}>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="" element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<AdminDashboard />} />
                <Route path="users" element={<UtilisateursPage />} />
                <Route path="students" element={<AdminStudentsPage />} />
                <Route path="encadreurs" element={<AdminEncadreursPage />} />
                <Route path="requests" element={<StudentRequestsPage />} />
                <Route path="assignments" element={<AssignmentsPage />} />
                <Route path="offers" element={<OffresPage />} />
                <Route path="progress" element={<AdminProgressPage />} />
                <Route path="communications" element={<AdminInboxPage />} />
                <Route path="content" element={<AdminContentPage />} />
                <Route path="documents" element={<AdminDocumentsPage />} />
                <Route path="roles" element={<RolesPermissionsPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>

              <Route
                path="/student"
                element={
                  <ProtectedRoute roles={["STUDENT"]}>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="" element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<StudentDashboard />} />
                <Route path="offers" element={<StudentOffersPage />} />
                <Route path="request" element={<DemandePage />} />
                <Route path="documents" element={<DocumentsPage />} />
                <Route path="report" element={<RapportPage />} />
                <Route path="progress" element={<SuiviPage />} />
                <Route path="supervisor" element={<StudentSupervisorPage />} />
                <Route path="messages" element={<StudentMessagesPage />} />
                <Route path="notes" element={<StudentNotesPage />} />
                <Route
                  path="attestation"
                  element={<StudentAttestationPage />}
                />
                <Route path="settings" element={<ProfileSettingsPage />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>

              <Route
                path="/encadreur"
                element={
                  <ProtectedRoute roles={["ENCADREUR"]}>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="" element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<SupervisorDashboard />} />
                <Route path="requests" element={<SupervisorRequestsPage />} />
                <Route path="students" element={<StagiairesPage />} />
                <Route path="feedback" element={<EvaluationsPage />} />
                <Route path="subjects" element={<SujetsPage />} />
                <Route path="messages" element={<SupervisorMessagesPage />} />
                <Route path="notes" element={<SupervisorNotesPage />} />
                <Route
                  path="attestations"
                  element={<SupervisorAttestationsPage />}
                />
                <Route
                  path="received-documents"
                  element={<SupervisorReceivedDocumentsPage />}
                />
                <Route path="settings" element={<ProfileSettingsPage />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AuthProvider>
        </ThemeProvider>
      </LanguageProvider>
    </BrowserRouter>
  );
}
