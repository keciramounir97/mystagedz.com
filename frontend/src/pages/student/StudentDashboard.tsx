import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FileCheck2,
  FileText,
  MessageSquare,
  User,
  CheckCircle2,
  Clock,
  AlertCircle,
  Upload,
  BarChart3,
  Award,
  ArrowRight,
} from "lucide-react";
import {
  Card,
  EmptyState,
  LoadingState,
  StatusBadge,
} from "../../components/AppPrimitives";
import { studentService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

const statusStepIcon = (status: string) => {
  if (status === "done" || status === "approved" || status === "completed")
    return <CheckCircle2 size={16} className="step-done" />;
  if (status === "pending" || status === "submitted" || status === "review")
    return <Clock size={16} className="step-pending" />;
  return <AlertCircle size={16} className="step-draft" />;
};

export default function StudentDashboard() {
  const { t } = useLanguage();
  const [d, setD] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    studentService
      .getDashboard()
      .then((payload) => setD(payload))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label={t("loading")} />;

  const docsProgress = d
    ? Math.min(
        100,
        Math.round(
          ((d.documentsUploaded || 0) / (d.documentsRequired || 4)) * 100,
        ),
      )
    : 0;

  const steps = [
    { label: t("account_created"), status: "done" },
    {
      label: t("request_submitted"),
      status:
        d?.requestStatus === "draft" ? "draft" : d?.requestStatus || "draft",
    },
    {
      label: t("docs_uploaded"),
      status:
        docsProgress >= 100 ? "done" : docsProgress > 0 ? "pending" : "draft",
    },
    {
      label: t("supervisor_assigned"),
      status: d?.assignedSupervisor ? "done" : "draft",
    },
    {
      label: t("final_report_step"),
      status:
        d?.latestReportStatus === "submitted" ||
        d?.latestReportStatus === "approved"
          ? "done"
          : "draft",
    },
  ];

  return (
    <div className="student-dash">
      {/* ── stat cards ── */}
      <div className="dash-grid-4">
        <Card className="stat-card stat-blue">
          <div className="stat-header">
            <span className="stat-label">{t("request_status")}</span>
            <div className="stat-icon">
              <FileCheck2 size={16} />
            </div>
          </div>
          <strong className="stat-value">{d?.requestStatus || "draft"}</strong>
          <Link to="/student/request" className="stat-link">
            {t("view_request")} <ArrowRight size={12} />
          </Link>
        </Card>

        <Card className="stat-card stat-green">
          <div className="stat-header">
            <span className="stat-label">{t("documents")}</span>
            <div className="stat-icon">
              <Upload size={16} />
            </div>
          </div>
          <strong className="stat-value">
            {d?.documentsUploaded || 0} / {d?.documentsRequired || 4}
          </strong>
          <div className="progress-bar" style={{ marginTop: 8 }}>
            <div
              className="progress-fill green"
              style={{ width: `${docsProgress}%` }}
            />
          </div>
        </Card>

        <Card className="stat-card stat-amber">
          <div className="stat-header">
            <span className="stat-label">{t("report_status")}</span>
            <div className="stat-icon">
              <FileText size={16} />
            </div>
          </div>
          <strong className="stat-value">
            {d?.latestReportStatus || "draft"}
          </strong>
          <Link to="/student/report" className="stat-link">
            {t("upload_report")} <ArrowRight size={12} />
          </Link>
        </Card>

        <Card className="stat-card stat-violet">
          <div className="stat-header">
            <span className="stat-label">{t("messages")}</span>
            <div className="stat-icon">
              <MessageSquare size={16} />
            </div>
          </div>
          <strong className="stat-value">
            {d?.unreadMessages || 0} {t("unread_messages")}
          </strong>
          <Link to="/student/messages" className="stat-link">
            {t("open_chat")} <ArrowRight size={12} />
          </Link>
        </Card>
      </div>

      {/* ── progress timeline + supervisor ── */}
      <div className="dash-grid-2-1">
        <Card>
          <div className="card-title-row">
            <BarChart3 size={16} />
            <strong>{t("your_progress")}</strong>
          </div>
          <div className="progress-timeline">
            {steps.map((step, idx) => (
              <div key={idx} className="timeline-step">
                <div className="timeline-dot-wrap">
                  {statusStepIcon(step.status)}
                  {idx < steps.length - 1 && (
                    <div
                      className={`timeline-line ${
                        step.status === "done" ? "done" : ""
                      }`}
                    />
                  )}
                </div>
                <div className="timeline-label">
                  <span>{step.label}</span>
                  <StatusBadge value={step.status} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <div className="card-title-row">
            <User size={16} />
            <strong>{t("encadreur")}</strong>
          </div>
          {d?.assignedSupervisor ? (
            <div className="supervisor-card-body">
              <div className="supervisor-avatar">
                {(d.assignedSupervisor.fullName || "E")[0]}
              </div>
              <div>
                <strong>{d.assignedSupervisor.fullName || "Assigned"}</strong>
                <p className="muted">{d.assignedSupervisor.email || ""}</p>
                <StatusBadge value={d.assignedSupervisor.status || "active"} />
              </div>
            </div>
          ) : (
            <div className="supervisor-empty">
              <User size={32} />
              <p>{t("not_assigned")}</p>
              <span className="muted">{t("not_assigned_desc")}</span>
            </div>
          )}
        </Card>
      </div>

      {/* ── recent docs + feedback + messages ── */}
      <div className="dash-grid-3">
        <Card>
          <div className="card-title-row">
            <FileText size={16} />
            <strong>{t("recent_documents")}</strong>
          </div>
          {(d?.recentDocuments || []).length === 0 ? (
            <EmptyState
              title={t("no_docs")}
              description={t("upload_first_doc")}
            />
          ) : (
            <div className="mini-list">
              {(d.recentDocuments || [])
                .slice(0, 4)
                .map((doc: any, i: number) => (
                  <div key={i} className="mini-list-item">
                    <FileText size={14} />
                    <span>{doc.title}</span>
                    <StatusBadge value={doc.status} />
                  </div>
                ))}
            </div>
          )}
          <Link to="/student/documents" className="card-footer-link">
            {t("view_all_docs")} <ArrowRight size={12} />
          </Link>
        </Card>

        <Card>
          <div className="card-title-row">
            <Award size={16} />
            <strong>{t("feedback")}</strong>
          </div>
          {d?.latestFeedback ? (
            <div className="feedback-preview">
              <div className="feedback-score">
                {d.latestFeedback.score}
                <span>/20</span>
              </div>
              <p className="muted">{d.latestFeedback.notes || "No notes."}</p>
              <StatusBadge value={d.latestFeedback.status} />
            </div>
          ) : (
            <EmptyState
              title={t("no_feedback")}
              description={t("awaiting_review")}
            />
          )}
          <Link to="/student/notes" className="card-footer-link">
            {t("view_all_notes")} <ArrowRight size={12} />
          </Link>
        </Card>

        <Card>
          <div className="card-title-row">
            <MessageSquare size={16} />
            <strong>{t("recent_messages")}</strong>
          </div>
          {(d?.recentMessages || []).length === 0 ? (
            <EmptyState
              title={t("no_messages")}
              description={t("start_conversation")}
            />
          ) : (
            <div className="mini-list">
              {(d.recentMessages || []).slice(-3).map((msg: any, i: number) => (
                <div key={i} className="mini-list-item msg-preview">
                  <strong>{msg.author}</strong>
                  <span>{msg.message?.slice(0, 50)}</span>
                </div>
              ))}
            </div>
          )}
          <Link to="/student/messages" className="card-footer-link">
            {t("open_chat")} <ArrowRight size={12} />
          </Link>
        </Card>
      </div>
    </div>
  );
}
