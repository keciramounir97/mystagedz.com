import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowRight, Lock, Mail } from "lucide-react";
import AuthShell from "../components/AuthShell";
import { useAuth } from "../contexts/AuthContext";
import { useLanguage } from "../contexts/LanguageContext";
import { roleHome } from "../lib/roles";

const DEMO_ACCOUNTS =
  (import.meta as any).env?.VITE_ENABLE_DEMO === "true"
    ? [
        { label: "Stagiaire", email: "stagiaire@at.dz", password: "stagiaire" },
        { label: "Encadreur", email: "encadreur@at.dz", password: "encadreur" },
        { label: "Admin RH", email: "admin@at.dz", password: "admin" },
      ]
    : [];

export default function LoginPage() {
  const { login } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const from = (location.state as any)?.from?.pathname;

  const submit = async (mail: string, pass: string) => {
    setLoading(true);
    try {
      const user = await login(mail, pass);
      toast.success(`${t("login")} ✓`);
      navigate(from || roleHome[user.role], { replace: true });
    } catch (error: any) {
      toast.error(error?.message || "Identifiants invalides.");
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void submit(email, password);
  };

  const fillDemo = (mail: string, pass: string) => {
    setEmail(mail);
    setPassword(pass);
  };

  return (
    <AuthShell
      title={t("login")}
      subtitle={t("login_subtitle")}
      footer={
        <>
          <div className="auth-switch">
            <span>{t("no_account")}</span>
            <Link to="/register">{t("create_account")}</Link>
          </div>
          {DEMO_ACCOUNTS.length > 0 && (
            <div className="auth-demo">
              <div className="demo-label">Comptes de démo</div>
              <div className="demo-btns">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    type="button"
                    key={account.email}
                    className="demo-btn"
                    onClick={() => fillDemo(account.email, account.password)}
                  >
                    {account.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <div className="neu-input-group">
          <label htmlFor="login-email">
            {t("email") === "email" ? "Email" : t("email")}
          </label>
          <div className="neu-input-wrap">
            <Mail size={16} className="input-icon" />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              className="neu-input"
              placeholder="nom@exemple.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
        </div>

        <div className="neu-input-group">
          <div className="auth-row">
            <label htmlFor="login-password">
              {t("password") === "password" ? "Mot de passe" : t("password")}
            </label>
            <Link to="/forgot-password" className="auth-forgot">
              {t("forgot_password")}
            </Link>
          </div>
          <div className="neu-input-wrap">
            <Lock size={16} className="input-icon" />
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              className="neu-input"
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
        </div>

        <button type="submit" className="auth-submit" disabled={loading}>
          {loading ? <span className="spinner" /> : <ArrowRight size={16} />}
          {loading ? "..." : t("sign_in")}
        </button>
      </form>
    </AuthShell>
  );
}
