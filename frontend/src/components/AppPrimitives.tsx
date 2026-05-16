import React from "react";
import { useLanguage } from "../contexts/LanguageContext";

export function PageSection({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="page-section">
      <div className="section-heading">
        <div>
          <h2>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        {actions ? <div className="section-actions">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`card ${className}`.trim()}>{children}</div>;
}

export function StatCard({
  label,
  value,
  tone = "default",
  helper,
}: {
  label: string;
  value: React.ReactNode;
  tone?: "default" | "success" | "warning" | "info";
  helper?: string;
}) {
  return (
    <Card className={`stat-card ${tone}`}>
      <p className="stat-label">{label}</p>
      <strong className="stat-value">{value}</strong>
      {helper ? <span className="stat-helper">{helper}</span> : null}
    </Card>
  );
}

export function StatusBadge({
  value,
}: {
  value: string | null | undefined;
}) {
  const normalized = String(value || "unknown").toLowerCase();
  const { t } = useLanguage();
  const tone =
    normalized.includes("approved") ||
    normalized.includes("active") ||
    normalized.includes("completed") ||
    normalized.includes("validated")
      ? "success"
      : normalized.includes("pending") ||
          normalized.includes("review") ||
          normalized.includes("draft")
        ? "warning"
        : normalized.includes("reject") || normalized.includes("inactive")
        ? "danger"
          : "info";

  const labelMap: Record<string, string> = {
    active: t("active"),
    inactive: t("inactive"),
    approved: t("approve"),
    rejected: t("reject"),
    pending: t("pending_account"),
    draft: t("status_draft"),
    submitted: t("status_submitted"),
    under_review: t("status_under_review"),
    review: t("status_under_review"),
    pending_review: t("status_under_review"),
    reviewed: t("status_reviewed"),
    accepted: t("status_accepted"),
    validated: t("status_validated"),
    completed: t("status_completed"),
    available: t("status_available"),
    uploaded: t("status_uploaded"),
  };

  return (
    <span className={`badge ${tone}`}>
      {labelMap[normalized] || String(value || "Unknown")}
    </span>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Card className="empty-state">
      <strong>{title}</strong>
      <p>{description}</p>
    </Card>
  );
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="loading-state">
      <div className="spinner" />
      <p>{label}</p>
    </div>
  );
}
