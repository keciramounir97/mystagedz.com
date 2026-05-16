import React, { useState } from "react";
import toast from "react-hot-toast";
import {
  Globe,
  Moon,
  Palette,
  Save,
  Sun,
  User,
} from "lucide-react";
import { Card, PageSection, StatusBadge } from "../components/AppPrimitives";
import { useAuth } from "../contexts/AuthContext";
import { useLanguage, Language } from "../contexts/LanguageContext";
import { useTheme } from "../contexts/ThemeContext";
import { authService } from "../lib/services";
import { roleLabels } from "../lib/roles";

export default function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const { theme, toggle } = useTheme();

  const [form, setForm] = useState({
    firstName: user?.firstName || "",
    lastName: user?.lastName || "",
    username: user?.username || "",
  });
  const [saving, setSaving] = useState(false);

  const initials =
    (user?.firstName?.[0] || "") + (user?.lastName?.[0] || "");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await authService.updateProfile(form);
      await refreshProfile();
      toast.success(t("save"));
    } catch (error: any) {
      toast.error(error?.message || "Unable to update profile");
    } finally {
      setSaving(false);
    }
  };

  const languages: { code: Language; label: string }[] = [
    { code: "fr", label: "Fran\u00e7ais" },
    { code: "en", label: "English" },
    { code: "ar", label: "\u0627\u0644\u0639\u0631\u0628\u064a\u0629" },
  ];

  return (
    <div className="profile-page">
      <PageSection title={t("my_profile")} description={t("profile_subtitle")}>
        {/* Avatar + quick info */}
        <Card className="profile-hero-card">
          <div className="profile-hero">
            <div className="profile-avatar-lg">{initials || "?"}</div>
            <div className="profile-hero-info">
              <h2>
                {user?.firstName} {user?.lastName}
              </h2>
              <p className="muted">{user?.email}</p>
              <div className="profile-badges">
                <StatusBadge value={user?.role ? roleLabels[user.role] : ""} />
                <StatusBadge value={user?.isActive ? "active" : "inactive"} />
              </div>
            </div>
          </div>
        </Card>

        {/* Account info form */}
        <Card>
          <div className="card-title-row">
            <User size={16} />
            <strong>{t("account_info")}</strong>
          </div>
          <form className="stack-form" onSubmit={submit}>
            <div className="form-grid two-columns">
              <label className="field">
                <span>{t("first_name")}</span>
                <input
                  value={form.firstName}
                  onChange={(e) =>
                    setForm({ ...form, firstName: e.target.value })
                  }
                />
              </label>
              <label className="field">
                <span>{t("last_name")}</span>
                <input
                  value={form.lastName}
                  onChange={(e) =>
                    setForm({ ...form, lastName: e.target.value })
                  }
                />
              </label>
            </div>
            <label className="field">
              <span>{t("username")}</span>
              <input
                value={form.username}
                onChange={(e) =>
                  setForm({ ...form, username: e.target.value })
                }
              />
            </label>
            <label className="field">
              <span>{t("email")}</span>
              <input value={user?.email || ""} disabled />
            </label>
            <label className="field">
              <span>{t("role")}</span>
              <input
                value={user?.role ? roleLabels[user.role] : ""}
                disabled
              />
            </label>
            <button className="button button-primary" disabled={saving}>
              <Save size={14} />
              {saving ? t("loading") : t("save")}
            </button>
          </form>
        </Card>

        {/* Appearance */}
        <Card>
          <div className="card-title-row">
            <Palette size={16} />
            <strong>{t("appearance")}</strong>
          </div>

          <div className="appearance-section">
            <div className="appearance-row">
              <div className="appearance-label">
                <Globe size={16} />
                <div>
                  <strong>{t("choose_language")}</strong>
                  <p className="muted">{t("language")}</p>
                </div>
              </div>
              <div className="lang-pills">
                {languages.map((l) => (
                  <button
                    key={l.code}
                    className={`lang-pill ${language === l.code ? "active" : ""}`}
                    onClick={() => setLanguage(l.code)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="appearance-row">
              <div className="appearance-label">
                {theme === "dark" ? <Moon size={16} /> : <Sun size={16} />}
                <div>
                  <strong>{t("choose_theme")}</strong>
                  <p className="muted">
                    {theme === "dark" ? t("dark_mode") : t("light_mode")}
                  </p>
                </div>
              </div>
              <button className="theme-toggle-btn" onClick={toggle}>
                <div className={`theme-toggle-track ${theme}`}>
                  <div className="theme-toggle-thumb">
                    {theme === "dark" ? <Moon size={12} /> : <Sun size={12} />}
                  </div>
                </div>
              </button>
            </div>
          </div>
        </Card>
      </PageSection>
    </div>
  );
}
