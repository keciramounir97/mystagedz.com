import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
  StatusBadge,
} from "../../components/AppPrimitives";
import { adminService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

export default function AdminDocumentsPage() {
  const { t } = useLanguage();
  const [documents, setDocuments] = useState<any[]>([]);
  const [form, setForm] = useState({ title: "", type: "policy", url: "" });
  const [loading, setLoading] = useState(true);

  const loadDocuments = () => {
    setLoading(true);
    adminService
      .getWorkDocuments()
      .then((rows) => setDocuments(rows || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const createDocument = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await adminService.createDocument(form);
      toast.success(t("document_saved"));
      setForm({ title: "", type: "policy", url: "" });
      loadDocuments();
    } catch (error: any) {
      toast.error(error?.message || t("unable_save_document"));
    }
  };

  if (loading) {
    return <LoadingState label={t("loading_admin_docs")} />;
  }

  return (
    <>
      <PageSection
        title={t("shared_documents")}
        description={t("shared_documents_desc")}
      >
        <Card>
          <form className="stack-form" onSubmit={createDocument}>
            <div className="form-grid two-columns">
              <label className="field">
                <span>{t("title")}</span>
                <input
                  value={form.title}
                  onChange={(event) =>
                    setForm({ ...form, title: event.target.value })
                  }
                  required
                />
              </label>
              <label className="field">
                <span>{t("type")}</span>
                <input
                  value={form.type}
                  onChange={(event) =>
                    setForm({ ...form, type: event.target.value })
                  }
                  required
                />
              </label>
            </div>
            <label className="field">
              <span>URL</span>
              <input
                value={form.url}
                onChange={(event) =>
                  setForm({ ...form, url: event.target.value })
                }
                required
              />
            </label>
            <button className="button button-primary">
              {t("add_document")}
            </button>
          </form>
        </Card>
      </PageSection>
      <PageSection
        title={t("document_list")}
        description={t("document_list_desc")}
      >
        {documents.length === 0 ? (
          <EmptyState
            title={t("no_documents_yet")}
            description={t("add_first_document")}
          />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("title")}</th>
                    <th>{t("type")}</th>
                    <th>{t("status_col")}</th>
                    <th>{t("date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((document) => (
                    <tr key={document.id}>
                      <td>{document.title}</td>
                      <td>{document.type}</td>
                      <td>
                        <StatusBadge value={document.status} />
                      </td>
                      <td>{String(document.uploadedAt || "").slice(0, 10)}</td>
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
