import { useRef, useState } from 'react';
import type { MediaClip } from '../types';
import { randomId } from '../lib/crypto';
import { useApp, useT } from '../state/AppContext';

const PACK_LOCALES = ['en', 'rw', 'fr', 'sw'] as const;

export function LanguagePacks() {
  const { lessons, mediaClips, saveMediaClip, removeMediaClip, sessionUser, notify } = useApp();
  const t = useT();
  const [lessonId, setLessonId] = useState(lessons[0]?.id ?? '');
  const [paragraphIndex, setParagraphIndex] = useState(0);
  const [termId, setTermId] = useState('');
  const [locale, setLocale] = useState<MediaClip['locale']>('rw');
  const [title, setTitle] = useState('');
  const [region, setRegion] = useState<MediaClip['region']>('rw-rsl');
  const [recording, setRecording] = useState(false);
  const [recorder, setRecorder] = useState<any>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const chunksRef = useRef<Blob[]>([]);

  const lesson = lessons.find((item) => item.id === lessonId);
  const paragraphs = (lesson?.content ?? '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      notify('MediaRecorder is not supported in this browser.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (event: any) => {
        if (event.data?.size) chunksRef.current.push(event.data);
      };
      rec.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          const clip: MediaClip = {
            id: randomId('clip'),
            kind: 'audio',
            lessonId: lessonId || undefined,
            paragraphIndex: termId ? undefined : paragraphIndex,
            termId: termId || undefined,
            locale,
            title: title.trim() || `Native voice (${locale})`,
            mimeType: blob.type,
            dataUrl: String(reader.result ?? ''),
            createdBy: sessionUser?.id ?? 'teacher',
            createdAt: Date.now(),
          };
          void saveMediaClip(clip);
          notify('Native voice clip saved locally.', 'success');
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((track) => track.stop());
      };
      rec.start();
      setRecorder(rec);
      setRecording(true);
    } catch {
      notify('Microphone permission denied.', 'error');
    }
  };

  const stopRecording = () => {
    if (recorder) {
      recorder.stop();
      setRecorder(null);
    }
    setRecording(false);
  };

  const attachSignVideo = async (file: File) => {
    if (file.size > 8 * 1024 * 1024) {
      notify('Please use a sign clip smaller than 8 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const clip: MediaClip = {
        id: randomId('clip'),
        kind: 'video',
        lessonId: lessonId || undefined,
        termId: termId || undefined,
        locale,
        title: title.trim() || file.name || 'Sign clip',
        mimeType: file.type || 'video/mp4',
        dataUrl: String(reader.result ?? ''),
        region,
        createdBy: sessionUser?.id ?? 'teacher',
        createdAt: Date.now(),
      };
      void saveMediaClip(clip);
      notify('Sign clip saved locally.', 'success');
    };
    reader.readAsDataURL(file);
  };

  const exportPack = () => {
    const bundle = {
      version: 1,
      exportedAt: Date.now(),
      clips: mediaClips,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'tactalab-language-pack.tactapack';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importPack = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const clips = Array.isArray(parsed.clips) ? parsed.clips : [];
      for (const clip of clips) {
        await saveMediaClip(clip as MediaClip);
      }
      notify(`Imported ${clips.length} language/sign clips.`, 'success');
    } catch {
      notify('Could not import .tactapack file.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-black">{t('languagePackStudio')}</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-secondary" onClick={exportPack}>
            Export .tactapack
          </button>
          <label className="btn btn-secondary cursor-pointer">
            Import .tactapack
            <input
              type="file"
              accept=".tactapack,.json,application/json"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importPack(file);
                if (event.target) event.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      <section className="card space-y-4">
        <h2 className="section-title">Attach native voice or sign clip</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pack-lesson">Lesson</label>
            <select id="pack-lesson" className="select" value={lessonId} onChange={(e) => setLessonId(e.target.value)}>
              {lessons.map((item) => (
                <option key={item.id} value={item.id}>{item.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="pack-locale">Language</label>
            <select id="pack-locale" className="select" value={locale} onChange={(e) => setLocale(e.target.value as MediaClip['locale'])}>
              {PACK_LOCALES.map((item) => (
                <option key={item} value={item}>{item.toUpperCase()}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="pack-paragraph">Paragraph index</label>
            <input id="pack-paragraph" type="number" min={0} max={Math.max(0, paragraphs.length - 1)} className="input" value={paragraphIndex} onChange={(e) => setParagraphIndex(Number(e.target.value))} />
          </div>
          <div>
            <label className="label" htmlFor="pack-region">Sign language region</label>
            <select id="pack-region" className="select" value={region} onChange={(e) => setRegion(e.target.value as MediaClip['region'])}>
              <option value="rw-rsl">Rwandan Sign Language</option>
              <option value="ug-usl">Ugandan Sign Language</option>
              <option value="ke-ksl">Kenyan Sign Language</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="pack-term">Glossary term (optional)</label>
            <select id="pack-term" className="select" value={termId} onChange={(e) => setTermId(e.target.value)}>
              <option value="">None</option>
              {(lesson?.glossary ?? []).map((entry) => (
                <option key={entry.id} value={entry.id}>{entry.term}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="pack-title">Clip title</label>
          <input id="pack-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Native Kinyarwanda voice for paragraph 1" />
        </div>

        <div className="flex flex-wrap gap-2">
          {!recording ? (
            <button type="button" className="btn btn-primary" onClick={() => void startRecording()}>
              🎙 Start recording native voice
            </button>
          ) : (
            <button type="button" className="btn btn-danger" onClick={stopRecording}>
              ⏹ Stop recording
            </button>
          )}
          <label className="btn btn-secondary cursor-pointer">
            Upload sign video / GIF
            <input
              ref={fileInput}
              type="file"
              accept="video/*,image/gif"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void attachSignVideo(file);
                if (fileInput.current) fileInput.current.value = '';
              }}
            />
          </label>
        </div>
        {paragraphs.length > 0 ? (
          <p className="hint">Paragraph {paragraphIndex}: {paragraphs[paragraphIndex]?.slice(0, 120)}</p>
        ) : null}
      </section>

      <section className="card">
        <h2 className="section-title mb-3">Saved clips ({mediaClips.length})</h2>
        {mediaClips.length === 0 ? (
          <p className="hint">No language or sign clips yet.</p>
        ) : (
          <ul className="space-y-3">
            {mediaClips.map((clip) => (
              <li key={clip.id} className="surface-muted p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{clip.title}</p>
                    <p className="hint">{clip.kind} · {clip.locale.toUpperCase()} · {new Date(clip.createdAt).toLocaleDateString()}</p>
                  </div>
                  <div className="flex gap-2">
                    {clip.kind === 'audio' ? (
                      <audio controls src={clip.dataUrl} className="h-8" />
                    ) : (
                      <video controls src={clip.dataUrl} className="h-16 rounded" />
                    )}
                    <button type="button" className="btn btn-ghost !min-h-8 !px-2" onClick={() => void removeMediaClip(clip.id)}>
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
