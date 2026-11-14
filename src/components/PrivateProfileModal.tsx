import { useEffect, useState } from 'react';
import type { StudentSensitive } from '../types';
import { useApp, useT } from '../state/AppContext';
import { Modal } from './ui';

export function PrivateProfileModal({
  studentId,
  open,
  onClose,
}: {
  studentId: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const { decryptSensitive, notify } = useApp();
  const t = useT();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<StudentSensitive | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !studentId) return;
    setLoading(true);
    setError('');
    setData(null);
    void decryptSensitive(studentId)
      .then((result) => setData(result))
      .catch((caught) => {
        const message = caught instanceof Error ? caught.message : 'Could not decrypt profile.';
        setError(message);
        notify(message, 'error');
      })
      .finally(() => setLoading(false));
  }, [decryptSensitive, notify, open, studentId]);

  return (
    <Modal open={open} onClose={onClose} title={t('privateProfile')} description={t('privacyNote')} wide>
      {loading ? <p role="status">{t('loading')}</p> : null}
      {error ? (
        <p role="alert" className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      ) : null}
      {data ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="label">Diagnosis / need</p>
            <p className="surface-muted p-3">{data.diagnosis || '—'}</p>
          </div>
          <div>
            <p className="label">Guardian</p>
            <p className="surface-muted p-3">
              {data.guardianName || '—'}
              {data.guardianPhone ? <span className="hint block">{data.guardianPhone}</span> : null}
            </p>
          </div>
          <div className="sm:col-span-2">
            <p className="label">Accommodations</p>
            <ul className="surface-muted list-disc space-y-1 p-3 pl-6">
              {data.accommodations.length ? data.accommodations.map((item) => <li key={item}>{item}</li>) : <li>None recorded</li>}
            </ul>
          </div>
          <div className="sm:col-span-2">
            <p className="label">Teacher notes</p>
            <p className="surface-muted p-3 whitespace-pre-wrap">{data.notes || '—'}</p>
          </div>
        </div>
      ) : null}
      <p className="hint mt-4">{t('privacyNote')}</p>
    </Modal>
  );
}
