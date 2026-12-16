import { Link } from 'react-router-dom';
import { MODE_META } from '../data/modes';
import { UssdSimulator } from '../components/UssdSimulator';
import { FullStateSnapshotPanel } from '../components/FullStateSnapshotPanel';
import { MinEducReportPanel } from '../components/MinEducReportPanel';
import { useApp, useT } from '../state/AppContext';
import { TeacherClassWorkspace } from '../features/portals/school/TeacherClassWorkspace';
import { StudentWorkspaceSection } from '../features/portals/student/StudentWorkspaceSection';
import { ParentWorkspacePage } from '../features/portals/parent/ParentWorkspacePage';
import { OrganizationWorkspacePage } from '../features/portals/organizations/OrganizationWorkspacePage';
import { TactaWorkspacePage } from '../features/portals/tacta/TactaWorkspacePage';

export function Dashboard() {
  const { sessionUser, effectiveRole, activeStudent, lessonsForUser, students, progress, accessibleStudents, grantParentalConsent } =
    useApp();
  const t = useT();

  if (effectiveRole === 'student' && activeStudent) {
    const studentProgress = progress.filter((record) => record.studentId === activeStudent.id);
    const completed = studentProgress.filter((record) => record.completed).length;
    return (
      <div className="space-y-6">
        <section className="card">
          <p className="text-2xl font-black">
            {t('dashboardGreeting')}, {activeStudent.name.split(' ')[0]} 👋
          </p>
          <p className="mt-2" style={{ color: 'var(--muted)' }}>
            {t('studentIntro')}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="badge">
              {MODE_META[activeStudent.mode].icon} {t(MODE_META[activeStudent.mode].labelKey)}
            </span>
            <span className="badge">{activeStudent.classLevel}</span>
            <span className="badge">
              {completed} {t('completedLessons')}
            </span>
          </div>
        </section>

        <StudentWorkspaceSection />

        <section>
          <h2 className="section-title mb-3">{t('myLessons')}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {lessonsForUser.slice(0, 6).map((lesson) => {
              const done = studentProgress.some(
                (record) => record.lessonId === lesson.id && record.completed,
              );
              return (
                <Link key={lesson.id} to={`/lesson/${lesson.id}`} className="card block no-underline">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">{lesson.title}</p>
                      <p className="hint">{lesson.subject} · {lesson.summary.slice(0, 90)}</p>
                    </div>
                    {done ? <span className="badge">✓ {t('completed')}</span> : null}
                  </div>
                  <p className="mt-3 text-sm font-semibold" style={{ color: 'var(--accent)' }}>
                    {t('open')} →
                  </p>
                </Link>
              );
            })}
          </div>
          {lessonsForUser.length === 0 ? (
            <p className="hint">{t('noLessons')}</p>
          ) : (
            <Link to="/lessons" className="btn btn-secondary mt-3">
              {t('allLessons')} →
            </Link>
          )}
        </section>
      </div>
    );
  }

  if (effectiveRole === 'parent') {
    return (
      <div className="space-y-6">
        <section className="card">
          <p className="text-2xl font-black">{t('dashboardGreeting')}, {sessionUser?.name.split(' ')[0]} 👋</p>
          <p className="mt-2" style={{ color: 'var(--muted)' }}>{t('parentIntro')}</p>
        </section>
        <ParentWorkspacePage />
        <section>
          <h2 className="section-title mb-3">{t('students')}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {accessibleStudents.map((student) => {
              const studentProgress = progress.filter((record) => record.studentId === student.id);
              const completed = studentProgress.filter((record) => record.completed).length;
              const avg =
                studentProgress.length > 0
                  ? Math.round(
                      (studentProgress.reduce((sum, record) => sum + (record.total ? record.score / record.total : 0), 0) /
                        studentProgress.length) *
                        100,
                    )
                  : 0;
              return (
                <div key={student.id} className="card">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl" aria-hidden="true">
                      {student.avatar}
                    </span>
                    <div>
                      <p className="font-bold">{student.name}</p>
                      <p className="hint">
                        {student.classLevel} · {t(MODE_META[student.mode].shortKey)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div className="surface-muted p-2">
                      <p className="font-bold">{completed}</p>
                      <p className="hint">{t('completedLessons')}</p>
                    </div>
                    <div className="surface-muted p-2">
                      <p className="font-bold">{avg}%</p>
                      <p className="hint">{t('quizAverage')}</p>
                    </div>
                  </div>
                  <Link to="/progress" className="btn btn-secondary mt-3 w-full">
                    {t('viewProgress')}
                  </Link>
                  {accessibleStudents
                    .filter((s) => s.id === student.id)
                    .map((s) =>
                      s.birthDate && (Date.now() - Date.parse(s.birthDate)) / (365.25 * 24 * 60 * 60 * 1000) < 16 && s.consentStatus !== 'granted' ? (
                        <button
                          key={s.id}
                          type="button"
                          className="btn btn-primary mt-2 w-full"
                          onClick={() => void grantParentalConsent(s.id)}
                        >
                          Sign parental consent (Art. 9)
                        </button>
                      ) : null,
                    )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="card space-y-3">
          <h2 className="section-title">Home Caregiver Guide</h2>
          <p className="hint">Daily home learning steps for out-of-school children with disabilities (English &amp; Kinyarwanda).</p>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>Choose one short lesson and read or play it aloud for 5 minutes.</li>
            <li>Use high-contrast or large text if your child has low vision.</li>
            <li>Repeat key words in Kinyarwanda and English together.</li>
            <li>Ask one simple question and praise every attempt.</li>
            <li>Mark the lesson complete and rest.</li>
          </ol>
          <p className="surface-muted p-3 text-sm">
            Umurezi: Hitamo isomo rigufi, soma cyangwa ukoreshe ijwi iminota 5. Koresha inyandiko nini. Subiramo amagambo mu Kinyarwanda no mu Cyongereza. Baza ikibazo kimwe, ushimire buri kugerageza. Menyekanisha isomo ryarangiye hanyuma uruhuke.
          </p>
        </section>
      </div>
    );
  }

  if (effectiveRole === 'org_admin' || effectiveRole === 'org_member') {
    return (
      <div className="space-y-6">
        <section className="card">
          <p className="text-2xl font-black">
            {t('dashboardGreeting')}, {sessionUser?.name.split(' ')[0]} 👋
          </p>
          <p className="mt-2" style={{ color: 'var(--muted)' }}>
            View your organization profile, aggregate inclusion reports, and member provisioning.
          </p>
        </section>
        <OrganizationWorkspacePage />
      </div>
    );
  }

  if (effectiveRole === 'developer') {
    return (
      <div className="space-y-6">
        <TactaWorkspacePage />
      </div>
    );
  }

  // Teacher / SNECO / default
  const totalCompleted = progress.filter((record) => record.completed).length;
  const modesUsed = new Set(progress.map((record) => record.mode)).size;
  return (
    <div className="space-y-6">
      <section className="card">
        <p className="text-2xl font-black">
          {t('dashboardGreeting')}, {sessionUser?.name.split(' ')[0]} 👋
        </p>
        <p className="mt-2" style={{ color: 'var(--muted)' }}>
          {t('teacherIntro')}
        </p>
      </section>

      {effectiveRole === 'director' ? (
        <section className="card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="section-title">School Administration</h2>
              <p className="hint">Provision accounts, manage classes and assign teachers for your school.</p>
            </div>
            <Link to="/portal/school/admin" className="btn btn-primary">
              Open School Administration
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/audit" className="btn btn-secondary">
              Audit report
            </Link>
            <Link to="/licensing" className="btn btn-secondary">
              Licensing report
            </Link>
            <Link to="/students" className="btn btn-secondary">
              Student roster
            </Link>
            <Link to="/studio" className="btn btn-secondary">
              Lesson Studio
            </Link>
          </div>
        </section>
      ) : null}

      {effectiveRole === 'teacher' ? <TeacherClassWorkspace /> : null}

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="card">
          <p className="text-3xl font-black">{accessibleStudents.length}</p>
          <p className="hint">{t('pupilCount')}</p>
        </div>
        <div className="card">
          <p className="text-3xl font-black">{lessonsForUser.length}</p>
          <p className="hint">{t('lessons')}</p>
        </div>
        <div className="card">
          <p className="text-3xl font-black">{totalCompleted}</p>
          <p className="hint">{t('completedLessons')}</p>
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">{t('lessons')}</h2>
          <Link to="/studio" className="btn btn-primary">
            + {t('newLesson')}
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {lessonsForUser.slice(0, 4).map((lesson) => (
            <Link key={lesson.id} to={`/lesson/${lesson.id}`} className="card block no-underline">
              <p className="font-bold">{lesson.title}</p>
              <p className="hint">{lesson.subject} · {lesson.summary.slice(0, 100)}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                <span className="badge">{lesson.published ? t('published') : t('draft')}</span>
                <span className="badge">{lesson.language.toUpperCase()}</span>
              </div>
            </Link>
          ))}
        </div>
        {lessonsForUser.length === 0 ? (
          <p className="hint">{t('noLessons')}</p>
        ) : (
          <Link to="/lessons" className="btn btn-secondary mt-3">
            {t('allLessons')} →
          </Link>
        )}
      </section>

      <section className="card">
        <h2 className="section-title mb-2">{t('modes')}</h2>
        <div className="grid gap-2 sm:grid-cols-5">
          {Object.values(MODE_META).map((meta) => (
            <div key={meta.mode} className="surface-muted p-3 text-center">
              <p className="text-2xl" aria-hidden="true">
                {meta.icon}
              </p>
              <p className="text-sm font-semibold">{t(meta.labelKey)}</p>
            </div>
          ))}
        </div>
        <p className="hint mt-3">
          {modesUsed} {t('allModesPractised')} · {t('diversity')}
        </p>
      </section>

      <section className="card">
        <h2 className="section-title mb-2">{t('ussdSimulator')}</h2>
        <UssdSimulator />
      </section>

      {sessionUser?.role === 'sneco' ? (
        <>
          <section className="card space-y-3">
            <h2 className="section-title">MINEDUC / NESA reporting</h2>
            <MinEducReportPanel />
          </section>
          <section className="card space-y-3">
            <h2 className="section-title">Cloud resilience</h2>
            <FullStateSnapshotPanel />
          </section>
        </>
      ) : null}
    </div>
  );
}
