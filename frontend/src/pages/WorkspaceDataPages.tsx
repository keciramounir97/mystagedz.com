import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
  StatusBadge,
} from "../components/AppPrimitives";
import {
  adminService,
  authService,
  studentService,
  supervisorService,
} from "../lib/services";
import { useAuth } from "../contexts/AuthContext";
import { useLanguage } from "../contexts/LanguageContext";

type ApiPageProps = {
  titleKey: string;
  description: string;
  loader: () => Promise<any>;
  columns: Array<{ key: string; label: string; status?: boolean }>;
  empty?: string;
  filterFn?: (row: any) => boolean;
};

function valueAt(row: any, key: string) {
  return key.split(".").reduce((acc, part) => acc?.[part], row);
}

export function ApiTablePage({
  titleKey,
  description,
  loader,
  columns,
  empty,
  filterFn,
}: ApiPageProps) {
  const { t } = useLanguage();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    loader()
      .then((payload) =>
        setRows(Array.isArray(payload) ? payload : payload ? [payload] : []),
      )
      .catch((error) => toast.error(error?.message || "Unable to load data"))
      .finally(() => setLoading(false));
  }, [loader]);

  const filtered = rows
    .filter((row) => (filterFn ? filterFn(row) : true))
    .filter((row) =>
      JSON.stringify(row).toLowerCase().includes(query.toLowerCase()),
    );

  if (loading) return <LoadingState label={t("loading")} />;

  return (
    <PageSection
      title={t(titleKey)}
      description={description}
      actions={
        <input
          className="toolbar-input"
          placeholder={t("search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      }
    >
      {filtered.length === 0 ? (
        <EmptyState title={t("empty")} description={empty || description} />
      ) : (
        <Card>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th key={column.key}>{column.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row, index) => (
                  <tr key={row.id || index}>
                    {columns.map((column) => {
                      const value = valueAt(row, column.key);
                      return (
                        <td key={column.key}>
                          {column.status ? (
                            <StatusBadge value={String(value || "")} />
                          ) : (
                            String(value ?? "-")
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </PageSection>
  );
}

export function ProfileSettingsPage() {
  const { user, refreshProfile } = useAuth();
  const { t } = useLanguage();
  const [form, setForm] = useState({
    firstName: user?.firstName || "",
    lastName: user?.lastName || "",
    username: user?.username || "",
  });
  const [saving, setSaving] = useState(false);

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

  return (
    <PageSection title={t("settings")} description={t("profile_settings_desc")}>
      <Card>
        <form className="stack-form" onSubmit={submit}>
          <div className="form-grid two-columns">
            <label className="field">
              <span>{t("first_name")}</span>
              <input
                value={form.firstName}
                onChange={(event) =>
                  setForm({ ...form, firstName: event.target.value })
                }
              />
            </label>
            <label className="field">
              <span>{t("last_name")}</span>
              <input
                value={form.lastName}
                onChange={(event) =>
                  setForm({ ...form, lastName: event.target.value })
                }
              />
            </label>
          </div>
          <label className="field">
            <span>{t("username")}</span>
            <input
              value={form.username}
              onChange={(event) =>
                setForm({ ...form, username: event.target.value })
              }
            />
          </label>
          <button className="button button-primary" disabled={saving}>
            {saving ? t("loading") : t("save")}
          </button>
        </form>
      </Card>
    </PageSection>
  );
}

export function AdminStudentsPage() {
  const { t } = useLanguage();
  return (
    <ApiTablePage
      titleKey="students"
      description={t("students_desc")}
      loader={adminService.getUsers}
      filterFn={(row) => row.role === "STUDENT"}
      columns={[
        { key: "firstName", label: t("first_name_col") },
        { key: "lastName", label: t("last_name_col") },
        { key: "email", label: t("email_col") },
        { key: "emailVerified", label: t("account_col"), status: true },
      ]}
    />
  );
}

export function AdminEncadreursPage() {
  const { t } = useLanguage();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    adminService
      .getUsers()
      .then((payload) => {
        const encadreurs = Array.isArray(payload)
          ? payload
          : payload
          ? [payload]
          : [];
        setRows(encadreurs.filter((r: any) => r.role === "ENCADREUR"));
      })
      .catch((error) => toast.error(error?.message || "Unable to load data"))
      .finally(() => setLoading(false));
  }, []);

  const filtered = rows.filter((row) =>
    `${row.firstName} ${row.lastName} ${row.email} ${row.phone || ""}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );

  if (loading) return <LoadingState label={t("loading")} />;

  return (
    <PageSection
      title={t("encadreurs")}
      description={t("encadreurs_desc")}
      actions={
        <input
          className="toolbar-input"
          placeholder={t("search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      }
    >
      {filtered.length === 0 ? (
        <EmptyState title={t("empty")} description={t("encadreurs_desc")} />
      ) : (
        <Card>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("first_name_col")}</th>
                  <th>{t("last_name_col")}</th>
                  <th>{t("email_col")}</th>
                  <th>{t("status_col")}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row, index) => (
                  <tr key={row.id || index}>
                    <td>{row.firstName}</td>
                    <td>{row.lastName}</td>
                    <td>{row.email}</td>
                    <td>
                      <StatusBadge
                        value={row.isActive ? "active" : "inactive"}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </PageSection>
  );
}

// AdminOffersPage moved to pages/admin/OffresPage.tsx
function _AdminOffersPage() {
  const { t } = useLanguage();
  const [title, setTitle] = useState("");
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);

  const createOffer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await adminService.createOffer({
        title,
        department: "RH",
        location: "Alger",
        type: "PFE",
        duration: "3 mois",
      });
      setTitle("");
      setReload((value) => value + 1);
      toast.success(t("create"));
    } catch (error: any) {
      toast.error(error?.message || "Unable to create offer");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageSection title={t("offers")} description={t("published_offers_desc")}>
        <Card>
          <form className="stack-form" onSubmit={createOffer}>
            <label className="field">
              <span>{t("job_title")}</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                placeholder={t("job_title_placeholder")}
              />
            </label>
            <button className="button button-primary" disabled={saving}>
              {saving ? t("loading") : t("create")}
            </button>
          </form>
        </Card>
      </PageSection>
      <ApiTablePage
        key={reload}
        titleKey="offers"
        description={t("published_offers_desc")}
        loader={adminService.getOffers}
        columns={[
          { key: "title", label: t("title") },
          { key: "department", label: t("department") },
          { key: "location", label: t("location") },
          { key: "duration", label: t("duration") },
          { key: "status", label: t("status"), status: true },
        ]}
        empty={t("no_offers")}
      />
    </>
  );
}

export function AdminProgressPage() {
  const { t } = useLanguage();
  return (
    <ApiTablePage
      titleKey="progress"
      description={t("progress_desc")}
      loader={adminService.getAssignments}
      columns={[
        { key: "studentFirstName", label: t("student_col") },
        { key: "supervisorFirstName", label: t("supervisor_col") },
        { key: "status", label: t("status_col"), status: true },
        { key: "created_at", label: t("date") },
      ]}
    />
  );
}

export function RolesPermissionsPage() {
  const { t } = useLanguage();
  return (
    <ApiTablePage
      titleKey="roles_permissions"
      description={t("roles_permissions_desc")}
      loader={adminService.getPermissions}
      columns={[
        { key: "key", label: t("permission") },
        { key: "description", label: t("description") },
        { key: "group", label: t("group") },
      ]}
    />
  );
}

export function StudentSupervisorPage() {
  const { t } = useLanguage();
  return (
    <ApiTablePage
      titleKey="find_supervisor"
      description={t("find_supervisor_desc")}
      loader={() => studentService.searchSupervisors()}
      columns={[
        { key: "name", label: t("name_col") },
        { key: "email", label: t("email_col") },
        { key: "department", label: t("department") },
        { key: "status", label: t("status_col"), status: true },
      ]}
    />
  );
}

export function StudentNotesPage() {
  const { t } = useLanguage();
  return (
    <ApiTablePage
      titleKey="notes"
      description={t("notes_desc")}
      loader={studentService.getFeedback}
      columns={[
        { key: "studentName", label: t("student_col") },
        { key: "score", label: t("note_col") },
        { key: "notes", label: t("comment_col") },
        { key: "updatedAt", label: t("date") },
      ]}
    />
  );
}

export function StudentAttestationPage() {
  const { t } = useLanguage();
  return (
    <ApiTablePage
      titleKey="attestations"
      description={t("attestations_desc")}
      loader={() => studentService.getAttestation().then((x) => (x ? [x] : []))}
      columns={[
        { key: "title", label: t("title") },
        { key: "fileName", label: t("file_col") },
        { key: "uploadedAt", label: t("date") },
        { key: "status", label: t("status_col"), status: true },
      ]}
    />
  );
}

export function SupervisorRequestsPage() {
  const { t } = useLanguage();
  const [offers, setOffers] = useState<any[]>([]);
  const [interests, setInterests] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<Record<number, string>>({});

  const load = () => {
    setLoading(true);
    Promise.all([
      studentService.getOffers(),
      supervisorService.getOfferInterests(),
      supervisorService.getRequests(),
    ])
      .then(([offerRows, interestRows, requestRows]) => {
        setOffers(offerRows || []);
        setInterests(interestRows || []);
        setRequests(requestRows || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const interestMap = new Map(interests.map((item) => [item.offerId, item]));

  const applyToOffer = async (offerId: number) => {
    try {
      await supervisorService.applyToOffer(offerId, {});
      toast.success(t("save"));
      load();
    } catch (error: any) {
      toast.error(error?.message || t("save"));
    }
  };

  const accept = async (applicationId: number) => {
    try {
      await supervisorService.acceptRequest(applicationId);
      toast.success(t("approve"));
      load();
    } catch (error: any) {
      toast.error(error?.message || t("approve"));
    }
  };

  if (loading) {
    return <LoadingState label={t("loading")} />;
  }

  return (
    <>
      <PageSection
        title={t("offers")}
        description={t("supervisor_offers_interest_desc")}
      >
        {offers.length === 0 ? (
          <EmptyState
            title={t("no_offers")}
            description={t("offers_appear_here")}
          />
        ) : (
          <div className="stack-list">
            {offers.map((offer) => {
              const existing = interestMap.get(offer.id);
              return (
                <Card key={offer.id}>
                  <div className="detail-grid">
                    <div>
                      <strong>{offer.title}</strong>
                      <p className="muted">
                        {offer.department} • {offer.location} • {offer.type}
                      </p>
                    </div>
                    <StatusBadge value={existing?.status || offer.status} />
                  </div>
                  {existing ? (
                    <p className="muted">{t("application_sent_desc")}</p>
                  ) : (
                    <div className="action-row">
                      <button
                        className="button button-primary"
                        onClick={() => void applyToOffer(offer.id)}
                      >
                        {t("apply_as_supervisor")}
                      </button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </PageSection>

      <PageSection
        title={t("internship_requests")}
        description={t("supervisor_requests_desc")}
      >
        {requests.length === 0 ? (
          <EmptyState
            title={t("empty")}
            description={t("supervisor_requests_desc")}
          />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("student_col")}</th>
                    <th>{t("offers")}</th>
                    <th>{t("specialty")}</th>
                    <th>{t("status_col")}</th>
                    <th>{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((request) => (
                    <tr key={request.id}>
                      <td>
                        <strong>{request.studentName}</strong>
                        <div className="cell-note">{request.email}</div>
                      </td>
                      <td>{request.offerTitle}</td>
                      <td>{request.specialty || "-"}</td>
                      <td>
                        <StatusBadge
                          value={request.status || request.requestStatus}
                        />
                      </td>
                      <td>
                        <button
                          className="button button-small"
                          disabled={request.status === "accepted"}
                          onClick={() => void accept(request.id)}
                        >
                          {request.status === "accepted"
                            ? t("resolved")
                            : t("approve")}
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

export function SupervisorNotesPage() {
  const { t } = useLanguage();
  return (
    <ApiTablePage
      titleKey="send_notes"
      description={t("supervisor_notes_desc")}
      loader={supervisorService.getEvaluations}
      columns={[
        { key: "studentName", label: t("student_col") },
        { key: "score", label: t("note_col") },
        { key: "notes", label: t("comment_col") },
        { key: "status", label: t("status_col"), status: true },
      ]}
    />
  );
}

export function SupervisorReceivedDocumentsPage() {
  const { t } = useLanguage();
  const [students, setStudents] = useState<any[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [payload, setPayload] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supervisorService
      .getStudents()
      .then((rows) => setStudents(rows || []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedStudentId) {
      setPayload(null);
      return;
    }
    supervisorService
      .getStudentDocuments(Number(selectedStudentId))
      .then((data) => setPayload(data))
      .catch(() => setPayload(null));
  }, [selectedStudentId]);

  if (loading) {
    return <LoadingState label={t("loading")} />;
  }

  return (
    <PageSection
      title={t("received_documents")}
      description={t("supervisor_received_desc")}
    >
      <Card>
        <label className="field">
          <span>{t("assigned_students_title")}</span>
          <select
            value={selectedStudentId}
            onChange={(event) => setSelectedStudentId(event.target.value)}
          >
            <option value="">{t("select_assigned_student")}</option>
            {students.map((student) => (
              <option key={student.studentId} value={student.studentId}>
                {student.studentName}
              </option>
            ))}
          </select>
        </label>
      </Card>

      {selectedStudentId && payload ? (
        <div className="dash-grid-2-1">
          <Card>
            <strong>{t("documents")}</strong>
            <div className="stack-list" style={{ marginTop: 16 }}>
              {(payload.documents || []).map((document: any) => (
                <div key={document.id} className="detail-grid">
                  <div>
                    <strong>{document.title || document.category}</strong>
                    <p className="cell-note">{document.fileName}</p>
                  </div>
                  <a
                    className="button button-small button-ghost"
                    href={document.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    PDF
                  </a>
                </div>
              ))}
              {!(payload.documents || []).length && (
                <EmptyState title={t("empty")} description={t("documents")} />
              )}
            </div>
          </Card>

          <Card>
            <strong>{t("final_report")}</strong>
            <div className="stack-list" style={{ marginTop: 16 }}>
              {(payload.reports || []).map((report: any) => (
                <div key={report.id} className="detail-grid">
                  <div>
                    <strong>{report.title}</strong>
                    <p className="cell-note">{report.fileName}</p>
                  </div>
                  <a
                    className="button button-small button-ghost"
                    href={report.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    PDF
                  </a>
                </div>
              ))}
              {!(payload.reports || []).length && (
                <EmptyState
                  title={t("empty")}
                  description={t("final_report")}
                />
              )}
            </div>
          </Card>
        </div>
      ) : null}
    </PageSection>
  );
}

export function SupervisorAttestationsPage() {
  const [students, setStudents] = useState<any[]>([]);
  const [studentId, setStudentId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const { t } = useLanguage();

  useEffect(() => {
    supervisorService.getStudents().then((rows) => setStudents(rows || []));
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file || !studentId) return;
    const form = new FormData();
    form.append("studentId", studentId);
    form.append("attestationFile", file);
    setSaving(true);
    try {
      await supervisorService.uploadAttestation(form);
      toast.success(t("upload"));
    } catch (error: any) {
      toast.error(error?.message || "Unable to upload attestation");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageSection
      title={t("send_attestation")}
      description={t("upload_attestation_desc")}
    >
      <Card>
        <form className="stack-form" onSubmit={submit}>
          <label className="field">
            <span>{t("student")}</span>
            <select
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              required
            >
              <option value="">{t("select_student")}</option>
              {students.map((student) => (
                <option key={student.studentId} value={student.studentId}>
                  {student.studentName}{" "}
                  {student.email ? `(${student.email})` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t("pdf")}</span>
            <input
              type="file"
              accept="application/pdf"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
              required
            />
          </label>
          <button className="button button-primary" disabled={saving}>
            {saving ? t("loading") : t("upload_attestation_btn")}
          </button>
        </form>
      </Card>
    </PageSection>
  );
}

export function SupervisorWorkDocumentsPage() {
  const { t } = useLanguage();
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const load = () => {
    setLoading(true);
    supervisorService
      .getWorkDocuments()
      .then((rows) => setDocuments(rows || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file) return;
    const form = new FormData();
    form.append("title", title);
    form.append("description", description);
    form.append("workDocumentFile", file);
    setSaving(true);
    try {
      await supervisorService.uploadWorkDocument(form);
      toast.success(t("upload"));
      setTitle("");
      setDescription("");
      setFile(null);
      load();
    } catch (error: any) {
      toast.error(error?.message || t("upload"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingState label={t("loading")} />;
  }

  return (
    <>
      <PageSection
        title={t("work_documents")}
        description={t("work_documents_desc")}
      >
        <Card>
          <form className="stack-form" onSubmit={submit}>
            <label className="field">
              <span>{t("title")}</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>{t("description")}</span>
              <textarea
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
            <label className="field">
              <span>{t("pdf")}</span>
              <input
                type="file"
                accept="application/pdf"
                onChange={(event) => setFile(event.target.files?.[0] || null)}
                required
              />
            </label>
            <button className="button button-primary" disabled={saving}>
              {saving ? t("loading") : t("upload")}
            </button>
          </form>
        </Card>
      </PageSection>

      <PageSection
        title={t("document_list")}
        description={t("work_documents_desc")}
      >
        {documents.length === 0 ? (
          <EmptyState
            title={t("empty")}
            description={t("work_documents_desc")}
          />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("title")}</th>
                    <th>{t("description")}</th>
                    <th>{t("status")}</th>
                    <th>{t("date")}</th>
                    <th>PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((document) => (
                    <tr key={document.id}>
                      <td>{document.title}</td>
                      <td>{document.description || "-"}</td>
                      <td>
                        <StatusBadge value={document.status} />
                      </td>
                      <td>{String(document.uploadedAt || "").slice(0, 10)}</td>
                      <td>
                        <a
                          className="button button-small button-ghost"
                          href={document.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          PDF
                        </a>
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
