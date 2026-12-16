import { Link } from 'react-router-dom';
import { MODE_META } from '../data/modes';
import { UssdSimulator } from '../components/UssdSimulator';
import { AdminDatabasePanel } from '../components/AdminDatabasePanel';
import { DpoCompliancePanel } from '../components/DpoCompliancePanel';
import { FullStateSnapshotPanel } from '../components/FullStateSnapshotPanel';
import { MinEducReportPanel } from '../components/MinEducReportPanel';
import { ClassroomHub } from '../components/ClassroomHub';
import { NativeVoiceCachePanel } from '../components/NativeVoiceCachePanel';
import { useApp, useT } from '../state/AppContext';
import { TeacherClassWorkspace } from '../features/portals/school/TeacherClassWorkspace';
import { StudentWorkspaceSection } from '../features/portals/student/StudentWorkspaceSection';
import { ParentWorkspacePage } from '../features/portals/parent/ParentWorkspacePage';
import { OrganizationWorkspacePage } from '../features/portals/organizations/OrganizationWorkspacePage';
import { TactaWorkspacePage } from '../features/portals/tacta/TactaWorkspacePage';

const CARD_CLASS = 'card block no-underline';

function LaunchCard({ to, title, description }: { to: string; title: string; description: string }) {
  return (
    <Link to={to} className="card block no-underline space-y-1">
      <p className="font-bold" style={{ color: 'var(--fg)' }}>
        {title}
      </p>
      <p className="hint">{description}</p>
      <p className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>
        Open →
      </p>
    </Link>
  );
}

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
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/lessons" className="btn btn-secondary">
              My lessons
            </Link>
            <Link to="/toolkit" className="btn btn-secondary">
              Toolkit
            </Link>
            <Link to="/progress" className="btn btn-secondary">
              Progress
            </Link>
            <Link to="/settings" className="btn btn-secondary">
              Settings
            </Link>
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
                <Link key={lesson.id} to={`/lesson/${lesson.id}`} className={CARD_CLASS}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">{lesson.title}</p>
                      <p className="hint">
                        {lesson.subject} · {lesson.summary.slice(0, 90)}
                      </p>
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
          <p className="text-2xl font-black">
            {t('dashboardGreeting')}, {sessionUser?.name.split(' ')[0]} 👋
          </p>
          <p className="mt-2" style={{ color: 'var(--muted)' }}>
            {t('parentIntro')}
          </p>
        </section>
        <ParentWorkspacePage />
        <section className="card space-y-3">
          <h2 className="section-title">USSD / SMS access preview</h2>
          <UssdSimulator />
        </section>
        <section className="card space-y-3">
          <h2 className="section-title">Home Caregiver Guide</h2>
          <p className="hint">
            Daily home learning steps for out-of-school children with disabilities (English &amp; Kinyarwanda).
          </p>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>Choose one short lesson and read or play it aloud for 5 minutes.</li>
            <li>Use high-contrast or large text if your child has low vision.</li>
            <li>Repeat key words in Kinyarwanda and English together.</li>
            <li>Ask one simple question and praise every attempt.</li>
            <li>Mark the lesson complete and rest.</li>
          </ol>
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
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <LaunchCard
            to="/impact"
            title="Pan-African Impact Overview"
            description="Aggregate inclusion reports across organizations."
          />
          <LaunchCard
            to="/progress"
            title="Progress"
            description="Track inclusion progress."
          />
          <LaunchCard
            to="/settings"
            title="Settings &amp; Accessibility"
            description="Accessibility and account settings."
          />
        </section>
      </div>
    );
  }

  if (effectiveRole === 'developer') {
    return (
      <div className="space-y-6">
        <TactaWorkspacePage />
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <LaunchCard
            to="/audit"
            title="System Audit &amp; Diagnostics"
            description="Accessibility and system audit tools."
          />
          <LaunchCard
            to="/impact"
            title="Pan-African Impact Overview"
            description="Cross-organization impact view."
          />
          <LaunchCard
            to="/progress"
            title="Progress"
            description="Track system progress."
          />
          <LaunchCard
            to="/settings"
            title="Settings &amp; Accessibility"
            description="Accessibility and account settings."
          />
        </section>
        <section className="card space-y-3">
          <h2 className="section-title">Database backup &amp; integrity</h2>
          <AdminDatabasePanel />
        </section>
        <section className="card space-y-3">
          <h2 className="section-title">Cloud resilience</h2>
          <FullStateSnapshotPanel />
        </section>
      </div>
    );
  }

  if (effectiveRole === 'teacher') {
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

        <TeacherClassWorkspace />

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <LaunchCard
            to="/studio"
            title="Lesson Studio & OCR/PDF Import"
            description="Create lessons, import PDFs, and adapt content."
          />
          <LaunchCard
            to="/lessons"
            title="Lesson Library & Adaptation"
            description="Browse and adapt lessons for every learner."
          />
          <LaunchCard
            to="/students"
            title="Student Roster"
            description="Manage learner profiles and accommodations."
          />
          <LaunchCard
            to="/exams"
            title="Exams & Accommodations"
            description="Generate accessible assessments."
          />
          <LaunchCard
            to="/progress"
            title="Class Progress"
            description="Track IEP goals and completion."
          />
        </section>

        <ClassroomHub />
        <NativeVoiceCachePanel />
      </div>
    );
  }

  if (effectiveRole === 'director' || effectiveRole === 'sneco') {
    return (
      <div className="space-y-6">
        <section className="card">
          <p className="text-2xl font-black">
            {t('dashboardGreeting')}, {sessionUser?.name.split(' ')[0]} 👋
          </p>
          <p className="mt-2" style={{ color: 'var(--muted)' }}>
            School leadership overview and administration tools.
          </p>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <LaunchCard
            to="/portal/school/admin"
            title="School Administration"
            description="Provision accounts, classes, promotion, parent links."
          />
          <LaunchCard
            to="/audit"
            title="MinEduc & Accessibility Audit"
            description="Reporting and accessibility audits."
          />
          <LaunchCard
            to="/devices"
            title="Devices & Tactile Hardware"
            description="Manage assistive devices."
          />
          <LaunchCard
            to="/screening"
            title="Screening"
            description="Learner screening workflows."
          />
          <LaunchCard
            to="/cpd"
            title="Teacher CPD"
            description="Continuous professional development."
          />
          <LaunchCard
            to="/language-packs"
            title="Language Packs"
            description="Kinyarwanda and sign language packs."
          />
          <LaunchCard
            to="/licensing"
            title="Licensing"
            description="School licensing reports."
          />
          <LaunchCard
            to="/studio"
            title="Lesson Studio & OCR/PDF Import"
            description="Create and adapt lessons."
          />
          <LaunchCard
            to="/lessons"
            title="Lessons"
            description="Browse and adapt lessons."
          />
          <LaunchCard
            to="/students"
            title="Students"
            description="Manage learner profiles."
          />
          <LaunchCard
            to="/exams"
            title="Exams & Accommodations"
            description="Generate accessible assessments."
          />
          <LaunchCard
            to="/progress"
            title="Progress"
            description="Track IEP goals and completion."
          />
          <LaunchCard
            to="/settings"
            title="Settings &amp; Accessibility"
            description="Accessibility and account settings."
          />
        </section>

        <section className="card space-y-3">
          <h2 className="section-title">MINEDUC / NESA reporting</h2>
          <MinEducReportPanel />
        </section>
        {effectiveRole === 'sneco' ? (
          <section className="card space-y-3">
            <h2 className="section-title">Cloud resilience</h2>
            <FullStateSnapshotPanel />
          </section>
        ) : null}
      </div>
    );
  }

  const totalCompleted = progress.filter((record) => record.completed).length;
  const modesUsed = new Set(progress.map((record) => record.mode)).size;
  return (
    <div className="space-y-6">
      <section className="card">
        <p className="text-2xl font-black">
          {t('dashboardGreeting')}, {sessionUser?.name.split(' ')[0]} 👋
        </p>
      </section>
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
      <section className="card">
        <h2 className="section-title mb-2">{t('modes')}</h2>
        <p className="hint">
          {modesUsed} {t('allModesPractised')} · {t('diversity')}
        </p>
      </section>
    </div>
  );
}
