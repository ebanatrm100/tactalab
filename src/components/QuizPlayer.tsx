import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Lesson, Locale, Mode, QuizQuestion } from '../types';
import type { VoiceCommand } from '../lib/speech';
import { useApp, useT } from '../state/AppContext';
import { DwellButton } from './ui';

export interface QuizHandle {
  handle: (command: VoiceCommand | string) => boolean;
  isActive: () => boolean;
}

interface QuizPlayerProps {
  lesson: Lesson;
  locale: Locale;
  mode: Mode;
  studentId?: string;
  minutesSpent: () => number;
  onFinished?: (score: number, total: number) => void;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function localize(question: QuizQuestion, locale: Locale) {
  return {
    prompt: locale === 'rw' && question.promptRw ? question.promptRw : question.prompt,
    options:
      locale === 'rw' && question.optionsRw && question.optionsRw.length === question.options.length
        ? question.optionsRw
        : question.options,
    explanation:
      locale === 'rw' && question.explanationRw ? question.explanationRw : question.explanation,
  };
}

export const QuizPlayer = forwardRef<QuizHandle, QuizPlayerProps>(function QuizPlayer(
  { lesson, locale, mode, studentId, minutesSpent, onFinished },
  ref,
) {
  const { recordQuizResult, notify } = useApp();
  const t = useT();
  const questions = useMemo(
    () => lesson.quiz.filter((question) => question.options.length >= 2),
    [lesson.quiz],
  );
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Array<number | null>>(() =>
    questions.map(() => null),
  );
  const [finished, setFinished] = useState(false);
  const recorded = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const startedAt = useRef(Date.now());

  useEffect(() => {
    setCurrent(0);
    setAnswers(questions.map(() => null));
    setFinished(false);
    recorded.current = false;
    startedAt.current = Date.now();
  }, [questions]);

  const score = answers.reduce<number>(
    (sum, answer, index) => (answer === questions[index]?.answerIndex ? sum + 1 : sum),
    0,
  );
  const answeredCount = answers.filter((answer) => answer !== null).length;

  const finish = () => {
    setFinished(true);
    if (recorded.current) return;
    recorded.current = true;
    if (studentId) {
      void recordQuizResult({
        studentId,
        lessonId: lesson.id,
        mode,
        score,
        total: questions.length,
        minutes: minutesSpent(),
      });
    }
    notify(`${t('quizDone')} · ${score}/${questions.length}`, 'success');
    onFinished?.(score, questions.length);
  };

  const select = (optionIndex: number) => {
    if (finished) return;
    setAnswers((currentAnswers) => {
      const next = [...currentAnswers];
      next[current] = optionIndex;
      return next;
    });
  };

  const next = () => {
    if (current < questions.length - 1) setCurrent((value) => value + 1);
    else finish();
  };

  const back = () => setCurrent((value) => Math.max(0, value - 1));

  const reset = () => {
    setAnswers(questions.map(() => null));
    setCurrent(0);
    setFinished(false);
    recorded.current = false;
    startedAt.current = Date.now();
  };

  useImperativeHandle(ref, () => ({
    isActive: () => questions.length > 0,
    handle: (command: string): boolean => {
      if (!questions.length) return false;
      if (command.startsWith('answer:')) {
        const index = Number(command.split(':')[1]);
        if (finished) return false;
        const question = questions[current];
        const localized = localize(question, locale);
        if (index < 0 || index >= localized.options.length) return false;
        select(index);
        return true;
      }
      if (command === 'next') {
        if (finished) return false;
        next();
        return true;
      }
      if (command === 'back') {
        back();
        return true;
      }
      if (command === 'repeat') {
        headingRef.current?.focus();
        return true;
      }
      if (command === 'quiz' || command === 'complete') {
        finish();
        return true;
      }
      return false;
    },
  }));

  if (!questions.length) {
    return (
      <div className="card">
        <h2 className="section-title">{t('quiz')}</h2>
        <p className="hint mt-2">This lesson has no quiz questions yet.</p>
      </div>
    );
  }

  if (finished) {
    const pct = Math.round((score / questions.length) * 100);
    return (
      <section className="card" aria-labelledby="quiz-result-heading">
        <p className="text-4xl" aria-hidden="true">
          {pct >= 80 ? '🌟' : pct >= 50 ? '👏🏾' : '💪🏾'}
        </p>
        <h2 id="quiz-result-heading" className="section-title mt-2">
          {t('quizDone')}
        </h2>
        <p className="mt-2 text-lg font-bold">
          {t('yourScore')}: {score} / {questions.length} ({pct}%)
        </p>
        <p className="mt-1" style={{ color: 'var(--muted)' }}>
          {pct >= 80
            ? 'Excellent work — you can explain this lesson to a classmate.'
            : pct >= 50
              ? 'Good progress. Read the lesson once more and try again.'
              : 'Keep going. Read each sentence slowly, then try again.'}
        </p>
        <button type="button" className="btn btn-secondary mt-4" onClick={reset}>
          {t('tryAgain')}
        </button>
      </section>
    );
  }

  const question = questions[current];
  const localized = localize(question, locale);
  const chosen = answers[current];
  const isCorrect = chosen !== null && chosen === question.answerIndex;

  return (
    <section className="card" aria-labelledby="quiz-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="quiz-heading" className="section-title" ref={headingRef} tabIndex={-1}>
          {t('quiz')}
        </h2>
        <span className="badge">
          {t('step')} {current + 1} {t('of')} {questions.length}
        </span>
      </div>

      <div className="mt-3 flex gap-1" aria-hidden="true">
        {questions.map((item, index) => (
          <span
            key={item.id}
            className="h-2 flex-1 rounded-full"
            style={{
              background:
                answers[index] === null
                  ? 'var(--bg-soft)'
                  : answers[index] === item.answerIndex
                    ? 'var(--ok)'
                    : 'var(--danger)',
              border: '1px solid var(--border)',
            }}
          />
        ))}
      </div>

      <p aria-live="polite" className="sr-only">
        {`Question ${current + 1} of ${questions.length}`}
      </p>

      <h3 className="mt-4 text-lg font-bold">
        {question.icon ? (
          <span aria-hidden="true" className="mr-2">
            {question.icon}
          </span>
        ) : null}
        {localized.prompt}
      </h3>
      <p className="hint mt-1">{t('answerHint')}</p>

      <div className="mt-3 space-y-2" role="group" aria-label={`${t('quiz')} — ${t('step')} ${current + 1}`}>
        {localized.options.map((option, index) => {
          const state = chosen === null ? undefined : index === question.answerIndex ? 'correct' : index === chosen ? 'wrong' : undefined;
          return (
            <DwellButton
              key={`${question.id}-${index}`}
              wrapperClassName="w-full [&>button]:w-full"
              className="option-row"
              onClick={() => select(index)}
              aria-pressed={chosen === index}
              data-state={state}
            >
              <span className="option-key" aria-hidden="true">
                {LETTERS[index] ?? index + 1}
              </span>
              <span>{option}</span>
              {chosen !== null && index === question.answerIndex ? (
                <span className="ml-auto" aria-hidden="true">
                  ✓
                </span>
              ) : null}
            </DwellButton>
          );
        })}
      </div>

      <div aria-live="polite" className="mt-3 min-h-[1.75rem]">
        {chosen !== null ? (
          <p className="font-semibold" style={{ color: isCorrect ? 'var(--ok)' : 'var(--danger)' }}>
            {isCorrect ? `✓ ${t('correct')}` : `• ${t('notQuite')}`}
            {localized.explanation ? (
              <span className="mt-1 block font-normal" style={{ color: 'var(--fg)' }}>
                {localized.explanation}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={back}
          disabled={current === 0}
        >
          ← {t('previousQuestion')}
        </button>
        <button
          type="button"
          className="btn btn-primary ml-auto"
          onClick={next}
          disabled={chosen === null}
        >
          {current === questions.length - 1 ? t('finishQuiz') : t('nextQuestion')} →
        </button>
      </div>
      <p className="hint mt-3">
        {t('step')} {answeredCount} {t('of')} {questions.length} ·{' '}
        {mode === 'motor' ? t('dwellHint') : t('shortcutHelp')}
      </p>
      <p className="sr-only">{startedAt.current ? '' : ''}</p>
    </section>
  );
});
