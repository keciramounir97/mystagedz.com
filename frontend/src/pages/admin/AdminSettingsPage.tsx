import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  Card,
  LoadingState,
  PageSection,
} from "../../components/AppPrimitives";
import { adminService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

export default function AdminSettingsPage() {
  const { t } = useLanguage();
  const [form, setForm] = useState({
    platformName: "StageHub",
    supportEmail: "",
    slaHours: 72,
    defaultLanguage: "fr",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminService
      .getSettings()
      .then((payload) =>
        setForm({
          platformName: payload.platformName || "StageHub",
          supportEmail: payload.supportEmail || "",
          slaHours: payload.slaHours || 72,
          defaultLanguage: payload.defaultLanguage || "fr",
        }),
      )
      .finally(() => setLoading(false));
  }, []);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await adminService.updateSettings(form);
      toast.success(t("settings_updated"));
    } catch (error: any) {
      toast.error(error?.message || t("unable_update_settings"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingState label={t("loading_settings")} />;
  }

  return (
    <PageSection
      title={t("platform_settings")}
      description={t("platform_settings_desc")}
    >
      <Card>
        <form className="stack-form" onSubmit={save}>
          <label className="field">
            <span>{t("platform_name")}</span>
            <input
              value={form.platformName}
              onChange={(event) =>
                setForm({ ...form, platformName: event.target.value })
              }
              required
            />
          </label>
          <label className="field">
            <span>{t("support_email")}</span>
            <input
              type="email"
              value={form.supportEmail}
              onChange={(event) =>
                setForm({ ...form, supportEmail: event.target.value })
              }
              required
            />
          </label>
          <div className="form-grid two-columns">
            <label className="field">
              <span>{t("sla_hours")}</span>
              <input
                type="number"
                value={form.slaHours}
                onChange={(event) =>
                  setForm({ ...form, slaHours: Number(event.target.value) })
                }
                required
              />
            </label>
            <label className="field">
              <span>{t("default_language")}</span>
              <select
                value={form.defaultLanguage}
                onChange={(event) =>
                  setForm({ ...form, defaultLanguage: event.target.value })
                }
              >
                <option value="fr">{t("french")}</option>
                <option value="en">{t("english")}</option>
                <option value="ar">{t("arabic")}</option>
              </select>
            </label>
          </div>
          <button className="button button-primary" disabled={saving}>
            {saving ? t("saving") : t("save")}
          </button>
        </form>
      </Card>
    </PageSection>
  );
}
