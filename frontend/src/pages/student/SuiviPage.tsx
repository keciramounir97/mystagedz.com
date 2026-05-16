import React, { useEffect, useState } from "react";
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
  StatusBadge,
} from "../../components/AppPrimitives";
import { studentService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

export default function SuiviPage() {
  const { t } = useLanguage();
  const [timeline, setTimeline] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([studentService.getTracking(), studentService.getFeedback()])
      .then(([timelineRows, feedbackRows]) => {
        setTimeline(timelineRows || []);
        setFeedback(feedbackRows || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <LoadingState label={t("loading_progress")} />;
  }

  return (
    <>
      <PageSection
        title={t("workflow_progress")}
        description={t("workflow_progress_desc")}
      >
        {timeline.length === 0 ? (
          <EmptyState
            title={t("no_workflow_steps_yet")}
            description={t("workflow_steps_appear")}
          />
        ) : (
          <div className="timeline">
            {timeline.map((step, index) => (
              <Card key={`${step.step}-${index}`} className="timeline-item">
                <div className="detail-grid">
                  <div>
                    <strong>{step.step}</strong>
                    <p className="muted">
                      {step.date
                        ? String(step.date).slice(0, 10)
                        : t("no_date_yet")}
                    </p>
                  </div>
                  <StatusBadge value={step.status} />
                </div>
              </Card>
            ))}
          </div>
        )}
      </PageSection>

      <PageSection
        title={t("feedback_history")}
        description={t("feedback_history_desc")}
      >
        {feedback.length === 0 ? (
          <EmptyState
            title={t("no_feedback_entries_yet")}
            description={t("feedback_appear")}
          />
        ) : (
          <div className="stack-list">
            {feedback.map((item) => (
              <Card key={item.id}>
                <div className="detail-grid">
                  <div>
                    <div className="feedback-score">
                      <strong>{t("score")}:</strong>{" "}
                      {item.score || t("no_notes_available")}
                    </div>
                    <p className="muted">
                      {item.notes || t("no_notes_available")}
                    </p>
                  </div>
                  <StatusBadge value={item.status} />
                </div>
              </Card>
            ))}
          </div>
        )}
      </PageSection>
    </>
  );
}
