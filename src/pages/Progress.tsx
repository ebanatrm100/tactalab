import { useApp, useT } from '../state/AppContext';
import { MODE_META } from '../data/modes';

export function ProgressPage() {
  const { progress, accessibleStudents, lessons } = useApp();
  const t = useT();

  const lessonTitle = (id: string) => lessons.find((lesson) => lesson.id === id)?.title ?? id;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">{t('progressTitle')}</h1>

      {accessibleStudents.length === 0 ? (
        <div className="card text-center">
          <p className="hint">{t('noStudents')}</p>
        </div>
      ) : (
        accessibleStudents.map((student) => {
          const records = progress.filter((record) => record.studentId === student.id);
          const completed = records.filter((record) => record.completed).length;
          const avg =
            records.length > 0
              ? Math.round(
                  (records.reduce((sum, record) => sum + (record.total ? record.score / record.total : 0), 0) /
                    records.length) *
                    100,
                )
              : 0;
          const minutes = records.reduce((sum, record) => sum + record.minutes, 0);
          return (
            <div key={student.id} className="card">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-3xl" aria-hidden="true">
                    {student.avatar}
                  </span>
                  <div>
                    <p className="font-bold">{student.name}</p>
                    <p className="hint">
                      {student.classLevel} · {t(MODE_META[student.mode].shortKey)} · IEP: {student.iep.goal || '—'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-sm">
                  <span className="badge">
                    {completed}/{student.iep.targetLessons} {t('completedLessons')}
                  </span>
                  <span className="badge">{avg}% {t('quizAverage')}</span>
                  <span className="badge">{minutes} {t('minutes')}</span>
                </div>
              </div>

              <div className="mt-3">
                <div className="h-3 w-full overflow-hidden rounded-full" style={{ background: 'var(--bg-soft)' }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, Math.round((completed / Math.max(1, student.iep.targetLessons)) * 100))}%`,
                      background: 'var(--accent)',
                    }}
                  />
                </div>
              </div>

              {records.length === 0 ? (
                <p className="hint mt-3">{t('noProgress')}</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {records.map((record) => (
                    <li key={record.id} className="surface-muted flex flex-wrap items-center justify-between gap-2 p-2 text-sm">
                      <span className="font-semibold">{lessonTitle(record.lessonId)}</span>
                      <span className="flex flex-wrap gap-2">
                        <span className="badge">
                          {MODE_META[record.mode].icon} {t(MODE_META[record.mode].shortKey)}
                        </span>
                        {record.total > 0 ? (
                          <span className="badge">
                            {record.score}/{record.total}
                          </span>
                        ) : null}
                        <span className="badge">{record.completed ? t('completed') : 'In progress'}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
