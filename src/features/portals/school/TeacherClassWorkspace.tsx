import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../../state/AppContext';
import { fetchSchoolOverview, type SchoolClass, type SchoolOverview } from './schoolApi';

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

const QUICK_LINKS = [
  { to: '/studio', label: 'Lesson Studio', icon: '✍🏾', hint: 'Create and adapt lessons' },
  { to: '/lessons', label: 'Lessons', icon: '📚', hint: 'Open the lesson library' },
  { to: '/students', label: 'Student Roster', icon: '👥', hint: 'Manage learners and profiles' },
  { to: '/exams', label: 'Exams', icon: '📝', hint: 'Build accessible exam papers' },
  { to: '/progress', label: 'Progress', icon: '📈', hint: 'Follow learner progress' },
];

export function TeacherClassWorkspace() {
  const { sessionUser } = useApp();
  const [overview, setOverview] = useState<SchoolOverview | null>(null);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSchoolOverview();
      setOverview(data);
      setClasses(data.classes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your classes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const teacherId = sessionUser?.id ?? '';
  const isTeacher = sessionUser?.role === 'teacher';

  const { assigned, unassigned } = useMemo(() => {
    if (!isTeacher) return { assigned: classes, unassigned: [] as SchoolClass[] };
    const mine = classes.filter((cls) => cls.assignedTeacherIds.includes(teacherId));
    const others = classes.filter((cls) => !cls.assignedTeacherIds.includes(teacherId));
    return { assigned: mine, unassigned: others };
  }, [classes, isTeacher, teacherId]);

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const cls of assigned) {
      for (const subject of cls.subjects ?? []) set.add(subject);
    }
    return Array.from(set);
  }, [assigned]);

  const visible = assigned.length > 0 ? assigned : unassigned;

  return (
    <section aria-labelledby="teacher-classes-heading" className="card space-y-4" style={{ borderColor: COLORS.border }}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="teacher-classes-heading" className="section-title" style={{ color: COLORS.navy }}>
            My classes
          </h2>
          <p className="hint">
            School:{' '}
            <strong style={{ color: COLORS.ink }}>
              {overview?.schoolId ?? sessionUser?.schoolId ?? 'Not assigned'}
            </strong>
          </p>
        </div>
        <span className="badge" style={{ background: COLORS.mint, color: COLORS.navy }}>
          {assigned.length} assigned
        </span>
      </div>

      {loading ? (
        <p className="hint" role="status">
          Loading classes…
        </p>
      ) : error ? (
        <div role="alert" className="space-y-2">
          <p style={{ color: '#8A1F1F' }}>{error}</p>
          <button type="button" className="btn btn-secondary !min-h-9 !px-3 text-sm" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : (
        <>
          {subjects.length > 0 ? (
            <div>
              <p className="label">Assigned subjects</p>
              <div className="flex flex-wrap gap-2">
                {subjects.map((subject) => (
                  <span key={subject} className="badge" style={{ background: COLORS.bg, color: COLORS.ink, border: `1px solid ${COLORS.border}` }}>
                    {subject}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {visible.length === 0 ? (
            <p className="hint">
              No classes are assigned to you yet. Ask your school director to assign a class.
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {visible.map((cls) => {
                const mine = cls.assignedTeacherIds.includes(teacherId);
                return (
                  <li
                    key={cls.id}
                    className="rounded-lg border p-3"
                    style={{ borderColor: COLORS.border, background: COLORS.white }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold" style={{ color: COLORS.navy }}>
                        {cls.name}
                      </p>
                      <span
                        className="badge"
                        style={{
                          background: mine ? COLORS.teal : COLORS.bg,
                          color: mine ? COLORS.white : COLORS.muted,
                        }}
                      >
                        {mine ? 'Assigned to you' : 'Unassigned class'}
                      </span>
                    </div>
                    <p className="hint">
                      {[cls.gradeLevel, cls.academicYear].filter(Boolean).join(' · ') || 'No grade or year set'}
                    </p>
                    <p className="mt-1 text-sm" style={{ color: COLORS.ink }}>
                      Subjects: {cls.subjects.length ? cls.subjects.join(', ') : 'Not set yet'}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <div>
        <p className="label">Quick launch</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {QUICK_LINKS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-lg border p-3 no-underline"
              style={{ borderColor: COLORS.border, background: COLORS.bg, color: COLORS.navy }}
            >
              <span aria-hidden="true" className="text-xl">
                {item.icon}
              </span>
              <span className="mt-1 block text-sm font-bold">{item.label}</span>
              <span className="mt-1 block text-xs" style={{ color: COLORS.muted }}>
                {item.hint}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
