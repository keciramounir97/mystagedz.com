import React, { useEffect, useState } from "react";
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
  StatusBadge,
} from "../../components/AppPrimitives";
import { supervisorService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

export default function StagiairesPage() {
  const { t } = useLanguage();
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supervisorService
      .getStudents()
      .then((rows) => setStudents(rows || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <LoadingState label={t("loading_assigned_students")} />;
  }

  return (
    <PageSection
      title={t("assigned_students_title")}
      description={t("assigned_students_desc")}
    >
      {students.length === 0 ? (
        <EmptyState
          title={t("no_assigned_students")}
          description={t("no_assigned_students_desc")}
        />
      ) : (
        <Card>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("name_col")}</th>
                  <th>{t("university")}</th>
                  <th>{t("specialty")}</th>
                  <th>{t("status")}</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => (
                  <tr key={student.studentId}>
                    <td>
                      <strong>{student.studentName}</strong>
                      <p className="muted">{student.email}</p>
                    </td>
                    <td>{student.university}</td>
                    <td>{student.specialty}</td>
                    <td>
                      <StatusBadge value={student.requestStatus} />
                      <span className="cell-note">
                        {student.documentsCount} documents
                      </span>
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
