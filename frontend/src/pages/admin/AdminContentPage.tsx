import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
} from "../../components/AppPrimitives";
import { adminService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

const emptyFaq = {
  questionFr: "",
  answerFr: "",
  questionEn: "",
  answerEn: "",
  questionAr: "",
  answerAr: "",
  sortOrder: 0,
  isActive: true,
};

export default function AdminContentPage() {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [savingContact, setSavingContact] = useState(false);
  const [contactForm, setContactForm] = useState({
    contactEmail: "",
    contactPhone: "",
    contactAddress: "",
    supportEmail: "",
  });
  const [partners, setPartners] = useState<any[]>([]);
  const [partnerForm, setPartnerForm] = useState({
    altText: "",
    sortOrder: "0",
    imageFile: null as File | null,
  });
  const [faqs, setFaqs] = useState<any[]>([]);
  const [faqForm, setFaqForm] = useState(emptyFaq);

  const loadContent = () => {
    setLoading(true);
    adminService
      .getSiteContent()
      .then((payload) => {
        setContactForm({
          contactEmail: payload.contactEmail || "",
          contactPhone: payload.contactPhone || "",
          contactAddress: payload.contactAddress || "",
          supportEmail: payload.supportEmail || "",
        });
        setPartners(payload.partners || []);
        setFaqs(payload.faqs || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadContent();
  }, []);

  const saveContact = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingContact(true);
    try {
      await adminService.updateContactContent(contactForm);
      toast.success(t("settings_updated"));
      loadContent();
    } catch (error: any) {
      toast.error(error?.message || t("unable_update_settings"));
    } finally {
      setSavingContact(false);
    }
  };

  const createPartner = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!partnerForm.imageFile) {
      return;
    }
    const payload = new FormData();
    payload.append("imageFile", partnerForm.imageFile);
    payload.append("altText", partnerForm.altText);
    payload.append("sortOrder", partnerForm.sortOrder);
    await adminService.createPartner(payload);
    toast.success(t("create"));
    setPartnerForm({ altText: "", sortOrder: "0", imageFile: null });
    loadContent();
  };

  const replacePartnerImage = async (id: number, file: File | null) => {
    if (!file) {
      return;
    }
    const partner = partners.find((item) => item.id === id);
    const payload = new FormData();
    payload.append("imageFile", file);
    payload.append("altText", partner?.altText || "");
    payload.append("sortOrder", String(partner?.sortOrder || 0));
    await adminService.updatePartner(id, payload);
    toast.success(t("save"));
    loadContent();
  };

  const removePartner = async (id: number) => {
    await adminService.deletePartner(id);
    toast.success(t("remove"));
    loadContent();
  };

  const createFaq = async (event: React.FormEvent) => {
    event.preventDefault();
    await adminService.createFaq(faqForm);
    toast.success(t("create"));
    setFaqForm(emptyFaq);
    loadContent();
  };

  const toggleFaq = async (faq: any) => {
    await adminService.updateFaq(faq.id, {
      ...faq,
      isActive: !faq.isActive,
    });
    toast.success(t("save"));
    loadContent();
  };

  const removeFaq = async (id: number) => {
    await adminService.deleteFaq(id);
    toast.success(t("remove"));
    loadContent();
  };

  if (loading) {
    return <LoadingState label={t("loading")} />;
  }

  return (
    <>
      <PageSection
        title={t("platform_settings")}
        description={t("contact_content_admin_desc")}
      >
        <Card>
          <form className="stack-form" onSubmit={saveContact}>
            <div className="form-grid two-columns">
              <label className="field">
                <span>{t("email")}</span>
                <input
                  value={contactForm.contactEmail}
                  onChange={(event) =>
                    setContactForm({
                      ...contactForm,
                      contactEmail: event.target.value,
                    })
                  }
                  required
                />
              </label>
              <label className="field">
                <span>{t("phone")}</span>
                <input
                  value={contactForm.contactPhone}
                  onChange={(event) =>
                    setContactForm({
                      ...contactForm,
                      contactPhone: event.target.value,
                    })
                  }
                  required
                />
              </label>
            </div>
            <label className="field">
              <span>{t("address")}</span>
              <input
                value={contactForm.contactAddress}
                onChange={(event) =>
                  setContactForm({
                    ...contactForm,
                    contactAddress: event.target.value,
                  })
                }
                required
              />
            </label>
            <label className="field">
              <span>{t("support_email")}</span>
              <input
                value={contactForm.supportEmail}
                onChange={(event) =>
                  setContactForm({
                    ...contactForm,
                    supportEmail: event.target.value,
                  })
                }
                required
              />
            </label>
            <button className="button button-primary" disabled={savingContact}>
              {savingContact ? t("saving") : t("save")}
            </button>
          </form>
        </Card>
      </PageSection>

      <PageSection
        title={t("partners")}
        description={t("partners_admin_desc")}
      >
        <Card>
          <form className="stack-form" onSubmit={createPartner}>
            <div className="form-grid two-columns">
              <label className="field">
                <span>{t("title")}</span>
                <input
                  value={partnerForm.altText}
                  onChange={(event) =>
                    setPartnerForm({
                      ...partnerForm,
                      altText: event.target.value,
                    })
                  }
                />
              </label>
              <label className="field">
                <span>{t("sort_order")}</span>
                <input
                  type="number"
                  value={partnerForm.sortOrder}
                  onChange={(event) =>
                    setPartnerForm({
                      ...partnerForm,
                      sortOrder: event.target.value,
                    })
                  }
                />
              </label>
            </div>
            <label className="field">
              <span>{t("upload_image")}</span>
              <input
                type="file"
                accept="image/*"
                onChange={(event) =>
                  setPartnerForm({
                    ...partnerForm,
                    imageFile: event.target.files?.[0] || null,
                  })
                }
                required
              />
            </label>
            <button className="button button-primary" type="submit">
              {t("create")}
            </button>
          </form>
        </Card>

        {partners.length === 0 ? (
          <EmptyState title={t("empty")} description={t("partners_admin_desc")} />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("partners")}</th>
                    <th>{t("title")}</th>
                    <th>{t("sort_order")}</th>
                    <th>{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {partners.map((partner) => (
                    <tr key={partner.id}>
                      <td>
                        <img
                          src={partner.imageUrl}
                          alt={partner.altText || "partner"}
                          style={{ width: 80, height: 48, objectFit: "contain" }}
                        />
                      </td>
                      <td>{partner.altText || "-"}</td>
                      <td>{partner.sortOrder}</td>
                      <td>
                        <div className="action-row">
                          <label className="button button-small button-ghost">
                            {t("update")}
                            <input
                              type="file"
                              accept="image/*"
                              hidden
                              onChange={(event) =>
                                void replacePartnerImage(
                                  partner.id,
                                  event.target.files?.[0] || null,
                                )
                              }
                            />
                          </label>
                          <button
                            className="button button-small button-danger"
                            onClick={() => void removePartner(partner.id)}
                          >
                            {t("remove")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </PageSection>

      <PageSection title={t("faq")} description={t("faq_admin_desc")}>
        <Card>
          <form className="stack-form" onSubmit={createFaq}>
            <div className="form-grid two-columns">
              <label className="field">
                <span>FR</span>
                <input
                  value={faqForm.questionFr}
                  onChange={(event) =>
                    setFaqForm({ ...faqForm, questionFr: event.target.value })
                  }
                  placeholder={t("question")}
                  required
                />
              </label>
              <label className="field">
                <span>EN</span>
                <input
                  value={faqForm.questionEn}
                  onChange={(event) =>
                    setFaqForm({ ...faqForm, questionEn: event.target.value })
                  }
                  placeholder={t("question")}
                  required
                />
              </label>
            </div>
            <label className="field">
              <span>AR</span>
              <input
                value={faqForm.questionAr}
                onChange={(event) =>
                  setFaqForm({ ...faqForm, questionAr: event.target.value })
                }
                placeholder={t("question")}
                required
              />
            </label>
            <label className="field">
              <span>FR</span>
              <textarea
                rows={3}
                value={faqForm.answerFr}
                onChange={(event) =>
                  setFaqForm({ ...faqForm, answerFr: event.target.value })
                }
                placeholder={t("message")}
                required
              />
            </label>
            <label className="field">
              <span>EN</span>
              <textarea
                rows={3}
                value={faqForm.answerEn}
                onChange={(event) =>
                  setFaqForm({ ...faqForm, answerEn: event.target.value })
                }
                placeholder={t("message")}
                required
              />
            </label>
            <label className="field">
              <span>AR</span>
              <textarea
                rows={3}
                value={faqForm.answerAr}
                onChange={(event) =>
                  setFaqForm({ ...faqForm, answerAr: event.target.value })
                }
                placeholder={t("message")}
                required
              />
            </label>
            <button className="button button-primary" type="submit">
              {t("create")}
            </button>
          </form>
        </Card>

        {faqs.length === 0 ? (
          <EmptyState title={t("empty")} description={t("faq_admin_desc")} />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>FR</th>
                    <th>EN</th>
                    <th>AR</th>
                    <th>{t("status")}</th>
                    <th>{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {faqs.map((faq) => (
                    <tr key={faq.id}>
                      <td>{faq.questionFr}</td>
                      <td>{faq.questionEn}</td>
                      <td>{faq.questionAr}</td>
                      <td>{faq.isActive ? t("active") : t("inactive")}</td>
                      <td>
                        <div className="action-row">
                          <button
                            className="button button-small button-ghost"
                            onClick={() => void toggleFaq(faq)}
                          >
                            {faq.isActive ? t("disable") : t("active")}
                          </button>
                          <button
                            className="button button-small button-danger"
                            onClick={() => void removeFaq(faq.id)}
                          >
                            {t("remove")}
                          </button>
                        </div>
                      </td>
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
