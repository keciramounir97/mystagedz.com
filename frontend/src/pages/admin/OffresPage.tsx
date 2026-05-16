import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Briefcase,
  Building2,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
  StatCard,
  StatusBadge,
} from "../../components/AppPrimitives";
import { adminService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

const emptyOfferForm = {
  title: "",
  department: "",
  location: "Alger",
  type: "PFE",
  duration: "3 mois",
  supervisorId: "",
};

export default function OffresPage() {
  const { t } = useLanguage();
  const [offers, setOffers] = useState<any[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(emptyOfferForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState(emptyOfferForm);
  const [supervisors, setSupervisors] = useState<any[]>([]);
  const [selectedOfferId, setSelectedOfferId] = useState<number | null>(null);

  const loadOffers = () => {
    setLoading(true);
    Promise.all([adminService.getOffers(), adminService.getEncadreurOptions()])
      .then(([offerRows, supervisorRows]) => {
        setOffers(offerRows || []);
        setSupervisors(supervisorRows || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOffers();
  }, []);

  const stats = useMemo(() => {
    const active = offers.filter((o) => o.status === "active").length;
    const totalApps = offers.reduce((sum, o) => sum + (o.applications || 0), 0);
    const departments = new Set(offers.map((o) => o.department).filter(Boolean))
      .size;
    const avg = offers.length
      ? Math.round((totalApps / offers.length) * 10) / 10
      : 0;
    return { active, totalApps, departments, avg };
  }, [offers]);

  const filteredOffers = useMemo(() => {
    if (filter === "all") return offers;
    return offers.filter((o) => o.status === filter);
  }, [offers, filter]);

  const createOffer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.title.trim()) return;
    setSubmitting(true);
    try {
      await adminService.createOffer(form);
      toast.success(t("offer_created"));
      setForm(emptyOfferForm);
      loadOffers();
    } catch (error: any) {
      toast.error(error?.message || t("unable_create_offer"));
    } finally {
      setSubmitting(false);
    }
  };

  const deleteOffer = async (id: number) => {
    if (!window.confirm(t("confirm_delete_offer"))) return;
    try {
      await adminService.deleteOffer(id);
      toast.success(t("offer_deleted"));
      loadOffers();
    } catch (error: any) {
      toast.error(error?.message || t("unable_delete_offer"));
    }
  };

  const startEdit = (offer: any) => {
    setEditingId(offer.id);
    setEditForm({
      title: offer.title || "",
      department: offer.department || "",
      location: offer.location || "Alger",
      type: offer.type || "PFE",
      duration: offer.duration || "3 mois",
      supervisorId: String(offer.supervisorId || ""),
    });
  };

  const saveEdit = async () => {
    if (!editingId || !editForm.title.trim()) return;
    try {
      await adminService.updateOffer(editingId, editForm);
      toast.success(t("offer_modified"));
      setEditingId(null);
      loadOffers();
    } catch (error: any) {
      toast.error(error?.message || t("unable_modify_offer"));
    }
  };

  const getStatusLabel = (status: string) => {
    const map: Record<string, string> = {
      active: t("active"),
      inactive: t("inactive"),
      expired: t("expired"),
      archived: t("archived"),
    };
    return map[status] || status;
  };

  if (loading) {
    return <LoadingState label={t("loading_requests")} />;
  }

  return (
    <>
      {/* Stats */}
      <div className="stats-grid">
        <StatCard
          label={t("offers_active")}
          value={stats.active}
          tone="success"
          helper={`${t("on_total")} ${offers.length} ${t("total")}`}
        />
        <StatCard
          label={t("applications")}
          value={stats.totalApps}
          tone="info"
          helper={t("all_offers")}
        />
        <StatCard
          label={t("departments")}
          value={stats.departments}
          tone="default"
        />
        <StatCard
          label={t("avg_applications")}
          value={stats.avg}
          tone="warning"
          helper={t("per_offer")}
        />
      </div>

      {/* Create form */}
      <PageSection
        title={t("new_offer_title")}
        description={t("new_offer_desc")}
      >
        <Card>
          <form className="stack-form" onSubmit={createOffer}>
            <div className="form-grid two-columns">
              <label className="field">
                <span>{t("job_title")}</span>
                <input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder={t("job_title_placeholder")}
                  required
                />
              </label>
              <label className="field">
                <span>{t("department")}</span>
                <input
                  value={form.department}
                  onChange={(e) =>
                    setForm({ ...form, department: e.target.value })
                  }
                  placeholder={t("department_placeholder")}
                  required
                />
              </label>
            </div>
            <div className="form-grid three-columns">
              <label className="field">
                <span>{t("location")}</span>
                <input
                  value={form.location}
                  onChange={(e) =>
                    setForm({ ...form, location: e.target.value })
                  }
                  required
                />
              </label>
              <label className="field">
                <span>{t("internship_type")}</span>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                >
                  <option value="PFE">PFE</option>
                  <option value="Pratique">Pratique</option>
                  <option value="Observation">Observation</option>
                </select>
              </label>
              <label className="field">
                <span>{t("duration")}</span>
                <input
                  value={form.duration}
                  onChange={(e) =>
                    setForm({ ...form, duration: e.target.value })
                  }
                  placeholder={t("duration_placeholder")}
                  required
                />
              </label>
              <label className="field">
                <span>{t("encadreur")}</span>
                <select
                  value={form.supervisorId}
                  onChange={(e) =>
                    setForm({ ...form, supervisorId: e.target.value })
                  }
                >
                  <option value="">{t("select_encadreur")}</option>
                  {supervisors.map((supervisor) => (
                    <option key={supervisor.id} value={supervisor.id}>
                      {supervisor.firstName} {supervisor.lastName}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="action-row">
              <button className="button button-primary" disabled={submitting}>
                <Plus size={16} />
                {submitting ? t("creating_offer") : t("create_offer")}
              </button>
            </div>
          </form>
        </Card>
      </PageSection>

      {/* Offers list */}
      <PageSection
        title={t("published_offers")}
        description={t("published_offers_desc")}
        actions={
          <div className="filter-tabs">
            {["all", "active", "inactive", "expired"].map((f) => (
              <button
                key={f}
                className={`filter-tab ${filter === f ? "active" : ""}`}
                onClick={() => setFilter(f)}
              >
                {f === "all"
                  ? t("all")
                  : f === "active"
                  ? t("active")
                  : f === "inactive"
                  ? t("inactive")
                  : t("expired")}
              </button>
            ))}
          </div>
        }
      >
        {filteredOffers.length === 0 ? (
          <EmptyState
            title={t("no_offers")}
            description={t("offers_appear_here")}
          />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("post")}</th>
                    <th>{t("department")}</th>
                    <th>{t("location")}</th>
                    <th>{t("duration")}</th>
                    <th>{t("status")}</th>
                    <th>{t("encadreur")}</th>
                    <th>{t("candidates")}</th>
                    <th>{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOffers.map((offer) => (
                    <tr key={offer.id}>
                      <td>
                        {editingId === offer.id ? (
                          <input
                            value={editForm.title}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                title: e.target.value,
                              })
                            }
                            className="table-input"
                          />
                        ) : (
                          <>
                            <strong>{offer.title}</strong>
                            <div className="cell-note">{offer.type}</div>
                          </>
                        )}
                      </td>
                      <td>
                        {editingId === offer.id ? (
                          <input
                            value={editForm.department}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                department: e.target.value,
                              })
                            }
                            className="table-input"
                          />
                        ) : (
                          offer.department
                        )}
                      </td>
                      <td>
                        {editingId === offer.id ? (
                          <input
                            value={editForm.location}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                location: e.target.value,
                              })
                            }
                            className="table-input"
                          />
                        ) : (
                          offer.location
                        )}
                      </td>
                      <td>
                        {editingId === offer.id ? (
                          <input
                            value={editForm.duration}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                duration: e.target.value,
                              })
                            }
                            className="table-input"
                          />
                        ) : (
                          offer.duration
                        )}
                      </td>
                      <td>
                        <StatusBadge value={getStatusLabel(offer.status)} />
                      </td>
                      <td>
                        {editingId === offer.id ? (
                          <select
                            value={editForm.supervisorId}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                supervisorId: e.target.value,
                              })
                            }
                            className="table-input"
                          >
                            <option value="">{t("select_encadreur")}</option>
                            {supervisors.map((supervisor) => (
                              <option key={supervisor.id} value={supervisor.id}>
                                {supervisor.firstName} {supervisor.lastName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          offer.supervisorName || "-"
                        )}
                      </td>
                      <td>
                        <button
                          className="button button-small button-secondary"
                          onClick={() => setSelectedOfferId(offer.id)}
                        >
                          <Users size={14} />
                          {offer.applications || 0}
                        </button>
                      </td>
                      <td>
                        {editingId === offer.id ? (
                          <div className="action-row">
                            <button
                              className="button button-small"
                              onClick={saveEdit}
                            >
                              {t("save")}
                            </button>
                            <button
                              className="button button-small button-ghost"
                              onClick={() => setEditingId(null)}
                            >
                              {t("cancel")}
                            </button>
                          </div>
                        ) : (
                          <div className="action-row">
                            <button
                              className="button button-small button-ghost"
                              onClick={() => startEdit(offer)}
                              title={t("edit")}
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              className="button button-small button-danger"
                              onClick={() => void deleteOffer(offer.id)}
                              title={t("delete_offer")}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </PageSection>

      {selectedOfferId && (
        <PageSection
          title={t("offer_applicants")}
          description={t("offer_applicants_desc")}
        >
          <Card>
            <div className="action-row" style={{ marginBottom: "1rem" }}>
              <button
                className="button button-secondary"
                onClick={() => setSelectedOfferId(null)}
              >
                {t("close")}
              </button>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("student_col")}</th>
                    <th>{t("email")}</th>
                    <th>{t("status")}</th>
                    <th>{t("date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOffers
                    .find((o) => o.id === selectedOfferId)
                    ?.applicants?.map((applicant: any) => (
                      <tr key={applicant.id}>
                        <td>
                          <strong>{applicant.studentName || "-"}</strong>
                        </td>
                        <td>{applicant.studentEmail || "-"}</td>
                        <td>
                          <StatusBadge value={applicant.status || "pending"} />
                        </td>
                        <td>
                          {String(applicant.appliedAt || "").slice(0, 10)}
                        </td>
                      </tr>
                    )) || (
                    <tr>
                      <td colSpan={4} style={{ textAlign: "center" }}>
                        {t("no_applicants")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </PageSection>
      )}
    </>
  );
}
