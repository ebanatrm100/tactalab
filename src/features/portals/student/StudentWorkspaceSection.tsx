import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../../state/AppContext';
import {
  fetchStudentWorkspace,
  type StudentPromotionEntry,
  type StudentWorkspaceData,
} from './studentApi';

const COLORS = {
  navy: '#142E40',
  teal: '#0D8278',
  mint: '#62D5BC',
  gold: '#E9B85B',
  bg: '#DCE8EA',
  white: '#FFFFFF',
  ink: '#173344',
  muted: '#425B69',
  border: '#C8D8DA',
};

function formatDate(value: string | number | null | undefined): string {
  if (value == null || value === '') return '—';
  const parsed = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(parsed)) return String(value);
  return new Date(parsed).toLocaleDateString();
}

const QUICK_LINKS = [
  { to: '/lessons', label: 'My Lessons', description: 'Open your assigned lessons.' },
  { to: '/toolkit', label: 'Study Toolkit', description: 'Use study tools and accessibility helpers.' },
  { to: '/progress', label: 'My Progress', description: 'See your completed lessons and scores.' },
  { to: '/settings', label: 'Accessibility Settings', description: 'Adjust text, contrast, and voice options.' },
];

export function StudentWorkspaceSection() {
  const { activeStudent, sessionUser } = useApp();
  const [data, setData] = useState<StudentWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchStudentWorkspace()
      .then((result) => {
        if (!active) return;
        setData(result);
        setOffline(false);
      })
      .catch(() => {
        if (!active) return;
        setData(null);
        setOffline(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const placement = data?.placement ?? null;
  const school = placement?.schoolId ?? activeStudent?.schoolId ?? sessionUser?.schoolId ?? '—';
  const academicYear = placement?.academicYear || activeStudent?.academicYear || '—';
  const classLabel =
    placement?.className || placement?.classId || activeStudent?.classId || '—';
  const gradeLevel =
    placement?.gradeLevel || activeStudent?.gradeLevel || activeStudent?.classLevel || '—';
  const enrolmentStatus = placement?.enrolmentStatus || activeStudent?.enrolmentStatus || 'active';
  const history: StudentPromotionEntry[] =
    data?.promotionHistory ??
    (Array.isArray(activeStudent?.promotionHistory)
      ? (activeStudent.promotionHistory as StudentPromotionEntry[])
      : []);

  return (
    <div className="space-y-6">
      {offline ? (
        <p
          role="status"
          className="rounded-xl border px-4 py-3 text-sm font-semibold"
          style={{ borderColor: COLORS.border, background: COLORS.bg, color: COLORS.ink }}
        >
          The server is not reachable. Showing saved local placement data.
        </p>
      ) : null}

      <section
        aria-labelledby="student-placement-heading"
        className="card space-y-3"
        style={{ borderColor: COLORS.border }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="student-placement-heading" className="section-title">
            Current Academic Placement
          </h2>
          {loading ? (
            <span className="hint" role="status">
              Loading…
            </span>
          ) : null}
        </div>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'School', value: school },
            { label: 'Academic Year', value: academicYear },
            { label: 'Class', value: classLabel },
            { label: 'Grade / Year Level', value: gradeLevel },
            { label: 'Status', value: enrolmentStatus },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border p-3"
              style={{ borderColor: COLORS.border, background: COLORS.bg }}
            >
              <dt className="hint" style={{ color: COLORS.muted }}>
                {item.label}
              </dt>
              <dd className="mt-1 font-bold" style={{ color: COLORS.navy }}>
                {item.value}
              </dd>
            </div>
          ))}
        </dl>

        <details
          className="rounded-lg border p-3"
          style={{ borderColor: COLORS.border, background: COLORS.white }}
        >
          <summary
            className="cursor-pointer font-semibold"
            style={{ color: COLORS.navy }}
          >
            Academic Promotion History ({history.length})
          </summary>
          {history.length === 0 ? (
            <p className="hint mt-2">No promotions have been recorded yet.</p>
          ) : (
            <ol className="mt-3 space-y-2">
              {history.map((entry, index) => (
                <li
                  key={entry.id ?? `${entry.toAcademicYear ?? 'promo'}-${index}`}
                  className="rounded-lg border p-2 text-sm"
                  style={{ borderColor: COLORS.border, background: COLORS.bg, color: COLORS.ink }}
                >
                  <p className="font-semibold" style={{ color: COLORS.navy }}>
                    {entry.fromAcademicYear ?? '—'} → {entry.toAcademicYear ?? '—'}
                  </p>
                  <p className="hint">
                    Class {entry.fromClassId ?? '—'} → {entry.toClassId ?? '—'} · Grade{' '}
                    {entry.fromGradeLevel ?? '—'} → {entry.toGradeLevel ?? '—'}
                  </p>
                  <p className="hint">
                    Effective {formatDate(entry.effectiveDate)} · Recorded{' '}
                    {formatDate(entry.recordedAt)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </details>
      </section>

      {data ? (
        <section className="card space-y-2" style={{ borderColor: COLORS.border }}>
          <h2 className="section-title">My Learning Summary</h2>
          <p className="text-sm" style={{ color: COLORS.ink }}>
            Assigned lessons: <strong>{data.assignedLessons.length}</strong> · Progress records:{' '}
            <strong>{data.personalProgress.length}</strong>
          </p>
        </section>
      ) : null}

      <section aria-labelledby="student-links-heading" className="card space-y-3" style={{ borderColor: COLORS.border }}>
        <h2 id="student-links-heading" className="section-title">
          My Tools
        </h2>
        <nav aria-label="Student tools" className="grid gap-3 sm:grid-cols-2">
          {QUICK_LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="block rounded-xl border p-3 no-underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
              style={{ borderColor: COLORS.border, background: COLORS.bg, color: COLORS.navy }}
            >
              <span className="block font-bold" style={{ color: COLORS.navy }}>
                {link.label} →
              </span>
              <span className="hint block" style={{ color: COLORS.muted }}>
                {link.description}
              </span>
            </Link>
          ))}
        </nav>
      </section>
    </div>
  );
}
