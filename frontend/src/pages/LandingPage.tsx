import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  Globe2,
  GraduationCap,
  Languages,
  Layers,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Moon,
  Network,
  Phone,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  Users,
} from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import { useTheme } from "../contexts/ThemeContext";
import { Role, useAuth } from "../contexts/AuthContext";
import { useReveal } from "../hooks/useReveal";
import { roleHome } from "../lib/roles";
import { publicSiteService } from "../lib/services";

const partnerLogos = [
  {
    nameKey: "partner_1_name",
    typeKey: "partner_1_type",
    src: "/assets/logo-partenaire_files/Logo_Algérie_Télécom.svg.png",
    icon: Briefcase,
  },
  {
    nameKey: "partner_2_name",
    typeKey: "partner_2_type",
    src: "/assets/logo-partenaire_files/MESRS_LOGO.svg",
    icon: ShieldCheck,
  },
  {
    nameKey: "partner_3_name",
    typeKey: "partner_3_type",
    src: "/assets/logo-partenaire_files/Logo_USTHB.svg.png",
    icon: GraduationCap,
  },
  {
    nameKey: "partner_4_name",
    typeKey: "partner_4_type",
    src: "/assets/logo-partenaire_files/Logo_ESI.svg.png",
    icon: Globe2,
  },
  {
    nameKey: "partner_5_name",
    typeKey: "partner_5_type",
    src: "/assets/logo-partenaire_files/Logo_ENSI.svg.png",
    icon: Users,
  },
];

const featureIcons = [
  FileCheck2,
  Users,
  MessageSquare,
  ShieldCheck,
  BarChart3,
  Network,
];

const featureStats = ["01", "02", "03", "04", "05", "06"];

function getRoleLabel(role: Role, t: (key: string) => string) {
  switch (role) {
    case "ADMIN_RH":
      return t("role_admin");
    case "ENCADREUR":
      return t("role_supervisor");
    default:
      return t("role_student");
  }
}

function getProfilePath(role: Role) {
  switch (role) {
    case "ADMIN_RH":
      return "/admin/profile";
    case "ENCADREUR":
      return "/encadreur/profile";
    default:
      return "/student/profile";
  }
}

export default function LandingPage() {
  const { t, language, cycleLanguage } = useLanguage();
  const { theme, toggle } = useTheme();
  const { user, isAuthenticated, loading, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [contactForm, setContactForm] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });
  const [siteContent, setSiteContent] = useState<any | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const hasStoredSession = Boolean(localStorage.getItem("stagehub_token"));

  useReveal();

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setUserDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    publicSiteService.getContent().then(setSiteContent).catch(() => null);
  }, []);

  const features = useMemo(
    () =>
      Array.from({ length: 6 }, (_, index) => ({
        title: t(`feature_${index + 1}_title`),
        description: t(`feature_${index + 1}_desc`),
      })),
    [t],
  );

  const steps = useMemo(
    () =>
      Array.from({ length: 4 }, (_, index) => ({
        title: t(`how_step_${index + 1}_title`),
        description: t(`how_step_${index + 1}_desc`),
      })),
    [t],
  );

  const faqs = useMemo(() => {
    if (siteContent?.faqs?.length) {
      return siteContent.faqs.map((faq: any) => ({
        question:
          language === "ar"
            ? faq.questionAr
            : language === "en"
              ? faq.questionEn
              : faq.questionFr,
        answer:
          language === "ar"
            ? faq.answerAr
            : language === "en"
              ? faq.answerEn
              : faq.answerFr,
      }));
    }

    return Array.from({ length: 4 }, (_, index) => ({
      question: t(`faq_${index + 1}_q`),
      answer: t(`faq_${index + 1}_a`),
    }));
  }, [language, siteContent, t]);

  const partners = siteContent?.partners?.length ? siteContent.partners : partnerLogos;

  const showUserMenu = !loading && isAuthenticated && user;
  const showPendingSession = loading && hasStoredSession;
  const showGuestActions = !loading && !isAuthenticated;

  const handleNewsletterSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    publicSiteService
      .subscribeNewsletter(newsletterEmail)
      .then(() => {
        setNewsletterEmail("");
        toast.success(t("newsletter_success"));
      })
      .catch((error: any) =>
        toast.error(error?.message || t("unable_update_settings")),
      );
  };

  const handleContactSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    publicSiteService
      .submitContact(contactForm)
      .then(() => {
        setContactForm({ name: "", email: "", subject: "", message: "" });
        toast.success(t("contact_success"));
      })
      .catch((error: any) =>
        toast.error(error?.message || t("unable_update_settings")),
      );
  };

  return (
    <div className="landing-page reference-landing">
      <nav className="navbar-floating">
        <Link to="/" className="landing-brand" aria-label="MyStageDZ">
          <span className="brand-mark app-logo-mark">
            <Layers size={20} />
          </span>
          <span>{t("app_name")}</span>
        </Link>

        <div className={`landing-nav ${menuOpen ? "open" : ""}`}>
          <a href="#features">{t("features")}</a>
          <a href="#how-it-works">{t("how_it_works")}</a>
          <a href="#partners">{t("partners")}</a>
          <a href="#faq">{t("faq")}</a>
          <a href="#contact">{t("contact")}</a>
        </div>

        <div className="landing-actions">
          <button
            className="neu-btn icon-btn"
            onClick={toggle}
            aria-label={t("theme")}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button className="neu-btn lang-btn" onClick={cycleLanguage}>
            <Languages size={16} />
            {language.toUpperCase()}
          </button>

          {showUserMenu && user && (
            <div className="user-dropdown-container" ref={dropdownRef}>
              <button
                className="neu-btn user-btn"
                onClick={() => setUserDropdownOpen((value) => !value)}
                aria-expanded={userDropdownOpen}
              >
                <User size={18} />
                <span className="user-btn-text">
                  <strong>
                    {user.firstName} {user.lastName}
                  </strong>
                  <small>{getRoleLabel(user.role, t)}</small>
                </span>
                <ChevronDown size={16} />
              </button>
              {userDropdownOpen && (
                <div className="user-dropdown-menu">
                  <Link
                    to={roleHome[user.role]}
                    onClick={() => setUserDropdownOpen(false)}
                  >
                    {t("dashboard")}
                  </Link>
                  <Link
                    to={getProfilePath(user.role)}
                    onClick={() => setUserDropdownOpen(false)}
                  >
                    {t("my_profile")}
                  </Link>
                  <button
                    onClick={() => {
                      void logout();
                      setUserDropdownOpen(false);
                    }}
                  >
                    {t("logout")}
                  </button>
                </div>
              )}
            </div>
          )}

          {showPendingSession && (
            <div className="neu-btn user-btn pending-auth-state">
              <User size={18} />
              <span className="user-btn-text">
                <strong>{t("dashboard")}</strong>
                <small>{t("landing_nav_account_loading")}</small>
              </span>
            </div>
          )}

          {showGuestActions && (
            <>
              <Link to="/login" className="neu-btn landing-link">
                {t("login")}
              </Link>
              <Link to="/register" className="neu-btn-primary landing-link">
                {t("register")}
              </Link>
            </>
          )}

          <button
            className="mobile-menu-btn"
            onClick={() => setMenuOpen((value) => !value)}
            aria-label="Menu"
          >
            <ChevronDown size={20} />
          </button>
        </div>
      </nav>

      <section className="landing-hero">
        <div className="hero-copy-block">
          <span className="hero-badge">
            <Sparkles size={16} />
            {t("hero_badge")}
          </span>
          <h1>
            {t("hero_title_1")}
            <span className="text-gradient">{t("hero_title_2")}</span>
          </h1>
          <p>{t("hero_desc")}</p>
          <div className="hero-actions">
            <Link
              to={showUserMenu && user ? roleHome[user.role] : "/register"}
              className="neu-btn-primary cta-btn"
            >
              {showUserMenu ? t("dashboard") : t("start_now")}
              <ArrowRight size={20} />
            </Link>
            <a href="#how-it-works" className="neu-btn cta-btn">
              <Globe2 size={20} />
              {t("learn_more")}
            </a>
          </div>
          <div className="trust-row">
            {[t("hero_trust_1"), t("hero_trust_2"), t("hero_trust_3")].map(
              (item) => (
                <span key={item}>
                  <CheckCircle2 size={16} />
                  {item}
                </span>
              ),
            )}
          </div>
        </div>

        <div
          className="dashboard-preview"
          aria-label="MyStageDZ dashboard preview"
        >
          <div className="preview-browser">
            <span />
            <span />
            <span />
            <strong>mystagedz.dz/dashboard</strong>
          </div>
          <div className="preview-shell">
            <aside>
              <div className="preview-logo">
                <Layers size={16} />
                MyStageDZ
              </div>
              {[t("dashboard"), t("requests"), t("documents"), t("messages")].map(
                (item, index) => (
                  <span className={index === 0 ? "active" : ""} key={item}>
                    {item}
                  </span>
                ),
              )}
            </aside>
            <main>
              <div className="preview-topline">
                <div>
                  <small>{t("role_admin")}</small>
                  <strong>{t("landing_preview_title")}</strong>
                </div>
                <span className="badge success">{t("validated_account")}</span>
              </div>
              <div className="preview-stats">
                <div>
                  <strong>128</strong>
                  <span>{t("students")}</span>
                </div>
                <div>
                  <strong>34</strong>
                  <span>{t("encadreurs")}</span>
                </div>
                <div>
                  <strong>17</strong>
                  <span>{t("landing_pending_label")}</span>
                </div>
              </div>
              <div className="preview-list">
                {[
                  t("landing_preview_item_1"),
                  t("landing_preview_item_2"),
                  t("landing_preview_item_3"),
                ].map((item) => (
                  <div key={item}>
                    <Lock size={15} />
                    <span>{item}</span>
                    <small>{t("landing_preview_now")}</small>
                  </div>
                ))}
              </div>
            </main>
          </div>
        </div>
      </section>

      <section className="landing-section reveal" id="features">
        <div className="section-header reveal">
          <span className="section-label">{t("features")}</span>
          <h2 className="section-title">{t("features_title")}</h2>
          <p className="section-desc">{t("features_subtitle")}</p>
        </div>
        <div className="feature-showcase-grid">
          {features.map((feature, index) => {
            const Icon = featureIcons[index];
            return (
              <article
                className={`feature-card-modern reveal delay-${(index % 3) + 1}`}
                key={feature.title}
              >
                <div className="feature-card-topline">
                  <div className="feature-icon-wrapper">
                    <Icon size={26} />
                  </div>
                  <span className="feature-stat">{featureStats[index]}</span>
                </div>
                <div className="feature-content">
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="landing-section reveal" id="how-it-works">
        <div className="section-header reveal">
          <span className="section-label">{t("how_it_works")}</span>
          <h2 className="section-title">{t("how_it_works_title")}</h2>
          <p className="section-desc">{t("how_it_works_subtitle")}</p>
        </div>
        <div className="journey-panel">
          <div className="journey-summary reveal">
            <div className="journey-summary-card">
              <span className="journey-kicker">{t("how_summary_label")}</span>
              <h3>{t("how_summary_title")}</h3>
              <p>{t("how_summary_desc")}</p>
              <div className="journey-metrics">
                <div>
                  <strong>72h</strong>
                  <span>{t("how_metric_1")}</span>
                </div>
                <div>
                  <strong>100%</strong>
                  <span>{t("how_metric_2")}</span>
                </div>
                <div>
                  <strong>3</strong>
                  <span>{t("how_metric_3")}</span>
                </div>
              </div>
            </div>
          </div>
          <div className="steps-modern-grid">
            {steps.map((step, index) => (
              <article
                className={`step-card-modern reveal delay-${(index % 3) + 1}`}
                key={step.title}
              >
                <div className="step-number-modern">
                  <span>{index + 1}</span>
                </div>
                <div className="step-content">
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-section reveal" id="partners">
        <div className="section-header reveal">
          <span className="section-label">{t("partners")}</span>
          <h2 className="section-title">{t("partners_title")}</h2>
          <p className="section-desc">{t("partners_subtitle")}</p>
        </div>
        <div className="partners-modern-grid">
          {partners.map((partner: any, index: number) => {
            return (
              <article
                className={`partner-card-modern reveal delay-${(index % 3) + 1}`}
                key={partner.id || partner.nameKey || partner.imageUrl}
              >
                <div className="partner-logo-wrapper">
                  <img
                    className="partner-logo-modern"
                    src={partner.imageUrl || partner.src}
                    alt={partner.altText || t(partner.nameKey)}
                  />
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="landing-section faq-section reveal" id="faq">
        <div className="section-header reveal">
          <span className="section-label">{t("faq")}</span>
          <h2 className="section-title">{t("faq_title")}</h2>
          <p className="section-desc">{t("faq_subtitle")}</p>
        </div>
        <div className="faq-cards-grid">
          {faqs.map((faq, index) => (
            <article
              className={`faq-card-shell ${openFaq === index ? "open" : ""}`}
              key={faq.question}
            >
              <button
                type="button"
                className="faq-card-toggle"
                onClick={() =>
                  setOpenFaq((current) => (current === index ? -1 : index))
                }
                aria-expanded={openFaq === index}
              >
                <span className="faq-card-question">{faq.question}</span>
                <ChevronDown size={20} />
              </button>
              {openFaq === index && (
                <div className="faq-card-answer">
                  <p>{faq.answer}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section newsletter-section reveal">
        <div className="newsletter-card">
          <div className="newsletter-copy reveal">
            <span className="section-label">{t("newsletter")}</span>
            <h2>{t("newsletter_title")}</h2>
            <p>{t("newsletter_subtitle")}</p>
            <div className="newsletter-benefits">
              <span>{t("newsletter_benefit_1")}</span>
              <span>{t("newsletter_benefit_2")}</span>
              <span>{t("newsletter_benefit_3")}</span>
            </div>
          </div>
          <form className="newsletter-form-card reveal" onSubmit={handleNewsletterSubmit}>
            <label className="newsletter-field-label" htmlFor="newsletter-email">
              {t("newsletter_field_label")}
            </label>
            <div className="newsletter-input-group">
              <input
                id="newsletter-email"
                className="newsletter-input"
                type="email"
                placeholder={t("email_placeholder")}
                value={newsletterEmail}
                onChange={(event) => setNewsletterEmail(event.target.value)}
                required
              />
              <button type="submit" className="neu-btn-primary newsletter-submit">
                {t("subscribe")}
                <ArrowRight size={18} />
              </button>
            </div>
            <p className="newsletter-helper">{t("newsletter_helper")}</p>
          </form>
        </div>
      </section>

      <section className="landing-section contact-section reveal" id="contact">
        <div className="section-header reveal">
          <span className="section-label">{t("contact")}</span>
          <h2 className="section-title">{t("contact_title")}</h2>
          <p className="section-desc">{t("contact_subtitle")}</p>
        </div>
        <div className="contact-modern-grid reveal">
          <div className="contact-info-panel">
            <div className="contact-intro-card">
              <span className="contact-kicker">{t("contact_card_title")}</span>
              <h3>{t("contact_card_desc")}</h3>
            </div>
            <div className="contact-info">
              <div className="contact-item">
                <Mail size={24} />
                <div>
                  <strong>{t("email")}</strong>
                  <p>{siteContent?.contactEmail || "contact@mystagedz.dz"}</p>
                </div>
              </div>
              <div className="contact-item">
                <Phone size={24} />
                <div>
                  <strong>{t("phone")}</strong>
                  <p>{siteContent?.contactPhone || "+213 21 00 00 00"}</p>
                </div>
              </div>
              <div className="contact-item">
                <MapPin size={24} />
                <div>
                  <strong>{t("address")}</strong>
                  <p>{siteContent?.contactAddress || "Alger, Algeria"}</p>
                </div>
              </div>
            </div>
            <div className="contact-side-notes">
              <div>
                <strong>{t("contact_response_time")}</strong>
                <span>{t("contact_response_value")}</span>
              </div>
              <div>
                <strong>{t("contact_channel_students")}</strong>
                <span>{t("contact_channel_partners")}</span>
              </div>
            </div>
          </div>

          <form className="contact-form-card" onSubmit={handleContactSubmit}>
            <div className="form-group">
              <label htmlFor="contact-name">{t("name")}</label>
              <input
                id="contact-name"
                type="text"
                placeholder={t("name_placeholder")}
                value={contactForm.name}
                onChange={(event) =>
                  setContactForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="contact-email">{t("email")}</label>
              <input
                id="contact-email"
                type="email"
                placeholder={t("email_placeholder")}
                value={contactForm.email}
                onChange={(event) =>
                  setContactForm((current) => ({
                    ...current,
                    email: event.target.value,
                  }))
                }
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="contact-subject">{t("contact_subject_label")}</label>
              <input
                id="contact-subject"
                type="text"
                placeholder={t("contact_subject_placeholder")}
                value={contactForm.subject}
                onChange={(event) =>
                  setContactForm((current) => ({
                    ...current,
                    subject: event.target.value,
                  }))
                }
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="contact-message">{t("message")}</label>
              <textarea
                id="contact-message"
                placeholder={t("message_placeholder")}
                rows={5}
                value={contactForm.message}
                onChange={(event) =>
                  setContactForm((current) => ({
                    ...current,
                    message: event.target.value,
                  }))
                }
                required
              />
            </div>
            <button type="submit" className="neu-btn-primary contact-submit-btn">
              {t("send_message")}
              <ArrowRight size={18} />
            </button>
          </form>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="footer-content">
          <div className="footer-brand-block">
            <div className="footer-brand-top">
              <span className="brand-mark app-logo-mark">
                <Layers size={20} />
              </span>
              <div>
                <strong>{t("app_name")}</strong>
                <p>{t("footer_desc")}</p>
              </div>
            </div>
          </div>

          <div className="footer-links">
            <div className="footer-section">
              <strong>{t("platform")}</strong>
              <a href="#features">{t("features")}</a>
              <a href="#how-it-works">{t("how_it_works")}</a>
              <a href="#partners">{t("partners")}</a>
              <a href="#faq">{t("faq")}</a>
            </div>
            <div className="footer-section">
              <strong>{t("footer_account_title")}</strong>
              <Link to="/login">{t("login")}</Link>
              <Link to="/register">{t("register")}</Link>
              <Link
                to={showUserMenu && user ? getProfilePath(user.role) : "/login"}
              >
                {t("my_profile")}
              </Link>
            </div>
            <div className="footer-section">
              <strong>{t("legal")}</strong>
              <Link to="/terms">{t("terms_of_service")}</Link>
              <Link to="/privacy">{t("privacy_policy")}</Link>
              <a href="#contact">{t("contact")}</a>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <p>
            © 2026 {t("app_name")}. {t("all_rights_reserved")}.
          </p>
        </div>
      </footer>

      <section className="cta-section reveal">
        <span className="cta-eyebrow">{t("hero_badge")}</span>
        <h2>{t("footer_cta_title")}</h2>
        <p>{t("footer_cta_desc")}</p>
        <Link
          to={showUserMenu && user ? roleHome[user.role] : "/register"}
          className="cta-white"
        >
          {showUserMenu ? t("dashboard") : t("create_account")}
          <ArrowRight size={20} />
        </Link>
      </section>
    </div>
  );
}
