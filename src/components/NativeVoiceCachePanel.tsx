import { useRef, useState } from 'react';
import { useApp } from '../state/AppContext';
import {
  precacheKinyarwandaVoices,
  saveNativeVoiceRecording,
  type KinyarwandaPrecacheProgress,
  type KinyarwandaPrecacheReport,
} from '../lib/kinyarwandaTts';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function NativeVoiceCachePanel() {
  const { lessons, notify } = useApp();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<KinyarwandaPrecacheProgress | null>(null);
  const [report, setReport] = useState<KinyarwandaPrecacheReport | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Teacher microphone recording state
  const [recordText, setRecordText] = useState('');
  const [recordLessonId, setRecordLessonId] = useState('');
  const [recordParagraph, setRecordParagraph] = useState('0');
  const [recording, setRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [savingRecording, setSavingRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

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
        notify(result.error || 'Could not reach the native voice service. Connect to the internet and try again.', 'error');
      } else if (result.failed > 0) {
        notify(
          `Cached ${done}/${result.total} Kinyarwanda paragraphs. ${result.failed} failed — run it again to finish.${result.error ? ` Reason: ${result.error}` : ''}`,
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

  const startRecording = async () => {
    if (recording) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordedBlob(blob);
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((track) => track.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (error) {
      notify('Microphone access denied or unavailable.', 'error');
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
    setRecording(false);
  };

  const saveRecording = async () => {
    if (!recordedBlob) return;
    const textValue = recordText.trim();
    if (!textValue) {
      notify('Enter the Kinyarwanda text for this recording first.', 'error');
      return;
    }
    setSavingRecording(true);
    try {
      const dataUrl = await blobToDataUrl(recordedBlob);
      await saveNativeVoiceRecording({
        text: textValue,
        lessonId: recordLessonId.trim() || undefined,
        paragraphIndex: Number(recordParagraph) || 0,
        locale: 'rw',
        dataUrl,
        title: 'Native Kinyarwanda recording',
      });
      notify('Teacher recording saved to server and offline cache.', 'success');
      setRecordedBlob(null);
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'save-failed';
      notify(`Could not save recording: ${reason}`, 'error');
    } finally {
      setSavingRecording(false);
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
            {progress?.error ? <p className="hint">Reason: {progress.error}</p> : null}
          </>
        ) : null}

        {!busy && report && report.total > 0 ? (
          <p className="hint">
            {report.aborted ? 'Stopped' : 'Finished'}: {report.cached + report.downloaded}/{report.total} paragraphs
            cached ({report.downloaded} new, {report.cached} already on disk, {report.failed} failed).
            {report.error ? ` Reason: ${report.error}` : ''}
          </p>
        ) : null}
      </div>

      <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
        <p className="font-semibold">Record Native Kinyarwanda Audio (Teacher Microphone)</p>
        <p className="hint">
          Record clear native Kinyarwanda audio for a lesson paragraph with your microphone and save it to the server
          and offline cache.
        </p>
        <label className="block">
          <span className="hint">Kinyarwanda text</span>
          <textarea
            className="w-full rounded border p-2"
            rows={3}
            value={recordText}
            onChange={(e) => setRecordText(e.target.value)}
            placeholder="Andika inyandiko mu Kinyarwanda..."
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-1">
            <span className="hint">Lesson id</span>
            <input
              className="rounded border p-1"
              value={recordLessonId}
              onChange={(e) => setRecordLessonId(e.target.value)}
            />
          </label>
          <label className="flex items-center gap-1">
            <span className="hint">Paragraph</span>
            <input
              className="rounded border p-1"
              type="number"
              value={recordParagraph}
              onChange={(e) => setRecordParagraph(e.target.value)}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          {!recording ? (
            <button type="button" className="btn btn-secondary" onClick={() => void startRecording()}>
              Start recording
            </button>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={stopRecording}>
              Stop recording
            </button>
          )}
          {recordedUrl ? (
            <audio controls src={recordedUrl} />
          ) : null}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void saveRecording()}
            disabled={!recordedBlob || savingRecording}
          >
            {savingRecording ? 'Saving…' : 'Save recording to server'}
          </button>
        </div>
      </div>
    </div>
  );
}
