import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
  StatusBadge,
} from "../../components/AppPrimitives";
import { studentService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

export default function RapportPage() {
  const { t } = useLanguage();
  const [reports, setReports] = useState<any[]>([]);
  const [form, setForm] = useState({
    title: "Final report",
    summary: "",
    comments: "",
    file: null as File | null,
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadReports = () => {
    setLoading(true);
    studentService
      .getReports()
      .then((rows) => setReports(rows || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadReports();
  }, []);

  const submitReport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.file) {
      toast.error(t("please_attach_report"));
      return;
    }
    setSubmitting(true);
    const payload = new FormData();
    payload.append("title", form.title);
    payload.append("summary", form.summary);
    payload.append("comments", form.comments);
    payload.append("reportFile", form.file);
    try {
      await studentService.uploadReport(payload);
      toast.success(t("report_submitted"));
      setForm({ title: "", summary: "", comments: "", file: null });
      loadReports();
    } catch (error: any) {
      toast.error(error?.message || t("unable_submit_report"));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingState label={t("loading_reports")} />;
  }

  return (
    <>
      <PageSection
        title={t("submit_final_report")}
        description={t("submit_final_report_desc")}
      >
        <Card>
          <form className="stack-form" onSubmit={submitReport}>
            <label className="field">
              <span>{t("report_title")}</span>
              <input
                value={form.title}
                onChange={(event) =>
                  setForm({ ...form, title: event.target.value })
                }
                required
              />
            </label>
            <label className="field">
              <span>{t("summary")}</span>
              <textarea
                value={form.summary}
                onChange={(event) =>
                  setForm({ ...form, summary: event.target.value })
                }
                rows={4}
              />
            </label>
            <label className="field">
              <span>{t("comments")}</span>
              <textarea
                value={form.comments}
                onChange={(event) =>
                  setForm({ ...form, comments: event.target.value })
                }
                rows={3}
              />
            </label>
            <label className="field">
              <span>{t("attach_report_file")}</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) =>
                  setForm({ ...form, file: event.target.files?.[0] || null })
                }
                required
              />
            </label>
            <button className="button button-primary" disabled={submitting}>
              {submitting ? t("submitting") : t("submit_report_btn")}
            </button>
          </form>
        </Card>
      </PageSection>

      <PageSection
        title={t("previous_submissions")}
        description={t("previous_submissions_desc")}
      >
        {reports.length === 0 ? (
          <EmptyState
            title={t("no_reports_yet")}
            description={t("submit_first_report")}
          />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("title")}</th>
                    <th>{t("status")}</th>
                    <th>{t("date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((report) => (
                    <tr key={report.id}>
                      <td>{report.title}</td>
                      <td>
                        <StatusBadge value={report.status} />
                      </td>
                      <td>{String(report.submittedAt || "").slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </PageSection>
    </>
  );
}
