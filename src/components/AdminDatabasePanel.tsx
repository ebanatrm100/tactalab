import { useEffect, useState } from 'react';
import { useApp, useT } from '../state/AppContext';

export function AdminDatabasePanel() {
  const { notify } = useApp();
  const t = useT();
  const [checksum, setChecksum] = useState('');
  const [status, setStatus] = useState('');
  const [bytes, setBytes] = useState(0);

  const refresh = async () => {
    try {
      const res = await fetch('/api/db/checksum');
      const data = await res.json();
      setChecksum(String(data.sha256 ?? ''));
      setBytes(Number(data.bytes ?? 0));
    } catch {
      setStatus('Database server not reachable.');
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const exportDatabase = async () => {
    try {
      const res = await fetch('/api/db/export');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'tactalab-db.json';
      anchor.click();
      URL.revokeObjectURL(url);
      notify('Database backup exported.', 'success');
    } catch {
      notify('Could not export database.', 'error');
    }
  };

  const verifyIntegrity = async () => {
    setStatus('Verifying…');
    try {
      const res = await fetch('/api/db/export');
      const buffer = await res.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      const hex = Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
      const checkRes = await fetch('/api/db/checksum');
      const checkData = await checkRes.json();
      const current = String(checkData.sha256 ?? '');
      setStatus(hex === current ? 'Integrity OK — checksums match.' : 'WARNING — checksum mismatch detected.');
    } catch {
      setStatus('Verification failed (server unreachable).');
    }
  };

  return (
    <div className="surface-muted p-4 space-y-3">
      <p className="font-semibold">🗄️ Database backup, export &amp; integrity (SHA-256)</p>
      <p className="hint">
        Permanent file: <code>server/data/tactalab-db.json</code>. Backups are written automatically before every change.
      </p>
      <div className="grid gap-2 sm:grid-cols-2 text-sm">
        <div className="surface-muted p-2">
          <p className="font-bold">{bytes} bytes</p>
          <p className="hint">Database size</p>
        </div>
        <div className="surface-muted p-2 break-all">
          <p className="font-bold text-xs">{checksum || '—'}</p>
          <p className="hint">SHA-256 checksum</p>
        </div>
      </div>
      {status ? <p className="hint" role="status">{status}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => void exportDatabase()}>
          Export backup
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => void verifyIntegrity()}>
          Verify integrity
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => void refresh()}>
          Refresh
        </button>
      </div>
    </div>
  );
}