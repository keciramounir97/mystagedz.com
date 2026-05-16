import React, { useEffect, useState } from "react";
import { Card, EmptyState, LoadingState, PageSection } from "../../components/AppPrimitives";
import { adminService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

export default function AdminInboxPage() {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [contactMessages, setContactMessages] = useState<any[]>([]);
  const [subscribers, setSubscribers] = useState<any[]>([]);

  useEffect(() => {
    Promise.all([
      adminService.getContactMessages(),
      adminService.getNewsletterSubscribers(),
    ])
      .then(([messages, newsletter]) => {
        setContactMessages(messages || []);
        setSubscribers(newsletter || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <LoadingState label={t("loading")} />;
  }

  return (
    <>
      <PageSection
        title={t("contact")}
        description={t("contact_messages_admin_desc")}
      >
        {contactMessages.length === 0 ? (
          <EmptyState
            title={t("empty")}
            description={t("contact_messages_admin_desc")}
          />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("name")}</th>
                    <th>{t("email")}</th>
                    <th>{t("title")}</th>
                    <th>{t("message")}</th>
                    <th>{t("date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {contactMessages.map((item) => (
                    <tr key={item.id}>
                      <td>{item.name}</td>
                      <td>{item.email}</td>
                      <td>{item.subject || "-"}</td>
                      <td>{item.message}</td>
                      <td>{String(item.createdAt || "").slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </PageSection>

      <PageSection
        title={t("newsletter")}
        description={t("newsletter_admin_desc")}
      >
        {subscribers.length === 0 ? (
          <EmptyState
            title={t("empty")}
            description={t("newsletter_admin_desc")}
          />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("email")}</th>
                    <th>{t("status")}</th>
                    <th>{t("date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {subscribers.map((item) => (
                    <tr key={item.id}>
                      <td>{item.email}</td>
                      <td>{item.status}</td>
                      <td>{String(item.createdAt || "").slice(0, 10)}</td>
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
