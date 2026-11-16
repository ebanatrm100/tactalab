import { useRef, useState } from 'react';
import { useApp } from '../state/AppContext';
import {
  precacheKinyarwandaVoices,
  type KinyarwandaPrecacheProgress,
  type KinyarwandaPrecacheReport,
} from '../lib/kinyarwandaTts';

/**
 * Tier 3 — one click caches every lesson's Kinyarwanda paragraphs as real
 * Rwandan neural audio on the server (`server/data/tts-cache/`). After it has
 * run once online, the whole school reads lessons with native voice offline.
 */
export function NativeVoiceCachePanel() {
  const { lessons, notify } = useApp();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<KinyarwandaPrecacheProgress | null>(null);
  const [report, setReport] = useState<KinyarwandaPrecacheReport | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const start = async () => {
    if (busy) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setProgress(null);
    setReport(null);
    try {
      const result = await precacheKinyarwandaVoices(lessons, {
        signal: controller.signal,
        onProgress: setProgress,
      });
      setReport(result);
      const done = result.cached + result.downloaded;
      if (result.total === 0) {
        notify('No Kinyarwanda lesson text to cache yet. Add Kinyarwanda content in Teacher Studio first.', 'info');
      } else if (result.aborted) {
        notify(`Caching stopped at ${done}/${result.total} paragraphs.`, 'info');
      } else if (result.failed === result.total) {
        notify('Could not reach the native voice service. Connect to the internet and try again.', 'error');
      } else if (result.failed > 0) {
        notify(
          `Cached ${done}/${result.total} Kinyarwanda paragraphs. ${result.failed} failed — run it again to finish.`,
          'info',
        );
      } else {
        notify(`All ${result.total} Kinyarwanda paragraphs are cached for offline school use.`, 'success');
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const total = progress?.total ?? 0;
  const completed = progress?.completed ?? 0;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="surface-muted space-y-3 p-4">
      <p className="font-semibold">🎙 Native Kinyarwanda voice for offline school</p>
      <p className="hint">
        Downloads real Rwandan voice audio for every Kinyarwanda paragraph and stores it permanently on this
        server, so learners hear native Kinyarwanda with no internet. Run it once while online (the server needs
        <code> HF_TOKEN </code> for Meta&apos;s voice model); afterwards the whole school works offline.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void start()}
          disabled={busy || lessons.length === 0}
        >
          {busy ? 'Caching native voices…' : 'Download & Cache Native Kinyarwanda Voices for Offline Use'}
        </button>
        {busy ? (
          <button type="button" className="btn btn-secondary" onClick={() => abortRef.current?.abort()}>
            Stop
          </button>
        ) : null}
      </div>

      <div aria-live="polite" className="space-y-1">
        {busy ? (
          <>
            <div
              className="h-2 w-full overflow-hidden rounded"
              style={{ background: 'var(--border)' }}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <div style={{ width: `${percent}%`, height: '100%', background: 'var(--accent, #0b3d2e)' }} />
            </div>
            <p className="hint">
              {completed}/{total || '…'} paragraphs · {progress?.downloaded ?? 0} new · {progress?.cached ?? 0} already
              cached · {progress?.failed ?? 0} failed
            </p>
            {progress?.lessonTitle ? <p className="hint">Current lesson: {progress.lessonTitle}</p> : null}
          </>
        ) : null}

        {!busy && report && report.total > 0 ? (
          <p className="hint">
            {report.aborted ? 'Stopped' : 'Finished'}: {report.cached + report.downloaded}/{report.total} paragraphs
            cached ({report.downloaded} new, {report.cached} already on disk, {report.failed} failed).
          </p>
        ) : null}
      </div>
    </div>
  );
}
