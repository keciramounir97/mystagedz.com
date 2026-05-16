import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowRight,
  AtSign,
  BadgeCheck,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import AuthShell from "../components/AuthShell";
import { Role, useAuth } from "../contexts/AuthContext";
import { useLanguage } from "../contexts/LanguageContext";

export default function RegisterPage() {
  const { register } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
    role: "STUDENT" as Role,
  });

  const onChange =
    (field: keyof typeof form) =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
    };

  const passwordMismatch = useMemo(
    () =>
      form.confirmPassword.length > 0 && form.password !== form.confirmPassword,
    [form.password, form.confirmPassword],
  );

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (passwordMismatch) {
      toast.error("Les mots de passe ne correspondent pas.");
      return;
    }

    setLoading(true);
    try {
      await register(form);
      toast.success("Compte créé. Validation RH en attente.");
      navigate("/login");
    } catch (error: any) {
      toast.error(error?.message || "Inscription échouée.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={t("register")}
      subtitle={t("register_subtitle")}
      footer={
        <div className="auth-switch">
          <span>{t("already_account")}</span>
          <Link to="/login">{t("sign_in")}</Link>
        </div>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <div className="auth-grid">
          <div className="neu-input-group">
            <label htmlFor="firstName">Prénom</label>
            <div className="neu-input-wrap">
              <User size={16} className="input-icon" />
              <input
                id="firstName"
                className="neu-input"
                value={form.firstName}
                onChange={onChange("firstName")}
                required
                placeholder="Amine"
              />
            </div>
          </div>
          <div className="neu-input-group">
            <label htmlFor="lastName">Nom</label>
            <div className="neu-input-wrap">
              <User size={16} className="input-icon" />
              <input
                id="lastName"
                className="neu-input"
                value={form.lastName}
                onChange={onChange("lastName")}
                required
                placeholder="Benali"
              />
            </div>
          </div>
        </div>

        <div className="auth-grid">
          <div className="neu-input-group">
            <label htmlFor="username">Identifiant</label>
            <div className="neu-input-wrap">
              <AtSign size={16} className="input-icon" />
              <input
                id="username"
                className="neu-input"
                value={form.username}
                onChange={onChange("username")}
                required
                placeholder="amine.b"
              />
            </div>
          </div>
          <div className="neu-input-group">
            <label htmlFor="role">Rôle</label>
            <div className="neu-input-wrap">
              <BadgeCheck size={16} className="input-icon" />
              <input
                id="role"
                className="neu-input"
                value={t("role_student")}
                disabled
                readOnly
              />
            </div>
          </div>
        </div>

        <div className="neu-input-group">
          <label htmlFor="email">Email</label>
          <div className="neu-input-wrap">
            <Mail size={16} className="input-icon" />
            <input
              id="email"
              type="email"
              className="neu-input"
              value={form.email}
              onChange={onChange("email")}
              required
              placeholder="nom@exemple.com"
            />
          </div>
        </div>

        <div className="auth-grid">
          <div className="neu-input-group">
            <label htmlFor="password">Mot de passe</label>
            <div className="neu-input-wrap">
              <Lock size={16} className="input-icon" />
              <input
                id="password"
                type="password"
                className="neu-input"
                value={form.password}
                onChange={onChange("password")}
                required
                minLength={6}
                placeholder="••••••••"
              />
            </div>
          </div>
          <div className="neu-input-group">
            <label htmlFor="confirmPassword">Confirmer</label>
            <div className="neu-input-wrap">
              <ShieldCheck size={16} className="input-icon" />
              <input
                id="confirmPassword"
                type="password"
                className="neu-input"
                value={form.confirmPassword}
                onChange={onChange("confirmPassword")}
                required
                placeholder="••••••••"
                style={{
                  borderColor: passwordMismatch ? "var(--danger)" : undefined,
                }}
              />
            </div>
          </div>
        </div>

        {passwordMismatch && (
          <p
            style={{
              color: "var(--danger)",
              fontSize: "0.78rem",
              margin: "0 0 0.4rem",
            }}
          >
            Les mots de passe ne correspondent pas.
          </p>
        )}

        <button
          type="submit"
          className="auth-submit"
          disabled={loading || passwordMismatch}
        >
          {loading ? <span className="spinner" /> : <ArrowRight size={16} />}
          {loading ? "..." : t("create_account")}
        </button>
      </form>
    </AuthShell>
  );
}
