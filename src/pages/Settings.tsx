import { useEffect, useState, type FormEvent } from 'react';
import { useApp, useT } from '../state/AppContext';
import { changePasswordOnServer } from '../lib/authClient';
import { loadAuditLog, readKv, writeKv } from '../lib/storage';
import { AdminDatabasePanel } from '../components/AdminDatabasePanel';
import { ClassroomHub } from '../components/ClassroomHub';
import { NativeVoiceCachePanel } from '../components/NativeVoiceCachePanel';
import { FullStateSnapshotPanel } from '../components/FullStateSnapshotPanel';
import { MinEducReportPanel } from '../components/MinEducReportPanel';
import { TactileBridge } from '../components/TactileBridge';
import { DpoCompliancePanel } from '../components/DpoCompliancePanel';
import { UssdSimulator } from '../components/UssdSimulator';

export function Settings() {
  const { resetDemo, a11y, setA11y, notify, sessionUser } = useApp();
  const t = useT();
  const [liteMode, setLiteMode] = useState(false);
  const [consent, setConsent] = useState(true);

  useEffect(() => {
    void readKv<boolean>('lite-mode').then((value) => {
      if (value !== undefined) {
        setLiteMode(value);
      } else if (
        (typeof navigator !== 'undefined' && (navigator as any).deviceMemory && (navigator as any).deviceMemory <= 4) ||
        (typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)
      ) {
        setLiteMode(true);
      }
    });
    void readKv<boolean>('data-consent').then((value) => {
      if (value !== undefined) setConsent(value);
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('lite-mode', liteMode);
    void writeKv('lite-mode', liteMode);
  }, [liteMode]);

  useEffect(() => {
    void writeKv('data-consent', consent);
  }, [consent]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">{t('settings')}</h1>

      <ChangePasswordSection />

      <section className="card space-y-3">
        <h2 className="section-title">{t('classroomHub')}</h2>
        <ClassroomHub />
      </section>

      {sessionUser?.role === 'teacher' || sessionUser?.role === 'sneco' ? (
        <section className="card space-y-3">
          <h2 className="section-title">Offline Hub — native Kinyarwanda voice</h2>
          <NativeVoiceCachePanel />
        </section>
      ) : null}

      <section className="card space-y-3">
        <h2 className="section-title">{t('ussdSimulator')}</h2>
        <UssdSimulator />
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Tactile hardware bridge</h2>
        <TactileBridge text="TACTALAB" />
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Performance</h2>
        <label className="flex items-center justify-between gap-3">
          <span>
            <span className="font-semibold">Low-RAM / Older PC mode</span>
            <span className="hint block">Disables heavy animations and reduces motion for low-end devices.</span>
          </span>
          <input type="checkbox" className="h-5 w-5" checked={liteMode} onChange={(event) => setLiteMode(event.target.checked)} />
        </label>
        <label className="flex items-center justify-between gap-3">
          <span>
            <span className="font-semibold">{t('reduceMotion')}</span>
            <span className="hint block">Stops transitions and flashing.</span>
          </span>
          <input type="checkbox" className="h-5 w-5" checked={a11y.reduceMotion} onChange={(event) => setA11y({ reduceMotion: event.target.checked })} />
        </label>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Data protection (Rwanda Law No. 058/2021)</h2>
        <label className="flex items-center justify-between gap-3">
          <span>
            <span className="font-semibold">Data consent &amp; anonymisation</span>
            <span className="hint block">Consent is recorded before sensitive learner data is processed.</span>
          </span>
          <input type="checkbox" className="h-5 w-5" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
        </label>
        <p className="surface-muted p-3 text-sm">
          Disability profiles are encrypted with AES-256-GCM before they reach IndexedDB. Role-based access
          ensures only the linked teacher, learner and guardian can open them. The audit log records every
          access to a private profile.
        </p>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Demo data</h2>
        <p className="hint">Restore the five sample learners, three lessons and progress records.</p>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            if (window.confirm('Reset all demo data?')) void resetDemo();
          }}
        >
          Reset demo data
        </button>
      </section>

      {sessionUser?.role === 'sneco' ? (
        <>
          <section className="card space-y-3">
            <h2 className="section-title">Database backup &amp; integrity</h2>
            <AdminDatabasePanel />
          </section>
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

      {sessionUser?.role === 'director' || sessionUser?.role === 'sneco' ? (
        <section className="card space-y-3">
          <h2 className="section-title">DPO compliance &amp; breach drill</h2>
          <DpoCompliancePanel />
        </section>
      ) : null}

      <section className="card space-y-3">
        <h2 className="section-title">Security audit log</h2>
        <p className="hint">Immutable record of who opened or changed sensitive learner profiles.</p>
        <AuditLogViewer />
      </section>
    </div>
  );
}

function ChangePasswordSection() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setMessage('');
    setError('');
    if (!currentPassword) {
      setError('Enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const result = await changePasswordOnServer({ currentPassword, newPassword });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Your password has been changed.');
    } catch {
      setError('Could not change your password. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = { borderColor: '#D9E3E6', background: '#FFFFFF', color: '#203746' };
  const inputClass =
    'w-full min-h-11 rounded-xl border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]';

  return (
    <section className="card space-y-3" aria-labelledby="change-password-title">
      <h2 id="change-password-title" className="section-title">
        Change Password
      </h2>
      <p className="hint">Enter your current password, then choose a new password of at least 8 characters.</p>
      {error ? (
        <p
          role="alert"
          className="rounded-xl border px-3 py-2 text-sm font-semibold"
          style={{ borderColor: '#D9E3E6', background: '#F3F7F7', color: '#142E40' }}
        >
          {error}
        </p>
      ) : null}
      {message ? (
        <p
          role="alert"
          className="rounded-xl border px-3 py-2 text-sm font-semibold"
          style={{ borderColor: '#0D8278', background: '#F3F7F7', color: '#142E40' }}
        >
          {message}
        </p>
      ) : null}
      <form className="space-y-3" onSubmit={onSubmit} noValidate>
        <div>
          <label className="mb-1 block text-sm font-bold" htmlFor="change-current-password">
            Current Password
          </label>
          <input
            id="change-current-password"
            className={inputClass}
            style={inputStyle}
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-bold" htmlFor="change-new-password">
            New Password
          </label>
          <input
            id="change-new-password"
            className={inputClass}
            style={inputStyle}
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-bold" htmlFor="change-confirm-password">
            Confirm New Password
          </label>
          <input
            id="change-confirm-password"
            className={inputClass}
            style={inputStyle}
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
          />
        </div>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
          style={{ background: '#0D8278', color: '#FFFFFF' }}
          disabled={busy}
        >
          {busy ? 'Saving…' : 'Change Password'}
        </button>
      </form>
    </section>
  );
}

function AuditLogViewer() {
  const [entries, setEntries] = useState<Array<{ id: string; action: string; actorName: string; role: string; at: number }>>([]);
  useEffect(() => {
    void loadAuditLog().then((value) => {
      setEntries(value.map((entry) => ({ id: entry.id, action: entry.action, actorName: entry.actorName, role: entry.role, at: entry.at })));
    });
  }, []);
  if (entries.length === 0) {
    return <p className="hint">No audit entries yet.</p>;
  }
  return (
    <ul className="space-y-2 text-sm">
      {entries.slice(0, 50).map((entry) => (
        <li key={entry.id} className="surface-muted p-2">
          <span className="font-semibold">{entry.action}</span> · {entry.actorName} ({entry.role}) · {new Date(entry.at).toLocaleString()}
        </li>
      ))}
    </ul>
  );
}
