import { useMemo, useState, type FormEvent } from 'react';
import {
  commitSchoolPromotions,
  previewSchoolPromotions,
  type PromotionCommitResult,
  type PromotionPreviewResult,
  type SchoolClass,
  type SchoolStudentSummary,
} from './schoolApi';

const COLORS = {
  navy: '#142E40',
  teal: '#0D8278',
  bg: '#E8F0F2',
  white: '#FFFFFF',
  ink: '#173344',
  muted: '#425B69',
  border: '#C8D8DA',
};

interface AcademicPromotionPanelProps {
  students: SchoolStudentSummary[];
  classes: SchoolClass[];
  onCommitted: () => Promise<void> | void;
}

export function AcademicPromotionPanel({
  students,
  classes,
  onCommitted,
}: AcademicPromotionPanelProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetAcademicYear, setTargetAcademicYear] = useState('');
  const [targetClassId, setTargetClassId] = useState('');
  const [targetGradeLevel, setTargetGradeLevel] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [preview, setPreview] = useState<PromotionPreviewResult | null>(null);
  const [committed, setCommitted] = useState<PromotionCommitResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'preview' | 'commit' | null>(null);

  const classNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const cls of classes) map.set(cls.id, cls.name);
    return map;
  }, [classes]);

  const toggleStudent = (studentId: string) => {
    setSelectedIds((current) =>
      current.includes(studentId)
        ? current.filter((id) => id !== studentId)
        : [...current, studentId],
    );
    setPreview(null);
    setCommitted(null);
  };

  const selectsAll = students.length > 0 && selectedIds.length === students.length;
  const toggleAll = () => {
    setSelectedIds(selectsAll ? [] : students.map((student) => student.id));
    setPreview(null);
    setCommitted(null);
  };

  const buildInput = () => ({
    studentIds: selectedIds,
    targetAcademicYear: targetAcademicYear.trim(),
    targetClassId: targetClassId.trim(),
    targetGradeLevel: targetGradeLevel.trim(),
    effectiveDate: effectiveDate.trim(),
  });

  const validate = (): boolean => {
    setError('');
    if (selectedIds.length === 0) {
      setError('Select at least one student.');
      return false;
    }
    if (!targetAcademicYear.trim() || !targetClassId.trim() || !targetGradeLevel.trim() || !effectiveDate.trim()) {
      setError('Choose the target academic year, class, grade level, and effective date.');
      return false;
    }
    return true;
  };

  const handlePreview = async (event: FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    setBusy('preview');
    setCommitted(null);
    try {
      const result = await previewSchoolPromotions(buildInput());
      setPreview(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not preview promotions.');
    } finally {
      setBusy(null);
    }
  };

  const handleCommit = async () => {
    if (!preview || preview.eligible.length === 0) return;
    if (
      !window.confirm(
        `Promote ${preview.eligible.length} student(s) to ${preview.target.targetAcademicYear}?`,
      )
    ) {
      return;
    }
    setBusy('commit');
    setError('');
    try {
      const result = await commitSchoolPromotions(buildInput());
      setCommitted(result);
      setPreview(null);
      setSelectedIds([]);
      await onCommitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not commit promotions.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section
      aria-labelledby="promotions-heading"
      className="card space-y-4"
      style={{ borderColor: COLORS.border }}
    >
      <div>
        <h2 id="promotions-heading" className="section-title">
          Academic promotion manager
        </h2>
        <p className="hint">
          Select students in your school, preview eligibility, then commit the promotion. Previous
          placement history and progress are kept.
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

      {committed ? (
        <p
          role="status"
          className="rounded-xl border px-3 py-2 text-sm font-semibold"
          style={{ borderColor: COLORS.teal, background: COLORS.bg, color: COLORS.navy }}
        >
          Promotion committed: {committed.promotedCount} promoted, {committed.skippedCount} skipped.
        </p>
      ) : null}

      {students.length === 0 ? (
        <p className="hint">No students are registered for this school yet.</p>
      ) : (
        <fieldset>
          <legend className="label">Step 1: Select students</legend>
          <div className="mb-2">
            <button
              type="button"
              className="btn btn-secondary !min-h-8 !px-3 text-sm"
              onClick={toggleAll}
            >
              {selectsAll ? 'Clear selection' : 'Select all students'}
            </button>
          </div>
          <ul className="space-y-2">
            {students.map((student) => {
              const checked = selectedIds.includes(student.id);
              const inputId = `promote-student-${student.id}`;
              return (
                <li key={student.id}>
                  <label
                    htmlFor={inputId}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border p-2"
                    style={{ borderColor: checked ? COLORS.teal : COLORS.border, background: COLORS.white }}
                  >
                    <input
                      id={inputId}
                      type="checkbox"
                      className="mt-1 h-5 w-5"
                      checked={checked}
                      onChange={() => toggleStudent(student.id)}
                      style={{ accentColor: COLORS.teal }}
                    />
                    <span className="text-sm" style={{ color: COLORS.ink }}>
                      <span className="block font-semibold" style={{ color: COLORS.navy }}>
                        {student.name}
                      </span>
                      <span className="hint">
                        Year {student.academicYear || '—'} · Class{' '}
                        {student.classId ? classNames.get(student.classId) ?? student.classId : '—'} ·
                        Grade {student.gradeLevel || student.classLevel || '—'} ·{' '}
                        {student.enrolmentStatus}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}

      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(event) => void handlePreview(event)}>
        <div>
          <label className="label" htmlFor="promo-year">
            Target academic year
          </label>
          <input
            id="promo-year"
            className="input"
            value={targetAcademicYear}
            onChange={(event) => {
              setTargetAcademicYear(event.target.value);
              setPreview(null);
            }}
            placeholder="2026-2027"
            required
          />
        </div>
        <div>
          <label className="label" htmlFor="promo-class">
            Target class
          </label>
          <select
            id="promo-class"
            className="select"
            value={targetClassId}
            onChange={(event) => {
              const value = event.target.value;
              setTargetClassId(value);
              const cls = classes.find((item) => item.id === value);
              if (cls?.gradeLevel) setTargetGradeLevel(cls.gradeLevel);
              setPreview(null);
            }}
            required
          >
            <option value="">Choose a class</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="promo-grade">
            Target grade / year level
          </label>
          <input
            id="promo-grade"
            className="input"
            value={targetGradeLevel}
            onChange={(event) => {
              setTargetGradeLevel(event.target.value);
              setPreview(null);
            }}
            placeholder="S2"
            required
          />
        </div>
        <div>
          <label className="label" htmlFor="promo-date">
            Effective date
          </label>
          <input
            id="promo-date"
            type="date"
            className="input"
            value={effectiveDate}
            onChange={(event) => {
              setEffectiveDate(event.target.value);
              setPreview(null);
            }}
            required
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-4">
          <button type="submit" className="btn btn-primary" disabled={busy !== null}>
            {busy === 'preview' ? 'Previewing…' : 'Preview Promotion'}
          </button>
        </div>
      </form>

      {preview ? (
        <div className="space-y-3 rounded-lg border p-3" style={{ borderColor: COLORS.border, background: COLORS.bg }}>
          <h3 className="font-bold" style={{ color: COLORS.navy }}>
            Promotion preview
          </h3>
          <p className="text-sm" style={{ color: COLORS.ink }}>
            Eligible: <strong>{preview.eligible.length}</strong> · Duplicates skipped:{' '}
            <strong>{preview.skippedDuplicates.length}</strong> · Invalid:{' '}
            <strong>{preview.invalid.length}</strong>
          </p>
          {preview.eligible.length > 0 ? (
            <div>
              <p className="label">Eligible students</p>
              <ul className="mt-1 space-y-1 text-sm" style={{ color: COLORS.ink }}>
                {preview.eligible.map((item) => (
                  <li key={item.studentId}>
                    {item.name || item.studentId}: {item.fromAcademicYear ?? '—'} →{' '}
                    {preview.target.targetAcademicYear}; grade {item.fromGradeLevel ?? '—'} →{' '}
                    {preview.target.targetGradeLevel}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="hint">No students are eligible with the current selection.</p>
          )}
          {preview.skippedDuplicates.length > 0 ? (
            <div>
              <p className="label" style={{ color: '#7A5A12' }}>
                Duplicates flagged (not promoted)
              </p>
              <ul className="mt-1 space-y-1 text-sm" style={{ color: '#7A5A12' }}>
                {preview.skippedDuplicates.map((item) => (
                  <li key={item.studentId}>
                    {item.name || item.studentId}: {item.reason.replace(/-/g, ' ')}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {preview.invalid.length > 0 ? (
            <div>
              <p className="label" style={{ color: '#8A1F1F' }}>
                Invalid selections
              </p>
              <ul className="mt-1 space-y-1 text-sm" style={{ color: '#8A1F1F' }}>
                {preview.invalid.map((item) => (
                  <li key={item.studentId}>
                    {item.studentId}: {item.reason.replace(/-/g, ' ')}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy !== null || preview.eligible.length === 0}
            onClick={() => void handleCommit()}
          >
            {busy === 'commit' ? 'Committing…' : 'Confirm & Commit Promotion'}
          </button>
        </div>
      ) : null}
    </section>
  );
}
