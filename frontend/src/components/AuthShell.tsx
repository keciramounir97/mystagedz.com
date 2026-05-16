import React, { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Clock, Languages, Layers, Moon, ShieldCheck, Sun, Users } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import { useTheme } from "../contexts/ThemeContext";

type AuthShellProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Optional footer rendered below the form (switch link, demo, etc.) */
  footer?: ReactNode;
};

const FALLBACKS: Record<string, string> = {
  app_name: "MyStageDZ",
  auth_brand_title: "Votre passerelle vers le monde professionnel",
  auth_brand_desc:
    "Accédez à votre espace pour gérer vos demandes de stage, suivre votre progression et communiquer avec votre encadreur.",
  auth_feature_1: "Données sécurisées et protégées",
  auth_feature_2: "Suivi en temps réel 24/7",
  auth_feature_3: "+500 stagiaires accompagnés",
};

function tr(t: (k: string) => string, key: string) {
  const value = t(key);
  return value === key ? FALLBACKS[key] || value : value;
}

export default function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  const { t, language, cycleLanguage } = useLanguage();
  const { theme, toggle } = useTheme();

  return (
    <div className="auth-page auth-pro">
      <div className="auth-bg" aria-hidden="true">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
      </div>

      <div className="auth-controls">
        <button
          type="button"
          className="ctrl-btn"
          onClick={toggle}
          aria-label="Toggle theme"
          title="Toggle theme"
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button
          type="button"
          className="ctrl-btn lang-btn"
          onClick={cycleLanguage}
          aria-label="Change language"
        >
          <Languages size={14} />
          {language.toUpperCase()}
        </button>
      </div>

      <div className="auth-split">
        <aside className="auth-brand">
          <Link to="/" className="brand-logo">
            <span className="logo-icon">
              <Layers size={22} color="#fff" />
            </span>
            <span className="logo-text">{tr(t, "app_name")}</span>
          </Link>
          <h2 className="brand-title">{tr(t, "auth_brand_title")}</h2>
          <p className="brand-desc">{tr(t, "auth_brand_desc")}</p>
          <div className="brand-features">
            <div className="brand-feature">
              <span className="feature-dot"><ShieldCheck size={16} /></span>
              <span>{tr(t, "auth_feature_1")}</span>
            </div>
            <div className="brand-feature">
              <span className="feature-dot"><Clock size={16} /></span>
              <span>{tr(t, "auth_feature_2")}</span>
            </div>
            <div className="brand-feature">
              <span className="feature-dot"><Users size={16} /></span>
              <span>{tr(t, "auth_feature_3")}</span>
            </div>
          </div>
        </aside>

        <section className="auth-form-panel">
          <h1 className="form-title">{title}</h1>
          {subtitle && <p className="form-subtitle">{subtitle}</p>}
          {children}
          {footer}
        </section>
      </div>
    </div>
  );
}
