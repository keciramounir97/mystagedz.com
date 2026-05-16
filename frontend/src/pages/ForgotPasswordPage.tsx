import React, { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft, ArrowRight, Mail } from "lucide-react";
import AuthShell from "../components/AuthShell";
import { authService } from "../lib/services";
import { useLanguage } from "../contexts/LanguageContext";

export default function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    try {
      await authService.resetPassword(email);
      toast.success(
        "Si l'email existe, un lien de réinitialisation a été envoyé.",
      );
      setEmail("");
    } catch (error: any) {
      toast.error(
        error?.message || "Impossible de demander la réinitialisation.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={t("forgot_password")}
      subtitle={t("forgot_subtitle")}
      footer={
        <div className="auth-switch">
          <Link to="/login" className="auth-back">
            <ArrowLeft size={16} />
            {t("sign_in")}
          </Link>
        </div>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <div className="neu-input-group">
          <label htmlFor="reset-email">Email</label>
          <div className="neu-input-wrap">
            <Mail size={16} className="input-icon" />
            <input
              id="reset-email"
              type="email"
              className="neu-input"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              placeholder="nom@exemple.com"
            />
          </div>
        </div>

        <button type="submit" className="auth-submit" disabled={loading}>
          {loading ? <span className="spinner" /> : <ArrowRight size={16} />}
          {loading ? "..." : "Envoyer le lien"}
        </button>
      </form>
    </AuthShell>
  );
}
