import { useMemo, useRef, useState } from 'react';
import type { Lesson, Locale } from '../types';
import { autoQuiz } from '../lib/adapt';
import { printTactile, tactileSvg, textToBraille } from '../lib/braille';
import { useApp, useT } from '../state/AppContext';

export function Exams() {
  const { lessons, a11y, notify } = useApp();
  const t = useT();
  const [lessonId, setLessonId] = useState(lessons[0]?.id ?? '');
  const [extraTime, setExtraTime] = useState<'1' | '1.25' | '1.5' | 'untimed'>('1');
  const [scribeText, setScribeText] = useState('');
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const lesson = lessons.find((item) => item.id === lessonId);

  const startScribe = () => {
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) {
      notify('Voice recognition is not available. Type the answer manually.', 'error');
      return;
    }
    const recognition = new Recognition();
    recognition.lang = a11y.locale === 'rw' ? 'rw-RW' : 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event: any) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      setScribeText((current) => `${current} ${transcript}`.trim());
    };
    recognition.onerror = () => {
      setListening(false);
      notify('Voice scribe stopped. You can continue typing manually.', 'error');
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  const stopScribe = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };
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
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="exam-extra-time">NESA extra time</label>
            <select id="exam-extra-time" className="select" value={extraTime} onChange={(event) => setExtraTime(event.target.value as any)}>
              <option value="1">1.0x Standard</option>
              <option value="1.25">1.25x +25% Time</option>
              <option value="1.5">1.5x +50% Time</option>
              <option value="untimed">Untimed</option>
            </select>
          </div>
          <div className="surface-muted p-3 text-sm">
            <p className="font-semibold">Time allowance: {extraTime === 'untimed' ? 'Untimed' : `${extraTime}x`}</p>
            <p className="hint">Students with verified accommodations receive the selected multiplier.</p>
          </div>
        </div>
        <div className="space-y-2">
          <label className="label" htmlFor="exam-open-answer">Open-ended exam answer (voice scribe)</label>
          <textarea
            id="exam-open-answer"
            className="textarea !min-h-[8rem]"
            value={scribeText}
            onChange={(event) => setScribeText(event.target.value)}
            placeholder="Dictate or type the open-ended answer here…"
          />
          <div className="flex flex-wrap gap-2">
            {!listening ? (
              <button type="button" className="btn btn-primary" onClick={startScribe}>
                🎙 Start voice scribe
              </button>
            ) : (
              <button type="button" className="btn btn-danger" onClick={stopScribe}>
                ⏹ Stop scribe
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={() => setScribeText('')}>
              Clear answer
            </button>
          </div>
        </div>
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
