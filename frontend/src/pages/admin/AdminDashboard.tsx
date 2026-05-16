import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
  Briefcase,
  CheckCircle,
  FileCheck2,
  Inbox,
  LayoutDashboard,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
  StatusBadge,
} from "../../components/AppPrimitives";
import { adminService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

function DashStat({ label, value, icon, tone = "default" }: any) {
  const toneMap: Record<string, string> = {
    default: "",
    success: "stat-green",
    info: "stat-blue",
    warning: "stat-amber",
    accent: "stat-violet",
  };
  return (
    <Card className={`stat-card ${toneMap[tone] || ""}`}>
      <div className="stat-header">
        <span className="stat-label">{label}</span>
        <div className="stat-icon">{icon}</div>
      </div>
      <div className="stat-value">{value}</div>
    </Card>
  );
}

function InfoBanner({ icon, title, description, tone = "blue" }: any) {
  return (
    <div className={`info-banner ${tone}`}>
      {icon}
      <div>
        <p className="font-semibold" style={{ color: "var(--text-main)" }}>
          {title}
        </p>
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          {description}
        </p>
      </div>
    </div>
  );
}

function FeatureChip({ icon, label }: any) {
  return (
    <div className="feature-chip">
      {icon}
      {label}
    </div>
  );
}

export default function AdminDashboard() {
  const { t } = useLanguage();
  const [stats, setStats] = useState<any>(null);
  const [requests, setRequests] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      adminService.getStats(),
      adminService.getStudentRequests(),
      adminService.getAssignments(),
      adminService.getOffers(),
    ])
      .then(([statsPayload, requestRows, assignmentRows, offerRows]) => {
        setStats(statsPayload);
        setRequests(requestRows || []);
        setAssignments(assignmentRows || []);
        setOffers(offerRows || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <LoadingState label={t("loading")} />;
  }

  const approvedRequests = requests.filter(
    (item) => item.status === "approved",
  );
  const unassignedCount = Math.max(
    approvedRequests.length - assignments.length,
    0,
  );
  const activeOffers = offers.filter((o) => o.status === "active").length;

  return (
    <>
      {/* Control Center + SLA */}
      <div className="dash-grid-2-1">
        <Card>
          <div className="control-center">
            <div>
              <h3 className="font-bold" style={{ color: "var(--text-main)" }}>
                {t("control_center")}
              </h3>
              <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                {t("quick_actions")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/admin/offers" className="btn-ghost btn-sm">
                {t("new_offer")}
              </Link>
              <Link to="/admin/requests" className="btn-ghost btn-sm">
                {t("process_applications")}
              </Link>
            </div>
          </div>
        </Card>

        <Card>
          <h3 className="font-bold mb-3" style={{ color: "var(--text-main)" }}>
            {t("sla_title")}
          </h3>
          <div className="progress-bar">
            <div className="progress-fill green" style={{ width: "84%" }} />
          </div>
          <p
            className="text-xs mt-2"
            style={{ color: "var(--text-secondary)" }}
          >
            84% {t("sla_desc")}
          </p>
        </Card>
      </div>

      {/* Stat Cards */}
      <div className="stats-grid">
        <Link to="/admin/offers" style={{ textDecoration: "none" }}>
          <DashStat
            label={t("active_offers")}
            value={activeOffers}
            icon={<Briefcase size={20} />}
            tone="success"
          />
        </Link>
        <Link to="/admin/encadreurs" style={{ textDecoration: "none" }}>
          <DashStat
            label={t("supervisors")}
            value={stats?.usersByRole?.ENCADREUR || 0}
            icon={<Users size={20} />}
            tone="info"
          />
        </Link>
        <Link to="/admin/requests" style={{ textDecoration: "none" }}>
          <DashStat
            label={t("applications")}
            value={stats?.totalApplications || requests.length}
            icon={<Inbox size={20} />}
            tone="warning"
          />
        </Link>
        <Link to="/admin/assignments" style={{ textDecoration: "none" }}>
          <DashStat
            label={t("in_internship")}
            value={stats?.internsInStage || assignments.length}
            icon={<UserCheck size={20} />}
            tone="accent"
          />
        </Link>
      </div>

      {/* Recent Applications + Deadlines */}
      <div className="dash-grid-2-1">
        <PageSection
          title={t("recent_applications")}
          description={t("recent_apps_desc")}
        >
          {requests.length === 0 ? (
            <EmptyState
              title={t("no_requests")}
              description={t("requests_appear_here")}
            />
          ) : (
            <Card>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t("candidate")}</th>
                      <th>{t("specialty")}</th>
                      <th>{t("date")}</th>
                      <th>{t("status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.slice(0, 6).map((row) => (
                      <tr key={row.id}>
                        <td className="font-medium">{row.requester}</td>
                        <td>{row.specialty || "-"}</td>
                        <td>{String(row.date || "").slice(0, 10)}</td>
                        <td>
                          <StatusBadge value={row.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Link to="/admin/requests" className="card-footer-link">
                {t("requests")} &rarr;
              </Link>
            </Card>
          )}
        </PageSection>

        <PageSection title={t("upcoming")} description={t("upcoming_desc")}>
          <div className="deadline-stack">
            <Link
              to="/admin/assignments"
              className="deadline-item"
              style={{ textDecoration: "none", color: "inherit" }}
            >
              <div
                className="deadline-icon"
                style={{ background: "rgba(239,68,68,0.1)" }}
              >
                <FileCheck2 size={20} style={{ color: "#ef4444" }} />
              </div>
              <div>
                <h4 className="font-medium">
                  {unassignedCount} {t("unassigned_students")}
                </h4>
                <p
                  className="text-sm"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {t("create_assignments_hint")}
                </p>
                <p
                  className="text-xs mt-1 font-semibold"
                  style={{ color: "#ef4444" }}
                >
                  {t("action_required")}
                </p>
              </div>
            </Link>
            <Link
              to="/admin/users"
              className="deadline-item"
              style={{ textDecoration: "none", color: "inherit" }}
            >
              <div
                className="deadline-icon"
                style={{ background: "var(--secondary-soft)" }}
              >
                <Users size={20} style={{ color: "var(--secondary-light)" }} />
              </div>
              <div>
                <h4 className="font-medium">
                  {stats?.pendingUsers || 0} {t("pending_accounts")}
                </h4>
                <p
                  className="text-sm"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {t("validation_required_hint")}
                </p>
                <p
                  className="text-xs mt-1 font-semibold"
                  style={{ color: "var(--secondary-light)" }}
                >
                  {t("to_process")}
                </p>
              </div>
            </Link>
          </div>
        </PageSection>
      </div>

      {/* Info Banners */}
      <div className="dash-grid-3">
        <InfoBanner
          icon={<Inbox size={20} />}
          title={`${requests.length} ${t("new_requests_banner")}`}
          description={t("prioritize_hint")}
          tone="blue"
        />
        <InfoBanner
          icon={<Users size={20} />}
          title={`${stats?.usersByRole?.ENCADREUR || 0} ${t("supervisors")}`}
          description={t("balance_hint")}
          tone="amber"
        />
        <InfoBanner
          icon={<ShieldCheck size={20} />}
          title={`${stats?.activeUsers || 0} ${t("active_users")}`}
          description={t("stats_available")}
          tone="blue"
        />
      </div>

      {/* Feature Grid */}
      <PageSection
        title={t("admin_features")}
        description={t("all_features_desc")}
      >
        <Card>
          <div className="feature-grid-15">
            <FeatureChip
              icon={<LayoutDashboard size={16} />}
              label={t("feat_control")}
            />
            <FeatureChip
              icon={<Briefcase size={16} />}
              label={t("feat_offers")}
            />
            <FeatureChip icon={<Inbox size={16} />} label={t("feat_apps")} />
            <FeatureChip
              icon={<Users size={16} />}
              label={t("feat_supervisors")}
            />
            <FeatureChip
              icon={<FileCheck2 size={16} />}
              label={t("feat_conventions")}
            />
            <FeatureChip
              icon={<BarChart3 size={16} />}
              label={t("feat_stats")}
            />
            <FeatureChip
              icon={<CheckCircle size={16} />}
              label={t("feat_users")}
            />
            <FeatureChip
              icon={<ShieldCheck size={16} />}
              label={t("feat_notif")}
            />
            <FeatureChip
              icon={<FileCheck2 size={16} />}
              label={t("feat_exports")}
            />
            <FeatureChip
              icon={<CheckCircle size={16} />}
              label={t("feat_tasks")}
            />
            <FeatureChip
              icon={<CheckCircle size={16} />}
              label={t("feat_settings")}
            />
            <FeatureChip
              icon={<ShieldCheck size={16} />}
              label={t("feat_access")}
            />
            <FeatureChip
              icon={<CheckCircle size={16} />}
              label={t("feat_planning")}
            />
            <FeatureChip
              icon={<CheckCircle size={16} />}
              label={t("feat_sla")}
            />
            <FeatureChip
              icon={<CheckCircle size={16} />}
              label={t("feat_batch")}
            />
          </div>
        </Card>
      </PageSection>
    </>
  );
}
