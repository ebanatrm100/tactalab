import type { Lesson, MediaClip } from '../types';
import { splitParagraphs } from './adapt';

export * from './speech';

/* ------------------------------------------------------------------ */
/* Native Kinyarwanda voice pipeline                                  */
/*                                                                    */
/* Tier 1: human recordings (Language & Sign Pack Studio / IndexedDB). */
/* Tier 2: server-side neural TTS with a permanent on-disk cache.      */
/* Tier 3: pre-cache every lesson while online (see precache below).   */
/* ------------------------------------------------------------------ */

export type KinyarwandaVoiceSource = 'human' | 'neural' | 'device';

export interface KinyarwandaVoiceRequest {
  lessonId?: string;
  paragraphIndex?: number;
  text: string;
}

export interface KinyarwandaVoiceClip {
  blob: Blob;
  objectUrl: string;
  cache: 'hit' | 'miss';
  model: string;
}

export type NativeAudioOutcome = 'ended' | 'error' | 'stopped';

export interface NativeAudioPlayback {
  audio: HTMLAudioElement;
  /** Resolves once playback ends, fails, or is explicitly stopped. */
  finished: Promise<NativeAudioOutcome>;
  stop: () => void;
}

export class NativeTtsUnavailableError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`native-tts-unavailable:${reason}`);
    this.name = 'NativeTtsUnavailableError';
    this.reason = reason;
  }
}

const AUDIO_URL_CACHE_LIMIT = 64;
const audioUrlCache = new Map<string, { blob: Blob; objectUrl: string }>();

function cacheKey(lessonId: string, paragraphIndex: number, text: string): string {
  return `${lessonId}|${paragraphIndex}|${text}`;
}

function rememberAudio(key: string, blob: Blob, objectUrl: string): void {
  audioUrlCache.set(key, { blob, objectUrl });
  while (audioUrlCache.size > AUDIO_URL_CACHE_LIMIT) {
    const oldest = audioUrlCache.keys().next();
    if (oldest.done) break;
    const entry = audioUrlCache.get(oldest.value);
    audioUrlCache.delete(oldest.value);
    if (entry && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(entry.objectUrl);
    }
  }
}

/**
 * Requests native Kinyarwanda audio for one paragraph from
 * `POST /api/tts/kinyarwanda`. The server returns its disk-cached file when it
 * has one (works entirely offline) and otherwise synthesizes real Rwandan
 * speech with Meta's MMS Kinyarwanda model, caching it permanently.
 */
export async function fetchKinyarwandaVoice(
  request: KinyarwandaVoiceRequest,
  options: { signal?: AbortSignal } = {},
): Promise<KinyarwandaVoiceClip> {
  const text = String(request.text ?? '').replace(/\s+/g, ' ').trim();
  if (!text) throw new NativeTtsUnavailableError('empty-text');
  const lessonId = request.lessonId ?? '';
  const paragraphIndex = Number.isFinite(request.paragraphIndex) ? Number(request.paragraphIndex) : 0;
  const key = cacheKey(lessonId, paragraphIndex, text);

  const memoized = audioUrlCache.get(key);
  if (memoized) {
    return { blob: memoized.blob, objectUrl: memoized.objectUrl, cache: 'hit', model: 'browser-memory' };
  }

  let response: Response;
  try {
    response = await fetch('/api/tts/kinyarwanda', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'audio/*' },
      body: JSON.stringify({ lessonId, paragraphIndex, text }),
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    throw new NativeTtsUnavailableError(online ? 'network-error' : 'offline');
  }

  if (!response.ok) {
    let detail = '';
    let status = response.status;
    try {
      const payload = (await response.json()) as { detail?: string; error?: string; status?: number };
      detail = String(payload?.detail || payload?.error || '');
      if (Number.isFinite(payload?.status)) status = Number(payload.status);
    } catch {
      /* error body was not JSON */
    }
    // Map server diagnostics to actionable, user-facing reasons.
    let reason = detail || `http-${status}`;
    if (detail === 'hf-503' || detail === 'hf-model-loading' || status === 503) {
      reason = 'Model warming up (503) — try again in 20s';
    } else if (detail === 'hf-unauthorized' || detail.toLowerCase().includes('hf_token')) {
      reason = 'HF_TOKEN missing on server';
    }
    throw new NativeTtsUnavailableError(reason);
  }

  const blob = await response.blob();
  if (blob.size === 0) throw new NativeTtsUnavailableError('empty-audio');
  const objectUrl = URL.createObjectURL(blob);
  rememberAudio(key, blob, objectUrl);

  return {
    blob,
    objectUrl,
    cache: response.headers.get('X-TTS-Cache') === 'miss' ? 'miss' : 'hit',
    model: response.headers.get('X-TTS-Model') ?? '',
  };
}

/**
 * Plays native Rwandan audio through an `HTMLAudioElement`. Returns the element
 * so the reader can pause/resume it and a promise that settles when the
 * paragraph is finished.
 */
export function playNativeKinyarwandaAudio(objectUrl: string): NativeAudioPlayback {
  const audio = new Audio(objectUrl);
  audio.preload = 'auto';
  let settled = false;
  let settle: (outcome: NativeAudioOutcome) => void = () => undefined;
  const finished = new Promise<NativeAudioOutcome>((resolve) => {
    settle = (outcome) => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };
  });

  audio.onended = () => settle('ended');
  audio.onerror = () => settle('error');
  const started = audio.play();
  if (started && typeof started.catch === 'function') {
    started.catch(() => settle('error'));
  }

  const stop = () => {
    try {
      audio.pause();
    } catch {
      /* already stopped */
    }
    try {
      audio.removeAttribute('src');
      audio.load();
    } catch {
      /* ignore */
    }
    settle('stopped');
  };

  return { audio, finished, stop };
}

function isNativeAudioClip(value: unknown): value is MediaClip {
  if (!value || typeof value !== 'object') return false;
  const clip = value as Partial<MediaClip>;
  return (
    clip.kind === 'audio' &&
    typeof clip.id === 'string' &&
    typeof clip.locale === 'string' &&
    typeof clip.dataUrl === 'string' &&
    clip.dataUrl.startsWith('data:')
  );
}

/**
 * Reads human native-voice recordings stored in the shared server database
 * (`server/data/tactalab-db.json`) so a clip recorded on the teacher's device
 * also plays in every classroom on the LAN. Returns [] when offline.
 */
export async function saveNativeVoiceRecording(params: {
  text: string;
  lessonId?: string;
  paragraphIndex?: number;
  locale?: MediaClip['locale'];
  dataUrl: string;
  title?: string;
}): Promise<{ ok: boolean; hash?: string | null; clip?: MediaClip }> {
  const response = await fetch('/api/media/native-voice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      text: params.text,
      lessonId: params.lessonId ?? '',
      paragraphIndex: params.paragraphIndex ?? 0,
      locale: params.locale ?? 'rw',
      dataUrl: params.dataUrl,
      title: params.title,
    }),
  });
  if (!response.ok) {
    let detail = '';
    try {
      const payload = (await response.json()) as { detail?: string; error?: string };
      detail = String(payload?.detail || payload?.error || '');
    } catch {
      /* not JSON */
    }
    throw new NativeTtsUnavailableError(detail || `http-${response.status}`);
  }
  return (await response.json()) as { ok: boolean; hash?: string | null; clip?: MediaClip };
}

export async function loadServerNativeClips(locale: MediaClip['locale'] = 'rw'): Promise<MediaClip[]> {
  if (typeof fetch !== 'function') return [];
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 3000) : null;
  try {
    const response = await fetch(`/api/media/native-voice?locale=${encodeURIComponent(locale)}`, {
      signal: controller?.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return [];
    const payload = (await response.json()) as { clips?: unknown };
    return Array.isArray(payload?.clips) ? payload.clips.filter(isNativeAudioClip) : [];
  } catch {
    return [];
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* Tier 3 — pre-cache a whole school while online                     */
/* ------------------------------------------------------------------ */

export interface KinyarwandaPrecacheProgress {
  total: number;
  completed: number;
  cached: number;
  downloaded: number;
  failed: number;
  lessonTitle: string;
  error?: string;
}

export interface KinyarwandaPrecacheReport {
  total: number;
  cached: number;
  downloaded: number;
  failed: number;
  aborted: boolean;
  error?: string;
}

interface PrecacheJob {
  lesson: Lesson;
  paragraphIndex: number;
  text: string;
}

/**
 * Walks every lesson's Kinyarwanda content paragraph by paragraph and asks the
 * server to synthesize + permanently cache each one. Run this once online; the
 * classroom then plays genuine Rwandan voice with no internet at all.
 */
export async function precacheKinyarwandaVoices(
  lessons: Lesson[],
  options: {
    onProgress?: (progress: KinyarwandaPrecacheProgress) => void;
    signal?: AbortSignal;
    concurrency?: number;
  } = {},
): Promise<KinyarwandaPrecacheReport> {
  const jobs: PrecacheJob[] = [];
  for (const lesson of lessons) {
    if (!lesson?.contentRw?.trim()) continue;
    splitParagraphs(lesson.contentRw).forEach((text, paragraphIndex) => {
      if (text.trim()) jobs.push({ lesson, paragraphIndex, text });
    });
  }

  const total = jobs.length;
  const report: KinyarwandaPrecacheReport = { total, cached: 0, downloaded: 0, failed: 0, aborted: false };
  let completed = 0;
  let cursor = 0;

  const runJob = async (job: PrecacheJob): Promise<void> => {
    if (options.signal?.aborted) return;
    try {
      const response = await fetch('/api/tts/kinyarwanda', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          lessonId: job.lesson.id,
          paragraphIndex: job.paragraphIndex,
          text: job.text,
          cacheOnly: true,
        }),
        signal: options.signal,
      });
      if (!response.ok) {
        let reason = `tts-${response.status}`;
        try {
          const payload = (await response.json()) as { detail?: string; error?: string; status?: number };
          reason = String(payload?.detail || payload?.error || reason);
          if (reason === 'hf-503' || reason === 'hf-model-loading' || response.status === 503) {
            reason = 'Model warming up (503) — try again in 20s';
          } else if (reason === 'hf-unauthorized' || reason.toLowerCase().includes('hf_token')) {
            reason = 'HF_TOKEN missing on server';
          }
        } catch {
          /* body was not JSON */
        }
        throw new Error(reason);
      }
      const payload = (await response.json()) as { ok?: boolean; cached?: boolean } | null;
      if (!payload?.ok) throw new Error('tts-failed');
      if (payload.cached === true) report.cached += 1;
      else report.downloaded += 1;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        report.aborted = true;
        return;
      }
      report.failed += 1;
      const reason = error instanceof Error ? error.message : 'unknown';
      if (!report.error) report.error = reason;
    } finally {
      completed += 1;
      options.onProgress?.({
        total,
        completed,
        cached: report.cached,
        downloaded: report.downloaded,
        failed: report.failed,
        lessonTitle: job.lesson.title,
        error: report.error,
      });
    }
  };

  const workerCount = Math.min(options.concurrency ?? 2, Math.max(1, total));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < total) {
        if (options.signal?.aborted) {
          report.aborted = true;
          return;
        }
        const job = jobs[cursor];
        cursor += 1;
        await runJob(job);
      }
    }),
  );
  if (options.signal?.aborted) report.aborted = true;
  return report;
}

/* ------------------------------------------------------------------ */
/* Honest native-audio availability helpers (Phase 10)                */
/* ------------------------------------------------------------------ */

export const NATIVE_KINYARWANDA_UNAVAILABLE_MESSAGE =
  'Native Kinyarwanda audio is not cached for this lesson yet. Ask your teacher to pre-cache Kinyarwanda audio or switch to English Read-Aloud.';

export function isNativeTtsUnavailableError(error: unknown): error is NativeTtsUnavailableError {
  return error instanceof NativeTtsUnavailableError;
}

export async function requestKinyarwandaVoice(
  request: KinyarwandaVoiceRequest,
  options: { signal?: AbortSignal } = {},
): Promise<{ ok: true; clip: KinyarwandaVoiceClip } | { ok: false; nativeAudioUnavailable: true; message: string }> {
  try {
    const clip = await fetchKinyarwandaVoice(request, options);
    return { ok: true, clip };
  } catch (error) {
    if (isNativeTtsUnavailableError(error)) {
      return { ok: false, nativeAudioUnavailable: true, message: NATIVE_KINYARWANDA_UNAVAILABLE_MESSAGE };
    }
    throw error;
  }
}
