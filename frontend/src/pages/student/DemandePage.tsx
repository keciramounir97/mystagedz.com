import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  Card,
  LoadingState,
  PageSection,
  StatusBadge,
} from "../../components/AppPrimitives";
import { studentService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

const emptyForm = {
  phone: "",
  university: "",
  specialty: "",
  academicYear: "",
  internshipType: "",
  startDate: "",
  endDate: "",
  documentsRequired: 4,
};

export default function DemandePage() {
  const { t } = useLanguage();
  const [form, setForm] = useState<any>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [currentStatus, setCurrentStatus] = useState<string>("draft");

  useEffect(() => {
    studentService
      .getRequest()
      .then((payload) => {
        if (payload) {
          setForm({
            phone: payload.phone || "",
            university: payload.university || "",
            specialty: payload.specialty || "",
            academicYear: payload.academicYear || "",
            internshipType: payload.internshipType || "",
            startDate: payload.startDate || "",
            endDate: payload.endDate || "",
            documentsRequired: payload.documentsRequired || 4,
          });
          setCurrentStatus(payload.status || "draft");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response: any = await studentService.saveRequest(form);
      setCurrentStatus(response.status || "submitted");
      toast.success(t("request_saved"));
    } catch (error: any) {
      toast.error(error?.message || t("unable_save_request"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingState label={t("loading_request")} />;
  }

  return (
    <PageSection title={t("my_request")} description={t("my_request_desc")}>
      <Card>
        <div className="detail-grid">
          <div>
            <strong>{t("current_status")}</strong>
            <p className="muted">{t("status_updates_desc")}</p>
          </div>
          <StatusBadge value={currentStatus} />
        </div>
        <form className="stack-form" onSubmit={submit}>
          <div className="form-grid two-columns">
            <label className="field">
              <span>{t("phone")}</span>
              <input
                value={form.phone}
                onChange={(event) =>
                  setForm({ ...form, phone: event.target.value })
                }
                required
              />
            </label>
            <label className="field">
              <span>{t("university")}</span>
              <input
                value={form.university}
                onChange={(event) =>
                  setForm({ ...form, university: event.target.value })
                }
                required
              />
            </label>
          </div>
          <div className="form-grid two-columns">
            <label className="field">
              <span>{t("specialty")}</span>
              <input
                value={form.specialty}
                onChange={(event) =>
                  setForm({ ...form, specialty: event.target.value })
                }
                required
              />
            </label>
            <label className="field">
              <span>{t("academic_year")}</span>
              <input
                value={form.academicYear}
                onChange={(event) =>
                  setForm({ ...form, academicYear: event.target.value })
                }
                required
              />
            </label>
          </div>
          <div className="form-grid two-columns">
            <label className="field">
              <span>{t("internship_type")}</span>
              <input
                value={form.internshipType}
                onChange={(event) =>
                  setForm({ ...form, internshipType: event.target.value })
                }
                required
              />
            </label>
            <label className="field">
              <span>{t("required_documents")}</span>
              <input
                type="number"
                min={1}
                value={form.documentsRequired}
                onChange={(event) =>
                  setForm({
                    ...form,
                    documentsRequired: Number(event.target.value),
                  })
                }
                required
              />
            </label>
          </div>
          <div className="form-grid two-columns">
            <label className="field">
              <span>{t("start_date")}</span>
              <input
                type="date"
                value={form.startDate}
                onChange={(event) =>
                  setForm({ ...form, startDate: event.target.value })
                }
                required
              />
            </label>
            <label className="field">
              <span>{t("end_date")}</span>
              <input
                type="date"
                value={form.endDate}
                onChange={(event) =>
                  setForm({ ...form, endDate: event.target.value })
                }
                required
              />
            </label>
          </div>
          <button className="button button-primary" disabled={saving}>
            {saving ? t("saving") : t("save_request")}
          </button>
        </form>
      </Card>
    </PageSection>
  );
}
