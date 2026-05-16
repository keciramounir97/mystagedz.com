import React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Award,
  BarChart3,
  Bell,
  BookOpenCheck,
  Briefcase,
  Building2,
  FileArchive,
  FileCheck2,
  FileText,
  Languages,
  LayoutDashboard,
  Layers,
  LogOut,
  MessageSquare,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Role, useAuth } from "../contexts/AuthContext";
import { useLanguage } from "../contexts/LanguageContext";
import { useTheme } from "../contexts/ThemeContext";
import { roleLabels } from "../lib/roles";
import NotificationsDropdown from "./NotificationsDropdown";

type NavItem = {
  to: string;
  labelKey: string;
  icon: LucideIcon;
};

const navByRole: Record<Role, NavItem[]> = {
  ADMIN_RH: [
    {
      to: "/admin/dashboard",
      labelKey: "admin_dashboard",
      icon: LayoutDashboard,
    },
    { to: "/admin/users", labelKey: "users", icon: Users },
    { to: "/admin/students", labelKey: "students", icon: BookOpenCheck },
    { to: "/admin/encadreurs", labelKey: "encadreurs", icon: UserCog },
    { to: "/admin/requests", labelKey: "requests", icon: FileCheck2 },
    { to: "/admin/assignments", labelKey: "assignments", icon: ShieldCheck },
    { to: "/admin/offers", labelKey: "offers", icon: Briefcase },
    { to: "/admin/progress", labelKey: "progress", icon: BarChart3 },
    {
      to: "/admin/communications",
      labelKey: "communications",
      icon: MessageSquare,
    },
    { to: "/admin/content", labelKey: "site_content", icon: Building2 },
    { to: "/admin/documents", labelKey: "documents", icon: FileArchive },
    { to: "/admin/roles", labelKey: "roles_permissions", icon: ShieldCheck },
    { to: "/admin/settings", labelKey: "settings", icon: Settings },
  ],
  STUDENT: [
    { to: "/student/dashboard", labelKey: "dashboard", icon: LayoutDashboard },
    { to: "/student/offers", labelKey: "offers", icon: Briefcase },
    { to: "/student/request", labelKey: "student_request", icon: FileCheck2 },
    { to: "/student/progress", labelKey: "request_tracking", icon: BarChart3 },
    { to: "/student/supervisor", labelKey: "find_supervisor", icon: UserCog },
    { to: "/student/messages", labelKey: "messages", icon: MessageSquare },
    { to: "/student/documents", labelKey: "documents", icon: FileArchive },
    { to: "/student/report", labelKey: "final_report", icon: FileText },
    { to: "/student/notes", labelKey: "notes", icon: Award },
    { to: "/student/attestation", labelKey: "attestations", icon: FileCheck2 },
    { to: "/student/settings", labelKey: "settings", icon: Settings },
  ],
  ENCADREUR: [
    {
      to: "/encadreur/dashboard",
      labelKey: "dashboard",
      icon: LayoutDashboard,
    },
    {
      to: "/encadreur/requests",
      labelKey: "internship_requests",
      icon: FileCheck2,
    },
    { to: "/encadreur/students", labelKey: "assigned_students", icon: Users },
    { to: "/encadreur/messages", labelKey: "messages", icon: MessageSquare },
    { to: "/encadreur/notes", labelKey: "send_notes", icon: Award },
    {
      to: "/encadreur/attestations",
      labelKey: "send_attestation",
      icon: FileText,
    },
    { to: "/encadreur/feedback", labelKey: "feedback", icon: ShieldCheck },
    {
      to: "/encadreur/received-documents",
      labelKey: "received_documents",
      icon: FileCheck2,
    },
    { to: "/encadreur/settings", labelKey: "settings", icon: Settings },
  ],
};

function initials(firstName?: string, lastName?: string) {
  return `${firstName?.[0] || ""}${lastName?.[0] || ""}`.toUpperCase() || "MS";
}

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const { t, language, cycleLanguage } = useLanguage();
  const { theme, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  if (!user) return null;

  const items = navByRole[user.role] || [];
  const current = items.find((item) => location.pathname.startsWith(item.to));
  const profileBase =
    user.role === "ADMIN_RH"
      ? "/admin/profile"
      : user.role === "ENCADREUR"
      ? "/encadreur/profile"
      : "/student/profile";

  return (
    <div className="shell">
      <aside className="shell-sidebar">
        <NavLink to="/" className="brand-block">
          <span className="brand-mark app-logo-mark">
            <Layers size={22} />
          </span>
          <span>
            <strong>{t("app_name")}</strong>
            <p>{t("brand_subtitle")}</p>
          </span>
        </NavLink>

        <nav className="nav-list">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `nav-item${isActive ? " active" : ""}`
                }
              >
                <Icon size={18} />
                <span>{t(item.labelKey)}</span>
              </NavLink>
            );
          })}
        </nav>
      </aside>

      <div className="shell-main">
        <header className="shell-header">
          <div>
            <p className="eyebrow">{roleLabels[user.role]}</p>
            <h1>{current ? t(current.labelKey) : t("dashboard")}</h1>
          </div>
          <div className="header-actions">
            <button
              className="button button-ghost icon-text"
              onClick={cycleLanguage}
            >
              <Languages size={18} />
              {language.toUpperCase()}
            </button>
            <button
              className="button button-ghost icon-text"
              onClick={toggleTheme}
              title={theme === "dark" ? t("light_mode") : t("dark_mode")}
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <NotificationsDropdown />
            <div
              className="user-pill clickable"
              onClick={() => navigate(profileBase)}
              title={t("my_profile")}
            >
              <span className="avatar">
                {initials(user.firstName, user.lastName)}
              </span>
              <div>
                <strong>
                  {user.firstName} {user.lastName}
                </strong>
                <p>{roleLabels[user.role]}</p>
              </div>
            </div>
            <button
              className="button button-ghost icon-text"
              onClick={async () => {
                await logout();
                navigate("/login");
              }}
            >
              <LogOut size={18} />
              {t("logout")}
            </button>
          </div>
        </header>
        <main className="page-content page-fade">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
