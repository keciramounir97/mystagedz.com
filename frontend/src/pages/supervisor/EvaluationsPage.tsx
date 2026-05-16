import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
  StatusBadge,
} from "../../components/AppPrimitives";
import { supervisorService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

export default function EvaluationsPage() {
  const { t } = useLanguage();
  const [students, setStudents] = useState<any[]>([]);
  const [evaluations, setEvaluations] = useState<any[]>([]);
  const [form, setForm] = useState({ studentId: "", score: "", notes: "" });
  const [loading, setLoading] = useState(true);

  const loadData = () => {
    setLoading(true);
    Promise.all([
      supervisorService.getStudents(),
      supervisorService.getEvaluations(),
    ])
      .then(([studentRows, evaluationRows]) => {
        setStudents(studentRows || []);
        setEvaluations(evaluationRows || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const selected = students.find(
      (student) => String(student.studentId) === form.studentId,
    );
    if (!selected) {
      toast.error(t("select_assigned_student"));
      return;
    }
    try {
      await supervisorService.saveEvaluation({
        studentId: Number(form.studentId),
        studentName: selected.studentName,
        score: Number(form.score),
        notes: form.notes,
      });
      toast.success(t("feedback_saved"));
      setForm({ studentId: "", score: "", notes: "" });
      loadData();
    } catch (error: any) {
      toast.error(error?.message || t("unable_save_feedback"));
    }
  };

  if (loading) {
    return <LoadingState label={t("loading_feedback")} />;
  }

  return (
    <>
      <PageSection
        title={t("add_feedback")}
        description={t("add_feedback_desc")}
      >
        <Card>
          <form className="stack-form" onSubmit={submit}>
            <label className="field">
              <span>{t("assigned_students_title")}</span>
              <select
                value={form.studentId}
                onChange={(event) =>
                  setForm({ ...form, studentId: event.target.value })
                }
                required
              >
                <option value="">{t("select_assigned_student")}</option>
                {students.map((student) => (
                  <option key={student.studentId} value={student.studentId}>
                    {student.studentName}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("score")}</span>
              <input
                type="number"
                value={form.score}
                onChange={(event) =>
                  setForm({ ...form, score: event.target.value })
                }
                required
              />
            </label>
            <label className="field">
              <span>{t("comments")}</span>
              <textarea
                value={form.notes}
                onChange={(event) =>
                  setForm({ ...form, notes: event.target.value })
                }
                rows={3}
              />
            </label>
            <button className="button button-primary">
              {t("save_feedback")}
            </button>
          </form>
        </Card>
      </PageSection>

      <PageSection
        title={t("feedback_history_title")}
        description={t("feedback_history_desc")}
      >
        {evaluations.length === 0 ? (
          <EmptyState
            title={t("no_feedback_yet")}
            description={t("create_first_evaluation")}
          />
        ) : (
          <div className="stack-list">
            {evaluations.map((evaluation) => (
              <Card key={evaluation.id}>
                <div className="detail-grid">
                  <div>
                    <strong>{evaluation.studentName}</strong>
                    <p className="muted">Score: {evaluation.score}</p>
                    <p>{evaluation.notes}</p>
                  </div>
                  <StatusBadge value={evaluation.status} />
                </div>
              </Card>
            ))}
          </div>
        )}
      </PageSection>
    </>
  );
}
