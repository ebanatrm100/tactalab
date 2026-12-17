import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { MODE_META } from '../data/modes';
import { onCommand, sendCommand } from '../lib/bus';
import { tts } from '../lib/speech';
import { useApp, useT } from '../state/AppContext';
import { canRoleAccessRoute } from '../lib/portals';
import type { Role } from '../types';
import { InstallAppButton } from './InstallAppButton';
import { A11yPanel } from './A11yPanel';
import { EmergencySos } from './EmergencySos';
import { Modal, ReadingRuler } from './ui';

const ROLE_KEY: Record<Role, string> = {
  teacher: 'roleTeacher',
  director: 'roleDirector',
  student: 'roleStudent',
  org_admin: 'roleOrgAdmin',
  org_member: 'roleOrgMember',
  developer: 'roleDeveloper',
  parent: 'roleParent',
  sneco: 'roleSNECO',
};

export function Shell() {
  const {
    sessionUser,
    isOfflineSession,
    effectiveRole,
    activeStudent,
    accessibleStudents,
    previewStudentId,
    a11y,
    sync,
    syncNow,
    viewAsStudent,
    exitPreview,
    logout,
    setLocale,
    toasts,
    dismissToast,
    notify,
  } = useApp();
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const [a11yOpen, setA11yOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const lastToast = useRef<string | null>(null);

  useEffect(() => {
    const updateOnlineStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    return () => {
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
    };
  }, []);

  useEffect(() => {
    const off = onCommand((command) => {
      if (command === 'open-a11y') setA11yOpen(true);
      if (command === 'open-help') setHelpOpen(true);
      if (command === 'toggle-language') setLocale(a11y.locale === 'en' ? 'rw' : 'en');
    });
    return off;
  }, [a11y.locale, setLocale]);
  const mainRef = useRef<HTMLElement>(null);

  const nav = useMemo(() => {
    const role = effectiveRole ?? sessionUser?.role ?? null;
    const candidates: { to: string; label: string; icon: string; end?: boolean; roles?: Role[] }[] = [
      { to: '/', label: t('dashboard'), icon: '🏠', end: true },
      {
        to: '/portal/school/admin',
        label: 'School Administration',
        icon: '🏫',
        roles: ['director', 'sneco'],
      },
      { to: '/portal/school/classes', label: 'My Classes', icon: '🎓', roles: ['teacher'] },
      { to: '/portal/parent/workspace', label: 'Family Workspace', icon: '👪', roles: ['parent'] },
      {
        to: '/portal/organization/workspace',
        label: 'Organization Workspace',
        icon: '🏛',
        roles: ['org_admin', 'org_member'],
      },
      {
        to: '/portal/tacta/workspace',
        label: 'TACTA Console',
        icon: '🛠',
        roles: ['developer'],
      },
      { to: '/lessons', label: t('lessons'), icon: '📚' },
      { to: '/toolkit', label: t('toolkit'), icon: '🎒' },
      { to: '/studio', label: t('studio'), icon: '✍🏾' },
      { to: '/students', label: t('students'), icon: '👥' },
      { to: '/exams', label: t('examGenerator'), icon: '📝' },
      { to: '/language-packs', label: t('languagePackStudio'), icon: '🎙' },
      { to: '/devices', label: t('devices'), icon: '🛠️', roles: ['director', 'sneco'] },
      { to: '/impact', label: t('impact'), icon: '🌍' },
      { to: '/licensing', label: t('licensing'), icon: '🏢', roles: ['director', 'sneco'] },
      { to: '/screening', label: t('screening'), icon: '🩺', roles: ['director', 'sneco'] },
      { to: '/cpd', label: t('cpd'), icon: '🎓' },
      { to: '/audit', label: t('audit'), icon: '🏗️' },
      { to: '/progress', label: t('progress'), icon: '📈' },
      { to: '/settings', label: t('settings'), icon: '⚙️' },
    ];
    return candidates.filter(
      (item) =>
        role != null &&
        canRoleAccessRoute(role, item.to) &&
        (!item.roles || item.roles.includes(role)),
    );
  }, [effectiveRole, sessionUser?.role, t]);

  useEffect(() => {
    const latest = toasts[toasts.length - 1];
    if (!latest || latest.id === lastToast.current) return;
    lastToast.current = latest.id;
    if (!a11y.visualAlerts) return;
    setFlash(true);
    const timer = window.setTimeout(() => setFlash(false), 950);
    return () => window.clearTimeout(timer);
  }, [toasts, a11y.visualAlerts]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey) {
        if (event.key === 'Escape') tts.stop();
        return;
      }
      switch (event.key.toLowerCase()) {
        case 'm':
          event.preventDefault();
          mainRef.current?.focus();
          break;
        case 'r':
          event.preventDefault();
          sendCommand('read');
          break;
        case 'q':
          event.preventDefault();
          sendCommand('quiz');
          break;
        case 'b':
          event.preventDefault();
          sendCommand('braille');
          break;
        case 'g':
          event.preventDefault();
          sendCommand('glossary');
          break;
        case 'a':
          event.preventDefault();
          setA11yOpen(true);
          break;
        case 'h':
          event.preventDefault();
          setHelpOpen(true);
          break;
        case 'l':
          event.preventDefault();
          setLocale(a11y.locale === 'en' ? 'rw' : 'en');
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [a11y.locale, setLocale]);

  useEffect(() => {
    if (location.pathname !== '/') {
      window.scrollTo({ top: 0, behavior: a11y.reduceMotion ? 'auto' : 'smooth' });
    }
  }, [location.pathname, a11y.reduceMotion]);

  const syncText =
    sync.status === 'offline'
      ? t('offlineReady')
      : sync.status === 'syncing'
        ? t('syncing')
        : sync.status === 'synced'
          ? t('synced')
          : sync.pending > 0
            ? t('pendingChanges')
            : t('offlineReady');
  const syncIcon =
    sync.status === 'synced' ? '✓' : sync.status === 'syncing' ? '↻' : sync.status === 'offline' ? '⇄' : '⏳';

  return (
    <div className="flex min-h-screen flex-col bg-app-bg">
            <a className="skip-link" href="#main-content">{t('skipToContent')}</a>
      {isOfflineSession ? (
        <div role="status" className="border-b px-3 py-2 text-sm font-semibold" style={{ background: 'var(--accent-soft)', borderColor: 'var(--border)' }}>
          Offline Mode: You are viewing cached classroom materials. Reconnect to sync progress and refresh permissions.
        </div>
      ) : null}
      {!isOnline ? (
        <div
          role="status"
          className="border-b px-3 py-2 text-sm font-semibold"
          style={{ background: 'var(--accent-soft)', borderColor: 'var(--border)' }}
        >
          Offline Mode — All cached lessons, Braille, Easy-Read, and workspace tools remain available. Changes will sync automatically when reconnected.
        </div>
      ) : null}
      <header role="banner" className="sticky top-0 z-50 border-b" style={{ background: '#FFFFFF', borderColor: '#C8D8DA' }}>
        <div className="mx-auto w-full max-w-7xl px-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
            <Link to="/" className="flex items-center gap-2.5 text-[color:var(--fg)] no-underline">
              <span
                aria-hidden="true"
                className="grid h-11 w-11 place-items-center rounded-xl text-base font-black"
                style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}
              >
                TL
              </span>
              <span className="leading-tight">
                <span className="block text-lg font-black tracking-wide">TACTALAB</span>
                <span className="hint hidden sm:block">{t('tagline')}</span>
              </span>
            </Link>

            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-semibold"
                style={{ borderColor: 'var(--border)', background: 'var(--bg-soft)' }}
                title={sync.message ?? t('savedOffline')}
              >
                <span aria-hidden="true">{syncIcon}</span>
                <span className="hidden md:inline">{syncText}</span>
                {sync.pending > 0 ? <span className="badge">{sync.pending}</span> : null}
                <button
                  type="button"
                  className="btn btn-ghost !min-h-8 !min-w-8 !p-1"
                  onClick={() => void syncNow()}
                  aria-label={t('syncNow')}
                  title={t('syncNow')}
                >
                  ↻
                </button>
              </div>

              <select
                className="select !min-h-9 !w-auto !py-1 text-sm"
                value={a11y.locale}
                onChange={(event) => setLocale(event.target.value as any)}
                aria-label={t('language')}
              >
                <option value="en">EN</option>
                <option value="rw">RW</option>
              </select>

              <InstallAppButton className="hidden lg:inline-flex" />

              <button
                type="button"
                className="btn btn-secondary !min-h-9 !px-3"
                onClick={() => setA11yOpen(true)}
                aria-haspopup="dialog"
                title={t('accessibilitySettings')}
              >
                <span aria-hidden="true">♿</span>
                <span className="hidden sm:inline">{t('accessibility')}</span>
              </button>
              <button
                type="button"
                className="btn btn-ghost !min-h-9 !min-w-9 !px-2"
                onClick={() => setHelpOpen(true)}
                aria-haspopup="dialog"
                aria-label={t('help')}
                title={t('help')}
              >
                ?
              </button>

              {sessionUser ? (
                <div className="flex items-center gap-2">
                  <span className="hidden items-center gap-2 rounded-full border px-2.5 py-1 sm:flex" style={{ borderColor: 'var(--border)' }}>
                    <span aria-hidden="true">{sessionUser.avatar}</span>
                    <span className="text-sm font-semibold">{sessionUser.name.split(' ')[0]}</span>
                    <span className="badge">{t(ROLE_KEY[sessionUser.role])}</span>
                  </span>
                  <button type="button" className="btn btn-secondary !min-h-9 !px-3" onClick={logout}>
                    {t('signOut')}
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-app-bg-secondary px-2 py-2">
            <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-1">
              {nav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `nav-link !min-h-10 !border-0 !px-2.5 !py-1.5 text-sm ${isActive ? '' : ''}`
                  }
                  aria-current={undefined}
                  style={({ isActive }) =>
                    isActive
                      ? { background: 'var(--accent-soft)', borderBottom: '3px solid var(--accent)' }
                      : undefined
                  }
                >
                  <span aria-hidden="true">{item.icon}</span>
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>

            {sessionUser?.role === 'teacher' && accessibleStudents.length > 0 ? (
              <div className="ml-auto flex items-center gap-2">
                <label htmlFor="persona-switch" className="hint !text-sm">
                  {t('switchPersona')}
                </label>
                <select
                  id="persona-switch"
                  className="select !min-h-9 !w-auto max-w-[15rem] !py-1 text-sm"
                  value={previewStudentId ?? ''}
                  onChange={(event) => {
                    if (event.target.value === '') exitPreview();
                    else void viewAsStudent(event.target.value);
                  }}
                >
                  <option value="">{t('roleTeacher')} — Marie Claire</option>
                  {accessibleStudents.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.avatar} {student.name} · {t(MODE_META[student.mode].shortKey)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="badge ml-auto">
                <span aria-hidden="true">{MODE_META[a11y.mode].icon}</span> {t(MODE_META[a11y.mode].labelKey)}
              </span>
            )}
          </div>
        </div>
      </header>

      {activeStudent ? (
        <div
          className="border-b px-3 py-2 text-sm font-semibold"
          style={{ background: 'var(--accent-soft)', borderColor: 'var(--border)' }}
        >
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-2">
            <span aria-hidden="true">{activeStudent.avatar}</span>
            <span>
              {previewStudentId ? `${t('viewingAs')} ${activeStudent.name}` : `${t('welcomeTeacher')}, ${activeStudent.name}`}
            </span>
            <span className="badge">
              {t(MODE_META[activeStudent.mode].shortKey)} · {activeStudent.classLevel}
            </span>
            {previewStudentId ? (
              <button type="button" className="btn btn-secondary ml-auto !min-h-9 !px-3" onClick={exitPreview}>
                {t('exitPreview')}
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-secondary !min-h-9 !px-3 ml-auto"
              onClick={() => navigate('/lessons')}
            >
              {t('startLearning')} →
            </button>
          </div>
        </div>
      ) : null}

      <main
        id="main-content"
        ref={mainRef}
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl flex-1 bg-app-bg px-3 py-6 sm:px-5"
      >
        <Outlet />
      </main>

      <footer className="border-t px-4 py-5 text-center text-sm" style={{ borderColor: '#C8D8DA', color: '#425B69' }}>
        <p>
          TACTALAB · {t('diversity')} · {t('savedOffline')}
        </p>
        <p className="mt-1">
          WCAG AAA contrast themes · AES-256-GCM encrypted profiles ·{' '}
          <a href="/manifest.webmanifest">PWA</a>
        </p>
      </footer>

      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-3 left-1/2 z-[80] flex w-[min(92vw,30rem)] -translate-x-1/2 flex-col gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className="card pointer-events-auto flex items-start justify-between gap-3 !py-3"
          >
            <p className="text-sm font-semibold">{toast.message}</p>
            <button
              type="button"
              className="btn btn-ghost !min-h-7 !min-w-7 !p-0"
              onClick={() => dismissToast(toast.id)}
              aria-label={t('close')}
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      {flash ? <div className="flash-overlay" aria-hidden="true" key={lastToast.current ?? 'flash'} /> : null}
      <ReadingRuler />
      <EmergencySos />
      <A11yPanel open={a11yOpen} onClose={() => setA11yOpen(false)} />

      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title={t('help')}
        description="TACTALAB works fully offline once the page has loaded."
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setHelpOpen(false)}>
            {t('close')}
          </button>
        }
      >
        <div className="space-y-6 text-sm">
          <section>
            <h3 className="section-title mb-2">Keyboard shortcuts</h3>
            <ul className="space-y-1">
              <li><kbd>Alt</kbd> + <kbd>M</kbd> — {t('skipToContent')}</li>
              <li><kbd>Alt</kbd> + <kbd>R</kbd> — {t('readAloud')}</li>
              <li><kbd>Alt</kbd> + <kbd>Q</kbd> — {t('quiz')}</li>
              <li><kbd>Alt</kbd> + <kbd>B</kbd> — {t('brailleExport')}</li>
              <li><kbd>Alt</kbd> + <kbd>G</kbd> — {t('glossary')}</li>
              <li><kbd>Alt</kbd> + <kbd>A</kbd> — {t('accessibilitySettings')}</li>
              <li><kbd>Alt</kbd> + <kbd>L</kbd> — {t('language')}</li>
              <li><kbd>Esc</kbd> — {t('stop')} speech</li>
            </ul>
          </section>
          <section>
            <h3 className="section-title mb-2">Voice commands</h3>
            <p>{t('voiceCommands')}</p>
            <p className="hint mt-1">
              "{t('answerA')}", "next", "read aloud", "repeat", "glossary", "braille", "complete".
            </p>
          </section>
          <section>
            <h3 className="section-title mb-2">Privacy &amp; safety</h3>
            <ul className="list-disc space-y-1 pl-5">
              <li>{t('privacyNote')}</li>
              <li>Role-based access: learners see only themselves; parents see only linked children.</li>
              <li>Lesson text is rendered as text — never as raw HTML — so uploaded content cannot inject scripts.</li>
              <li>Sync sends only encrypted profile blobs; a secure origin (HTTPS/localhost) is required.</li>
            </ul>
          </section>
          <section>
            <h3 className="section-title mb-2">Offline sync</h3>
            <p>
              Every change is written to IndexedDB first and queued. When the sync server is reachable the
              queue is pushed to <code>/api/sync</code>. The status chip in the header always tells you
              whether work is on this device only or synced.
            </p>
          </section>
        </div>
      </Modal>
    </div>
  );
}
