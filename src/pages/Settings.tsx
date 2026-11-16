import { useEffect, useState } from 'react';
import { useApp, useT } from '../state/AppContext';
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
            <h2 className="section-title">DPO compliance &amp; breach drill</h2>
            <DpoCompliancePanel />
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

      <section className="card space-y-3">
        <h2 className="section-title">Security audit log</h2>
        <p className="hint">Immutable record of who opened or changed sensitive learner profiles.</p>
        <AuditLogViewer />
      </section>
    </div>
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
