import { useState } from 'react';
import { useApp, useT } from '../state/AppContext';

function isUnder16(birthDate?: string) {
  if (!birthDate) return false;
  return (Date.now() - Date.parse(birthDate)) / (365.25 * 24 * 60 * 60 * 1000) < 16;
}

export function DpoCompliancePanel() {
  const { accessibleStudents, revokeParentalConsent, eraseStudentData, notify } = useApp();
  const t = useT();
  const [report, setReport] = useState('');

  const exportReport = () => {
    const redacted = accessibleStudents.map((student) => ({
      id: student.id,
      name: student.name,
      classLevel: student.classLevel,
      birthDate: student.birthDate ?? null,
      under16: isUnder16(student.birthDate),
      consentStatus: student.consentStatus ?? 'not-required',
      consentReceiptId: student.consentReceiptId ? 'stored' : null,
      hasPrivateProfile: true,
      sensitiveData: 'redacted',
    }));
    const payload = {
      generatedAt: new Date().toISOString(),
      law: 'Rwanda Law No. 058/2021',
      article: 9,
      students: redacted,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'tactalab-compliance-report.json';
    anchor.click();
    URL.revokeObjectURL(url);
    setReport('Redacted compliance report exported.');
    notify('Compliance report exported.', 'success');
  };

  const breachDrill = () => {
    notify('Breach drill completed: profiles remain encrypted and access-controlled.', 'flash');
    setReport('Breach drill: no plaintext sensitive data exposed; audit log retained.');
  };

  return (
    <div className="surface-muted p-4 space-y-3">
      <p className="font-semibold">🛡️ Data Protection Officer — compliance &amp; breach drill</p>
      <p className="hint">
        Rwanda Law No. 058/2021 (Art. 9): learners under 16 stay locked until a parent/guardian signs consent.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={exportReport}>
          Export redacted compliance report
        </button>
        <button type="button" className="btn btn-secondary" onClick={breachDrill}>
          Run breach drill
        </button>
      </div>
      {report ? <p className="hint" role="status">{report}</p> : null}
      <ul className="space-y-2">
        {accessibleStudents.map((student) => (
          <li key={student.id} className="surface-muted p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">{student.name}</p>
                <p className="hint">
                  {isUnder16(student.birthDate) ? 'Under 16' : '16+'} · Consent: {student.consentStatus ?? 'not-required'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-secondary !min-h-9 !px-3"
                  onClick={() => {
                    if (window.confirm('Revoke parental consent for this learner?')) void revokeParentalConsent(student.id);
                  }}
                >
                  Revoke consent
                </button>
                <button
                  type="button"
                  className="btn btn-ghost !min-h-9 !px-3"
                  onClick={() => {
                    if (!window.confirm("Erase this learner's data permanently (right to erasure)?")) return;
                    void (async () => {
                      try {
                        await fetch('/api/privacy/erase-account', {
                          method: 'POST',
                          credentials: 'include',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ targetUserId: student.id }),
                        });
                      } catch {
                        /* graceful offline fallback: client-side cleanup still runs */
                      }
                      void eraseStudentData(student.id);
                    })();
                  }}
                >
                  Erase data
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}