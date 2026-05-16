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

export default function StudentRequestsPage() {
  const { t } = useLanguage();
  const [requests, setRequests] = useState<any[]>([]);
  const [encadreurs, setEncadreurs] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedEncadreurs, setSelectedEncadreurs] = useState<Record<number, string>>({});

  const loadRequests = () => {
    setLoading(true);
    Promise.all([
      adminService.getStudentRequests(),
      adminService.getEncadreurOptions(),
    ])
      .then(([rows, encadreurRows]) => {
        setRequests(rows || []);
        setEncadreurs(encadreurRows || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const filteredRequests = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) {
      return requests;
    }
    return requests.filter((request) =>
      `${request.requester} ${request.university} ${request.type} ${request.status}`
        .toLowerCase()
        .includes(term),
    );
  }, [requests, search]);

  const approve = async (id: number) => {
    await adminService.approveStudentRequest(id);
    const request = requests.find((item) => item.id === id);
    const supervisorId = Number(selectedEncadreurs[id] || 0);
    if (request?.studentId && supervisorId) {
      await adminService.createAssignment({
        studentId: request.studentId,
        supervisorId,
      });
    }
    toast.success(t("request_approved"));
    loadRequests();
  };

  const reject = async (id: number) => {
    await adminService.rejectStudentRequest(id);
    toast.success(t("request_rejected"));
    loadRequests();
  };

  if (loading) {
    return <LoadingState label={t("loading_requests")} />;
  }

  return (
    <PageSection
      title={t("student_requests_title")}
      description={t("student_requests_desc")}
      actions={
        <input
          className="toolbar-input"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("search_requests")}
        />
      }
    >
      {filteredRequests.length === 0 ? (
        <EmptyState
          title={t("no_requests_found")}
          description={t("no_requests_found_desc")}
        />
      ) : (
        <Card>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("requester")}</th>
                  <th>{t("university")}</th>
                  <th>{t("type")}</th>
                  <th>{t("status")}</th>
                  <th>{t("encadreur")}</th>
                  <th>{t("date")}</th>
                  <th>{t("actions")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.map((request) => (
                  <tr key={request.id}>
                    <td>{request.requester}</td>
                    <td>{request.university || "-"}</td>
                    <td>{request.type}</td>
                    <td>
                      <StatusBadge value={request.status} />
                    </td>
                    <td>
                      <select
                        value={selectedEncadreurs[request.id] || ""}
                        onChange={(event) =>
                          setSelectedEncadreurs((current) => ({
                            ...current,
                            [request.id]: event.target.value,
                          }))
                        }
                      >
                        <option value="">{t("select_encadreur")}</option>
                        {encadreurs.map((encadreur) => (
                          <option key={encadreur.id} value={encadreur.id}>
                            {encadreur.firstName} {encadreur.lastName}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{String(request.date || "").slice(0, 10)}</td>
                    <td>
                      {request.status === "approved" ||
                      request.status === "rejected" ? (
                        <span className="cell-note">{t("resolved")}</span>
                      ) : (
                        <div className="action-row">
                          <button
                            className="button button-small"
                            onClick={() => void approve(request.id)}
                          >
                            {t("approve")}
                          </button>
                          <button
                            className="button button-small button-danger"
                            onClick={() => void reject(request.id)}
                          >
                            {t("reject")}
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
  );
}
