import { useMemo, useState } from 'react';
import type { Lesson, Locale } from '../types';
import { autoQuiz } from '../lib/adapt';
import { printTactile, tactileSvg, textToBraille } from '../lib/braille';
import { useApp, useT } from '../state/AppContext';

export function Exams() {
  const { lessons, a11y } = useApp();
  const t = useT();
  const [lessonId, setLessonId] = useState(lessons[0]?.id ?? '');
  const lesson = lessons.find((item) => item.id === lessonId);
  const locale: Locale = a11y.locale;
  const questions = useMemo(() => {
    if (!lesson) return [];
    return lesson.quiz.length ? lesson.quiz : autoQuiz(lesson.content, locale, 5);
  }, [lesson, locale]);

  const examText = useMemo(() => {
    if (!lesson) return '';
    const lines = [lesson.title, '', 'Instructions: answer all questions.', ''];
    questions.forEach((q, index) => {
      lines.push(`${index + 1}. ${locale === 'rw' && q.promptRw ? q.promptRw : q.prompt}`);
      q.options.forEach((option, optionIndex) => {
        const text = locale === 'rw' && q.optionsRw?.[optionIndex] ? q.optionsRw[optionIndex] : option;
        lines.push(`   ${String.fromCharCode(65 + optionIndex)}. ${text}`);
      });
      lines.push('');
    });
    lines.push('Answer key:');
    questions.forEach((q, index) => {
      lines.push(`${index + 1}. ${String.fromCharCode(65 + q.answerIndex)}`);
    });
    return lines.join('\n');
  }, [lesson, questions, locale]);

  const printLarge = () => {
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`<!doctype html><html><head><title>${lesson?.title ?? 'Exam'}</title>
      <style>
        body { font-family: Arial, sans-serif; font-size: 24pt; line-height: 1.7; margin: 2cm; color: #000; background: #fff; }
        h1 { font-size: 32pt; }
        .question { margin-bottom: 1.5rem; page-break-inside: avoid; }
        .option { margin-left: 2rem; }
      </style></head><body>
      <h1>${lesson?.title ?? 'Accessible exam'}</h1>
      <p><strong>Instructions:</strong> Read each question and circle the correct answer.</p>
      ${questions.map((q, index) => `
        <div class="question">
          <p><strong>${index + 1}.</strong> ${locale === 'rw' && q.promptRw ? q.promptRw : q.prompt}</p>
          ${q.options.map((option, oi) => `<p class="option">${String.fromCharCode(65 + oi)}. ${locale === 'rw' && q.optionsRw?.[oi] ? q.optionsRw[oi] : option}</p>`).join('')}
        </div>
      `).join('')}
      <hr />
      <h2>Answer key (teacher copy)</h2>
      ${questions.map((q, index) => `<p>${index + 1}. ${String.fromCharCode(65 + q.answerIndex)}${q.explanation ? ` — ${q.explanation}` : ''}</p>`).join('')}
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  const printEasyRead = () => {
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`<!doctype html><html><head><title>${lesson?.title ?? 'Easy-read exam'}</title>
      <style>
        body { font-family: Verdana, sans-serif; font-size: 18pt; line-height: 1.9; margin: 2cm; color: #000; background: #fff; }
        .question { margin-bottom: 1.5rem; padding: 1rem; border: 2px solid #000; border-radius: 0.5rem; }
        .option { margin-left: 1.5rem; }
      </style></head><body>
      <h1>${lesson?.title ?? 'Easy-read exam'}</h1>
      <p>One question at a time. Take your time.</p>
      ${questions.map((q, index) => `
        <div class="question">
          <p><strong>Question ${index + 1}:</strong></p>
          <p>${locale === 'rw' && q.promptRw ? q.promptRw : q.prompt}</p>
          ${q.options.map((option, oi) => `<p class="option">☐ ${String.fromCharCode(65 + oi)}. ${locale === 'rw' && q.optionsRw?.[oi] ? q.optionsRw[oi] : option}</p>`).join('')}
        </div>
      `).join('')}
      <hr />
      <h2>Answer key</h2>
      ${questions.map((q, index) => `<p>${index + 1}. ${String.fromCharCode(65 + q.answerIndex)}</p>`).join('')}
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  const printBraille = () => {
    const ok = printTactile(examText, { dotSize: 1.6, cellsPerLine: 26, includeLabels: true }, `${lesson?.title ?? 'exam'}-braille`);
    if (!ok) notify('Allow pop-ups to print the tactile page.', 'error');
  };

  const { notify } = useApp();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">{t('examGenerator')}</h1>
      <section className="card space-y-3">
        <label className="label" htmlFor="exam-lesson">Lesson</label>
        <select id="exam-lesson" className="select" value={lessonId} onChange={(e) => setLessonId(e.target.value)}>
          {lessons.map((item) => (
            <option key={item.id} value={item.id}>{item.title}</option>
          ))}
        </select>
        <p className="hint">{questions.length} questions will be used.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={printBraille}>⠿ Print Braille / tactile</button>
          <button type="button" className="btn btn-secondary" onClick={printLarge}>🖨 Large-print exam</button>
          <button type="button" className="btn btn-secondary" onClick={printEasyRead}>🧩 Easy-read exam</button>
        </div>
      </section>
      <section className="card">
        <h2 className="section-title mb-2">Preview</h2>
        <pre className="whitespace-pre-wrap text-sm">{examText}</pre>
      </section>
    </div>
  );
}
