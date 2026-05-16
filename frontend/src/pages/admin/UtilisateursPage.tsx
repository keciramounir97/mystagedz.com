import React, { useEffect, useMemo, useState } from "react";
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

const emptyUserForm = {
  email: "",
  username: "",
  firstName: "",
  lastName: "",
  phone: "",
  password: "",
  role: "STUDENT",
};

const emptyMessageForm = {
  title: "",
  message: "",
};

export default function UtilisateursPage() {
  const { t } = useLanguage();
  const [users, setUsers] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(emptyUserForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<any>(emptyUserForm);
  const [detail, setDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [messageForm, setMessageForm] = useState(emptyMessageForm);

  const loadUsers = () => {
    setLoading(true);
    adminService
      .getUsers()
      .then((rows) => setUsers(rows || []))
      .finally(() => setLoading(false));
  };

  const loadUserDetail = (id: number) => {
    setDetailLoading(true);
    setDetailId(id);
    adminService
      .getUserDetail(id)
      .then((payload) => {
        setDetail(payload);
        setMessageForm({
          title: "",
          message: "",
        });
      })
      .finally(() => setDetailLoading(false));
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) {
      return users;
    }
    return users.filter((user) =>
      `${user.firstName} ${user.lastName} ${user.email} ${user.username} ${user.phone || ""} ${user.role}`
        .toLowerCase()
        .includes(term),
    );
  }, [users, search]);

  const startEdit = (user: any) => {
    setEditingId(user.id);
    setEditForm({
      email: user.email || "",
      username: user.username || "",
      firstName: user.firstName || "",
      lastName: user.lastName || "",
      phone: user.phone || "",
      password: "",
      role: user.role || "STUDENT",
      isActive: user.isActive !== false,
      emailVerified: Boolean(user.emailVerified),
    });
  };

  const refreshAll = (selectedId?: number | null) => {
    loadUsers();
    if (selectedId) {
      loadUserDetail(selectedId);
    }
  };

  const approve = async (id: number) => {
    await adminService.updateUserValidation(id, true);
    toast.success(t("approve"));
    refreshAll(detailId === id ? id : null);
  };

  const unvalidate = async (id: number) => {
    await adminService.updateUserValidation(id, false);
    toast.success(t("save"));
    refreshAll(detailId === id ? id : null);
  };

  const toggleStatus = async (user: any) => {
    await adminService.updateUserStatus(user.id, !user.isActive);
    toast.success(user.isActive ? t("disable") : t("active"));
    refreshAll(detailId === user.id ? user.id : null);
  };

  const removeUser = async (id: number) => {
    if (!window.confirm(t("confirm_delete_user"))) {
      return;
    }
    await adminService.deleteUser(id);
    toast.success(t("remove"));
    if (detailId === id) {
      setDetailId(null);
      setDetail(null);
    }
    loadUsers();
  };

  const saveEdit = async () => {
    if (!editingId) {
      return;
    }

    await adminService.updateUser(editingId, editForm);
    toast.success(t("save"));
    setEditingId(null);
    refreshAll(detailId === editingId ? editingId : null);
  };

  const createUser = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await adminService.createUser({
        ...form,
        confirmPassword: form.password,
      });
      toast.success(t("user_created"));
      setForm(emptyUserForm);
      loadUsers();
    } catch (error: any) {
      toast.error(error?.message || t("unable_create_user"));
    } finally {
      setSubmitting(false);
    }
  };

  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!detailId || !messageForm.message.trim()) {
      return;
    }

    try {
      await adminService.sendUserMessage(detailId, messageForm);
      toast.success(t("send_message"));
      setMessageForm(emptyMessageForm);
    } catch (error: any) {
      toast.error(error?.message || t("send_message"));
    }
  };

  if (loading) {
    return <LoadingState label={t("loading_users")} />;
  }

  return (
    <>
      <PageSection
        title={t("users_approvals")}
        description={t("users_approvals_desc")}
        actions={
          <input
            className="toolbar-input"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`${t("search_users")} (${t("email")}/${t("phone")})`}
          />
        }
      >
        {filteredUsers.length === 0 ? (
          <EmptyState
            title={t("no_users_found")}
            description={t("try_different_search")}
          />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("name")}</th>
                    <th>{t("role")}</th>
                    <th>{t("phone")}</th>
                    <th>{t("status")}</th>
                    <th>{t("approval")}</th>
                    <th>{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user) => (
                    <tr key={user.id}>
                      <td>
                        {editingId === user.id ? (
                          <div className="stack-compact">
                            <input
                              value={editForm.firstName}
                              onChange={(event) =>
                                setEditForm({
                                  ...editForm,
                                  firstName: event.target.value,
                                })
                              }
                              placeholder={t("first_name")}
                            />
                            <input
                              value={editForm.lastName}
                              onChange={(event) =>
                                setEditForm({
                                  ...editForm,
                                  lastName: event.target.value,
                                })
                              }
                              placeholder={t("last_name")}
                            />
                            <input
                              value={editForm.email}
                              onChange={(event) =>
                                setEditForm({
                                  ...editForm,
                                  email: event.target.value,
                                })
                              }
                              placeholder={t("email")}
                            />
                            <input
                              value={editForm.username}
                              onChange={(event) =>
                                setEditForm({
                                  ...editForm,
                                  username: event.target.value,
                                })
                              }
                              placeholder={t("username")}
                            />
                          </div>
                        ) : (
                          <>
                            <strong>
                              {user.firstName} {user.lastName}
                            </strong>
                            <div className="cell-note">{user.email}</div>
                            <div className="cell-note">@{user.username}</div>
                          </>
                        )}
                      </td>
                      <td>
                        {editingId === user.id ? (
                          <select
                            value={editForm.role}
                            onChange={(event) =>
                              setEditForm({
                                ...editForm,
                                role: event.target.value,
                              })
                            }
                          >
                            <option value="STUDENT">{t("role_student")}</option>
                            <option value="ENCADREUR">
                              {t("role_supervisor")}
                            </option>
                            <option value="ADMIN_RH">{t("role_admin")}</option>
                          </select>
                        ) : (
                          user.role
                        )}
                      </td>
                      <td>
                        {editingId === user.id ? (
                          <input
                            value={editForm.phone}
                            onChange={(event) =>
                              setEditForm({
                                ...editForm,
                                phone: event.target.value,
                              })
                            }
                            placeholder={t("phone")}
                          />
                        ) : (
                          user.phone || "-"
                        )}
                      </td>
                      <td>
                        <StatusBadge
                          value={user.isActive ? "active" : "inactive"}
                        />
                      </td>
                      <td>
                        <StatusBadge
                          value={user.emailVerified ? "approved" : "pending"}
                        />
                      </td>
                      <td>
                        <div className="action-row">
                          {editingId === user.id ? (
                            <>
                              <button
                                className="button button-small"
                                onClick={() => void saveEdit()}
                              >
                                {t("save")}
                              </button>
                              <button
                                className="button button-small button-ghost"
                                onClick={() => setEditingId(null)}
                              >
                                {t("cancel")}
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                className="button button-small button-ghost"
                                onClick={() => startEdit(user)}
                              >
                                {t("edit")}
                              </button>
                              <button
                                className="button button-small button-ghost"
                                onClick={() => loadUserDetail(user.id)}
                              >
                                {t("view")}
                              </button>
                              <button
                                className="button button-small"
                                onClick={() =>
                                  void (user.emailVerified
                                    ? unvalidate(user.id)
                                    : approve(user.id))
                                }
                              >
                                {user.emailVerified ? t("unvalidate") : t("approve")}
                              </button>
                              <button
                                className="button button-small button-ghost"
                                onClick={() => void toggleStatus(user)}
                              >
                                {user.isActive ? t("disable") : t("active")}
                              </button>
                              <button
                                className="button button-small button-danger"
                                onClick={() => void removeUser(user.id)}
                              >
                                {t("remove")}
                              </button>
                            </>
                          )}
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

      <PageSection
        title={t("create_managed_account")}
        description={t("pending_accounts_review")}
      >
        <Card>
          <form className="stack-form" onSubmit={createUser}>
            <div className="form-grid two-columns">
              <label className="field">
                <span>{t("first_name")}</span>
                <input
                  value={form.firstName}
                  onChange={(event) =>
                    setForm({ ...form, firstName: event.target.value })
                  }
                  required
                />
              </label>
              <label className="field">
                <span>{t("last_name")}</span>
                <input
                  value={form.lastName}
                  onChange={(event) =>
                    setForm({ ...form, lastName: event.target.value })
                  }
                  required
                />
              </label>
            </div>
            <div className="form-grid two-columns">
              <label className="field">
                <span>{t("username")}</span>
                <input
                  value={form.username}
                  onChange={(event) =>
                    setForm({ ...form, username: event.target.value })
                  }
                  required
                />
              </label>
              <label className="field">
                <span>{t("role")}</span>
                <select
                  value={form.role}
                  onChange={(event) =>
                    setForm({ ...form, role: event.target.value })
                  }
                >
                  <option value="STUDENT">{t("role_student")}</option>
                  <option value="ENCADREUR">{t("role_supervisor")}</option>
                  <option value="ADMIN_RH">{t("role_admin")}</option>
                </select>
              </label>
            </div>
            <div className="form-grid two-columns">
              <label className="field">
                <span>{t("email")}</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm({ ...form, email: event.target.value })
                  }
                  required
                />
              </label>
              <label className="field">
                <span>{t("phone")}</span>
                <input
                  value={form.phone}
                  onChange={(event) =>
                    setForm({ ...form, phone: event.target.value })
                  }
                />
              </label>
            </div>
            <label className="field">
              <span>{t("temp_password")}</span>
              <input
                type="password"
                value={form.password}
                onChange={(event) =>
                  setForm({ ...form, password: event.target.value })
                }
                required
              />
            </label>
            <div className="action-row">
              <button className="button button-primary" disabled={submitting}>
                {submitting ? t("creating") : t("create_user")}
              </button>
            </div>
          </form>
        </Card>
      </PageSection>

      <PageSection
        title={t("my_profile")}
        description={detailId ? `${t("view")} #${detailId}` : t("profile_subtitle")}
      >
        {!detailId ? (
          <EmptyState
            title={t("view")}
            description={t("select_user_to_see_full_dossier")}
          />
        ) : detailLoading ? (
          <LoadingState label={t("loading")} />
        ) : detail?.user ? (
          <div className="dash-grid-2-1">
            <Card>
              <div className="stack-form">
                <div>
                  <strong>
                    {detail.user.firstName} {detail.user.lastName}
                  </strong>
                  <p className="muted">
                    {detail.user.email} {detail.user.phone ? `• ${detail.user.phone}` : ""}
                  </p>
                </div>
                <div className="action-row">
                  <StatusBadge value={detail.user.role} />
                  <StatusBadge
                    value={detail.user.isActive ? "active" : "inactive"}
                  />
                  <StatusBadge
                    value={detail.user.emailVerified ? "approved" : "pending"}
                  />
                </div>
                <div className="stack-compact">
                  <strong>{t("documents")}</strong>
                  <p className="muted">{detail.documents?.length || 0}</p>
                  <strong>{t("final_report")}</strong>
                  <p className="muted">{detail.reports?.length || 0}</p>
                  <strong>{t("attestations")}</strong>
                  <p className="muted">{detail.attestations?.length || 0}</p>
                  <strong>{t("assignments")}</strong>
                  <p className="muted">{detail.assignments?.length || 0}</p>
                </div>
              </div>
            </Card>

            <Card>
              <form className="stack-form" onSubmit={sendMessage}>
                <label className="field">
                  <span>{t("title")}</span>
                  <input
                    value={messageForm.title}
                    onChange={(event) =>
                      setMessageForm({
                        ...messageForm,
                        title: event.target.value,
                      })
                    }
                    placeholder={t("contact_subject_placeholder")}
                  />
                </label>
                <label className="field">
                  <span>{t("message")}</span>
                  <textarea
                    rows={5}
                    value={messageForm.message}
                    onChange={(event) =>
                      setMessageForm({
                        ...messageForm,
                        message: event.target.value,
                      })
                    }
                    placeholder={t("message_placeholder")}
                  />
                </label>
                <button className="button button-primary" type="submit">
                  {t("send_message")}
                </button>
              </form>
            </Card>
          </div>
        ) : null}

        {detail?.requests?.length ? (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("student_request")}</th>
                    <th>{t("university")}</th>
                    <th>{t("specialty")}</th>
                    <th>{t("status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.requests.map((request: any) => (
                    <tr key={request.id}>
                      <td>{request.internshipType || "-"}</td>
                      <td>{request.university || "-"}</td>
                      <td>{request.specialty || "-"}</td>
                      <td>
                        <StatusBadge value={request.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ) : null}

        {detail?.assignedStudents?.length ? (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("student_col")}</th>
                    <th>{t("email")}</th>
                    <th>{t("phone")}</th>
                    <th>{t("specialty")}</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.assignedStudents.map((student: any) => (
                    <tr key={student.id}>
                      <td>
                        {student.firstName} {student.lastName}
                      </td>
                      <td>{student.email}</td>
                      <td>{student.phone || "-"}</td>
                      <td>{student.specialty || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ) : null}

        {detail?.documents?.length ? (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("documents")}</th>
                    <th>{t("status")}</th>
                    <th>{t("date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.documents.map((document: any) => (
                    <tr key={document.id}>
                      <td>{document.title || document.category || "-"}</td>
                      <td>
                        <StatusBadge value={document.status} />
                      </td>
                      <td>{String(document.uploadedAt || "").slice(0, 10)}</td>
                    </tr>
                  ))}
                  {detail.reports?.map((report: any) => (
                    <tr key={`report-${report.id}`}>
                      <td>{report.title || t("final_report")}</td>
                      <td>
                        <StatusBadge value={report.status} />
                      </td>
                      <td>{String(report.submittedAt || "").slice(0, 10)}</td>
                    </tr>
                  ))}
                  {detail.attestations?.map((attestation: any) => (
                    <tr key={`att-${attestation.id}`}>
                      <td>{attestation.title || t("attestations")}</td>
                      <td>
                        <StatusBadge value={attestation.status} />
                      </td>
                      <td>{String(attestation.uploadedAt || "").slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ) : null}
      </PageSection>
    </>
  );
}
