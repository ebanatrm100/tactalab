import { useEffect, useRef, useState } from 'react';
import type { Lesson, QuizQuestion } from '../types';
import { autoQuiz, sanitizeText, splitParagraphs } from '../lib/adapt';
import { randomId } from '../lib/crypto';
import { extractTextFromImage, extractTextFromPdf } from '../lib/ingest';
import { useApp, useT } from '../state/AppContext';

async function importFileIntoDraft(
  file: File,
  draft: Lesson,
  setDraft: (value: Lesson | ((current: Lesson | null) => Lesson | null)) => void,
  notify: (message: string, kind?: 'info' | 'success' | 'error' | 'flash') => void,
) {
  const name = file.name.replace(/\.[^.]+$/, '');
  if (file.type.startsWith('image/')) {
    try {
      const text = await extractTextFromImage(file);
      setDraft((current) => (current ? { ...current, title: current.title || name, content: sanitizeText(text || current.content) } : current));
      notify('Text extracted from image.', 'success');
    } catch {
      notify('OCR failed. Paste the text manually.', 'error');
    }
    return;
  }

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    try {
      const text = await extractTextFromPdf(file);
      setDraft((current) => (current ? { ...current, title: current.title || name, content: sanitizeText(text || current.content) } : current));
      notify('Text extracted from PDF.', 'success');
    } catch {
      notify('PDF text extraction failed. Paste text manually.', 'error');
    }
    return;
  }

  const text = await file.text();
  if (file.name.toLowerCase().endsWith('.json')) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object') {
        setDraft((current) =>
          current
            ? {
                ...current,
                title: sanitizeText(String(parsed.title ?? current.title ?? name)).slice(0, 120),
                titleRw: sanitizeText(String(parsed.titleRw ?? current.titleRw ?? '')),
                subject: sanitizeText(String(parsed.subject ?? current.subject ?? '')),
                content: sanitizeText(String(parsed.content ?? current.content ?? '')),
                contentRw: sanitizeText(String(parsed.contentRw ?? current.contentRw ?? '')),
                summary: sanitizeText(String(parsed.summary ?? current.summary ?? '')),
              }
            : current,
        );
        notify('Lesson JSON imported.', 'success');
        return;
      }
    } catch {
      notify('Invalid JSON file.', 'error');
      return;
    }
  }

  setDraft((current) =>
    current ? { ...current, title: current.title || name, content: sanitizeText(text || current.content) } : current,
  );
  notify('Lesson text imported.', 'success');
}

const EMPTY_LESSON: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt'> = {
  title: '',
  titleRw: '',
  subject: '',
  language: 'en',
  summary: '',
  summaryRw: '',
  objectives: [],
  objectivesRw: [],
  content: '',
  contentRw: '',
  quiz: [],
  glossary: [],
  authorId: '',
  published: false,
  countryBoard: 'rw-reb',
  educationLevel: 'olevel',
  unitNumber: '',
  learningObjective: '',
};

export function Studio() {
  const { lessons, sessionUser, saveLesson, removeLesson, notify } = useApp();
  const t = useT();
  const [editing, setEditing] = useState<Lesson | null>(null);
  const [draft, setDraft] = useState<Lesson | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) {
      setDraft(null);
      return;
    }
    if (editing.id === 'new') {
      setDraft({
        ...EMPTY_LESSON,
        id: randomId('l'),
        authorId: sessionUser?.id ?? 'u-teacher-1',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      } as Lesson);
    } else {
      setDraft({ ...editing });
    }
  }, [editing, sessionUser]);

  useEffect(() => {
    if (!editing || !draft || !pendingFile) return;
    const file = pendingFile;
    setPendingFile(null);
    void importFileIntoDraft(file, draft, setDraft, notify);
  }, [draft, editing, notify, pendingFile]);

  const update = (patch: Partial<Lesson>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.title.trim() || !draft.content.trim()) {
      notify('Title and content are required.', 'error');
      return;
    }
    setBusy(true);
    try {
      const next: Lesson = {
        ...draft,
        title: sanitizeText(draft.title).slice(0, 120),
        titleRw: sanitizeText(draft.titleRw).slice(0, 120),
        subject: sanitizeText(draft.subject).slice(0, 60),
        summary: sanitizeText(draft.summary).slice(0, 280),
        summaryRw: sanitizeText(draft.summaryRw).slice(0, 280),
        objectives: draft.objectives.map((item) => sanitizeText(item)).filter(Boolean),
        objectivesRw: draft.objectivesRw.map((item) => sanitizeText(item)).filter(Boolean),
        content: sanitizeText(draft.content),
        contentRw: sanitizeText(draft.contentRw),
        unitNumber: sanitizeText(draft.unitNumber ?? '').slice(0, 40),
        learningObjective: sanitizeText(draft.learningObjective ?? '').slice(0, 280),
        updatedAt: Date.now(),
      };
      await saveLesson(next);
      setEditing(null);
    } finally {
      setBusy(false);
    }
  };

  const generateQuiz = () => {
    if (!draft) return;
    const questions = autoQuiz(draft.content || draft.contentRw, draft.language);
    update({ quiz: questions });
    notify(`${questions.length} quiz questions generated.`, 'success');
  };

  const updateQuestion = (index: number, patch: Partial<QuizQuestion>) => {
    if (!draft) return;
    const quiz = draft.quiz.map((question, itemIndex) =>
      itemIndex === index ? { ...question, ...patch } : question,
    );
    update({ quiz });
  };

  const removeQuestion = (index: number) => {
    if (!draft) return;
    update({ quiz: draft.quiz.filter((_, itemIndex) => itemIndex !== index) });
  };

  const addQuestion = () => {
    if (!draft) return;
    update({
      quiz: [
        ...draft.quiz,
        {
          id: randomId('q'),
          prompt: '',
          options: ['', '', '', ''],
          answerIndex: 0,
          explanation: '',
        },
      ],
    });
  };

  if (editing && draft) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-black">{editing.id === 'new' ? t('newLesson') : t('editLesson')}</h1>
          <div className="flex gap-2">
            <label className="btn btn-secondary cursor-pointer">
              {t('uploadFile')}
              <input
                ref={editorFileInputRef}
                type="file"
                accept=".txt,.md,.json,text/plain,text/markdown,application/json,image/*,application/pdf"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file && draft) void importFileIntoDraft(file, draft, setDraft, notify);
                  if (editorFileInputRef.current) editorFileInputRef.current.value = '';
                }}
              />
            </label>
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>
              {t('cancel')}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
              {busy ? t('loading') : t('save')}
            </button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card space-y-4">
            <div>
              <label className="label" htmlFor="lesson-title">{t('lessonTitle')}</label>
              <input id="lesson-title" className="input" value={draft.title} onChange={(event) => update({ title: event.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="lesson-title-rw">{t('lessonTitle')} (Kinyarwanda)</label>
              <input id="lesson-title-rw" className="input" value={draft.titleRw} onChange={(event) => update({ titleRw: event.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="lesson-subject">{t('subject')}</label>
                <input id="lesson-subject" className="input" value={draft.subject} onChange={(event) => update({ subject: event.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="lesson-language">{t('languageOfLesson')}</label>
                <select id="lesson-language" className="select" value={draft.language} onChange={(event) => update({ language: event.target.value as Lesson['language'] })}>
                  <option value="en">English</option>
                  <option value="rw">Kinyarwanda</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="lesson-summary">{t('summary')}</label>
              <textarea id="lesson-summary" className="textarea !min-h-[4rem]" value={draft.summary} onChange={(event) => update({ summary: event.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="lesson-summary-rw">{t('summary')} (Kinyarwanda)</label>
              <textarea id="lesson-summary-rw" className="textarea !min-h-[4rem]" value={draft.summaryRw} onChange={(event) => update({ summaryRw: event.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="lesson-objectives">{t('objectives')}</label>
              <textarea
                id="lesson-objectives"
                className="textarea !min-h-[5rem]"
                value={draft.objectives.join('\n')}
                onChange={(event) => update({ objectives: event.target.value.split(/\n+/) })}
              />
            </div>
            <div>
              <label className="label" htmlFor="lesson-content">{t('content')}</label>
              <textarea
                id="lesson-content"
                className="textarea !min-h-[12rem]"
                value={draft.content}
                onChange={(event) => update({ content: event.target.value })}
                placeholder={t('contentPlaceholder')}
              />
            </div>
            <div>
              <label className="label" htmlFor="lesson-content-rw">{t('content')} (Kinyarwanda)</label>
              <textarea
                id="lesson-content-rw"
                className="textarea !min-h-[12rem]"
                value={draft.contentRw}
                onChange={(event) => update({ contentRw: event.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={draft.published} onChange={(event) => update({ published: event.target.checked })} className="h-5 w-5" />
              {t('publish')}
            </label>
          </div>

          <div className="card space-y-4">
            <h2 className="section-title">{t('curriculum') ?? 'Curriculum alignment'}</h2>
            <div>
              <label className="label" htmlFor="country-board">Country / board</label>
              <select id="country-board" className="select" value={draft.countryBoard} onChange={(event) => update({ countryBoard: event.target.value as Lesson['countryBoard'] })}>
                <option value="rw-reb">Rwanda — REB / NESA CBC</option>
                <option value="ke-kicd">Kenya — KICD CBC</option>
                <option value="ng-nerdc">Nigeria — NERDC</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="education-level">Education level</label>
              <select id="education-level" className="select" value={draft.educationLevel} onChange={(event) => update({ educationLevel: event.target.value as Lesson['educationLevel'] })}>
                <option value="primary">Primary</option>
                <option value="olevel">O-Level</option>
                <option value="alevel">A-Level</option>
                <option value="tvet">TVET</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="unit-number">Unit number</label>
              <input id="unit-number" className="input" value={draft.unitNumber} onChange={(event) => update({ unitNumber: event.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="learning-objective">Learning objective</label>
              <textarea id="learning-objective" className="textarea !min-h-[5rem]" value={draft.learningObjective} onChange={(event) => update({ learningObjective: event.target.value })} />
            </div>

            <div className="border-t pt-4" style={{ borderColor: 'var(--border)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">{t('quizEditor')}</h2>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-secondary" onClick={generateQuiz}>
                    {t('generateQuiz')}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={addQuestion}>
                    + {t('addQuestion')}
                  </button>
                </div>
              </div>
              <div className="mt-3 space-y-4">
                {draft.quiz.map((question, index) => (
                  <div key={question.id} className="surface-muted p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="badge">
                        {t('step')} {index + 1}
                      </span>
                      <button type="button" className="btn btn-ghost !min-h-8 !px-2 text-sm" onClick={() => removeQuestion(index)}>
                        {t('remove')}
                      </button>
                    </div>
                    <label className="label mt-2" htmlFor={`q-prompt-${index}`}>{t('prompt') ?? 'Question'}</label>
                    <input
                      id={`q-prompt-${index}`}
                      className="input"
                      value={question.prompt}
                      onChange={(event) => updateQuestion(index, { prompt: event.target.value })}
                    />
                    <label className="label mt-2" htmlFor={`q-prompt-rw-${index}`}>Question (Kinyarwanda)</label>
                    <input
                      id={`q-prompt-rw-${index}`}
                      className="input"
                      value={question.promptRw ?? ''}
                      onChange={(event) => updateQuestion(index, { promptRw: event.target.value })}
                    />
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {question.options.map((option, optionIndex) => (
                        <div key={optionIndex}>
                          <label className="label" htmlFor={`q-opt-${index}-${optionIndex}`}>
                            {String.fromCharCode(65 + optionIndex)}
                          </label>
                          <input
                            id={`q-opt-${index}-${optionIndex}`}
                            className="input"
                            value={option}
                            onChange={(event) => {
                              const options = [...question.options];
                              options[optionIndex] = event.target.value;
                              updateQuestion(index, { options });
                            }}
                          />
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <div>
                        <label className="label" htmlFor={`q-answer-${index}`}>Correct answer</label>
                        <select
                          id={`q-answer-${index}`}
                          className="select"
                          value={question.answerIndex}
                          onChange={(event) => updateQuestion(index, { answerIndex: Number(event.target.value) })}
                        >
                          {question.options.map((_, optionIndex) => (
                            <option key={optionIndex} value={optionIndex}>
                              {String.fromCharCode(65 + optionIndex)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="label" htmlFor={`q-expl-${index}`}>Explanation</label>
                        <input
                          id={`q-expl-${index}`}
                          className="input"
                          value={question.explanation ?? ''}
                          onChange={(event) => updateQuestion(index, { explanation: event.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                ))}
                {draft.quiz.length === 0 ? <p className="hint">{t('noLessons')}</p> : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-black">{t('studio')}</h1>
        <button type="button" className="btn btn-primary" onClick={() => setEditing({ id: 'new' } as Lesson)}>
          + {t('newLesson')}
        </button>
        <label className="btn btn-secondary cursor-pointer">
          {t('uploadFile')}
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.json,text/plain,text/markdown,application/json,image/*,application/pdf"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                setPendingFile(file);
                setEditing({ id: 'new' } as Lesson);
              }
              if (fileInputRef.current) fileInputRef.current.value = '';
            }}
          />
        </label>
      </div>
      <p className="hint">{t('studioIntro')}</p>

      {lessons.length === 0 ? (
        <div className="card text-center">
          <p className="hint">{t('noLessons')}</p>
          <button type="button" className="btn btn-primary mt-3" onClick={() => setEditing({ id: 'new' } as Lesson)}>
            {t('createFirst')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {lessons.map((lesson) => (
            <div key={lesson.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold">{lesson.title}</p>
                  <p className="hint">
                    {lesson.subject} · {lesson.countryBoard} · {lesson.educationLevel} ·{' '}
                    {lesson.published ? t('published') : t('draft')}
                  </p>
                  <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
                    {lesson.summary.slice(0, 140)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-secondary" onClick={() => setEditing(lesson)}>
                    {t('edit')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      if (window.confirm(t('confirmDelete'))) void removeLesson(lesson.id);
                    }}
                  >
                    {t('delete')}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
