import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
  StatusBadge,
} from "../../components/AppPrimitives";
import { studentService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

export default function DocumentsPage() {
  const { t } = useLanguage();
  const [documents, setDocuments] = useState<any[]>([]);
  const [form, setForm] = useState({
    title: "",
    category: "general",
    file: null as File | null,
  });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const loadDocuments = () => {
    setLoading(true);
    studentService
      .getDocuments()
      .then((rows) => setDocuments(rows || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const uploadDocument = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.file) {
      toast.error(t("please_choose_file"));
      return;
    }
    setUploading(true);
    const payload = new FormData();
    payload.append("title", form.title || form.file.name);
    payload.append("category", form.category);
    payload.append("documentFile", form.file);
    try {
      await studentService.uploadDocument(payload);
      toast.success(t("document_uploaded"));
      setForm({ title: "", category: "general", file: null });
      loadDocuments();
    } catch (error: any) {
      toast.error(error?.message || t("unable_upload_document"));
    } finally {
      setUploading(false);
    }
  };

  const deleteDocument = async (id: number) => {
    await studentService.deleteDocument(id);
    toast.success(t("document_deleted"));
    loadDocuments();
  };

  if (loading) {
    return <LoadingState label={t("loading_documents")} />;
  }

  return (
    <>
      <PageSection
        title={t("upload_document_title")}
        description={t("upload_document_desc")}
      >
        <Card>
          <form className="stack-form" onSubmit={uploadDocument}>
            <div className="form-grid two-columns">
              <label className="field">
                <span>{t("title")}</span>
                <input
                  value={form.title}
                  onChange={(event) =>
                    setForm({ ...form, title: event.target.value })
                  }
                  placeholder={t("title_placeholder")}
                />
              </label>
              <label className="field">
                <span>{t("category")}</span>
                <select
                  value={form.category}
                  onChange={(event) =>
                    setForm({ ...form, category: event.target.value })
                  }
                >
                  <option value="general">{t("general")}</option>
                  <option value="cv">{t("cv")}</option>
                  <option value="transcript">{t("transcript")}</option>
                  <option value="letter">{t("letter")}</option>
                </select>
              </label>
            </div>
            <label className="field">
              <span>{t("file")}</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) =>
                  setForm({ ...form, file: event.target.files?.[0] || null })
                }
                required
              />
            </label>
            <button className="button button-primary" disabled={uploading}>
              {uploading ? t("uploading") : t("upload_document_btn")}
            </button>
          </form>
        </Card>
      </PageSection>

      <PageSection
        title={t("my_documents")}
        description={t("my_documents_desc")}
      >
        {documents.length === 0 ? (
          <EmptyState
            title={t("no_documents_uploaded")}
            description={t("upload_first_document")}
          />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("title")}</th>
                    <th>{t("category")}</th>
                    <th>{t("status")}</th>
                    <th>{t("date")}</th>
                    <th>{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((document) => (
                    <tr key={document.id}>
                      <td>{document.title}</td>
                      <td>{document.category}</td>
                      <td>
                        <StatusBadge value={document.status} />
                      </td>
                      <td>{String(document.uploadedAt || "").slice(0, 10)}</td>
                      <td>
                        <button
                          className="button button-small button-danger"
                          onClick={() => void deleteDocument(document.id)}
                        >
                          {t("delete")}
                        </button>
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
