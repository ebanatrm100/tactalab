import { useEffect, useRef, useState } from 'react';
import { useApp, useT } from '../state/AppContext';
import { readKv, writeKv } from '../lib/storage';
import { textToBraille } from '../lib/braille';
import { tts } from '../lib/speech';

interface PeerMatch {
  studentId: string;
  helperId: string;
  at: number;
}

interface StudyTask {
  id: string;
  title: string;
  steps: string[];
  done: boolean;
}

export function Toolkit() {
  const { accessibleStudents, students, notify, a11y } = useApp();
  const t = useT();
  const [ocrText, setOcrText] = useState('');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [imageInfo, setImageInfo] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSteps, setTaskSteps] = useState('');
  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [breakMode, setBreakMode] = useState(false);

  const [matches, setMatches] = useState<PeerMatch[]>([]);
  const [matchStudent, setMatchStudent] = useState('');
  const [matchHelper, setMatchHelper] = useState('');

  useEffect(() => {
    void readKv<StudyTask[]>('study-tasks').then((value) => {
      if (value) setTasks(value);
    });
    void readKv<PeerMatch[]>('peer-buddies').then((value) => {
      if (value) setMatches(value);
    });
  }, []);

  useEffect(() => {
    void writeKv('study-tasks', tasks);
  }, [tasks]);

  useEffect(() => {
    void writeKv('peer-buddies', matches);
  }, [matches]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSeconds((current) => {
        if (current <= 1) {
          setRunning(false);
          notify('Study interval complete. Take a sensory break.', 'success');
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, notify]);

  const analyzeImage = async (file: File) => {
    setOcrBusy(true);
    setOcrText('');
    setImageInfo('');
    try {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      const image = await loadImage(url);
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth || image.width;
      canvas.height = image.naturalHeight || image.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(image, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let r = 0;
      let g = 0;
      let b = 0;
      let minL = 255;
      let maxL = 0;
      for (let i = 0; i < data.length; i += 4) {
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        const luminance = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        minL = Math.min(minL, luminance);
        maxL = Math.max(maxL, luminance);
      }
      const pixels = data.length / 4;
      const avg = { r: Math.round(r / pixels), g: Math.round(g / pixels), b: Math.round(b / pixels) };
      const contrast = (maxL + 0.05) / (minL + 0.05);
      setImageInfo(`Average colour RGB(${avg.r}, ${avg.g}, ${avg.b}) · estimated contrast ratio ${contrast.toFixed(2)}:1.`);

      const Tesseract = await import('tesseract.js');
      const result = await Tesseract.recognize(file, 'eng', {
        logger: () => undefined,
      });
      const text = (result?.data?.text || '').trim();
      setOcrText(text || 'No readable text found.');
      if (text) tts.speak([text], a11y.locale);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'OCR failed.', 'error');
    } finally {
      setOcrBusy(false);
    }
  };

  const addTask = () => {
    if (!taskTitle.trim()) return;
    setTasks((current) => [
      ...current,
      {
        id: `task-${Date.now()}`,
        title: taskTitle.trim(),
        steps: taskSteps
          .split(/\n+/)
          .map((step) => step.trim())
          .filter(Boolean),
        done: false,
      },
    ]);
    setTaskTitle('');
    setTaskSteps('');
  };

  const addMatch = () => {
    if (!matchStudent || !matchHelper) return;
    setMatches((current) => [...current, { studentId: matchStudent, helperId: matchHelper, at: Date.now() }]);
    setMatchStudent('');
    setMatchHelper('');
    notify('Peer buddy match saved.', 'success');
  };

  const supportStudents = accessibleStudents;
  const helpers = students.filter((student) => student.mode === 'standard');
  const braille = ocrText ? textToBraille(ocrText.slice(0, 500)) : '';

  return (
    <div className="space-y-6">
      <section className="card">
        <h1 className="text-2xl font-black">Daily Study & Independence Toolkit</h1>
        <p className="hint mt-2">Offline camera reader, study planner, sensory breaks and peer buddy matching.</p>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Instant camera reader & object describer</h2>
        <p className="hint">Uses on-device OCR. Works offline after the first load.</p>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="input"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void analyzeImage(file);
              event.target.value = '';
            }}
          />
        </div>
        {ocrBusy ? <p className="hint">Reading image…</p> : null}
        {previewUrl ? <img src={previewUrl} alt="Captured for OCR" className="max-h-64 rounded-xl border" /> : null}
        {imageInfo ? <p className="surface-muted p-3 text-sm">{imageInfo}</p> : null}
        {ocrText ? (
          <div className="space-y-3">
            <div className="surface-muted p-3 text-base leading-relaxed" style={{ filter: 'contrast(1.4)' }}>
              {ocrText}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={() => tts.speak([ocrText], a11y.locale)}>
                Read aloud
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => navigator.clipboard?.writeText(ocrText)}>
                Copy text
              </button>
            </div>
            <div className="surface-muted p-3 font-mono text-sm" aria-label="Braille output">
              {braille}
            </div>
          </div>
        ) : null}
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Accessible study planner & Pomodoro pacing</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Task title</label>
            <input className="input" value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} />
          </div>
          <div>
            <label className="label">Steps (one per line)</label>
            <textarea className="textarea !min-h-[5rem]" value={taskSteps} onChange={(event) => setTaskSteps(event.target.value)} />
          </div>
        </div>
        <button type="button" className="btn btn-primary" onClick={addTask}>
          Add task
        </button>
        <div className="surface-muted p-4 text-center">
          <p className="text-3xl font-black">
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </p>
          <div className="mt-2 flex justify-center gap-2">
            <button type="button" className="btn btn-primary" onClick={() => setRunning((value) => !value)}>
              {running ? 'Pause' : 'Start'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => { setRunning(false); setSeconds(25 * 60); }}>
              Reset
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setBreakMode((value) => !value)}>
              {breakMode ? 'Exit break mode' : 'Sensory break'}
            </button>
          </div>
        </div>
        {breakMode ? (
          <div className="surface-muted p-4 text-center">
            <p className="text-lg font-bold">Gentle breathing</p>
            <p className="hint">Breathe in for 4, hold for 4, breathe out for 6. Repeat 3 times.</p>
          </div>
        ) : null}
        <ul className="space-y-2">
          {tasks.map((task) => (
            <li key={task.id} className="surface-muted p-3">
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={task.done}
                  onChange={() =>
                    setTasks((current) =>
                      current.map((item) => (item.id === task.id ? { ...item, done: !item.done } : item)),
                    )
                  }
                />
                {task.title}
              </label>
              {task.steps.length > 0 ? (
                <ol className="mt-2 list-decimal pl-6 text-sm">
                  {task.steps.map((step, index) => (
                    <li key={index}>{step}</li>
                  ))}
                </ol>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Peer buddy & accessible study group matcher</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Student needing support</label>
            <select className="select" value={matchStudent} onChange={(event) => setMatchStudent(event.target.value)}>
              <option value="">Select</option>
              {supportStudents.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Peer helper / note-taker</label>
            <select className="select" value={matchHelper} onChange={(event) => setMatchHelper(event.target.value)}>
              <option value="">Select</option>
              {helpers.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button type="button" className="btn btn-primary" onClick={addMatch}>
          Save match
        </button>
        <ul className="space-y-2 text-sm">
          {matches.map((match, index) => {
            const student = supportStudents.find((item) => item.id === match.studentId) ?? students.find((item) => item.id === match.studentId);
            const helper = students.find((item) => item.id === match.helperId);
            return (
              <li key={index} className="surface-muted p-2">
                {student?.name ?? match.studentId} ↔ {helper?.name ?? match.helperId}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image-load-failed'));
    image.src = src;
  });
}