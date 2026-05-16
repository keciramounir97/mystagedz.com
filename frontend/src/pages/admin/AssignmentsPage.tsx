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

export default function AssignmentsPage() {
  const { t } = useLanguage();
  const [users, setUsers] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [form, setForm] = useState({
    studentId: "",
    supervisorId: "",
    offerId: "",
  });
  const [loading, setLoading] = useState(true);

  const loadData = () => {
    setLoading(true);
    Promise.all([
      adminService.getUsers(),
      adminService.getAssignments(),
      adminService.getOffers(),
    ])
      .then(([userRows, assignmentRows, offerRows]) => {
        setUsers(userRows || []);
        setAssignments(assignmentRows || []);
        setOffers(offerRows || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const students = useMemo(
    () =>
      users.filter(
        (user) =>
          user.role === "STUDENT" && user.isActive && user.emailVerified,
      ),
    [users],
  );
  const supervisors = useMemo(
    () =>
      users.filter(
        (user) =>
          user.role === "ENCADREUR" && user.isActive && user.emailVerified,
      ),
    [users],
  );

  const createAssignment = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await adminService.createAssignment({
        studentId: Number(form.studentId),
        supervisorId: Number(form.supervisorId),
        offerId: form.offerId ? Number(form.offerId) : undefined,
      });
      toast.success(t("assignment_created"));
      setForm({ studentId: "", supervisorId: "", offerId: "" });
      loadData();
    } catch (error: any) {
      toast.error(error?.message || t("unable_create_assignment"));
    }
  };

  const removeAssignment = async (id: number) => {
    await adminService.deleteAssignment(id);
    toast.success(t("assignment_removed"));
    loadData();
  };

  if (loading) {
    return <LoadingState label={t("loading_assignments")} />;
  }

  return (
    <>
      <PageSection
        title={t("assignments_title")}
        description={t("assignments_desc")}
      >
        <Card>
          <form className="stack-form" onSubmit={createAssignment}>
            <div className="form-grid two-columns">
              <label className="field">
                <span>{t("student")}</span>
                <select
                  value={form.studentId}
                  onChange={(event) =>
                    setForm({ ...form, studentId: event.target.value })
                  }
                  required
                >
                  <option value="">{t("select_student")}</option>
                  {students.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.firstName} {user.lastName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{t("encadreur")}</span>
                <select
                  value={form.supervisorId}
                  onChange={(event) =>
                    setForm({ ...form, supervisorId: event.target.value })
                  }
                  required
                >
                  <option value="">{t("select_encadreur")}</option>
                  {supervisors.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.firstName} {user.lastName}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field">
              <span>{t("offers")}</span>
              <select
                value={form.offerId}
                onChange={(event) =>
                  setForm({ ...form, offerId: event.target.value })
                }
              >
                <option value="">{t("published_offers")}</option>
                {offers.map((offer) => (
                  <option key={offer.id} value={offer.id}>
                    {offer.title}
                  </option>
                ))}
              </select>
            </label>
            <button className="button button-primary">
              {t("create_assignment")}
            </button>
          </form>
        </Card>
      </PageSection>

      <PageSection
        title={t("current_assignments")}
        description={t("current_assignments_desc")}
      >
        {assignments.length === 0 ? (
          <EmptyState
            title={t("no_assignments_yet")}
            description={t("create_first_assignment")}
          />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("student_col")}</th>
                    <th>{t("supervisor_col")}</th>
                    <th>{t("offers")}</th>
                    <th>{t("status_col")}</th>
                    <th>{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {assignments.map((assignment) => (
                    <tr key={assignment.id}>
                      <td>
                        {assignment.studentFirstName}{" "}
                        {assignment.studentLastName}
                      </td>
                      <td>
                        {assignment.supervisorFirstName}{" "}
                        {assignment.supervisorLastName}
                      </td>
                      <td>{assignment.offer_id || assignment.offerId || "-"}</td>
                      <td>
                        <StatusBadge value={assignment.status} />
                      </td>
                      <td>
                        <button
                          className="button button-small button-danger"
                          onClick={() => void removeAssignment(assignment.id)}
                        >
                          {t("remove")}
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
