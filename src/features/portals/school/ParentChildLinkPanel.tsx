import { useMemo, useState, type FormEvent } from 'react';
import {
  linkParentChild,
  unlinkParentChild,
  type SchoolStudentSummary,
  type SchoolUser,
} from './schoolApi';

const COLORS = {
  navy: '#142E40',
  teal: '#0D8278',
  bg: '#F3F7F7',
  white: '#FFFFFF',
  ink: '#203746',
  muted: '#536773',
  border: '#D9E3E6',
};

interface ParentChildLinkPanelProps {
  parents: SchoolUser[];
  students: SchoolStudentSummary[];
  onChanged: () => Promise<void> | void;
}

export function ParentChildLinkPanel({ parents, students, onChanged }: ParentChildLinkPanelProps) {
  const [parentUserId, setParentUserId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [relationship, setRelationship] = useState('Parent');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const studentNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const student of students) map.set(student.id, student.name);
    return map;
  }, [students]);

  const handleLink = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!parentUserId || !studentId) {
      setError('Choose a parent account and a student.');
      return;
    }
    setBusy('link');
    try {
      await linkParentChild({
        parentUserId,
        studentId,
        relationship: relationship.trim() || 'Parent',
      });
      setStudentId('');
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not link the family account.');
    } finally {
      setBusy(null);
    }
  };

  const handleUnlink = async (parentId: string, linkedStudentId: string) => {
    if (
      !window.confirm(
        `Unlink ${studentNames.get(linkedStudentId) ?? linkedStudentId} from this parent account?`,
      )
    ) {
      return;
    }
    setError('');
    setBusy(`unlink:${parentId}:${linkedStudentId}`);
    try {
      await unlinkParentChild({ parentUserId: parentId, studentId: linkedStudentId });
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unlink the family account.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section
      aria-labelledby="parent-link-heading"
      className="card space-y-4"
      style={{ borderColor: COLORS.border }}
    >
      <div>
        <h2 id="parent-link-heading" className="section-title">
          Parent &amp; caregiver links
        </h2>
        <p className="hint">
          Verify family relationships for your school only. Parents cannot search for students
          themselves.
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border px-3 py-2 text-sm font-semibold"
          style={{ borderColor: '#8A1F1F', background: COLORS.white, color: '#8A1F1F' }}
        >
          {error}
        </p>
      ) : null}

      {parents.length === 0 ? (
        <p className="hint">Provision a Parent account first, then link it to a student here.</p>
      ) : (
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(event) => void handleLink(event)}>
          <div>
            <label className="label" htmlFor="link-parent">
              Parent account
            </label>
            <select
              id="link-parent"
              className="select"
              value={parentUserId}
              onChange={(event) => setParentUserId(event.target.value)}
              required
            >
              <option value="">Choose a parent</option>
              {parents.map((parent) => (
                <option key={parent.id} value={parent.id}>
                  {parent.name} ({parent.email})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="link-student">
              Student
            </label>
            <select
              id="link-student"
              className="select"
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              required
            >
              <option value="">Choose a student</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="link-relationship">
              Relationship
            </label>
            <input
              id="link-relationship"
              className="input"
              value={relationship}
              onChange={(event) => setRelationship(event.target.value)}
              placeholder="Parent / Guardian / Caregiver"
            />
          </div>
          <div className="flex items-end">
            <button type="submit" className="btn btn-primary" disabled={busy === 'link' || students.length === 0}>
              {busy === 'link' ? 'Linking…' : 'Link parent to student'}
            </button>
          </div>
        </form>
      )}

      {parents.length > 0 ? (
        <div className="space-y-2">
          {parents.map((parent) => {
            const linked = Array.isArray(parent.linkedStudentIds) ? parent.linkedStudentIds : [];
            return (
              <div
                key={parent.id}
                className="rounded-lg border p-3"
                style={{ borderColor: COLORS.border, background: COLORS.white }}
              >
                <p className="font-bold" style={{ color: COLORS.navy }}>
                  {parent.name}
                </p>
                <p className="hint">{parent.email}</p>
                {linked.length === 0 ? (
                  <p className="hint mt-1">No linked students yet.</p>
                ) : (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {linked.map((linkedId) => (
                      <li
                        key={linkedId}
                        className="flex items-center gap-2 rounded-lg border px-2 py-1 text-sm"
                        style={{ borderColor: COLORS.border, background: COLORS.bg, color: COLORS.ink }}
                      >
                        <span>{studentNames.get(linkedId) ?? linkedId}</span>
                        <button
                          type="button"
                          className="btn btn-secondary !min-h-7 !px-2 text-xs"
                          disabled={busy === `unlink:${parent.id}:${linkedId}`}
                          onClick={() => void handleUnlink(parent.id, linkedId)}
                        >
                          Unlink
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
