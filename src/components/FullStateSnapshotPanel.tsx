import { useRef, useState } from 'react';
import { useApp } from '../state/AppContext';
import { idbClear, idbGetAll, idbPut } from '../lib/idb';

const STORES = ['kv', 'users', 'students', 'lessons', 'progress', 'outbox', 'media', 'auditLog'] as const;

export function FullStateSnapshotPanel() {
  const { notify } = useApp();
  const [status, setStatus] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const exportSnapshot = async () => {
    try {
      const snapshot: Record<string, unknown> = {};
      for (const store of STORES) {
        snapshot[store] = await idbGetAll(store as any);
      }
      snapshot.exportedAt = Date.now();
      snapshot.version = 1;
      const blob = new Blob([JSON.stringify(snapshot)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'tactalab-full-state-snapshot.json';
      anchor.click();
      URL.revokeObjectURL(url);
      setStatus('Full state snapshot exported.');
      notify('Full state snapshot exported.', 'success');
    } catch {
      setStatus('Snapshot export failed.');
      notify('Could not export snapshot.', 'error');
    }
  };

  const restoreSnapshot = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown[]>;
      for (const store of STORES) {
        const rows = Array.isArray(parsed[store]) ? parsed[store] : [];
        await idbClear(store as any);
        for (const row of rows) {
          await idbPut(store as any, row as any);
        }
      }
      setStatus('Full state restored. Reloading…');
      notify('Full state restored. Reloading…', 'success');
      window.setTimeout(() => window.location.reload(), 800);
    } catch {
      setStatus('Snapshot restore failed.');
      notify('Could not restore snapshot.', 'error');
    }
  };

  return (
    <div className="surface-muted p-4 space-y-3">
      <p className="font-semibold">☁️ Full state snapshot (cloud resilience)</p>
      <p className="hint">
        Export or restore the entire local database state for ephemeral hosts such as Render.
      </p>
      {status ? <p className="hint" role="status">{status}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => void exportSnapshot()}>
          Export full snapshot
        </button>
        <label className="btn btn-secondary cursor-pointer">
          Restore snapshot
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void restoreSnapshot(file);
              if (fileInput.current) fileInput.current.value = '';
            }}
          />
        </label>
      </div>
    </div>
  );
}
