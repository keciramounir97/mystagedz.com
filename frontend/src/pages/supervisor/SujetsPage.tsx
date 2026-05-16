import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Card, EmptyState, LoadingState, PageSection, StatusBadge } from "../../components/AppPrimitives";
import { supervisorService } from "../../lib/services";

export default function SujetsPage() {
  const [subjects, setSubjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ title: "", department: "", seats: 1 });

  const loadSubjects = () => {
    setLoading(true);
    supervisorService
      .getSubjects()
      .then((rows) => setSubjects(rows || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSubjects();
  }, []);

  const createSubject = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await supervisorService.createSubject(form);
      toast.success("Subject created.");
      setForm({ title: "", department: "", seats: 1 });
      loadSubjects();
    } catch (error: any) {
      toast.error(error?.message || "Unable to create subject.");
    }
  };

  if (loading) {
    return <LoadingState label="Loading subjects..." />;
  }

  return (
    <>
      <PageSection title="Create subject" description="Publish a supervision subject for assigned internship work.">
        <Card>
          <form className="stack-form" onSubmit={createSubject}>
            <label className="field">
              <span>Title</span>
              <input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required />
            </label>
            <div className="form-grid two-columns">
              <label className="field">
                <span>Department</span>
                <input value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} required />
              </label>
              <label className="field">
                <span>Seats</span>
                <input type="number" min={1} value={form.seats} onChange={(event) => setForm({ ...form, seats: Number(event.target.value) })} required />
              </label>
            </div>
            <button className="button button-primary">Create subject</button>
          </form>
        </Card>
      </PageSection>

      <PageSection title="My subjects" description="Current subjects owned by your encadreur account.">
        {subjects.length === 0 ? (
          <EmptyState title="No subjects yet" description="Create your first subject above." />
        ) : (
          <div className="stack-list">
            {subjects.map((subject) => (
              <Card key={subject.id}>
                <div className="detail-grid">
                  <div>
                    <strong>{subject.title}</strong>
                    <p className="muted">{subject.department}</p>
                    <p className="cell-note">{subject.seats} seats</p>
                  </div>
                  <StatusBadge value={subject.status} />
                </div>
              </Card>
            ))}
          </div>
        )}
      </PageSection>
    </>
  );
}
