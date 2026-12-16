import { useEffect, useRef, useState } from 'react';
import type { Lesson, MediaClip, ProgressRecord } from '../types';
import { useApp, useT } from '../state/AppContext';
import { saveMediaClip as persistMediaClip, saveProgress } from '../lib/storage';

const DELTA_SECRET = 'tactalab-delta-sync';

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return '';
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(signature)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function ClassroomHub() {
  const { lessons, students, progress, mediaClips, notify, saveLesson } = useApp();
  const t = useT();
  const fileInput = useRef<HTMLInputElement>(null);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [lanPort, setLanPort] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadLanInfo() {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        const response = await fetch('/api/classroom/lan-info', { credentials: 'include' });
        if (!response.ok) return;
        const data = await response.json();
        if (cancelled) return;
        setLanPort(typeof data?.port === 'number' ? data.port : null);
        setLanUrls(Array.isArray(data?.lanUrls) ? data.lanUrls.filter((item: unknown) => typeof item === 'string') : []);
      } catch {
        /* local server unavailable */
      }
    }
    void loadLanInfo();
    return () => {
      cancelled = true;
    };
  }, []);

  const exportBundle = async () => {
    const payload = {
      format: 'tactasync',
      version: 2,
      exportedAt: Date.now(),
      originDevice: localStorage.getItem('tactalab.device-id') || 'unknown',
      lessons,
      students,
      progress,
      mediaClips,
    };
    const body = JSON.stringify(payload);
    const signature = await hmacSha256Hex(DELTA_SECRET, body);
    const bundle = { ...payload, signature };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'tactalab-delta.tactasync';
    anchor.click();
    URL.revokeObjectURL(url);
    notify('Signed .tactasync delta bundle exported.', 'success');
  };

  const importBundle = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const incomingLessons = Array.isArray(parsed.lessons) ? (parsed.lessons as Lesson[]) : [];
      const incomingProgress = Array.isArray(parsed.progress) ? (parsed.progress as ProgressRecord[]) : [];
      const incomingClips = Array.isArray(parsed.mediaClips) ? (parsed.mediaClips as MediaClip[]) : [];

      if (parsed.signature) {
        const body = { ...parsed };
        delete (body as any).signature;
        const expected = await hmacSha256Hex(DELTA_SECRET, JSON.stringify(body));
        if (expected && expected !== parsed.signature) {
          notify('Delta bundle signature mismatch — import aborted.', 'error');
          return;
        }
      }

      let lessonCount = 0;
      for (const lesson of incomingLessons) {
        const existing = lessons.find((item) => item.id === lesson.id);
        if (!existing || (lesson.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
          await saveLesson(lesson);
          lessonCount += 1;
        }
      }

      let progressCount = 0;
      for (const record of incomingProgress) {
        const existing = progress.find((item) => item.id === record.id);
        if (!existing || (record.lastAt ?? 0) > (existing.lastAt ?? 0)) {
          await saveProgress(record);
          progressCount += 1;
        }
      }

      let clipCount = 0;
      for (const clip of incomingClips) {
        const existing = mediaClips.find((item) => item.id === clip.id);
        if (!existing || (clip.createdAt ?? 0) >= (existing.createdAt ?? 0)) {
          await persistMediaClip(clip);
          clipCount += 1;
        }
      }

      notify(`Merged ${lessonCount} lessons, ${progressCount} progress records and ${clipCount} language clips from .tactasync bundle.`, 'success');
      window.setTimeout(() => window.location.reload(), 900);
    } catch {
      notify('Could not import .tactasync bundle.', 'error');
    }
  };

  return (
    <div className="surface-muted p-4 space-y-3">
      {lanUrls.length ? (
        <div className="space-y-1">
          <p className="text-sm font-semibold">Local Classroom Server</p>
          <ul className="list-disc pl-5 text-sm">
            {lanUrls.map((url) => (
              <li key={url}>
                <a href={url}>{url}</a>
              </li>
            ))}
          </ul>
          {lanPort ? <p className="hint">Port {lanPort}</p> : null}
        </div>
      ) : null}
      <p className="font-semibold">🏫 {t('classroomHub')}</p>
      <p className="hint">
        Export or import a signed .tactasync delta bundle. Newer timestamps are preserved; older records never overwrite newer ones. Works over USB or Bluetooth.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => void exportBundle()}>
          Export .tactasync delta
        </button>
        <label className="btn btn-secondary cursor-pointer">
          Import .tactasync
          <input
            ref={fileInput}
            type="file"
            accept=".tactasync,.json,application/json"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importBundle(file);
              if (fileInput.current) fileInput.current.value = '';
            }}
          />
        </label>
      </div>
    </div>
  );
}
