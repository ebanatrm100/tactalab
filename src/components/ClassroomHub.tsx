import { useRef } from 'react';
import type { Lesson, ProgressRecord, Student } from '../types';
import { useApp, useT } from '../state/AppContext';
import { loadDatabase, readKv, writeKv } from '../lib/storage';

export function ClassroomHub() {
  const { lessons, students, progress, notify, saveLesson } = useApp();
  const t = useT();
  const fileInput = useRef<HTMLInputElement>(null);

  const exportBundle = async () => {
    const bundle = {
      version: 1,
      exportedAt: Date.now(),
      lessons,
      students,
      progress,
    };
    const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'tactalab-classroom-bundle.json';
    anchor.click();
    URL.revokeObjectURL(url);
    notify('Classroom bundle exported. Share it over USB or local Wi-Fi.', 'success');
  };

  const importBundle = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const incomingLessons = Array.isArray(parsed.lessons) ? parsed.lessons as Lesson[] : [];
      for (const lesson of incomingLessons) {
        await saveLesson(lesson);
      }
      notify(`Imported ${incomingLessons.length} lessons from classroom bundle.`, 'success');
    } catch {
      notify('Could not import classroom bundle.', 'error');
    }
  };

  return (
    <div className="surface-muted p-4 space-y-3">
      <p className="font-semibold">🏫 {t('classroomHub')}</p>
      <p className="hint">Teacher device acts as an offline hub: export a bundle, then share it to student devices over USB or local Wi-Fi. No internet bandwidth is used.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => void exportBundle()}>
          Export classroom bundle
        </button>
        <label className="btn btn-secondary cursor-pointer">
          Import bundle
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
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
