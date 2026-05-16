import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  FileText,
  MessageSquare,
  Users,
} from "lucide-react";
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
  StatusBadge,
} from "../../components/AppPrimitives";
import { supervisorService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

export default function SupervisorDashboard() {
  const { t } = useLanguage();
  const [dashboard, setDashboard] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [evaluations, setEvaluations] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      supervisorService.getDashboard(),
      supervisorService.getStudents(),
      supervisorService.getEvaluations(),
      supervisorService.getSubjects(),
    ])
      .then(([dashboardPayload, studentRows, evaluationRows, subjectRows]) => {
        setDashboard(dashboardPayload);
        setStudents(studentRows || []);
        setEvaluations(evaluationRows || []);
        setSubjects(subjectRows || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const completedEvaluations = useMemo(
    () =>
      evaluations.filter((evaluation) => evaluation.status === "completed"),
    [evaluations],
  );

  if (loading) {
    return <LoadingState label={t("loading")} />;
  }

  return (
    <div className="student-dash">
      <div className="dash-grid-4">
        <Card className="stat-card stat-blue">
          <div className="stat-header">
            <span className="stat-label">{t("assigned_students")}</span>
            <div className="stat-icon">
              <Users size={16} />
            </div>
          </div>
          <strong className="stat-value">{dashboard?.internsCount || 0}</strong>
          <Link to="/encadreur/students" className="stat-link">
            {t("assigned_students_title")} <ArrowRight size={12} />
          </Link>
        </Card>

        <Card className="stat-card stat-amber">
          <div className="stat-header">
            <span className="stat-label">{t("feedback")}</span>
            <div className="stat-icon">
              <Award size={16} />
            </div>
          </div>
          <strong className="stat-value">
            {dashboard?.pendingEvaluations || 0}
          </strong>
          <Link to="/encadreur/feedback" className="stat-link">
            {t("save_feedback")} <ArrowRight size={12} />
          </Link>
        </Card>

        <Card className="stat-card stat-green">
          <div className="stat-header">
            <span className="stat-label">{t("work_documents")}</span>
            <div className="stat-icon">
              <BookOpenCheck size={16} />
            </div>
          </div>
          <strong className="stat-value">
            {dashboard?.activeSubjects || subjects.length || 0}
          </strong>
          <Link to="/encadreur/subjects" className="stat-link">
            {t("work_documents_desc")} <ArrowRight size={12} />
          </Link>
        </Card>

        <Card className="stat-card stat-violet">
          <div className="stat-header">
            <span className="stat-label">{t("messages")}</span>
            <div className="stat-icon">
              <MessageSquare size={16} />
            </div>
          </div>
          <strong className="stat-value">
            {dashboard?.recentMessages?.length || 0}
          </strong>
          <Link to="/encadreur/messages" className="stat-link">
            {t("open_chat")} <ArrowRight size={12} />
          </Link>
        </Card>
      </div>

      <div className="dash-grid-2-1">
        <Card>
          <div className="card-title-row">
            <Users size={16} />
            <strong>{t("assigned_students_title")}</strong>
          </div>
          {students.length === 0 ? (
            <EmptyState
              title={t("no_assigned_students")}
              description={t("no_assigned_students_desc")}
            />
          ) : (
            <div className="mini-list">
              {students.slice(0, 4).map((student) => (
                <div key={student.studentId} className="mini-list-item">
                  <div>
                    <strong>{student.studentName}</strong>
                    <span className="cell-note">{student.specialty}</span>
                  </div>
                  <StatusBadge value={student.requestStatus} />
                </div>
              ))}
            </div>
          )}
          <Link to="/encadreur/students" className="card-footer-link">
            {t("assigned_students")} <ArrowRight size={12} />
          </Link>
        </Card>

        <Card>
          <div className="card-title-row">
            <Award size={16} />
            <strong>{t("feedback_history_title")}</strong>
          </div>
          {completedEvaluations.length === 0 ? (
            <EmptyState
              title={t("no_feedback_yet")}
              description={t("create_first_evaluation")}
            />
          ) : (
            <div className="mini-list">
              {completedEvaluations.slice(0, 4).map((evaluation) => (
                <div key={evaluation.id} className="mini-list-item">
                  <div>
                    <strong>{evaluation.studentName}</strong>
                    <span className="cell-note">{evaluation.notes}</span>
                  </div>
                  <StatusBadge value={`${evaluation.score}/20`} />
                </div>
              ))}
            </div>
          )}
          <Link to="/encadreur/feedback" className="card-footer-link">
            {t("feedback")} <ArrowRight size={12} />
          </Link>
        </Card>
      </div>

      <PageSection
        title={t("recent_messages")}
        description={t("supervisor_requests_desc")}
      >
        {dashboard?.recentMessages?.length ? (
          <div className="stack-list">
            {dashboard.recentMessages.map((message: any) => (
              <Card key={message.id}>
                <div className="message-row">
                  <strong>{message.author}</strong>
                  <span className="cell-note">
                    {String(message.sentAt || "").replace("T", " ").slice(0, 16)}
                  </span>
                </div>
                <p>{message.message}</p>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            title={t("no_messages")}
            description={t("send_first_message")}
          />
        )}
      </PageSection>

      <PageSection
        title={t("work_documents")}
        description={t("work_documents_desc")}
      >
        {subjects.length === 0 ? (
          <EmptyState title={t("empty")} description={t("work_documents_desc")} />
        ) : (
          <div className="stack-list">
            {subjects.slice(0, 3).map((subject) => (
              <Card key={subject.id}>
                <div className="detail-grid">
                  <div>
                    <strong>{subject.title}</strong>
                    <p className="muted">{subject.department}</p>
                  </div>
                  <StatusBadge value={subject.status} />
                </div>
                <p className="cell-note">{subject.seats} seats</p>
              </Card>
            ))}
          </div>
        )}
      </PageSection>
    </div>
  );
}
