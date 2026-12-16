import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Locale, Mode } from '../types';
import { MODE_META } from '../data/modes';
import { lessonTextForLocale, sanitizeText, splitParagraphs, splitSentences, toEasyRead } from '../lib/adapt';
import { onCommand, sendCommand } from '../lib/bus';
import { tts, useTts } from '../lib/speech';
import {
  fetchKinyarwandaVoice,
  playNativeKinyarwandaAudio,
  type NativeAudioOutcome,
  type NativeAudioPlayback,
} from '../lib/kinyarwandaTts';
import { useSwitchScan } from '../components/useSwitchScan';
import { BrailleExport } from '../components/BrailleExport';
import { FeedbackWidget } from '../components/FeedbackWidget';
import { GlossaryPanel } from '../components/GlossaryPanel';
import { QuizPlayer, type QuizHandle } from '../components/QuizPlayer';
import { VoiceBar } from '../components/VoiceBar';
import { useApp, useT } from '../state/AppContext';
import { Modal } from '../components/ui';

export function LessonReader() {
  const { lessonId } = useParams();
  const {
    lessons,
    mediaClips,
    a11y,
    setA11y,
    setMode,
    activeStudent,
    recordQuizResult,
    setLessonComplete,
    saveLesson,
    lessonsForUser,
    effectiveRole,
    notify,
  } = useApp();
  const t = useT();
  const speech = useTts();
  const lesson = lessons.find((item) => item.id === lessonId);

  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [brailleOpen, setBrailleOpen] = useState(false);
  const [scanOn, setScanOn] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [minutesStart] = useState(() => Date.now());
  const quizRef = useRef<QuizHandle>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const mainHeadingRef = useRef<HTMLHeadingElement>(null);
  const [nativeReading, setNativeReading] = useState(false);
  const [nativePaused, setNativePaused] = useState(false);
  const [nativeActiveIndex, setNativeActiveIndex] = useState(-1);
  const [nativeAudioNotice, setNativeAudioNotice] = useState<string | null>(null);
  const nativeAudioRef = useRef<NativeAudioPlayback | null>(null);
  const nativeRunRef = useRef(0);
  const nativeTtsDownRef = useRef(false);

  useSwitchScan(scanOn, contentRef);

  const locale: Locale = a11y.locale;
  const content = lesson ? lessonTextForLocale(lesson, locale) : '';
  const paragraphBlocks = useMemo(() => {
    const paragraphs = splitParagraphs(content);
    let globalIndex = 0;
    return paragraphs.map((paragraph) => {
      const sentences = splitSentences(paragraph).map((sentence) => ({
        text: sentence,
        index: globalIndex++,
      }));
      return sentences;
    });
  }, [content]);
  const segments = useMemo(
    () => paragraphBlocks.flatMap((block) => block.map((item) => item.text)),
    [paragraphBlocks],
  );
  const easyChunks = useMemo(() => toEasyRead(content, locale), [content, locale]);

  const speechIndex =
    speech.segments.length === segments.length && speech.index >= 0 ? speech.index : -1;
  const activeIndex = nativeReading
    ? nativeActiveIndex >= 0
      ? nativeActiveIndex
      : speechIndex
    : speechIndex;

  const canRecord = Boolean(activeStudent);
  const studentId = activeStudent?.id;
  const isSpeaking = nativeReading ? !nativePaused : speech.status === 'speaking';
  const isPaused = nativeReading ? nativePaused : speech.status === 'paused';
  const hasKinyarwandaText = Boolean(lesson?.contentRw?.trim());

  const readingMinutes = Math.max(1, Math.round(content.split(/\s+/).filter(Boolean).length / 180));

  // Normalise the different key spellings used by the Language & sign pack
  // studio and the shared server database (dataUrl/audioDataUrl/audioUrl,
  // lessonId/lesson_id, paragraphIndex/paragraph_index, locale/language).
  const nativeClipSrc = (clip: any): string =>
    String(
      clip?.dataUrl ??
        clip?.audioDataUrl ??
        clip?.audioUrl ??
        clip?.data_url ??
        clip?.audio_url ??
        '',
    );

  const savedRwandanClipFor = (paragraphIndex: number) => {
    return mediaClips.find((clip: any) => {
      const clipLessonId = clip?.lessonId ?? clip?.lesson_id;
      const clipParagraph = clip?.paragraphIndex ?? clip?.paragraph_index ?? clip?.paragraph;
      const clipLocale = clip?.locale ?? clip?.language;
      const src = nativeClipSrc(clip);
      return (
        clip?.kind === 'audio' &&
        (clipLessonId === undefined || clipLessonId === lesson?.id) &&
        clipParagraph === paragraphIndex &&
        clipLocale === 'rw' &&
        src.startsWith('data:')
      );
    }) as any;
  };

  const playNativeClip = (paragraphIndex: number): boolean => {
    const nativeClip = savedRwandanClipFor(paragraphIndex) ??
      mediaClips.find(
        (clip) =>
          clip.kind === 'audio' &&
          clip.lessonId === lesson?.id &&
          clip.paragraphIndex === paragraphIndex &&
          clip.locale === locale,
      );
    if (!nativeClip) return false;
    const audio = new Audio(nativeClipSrc(nativeClip) || nativeClip.dataUrl);
    audio.play().catch(() => undefined);
    return true;
  };

  const playNativeAudio = (src: string): Promise<NativeAudioOutcome> => {
    const playback = playNativeKinyarwandaAudio(src);
    nativeAudioRef.current = playback;
    setNativePaused(false);
    return playback.finished.then((outcome) => {
      if (nativeAudioRef.current === playback) nativeAudioRef.current = null;
      return outcome;
    });
  };

  /**
   * Reads Kinyarwanda paragraph by paragraph: a real human recording when the
   * teacher attached one (Tier 1), otherwise native Rwandan neural audio from
   * `/api/tts/kinyarwanda`, which caches to disk and then works offline
   * (Tier 2). Only when that is impossible (offline and uncached) does it fall
   * back to the device voice so reading never stops.
   */
  const playNativeSequence = (fromIndex = 0) => {
    if (!lesson || !segments.length) return;
    const run = ++nativeRunRef.current;
    tts.stop();
    const previous = nativeAudioRef.current;
    nativeAudioRef.current = null;
    if (previous) previous.stop();
    let startParagraph = 0;
    for (let i = 0; i < paragraphBlocks.length; i += 1) {
      const start = paragraphBlocks.slice(0, i).reduce((sum, block) => sum + block.length, 0);
      const length = paragraphBlocks[i]?.length ?? 0;
      if (fromIndex >= start && fromIndex < start + length) {
        startParagraph = i;
        break;
      }
      if (i === paragraphBlocks.length - 1) startParagraph = i;
    }
    if (fromIndex >= segments.length) startParagraph = paragraphBlocks.length;
    nativeTtsDownRef.current = false;
    setNativeAudioNotice(null);
    setNativeReading(true);
    setNativePaused(false);
    setNativeActiveIndex(-1);
    void (async () => {
      for (let p = startParagraph; p < paragraphBlocks.length; p += 1) {
        if (run !== nativeRunRef.current) break;
        const firstSegIndex = paragraphBlocks.slice(0, p).reduce((sum, block) => sum + block.length, 0);
        setNativeActiveIndex(firstSegIndex < segments.length ? firstSegIndex : -1);

        // Tier 1 — human Rwandan recording attached to this paragraph.
        const clip = savedRwandanClipFor(p);
        if (clip) {
          const outcome = await playNativeAudio(nativeClipSrc(clip) || clip.dataUrl);
          if (outcome === 'stopped' || run !== nativeRunRef.current) break;
          continue;
        }

        // Tier 2 — native Rwandan neural voice, permanently disk-cached server-side.
        const paragraphText = paragraphBlocks[p].map((item) => item.text).join(' ');
        let playedNative = false;
        if (!nativeTtsDownRef.current && paragraphText.trim()) {
          try {
            const voice = await fetchKinyarwandaVoice({
              lessonId: lesson.id,
              paragraphIndex: p,
              text: paragraphText,
            });
            if (run !== nativeRunRef.current) break;
            const outcome = await playNativeAudio(voice.objectUrl);
            playedNative = outcome === 'ended';
            if (outcome === 'stopped' || run !== nativeRunRef.current) break;
          } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') break;
            nativeTtsDownRef.current = true;
          }
        }

        // Native Kinyarwanda audio is unavailable: do not fall back to a
        // robotic English device voice. Show an honest notice instead.
        if (!playedNative && run === nativeRunRef.current) {
          if (locale === 'rw') {
            const message =
              'Native Kinyarwanda audio is not cached for this lesson yet. Ask your teacher to pre-cache Kinyarwanda audio or switch to English Read-Aloud.';
            setNativeAudioNotice(message);
            notify(message, 'info');
            setNativeReading(false);
            setNativePaused(false);
            setNativeActiveIndex(-1);
            nativeAudioRef.current = null;
            nativeRunRef.current += 1;
            return;
          }
          const paraSegments = paragraphBlocks[p].map((item) => item.text);
          if (paraSegments.length) {
            setNativeActiveIndex(-1);
            await tts.speakAsync(paraSegments, locale);
          }
        }
        if (run !== nativeRunRef.current) break;
      }
      if (run === nativeRunRef.current) {
        setNativeReading(false);
        setNativePaused(false);
        setNativeActiveIndex(-1);
        nativeAudioRef.current = null;
      }
    })();
  };

  const startReading = (fromIndex = 0) => {
    if (!segments.length) return;
    if (locale === 'rw' && hasKinyarwandaText) {
      playNativeSequence(fromIndex);
      return;
    }
    const paragraphIndex = paragraphBlocks.findIndex((_, index) => {
      const start = paragraphBlocks.slice(0, index).reduce((sum, block) => sum + block.length, 0);
      return fromIndex >= start && fromIndex < start + (paragraphBlocks[index]?.length ?? 0);
    });
    if (paragraphIndex >= 0 && playNativeClip(paragraphIndex)) return;
    tts.speak(segments, locale, fromIndex);
  };
  const pauseReading = () => {
    if (nativeReading) {
      const playback = nativeAudioRef.current;
      if (playback) {
        try {
          playback.audio.pause();
        } catch {
          /* ignore */
        }
      } else {
        tts.pause();
      }
      setNativePaused(true);
      return;
    }
    tts.pause();
  };
  const resumeReading = () => {
    if (nativeReading) {
      const playback = nativeAudioRef.current;
      if (playback) {
        void playback.audio.play().catch(() => undefined);
      } else {
        tts.resume();
      }
      setNativePaused(false);
      return;
    }
    tts.resume();
  };
  const stopReading = () => {
    nativeRunRef.current += 1;
    const playback = nativeAudioRef.current;
    nativeAudioRef.current = null;
    if (playback) playback.stop();
    setNativeReading(false);
    setNativePaused(false);
    setNativeActiveIndex(-1);
    setNativeAudioNotice(null);
    tts.stop();
  };
  const readParagraph = (paragraphIndex: number) => {
    if (locale === 'rw' && hasKinyarwandaText) {
      const startIndex = paragraphBlocks.slice(0, paragraphIndex).reduce((sum, block) => sum + block.length, 0);
      playNativeSequence(startIndex);
      return;
    }
    if (playNativeClip(paragraphIndex)) return;
    const startIndex = paragraphBlocks.slice(0, paragraphIndex).reduce((sum, block) => sum + block.length, 0);
    startReading(startIndex);
  };

  const markComplete = async () => {
    if (!lesson || !studentId) {
      notify('Preview as a student to record progress.', 'info');
      return;
    }
    const minutes = (Date.now() - minutesStart) / 60000;
    await setLessonComplete({ studentId, lessonId: lesson.id, mode: a11y.mode, minutes });
  };

  const handleCommand = (command: string) => {
    if (!lesson) return;
    if (command.startsWith('answer:') && quizRef.current?.handle(command)) return;
    switch (command) {
      case 'next':
        if (quizOpen && quizRef.current?.handle('next')) return;
        // navigate to next lesson
        {
          const index = lessonsForUser.findIndex((item) => item.id === lesson.id);
          const nextLesson = lessonsForUser[index + 1];
          if (nextLesson) window.location.assign(`/lesson/${nextLesson.id}`);
        }
        break;
      case 'back':
        if (quizOpen && quizRef.current?.handle('back')) return;
        {
          const index = lessonsForUser.findIndex((item) => item.id === lesson.id);
          const previous = lessonsForUser[index - 1];
          if (previous) window.location.assign(`/lesson/${previous.id}`);
        }
        break;
      case 'read':
        startReading(activeIndex >= 0 ? activeIndex : 0);
        break;
      case 'stop':
        stopReading();
        break;
      case 'repeat':
        startReading(activeIndex >= 0 ? activeIndex : 0);
        break;
      case 'quiz':
        setQuizOpen(true);
        document.getElementById('quiz-section')?.scrollIntoView({ behavior: 'smooth' });
        break;
      case 'glossary':
        setGlossaryOpen(true);
        break;
      case 'braille':
        setBrailleOpen(true);
        break;
      case 'complete':
        void markComplete();
        break;
      case 'home':
        window.location.assign('/');
        break;
      case 'scan':
        setScanOn((value) => !value);
        break;
      case 'open-help':
        sendCommand('open-help');
        break;
      case 'open-a11y':
        sendCommand('open-a11y');
        break;
      default:
        break;
    }
  };

  useEffect(() => {
    const off = sendCommand as unknown;
    void off;
  }, []);

  useEffect(() => {
    const off = onCommand((command) => handleCommand(command));
    return off;
  }, [lesson, lessonsForUser, activeIndex, quizOpen]);

  if (!lesson) {
    return (
      <div className="card text-center">
        <p className="text-4xl" aria-hidden="true">
          🧭
        </p>
        <h1 className="mt-3 text-2xl font-black">Lesson not found</h1>
        <p className="hint mt-2">This lesson is not on this device.</p>
        <Link to="/lessons" className="btn btn-primary mt-4">
          {t('allLessons')}
        </Link>
      </div>
    );
  }

  const localeTitle = locale === 'rw' && lesson.titleRw ? lesson.titleRw : lesson.title;
  const localeSummary = locale === 'rw' && lesson.summaryRw ? lesson.summaryRw : lesson.summary;
  const objectives = locale === 'rw' && lesson.objectivesRw.length ? lesson.objectivesRw : lesson.objectives;

  return (
    <div className="space-y-4">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link to="/lessons" className="hint">
          ← {t('lessons')}
        </Link>
      </nav>

      <header className="card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 ref={mainHeadingRef} className="text-2xl font-black" tabIndex={-1}>
              {localeTitle}
            </h1>
            <p className="mt-1" style={{ color: 'var(--muted)' }}>
              {localeSummary}
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              <span className="badge">{lesson.subject}</span>
              <span className="badge">{lesson.language.toUpperCase()}</span>
              <span className="badge">
                {readingMinutes} {t('readingTime')}
              </span>
              <span className="badge">
                {MODE_META[a11y.mode].icon} {t(MODE_META[a11y.mode].labelKey)}
              </span>
              {lesson.countryBoard ? <span className="badge">{lesson.countryBoard}</span> : null}
              {lesson.educationLevel ? <span className="badge">{lesson.educationLevel}</span> : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-secondary" onClick={() => setGlossaryOpen(true)}>
              🤟🏾 {t('glossary')}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setBrailleOpen(true)}>
              ⠿ {t('brailleExport')}
            </button>
            {canRecord ? (
              <button type="button" className="btn btn-primary" onClick={() => void markComplete()}>
                ✓ {t('markComplete')}
              </button>
            ) : (
              <span className="hint">{t('present')}</span>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Learning mode">
          {(['standard', 'visual', 'hearing', 'motor', 'cognitive'] as Mode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className="chip"
              aria-pressed={a11y.mode === mode}
              onClick={() => setMode(mode)}
            >
              {MODE_META[mode].icon} {t(MODE_META[mode].shortKey)}
            </button>
          ))}
        </div>
      </header>

      {a11y.mode === 'motor' ? (
        <VoiceBar
          enabled={a11y.voice}
          locale={locale}
          onCommand={handleCommand}
          notice={nativeAudioNotice}
        />
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-4">
          {a11y.captions ? (
            <section className="card" aria-live="polite">
              <p className="label">{t('nowReading')}</p>
              <p className="text-lg font-bold">
                {activeIndex >= 0 ? segments[activeIndex] : t('readAloud')}
              </p>
              <details className="mt-2">
                <summary className="cursor-pointer font-semibold">{t('transcript')}</summary>
                <ol className="mt-2 space-y-1 text-sm">
                  {segments.map((sentence, index) => (
                    <li key={index}>
                      <button
                        type="button"
                        className={`w-full rounded px-2 py-1 text-left ${activeIndex === index ? 'tts-active' : ''}`}
                        onClick={() => startReading(index)}
                        aria-current={activeIndex === index}
                      >
                        {index + 1}. {sentence}
                      </button>
                    </li>
                  ))}
                </ol>
              </details>
            </section>
          ) : null}

          <section className="card" aria-labelledby="lesson-content-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="lesson-content-heading" className="section-title">
                {a11y.easyRead ? t('easyReadTitle') : t('standardView')}
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-secondary !min-h-9 !px-3"
                  onClick={() => setA11y({ easyRead: !a11y.easyRead })}
                  aria-pressed={a11y.easyRead}
                >
                  {a11y.easyRead ? t('standardView') : t('easyReadTitle')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary !min-h-9 !px-3"
                  onClick={() => setA11y({ fontScale: Math.max(1, a11y.fontScale - 0.1) })}
                  aria-label="Decrease text size"
                >
                  A−
                </button>
                <button
                  type="button"
                  className="btn btn-secondary !min-h-9 !px-3"
                  onClick={() => setA11y({ fontScale: Math.min(2.5, a11y.fontScale + 0.1) })}
                  aria-label="Increase text size"
                >
                  A+
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {!isSpeaking && !isPaused ? (
                <button type="button" className="btn btn-primary" onClick={() => startReading(0)}>
                  ▶ {t('readAloud')}
                </button>
              ) : null}
              {isSpeaking ? (
                <button type="button" className="btn btn-secondary" onClick={pauseReading}>
                  ⏸ {t('pause')}
                </button>
              ) : null}
              {isPaused ? (
                <button type="button" className="btn btn-primary" onClick={resumeReading}>
                  ▶ {t('resume')}
                </button>
              ) : null}
              {isSpeaking || isPaused ? (
                <button type="button" className="btn btn-secondary" onClick={stopReading}>
                  ⏹ {t('stop')}
                </button>
              ) : null}
            </div>

            <div ref={contentRef} className="mt-4 space-y-4">
              {a11y.easyRead ? (
                <ol className="space-y-3">
                  {easyChunks.map((chunk, index) => (
                    <li key={index} className="surface-muted flex gap-3 p-3">
                      <span aria-hidden="true" className="text-2xl">
                        {chunk.icon}
                      </span>
                      <div className="flex-1">
                        <p className="text-base font-medium">{chunk.text}</p>
                        <button
                          type="button"
                          className="btn btn-ghost !min-h-7 !px-2 text-xs"
                          onClick={() => tts.speak([chunk.text], locale)}
                          aria-label="Read this chunk"
                        >
                          🔊
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                paragraphBlocks.map((block, paragraphIndex) => {
                  return (
                    <>
                  <p key={paragraphIndex} className="text-base leading-relaxed">
                    {block.map((sentence) => (
                      <span
                        key={sentence.index}
                        className={activeIndex === sentence.index ? 'tts-active' : ''}
                      >
                        {sentence.text}{' '}
                      </span>
                    ))}
                    <button
                      type="button"
                      className="btn btn-ghost !min-h-7 !px-2 text-xs"
                      onClick={() => readParagraph(paragraphIndex)}
                      aria-label={`Read paragraph ${paragraphIndex + 1}`}
                    >
                      ▶
                    </button>
                  </p>
                  {savedRwandanClipFor(paragraphIndex) ? (
                    <button
                      type="button"
                      className="btn btn-ghost !min-h-7 !px-2 text-xs"
                      onClick={() => {
                        const clip = savedRwandanClipFor(paragraphIndex);
                        if (clip) new Audio(nativeClipSrc(clip) || clip.dataUrl).play().catch(() => undefined);
                      }}
                    >
                      ▶ Play Native Rwandan Voice
                    </button>
                  ) : null}
                  </>
                  );
                })
              )}
            </div>

            {objectives.length ? (
              <div className="mt-4 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
                <p className="label">{t('objectives')}</p>
                <ul className="list-disc space-y-1 pl-5">
                  {objectives.map((objective, index) => (
                    <li key={index}>{objective}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section id="quiz-section" className="scroll-mt-24">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="section-title">{t('quiz')}</h2>
              <button
                type="button"
                className="btn btn-secondary !min-h-9 !px-3"
                onClick={() => setQuizOpen((value) => !value)}
                aria-expanded={quizOpen}
              >
                {quizOpen ? t('close') : t('startQuiz')}
              </button>
            </div>
            {quizOpen ? (
              <QuizPlayer
                ref={quizRef}
                lesson={lesson}
                locale={locale}
                mode={a11y.mode}
                studentId={studentId}
                minutesSpent={() => (Date.now() - minutesStart) / 60000}
                onFinished={(score, total) => {
                  notify(`${t('yourScore')}: ${score}/${total}`, 'success');
                }}
              />
            ) : (
              <p className="hint">{t('answerHint')}</p>
            )}
          </section>

          <FeedbackWidget lessonId={lesson.id} mode={a11y.mode} locale={locale} />
        </div>

        <aside className="space-y-4">
          {a11y.mode === 'visual' ? (
            <div className="card">
              <h2 className="section-title">{t('audioBrailleView')}</h2>
              <p className="hint">{t('targetVisual')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setBrailleOpen(true)}>
                  ⠿ {t('brailleExport')}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => startReading(0)}>
                  🔊 {t('readAloud')}
                </button>
              </div>
            </div>
          ) : null}

          {a11y.mode === 'hearing' ? (
            <div className="card">
              <h2 className="section-title">{t('captionsOn')}</h2>
              <p className="hint">{t('targetHearing')}</p>
              <div className="mt-3">
                <button type="button" className="btn btn-secondary" onClick={() => setGlossaryOpen(true)}>
                  🤟🏾 {t('glossary')}
                </button>
              </div>
            </div>
          ) : null}

          {scanOn ? (
            <div className="card">
              <p className="font-semibold">{t('scanning')}</p>
              <p className="hint">{t('dwellHint')}</p>
              <button type="button" className="btn btn-secondary mt-2" onClick={() => setScanOn(false)}>
                {t('scanStop')}
              </button>
            </div>
          ) : (
            <div className="card">
              <p className="font-semibold">{t('switchScan')}</p>
              <p className="hint">{t('dwellHint')}</p>
              <button type="button" className="btn btn-secondary mt-2" onClick={() => setScanOn(true)}>
                {t('scanStart')}
              </button>
            </div>
          )}

          <div className="card">
            <h2 className="section-title">{t('readingRuler') ?? 'Reading ruler'}</h2>
            <p className="hint">Toggle in accessibility settings (Alt + A).</p>
          </div>
        </aside>
      </div>

      <Modal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} title={t('glossary')} wide>
        <GlossaryPanel
          lesson={lesson}
          locale={locale}
          canEdit={effectiveRole === 'teacher'}
        />
      </Modal>

      <BrailleExport lesson={lesson} locale={locale} open={brailleOpen} onClose={() => setBrailleOpen(false)} />
    </div>
  );
}
