import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Locale } from '../types';

export type TtsStatus = 'idle' | 'speaking' | 'paused' | 'error';

export interface TtsState {
  status: TtsStatus;
  index: number;
  segments: string[];
  rate: number;
  pitch: number;
  lang: Locale;
  error?: string;
}

/**
 * Text-to-speech controller built on the Web Speech API. Reads lessons
 * sentence-by-sentence so the UI can highlight the sentence being spoken —
 * essential for low-vision learners and for synchronized captions.
 */
class TtsController {
  private state: TtsState = {
    status: 'idle',
    index: -1,
    segments: [],
    rate: 1,
    pitch: 1,
    lang: 'en',
  };
  private listeners = new Set<() => void>();
  private generation = 0;

  getState = (): TtsState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private emit(patch: Partial<TtsState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  get supported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  setConfig(patch: Partial<Pick<TtsState, 'rate' | 'pitch' | 'lang'>>): void {
    this.emit({
      rate: patch.rate ?? this.state.rate,
      pitch: patch.pitch ?? this.state.pitch,
      lang: patch.lang ?? this.state.lang,
    });
  }

  private pickVoice(lang: Locale): SpeechSynthesisVoice | undefined {
    if (!this.supported) return undefined;
    const voices = window.speechSynthesis.getVoices();
    if (lang === 'rw') return pickKinyarwandaVoice(voices);
    const wanted = ['en-GB', 'en-US', 'en'];
    for (const code of wanted) {
      const match = voices.find((voice) => voice.lang.toLowerCase().startsWith(code.toLowerCase()));
      if (match) return match;
    }
    return undefined;
  }

  speak(segments: string[], lang?: Locale, fromIndex = 0): void {
    if (!this.supported) {
      this.emit({ status: 'error', error: 'speech-unsupported' });
      return;
    }
    const clean = segments.map((segment) => segment.trim()).filter(Boolean);
    if (!clean.length) return;
    this.stop();
    const start = Math.max(0, Math.min(fromIndex, clean.length - 1));
    const generation = this.generation;
    this.emit({
      segments: clean,
      index: start,
      status: 'speaking',
      lang: lang ?? this.state.lang,
      error: undefined,
    });
    this.playFrom(start, generation);
  }

  speakAsync(segments: string[], lang?: Locale, fromIndex = 0): Promise<void> {
    return new Promise((resolve) => {
      const clean = segments.map((segment) => segment.trim()).filter(Boolean);
      if (!clean.length) {
        resolve();
        return;
      }
      this.speak(clean, lang, fromIndex);
      let settled = false;
      const finish = () => {
        if (settled) return;
        const current = this.getState();
        if (current.status === 'speaking') return;
        settled = true;
        unsubscribe();
        resolve();
      };
      const unsubscribe = this.subscribe(finish);
      // In case it already finished synchronously.
      finish();
    });
  }

  private playFrom(index: number, generation: number): void {
    if (generation !== this.generation) return;
    if (index >= this.state.segments.length) {
      this.emit({ status: 'idle', index: -1 });
      return;
    }
    const rawText = this.state.segments[index];
    const spokenText = this.state.lang === 'rw' ? normalizeKinyarwanda(rawText) : rawText;
    const utterance = new SpeechSynthesisUtterance(spokenText);
    if (this.state.lang === 'rw') {
      utterance.rate = 0.92;
      utterance.pitch = 1.0;
    } else {
      utterance.rate = Math.min(2, Math.max(0.5, this.state.rate));
      utterance.pitch = Math.min(2, Math.max(0, this.state.pitch));
    }
    utterance.lang = this.state.lang === 'rw' ? 'rw-RW' : 'en-US';
    const voice = this.pickVoice(this.state.lang);
    if (voice) utterance.voice = voice;
    utterance.onend = () => {
      if (generation !== this.generation) return;
      if (this.state.status === 'paused') return;
      this.emit({ index: index + 1 });
      this.playFrom(index + 1, generation);
    };
    utterance.onerror = (event) => {
      if (generation !== this.generation) return;
      if (event.error === 'interrupted' || event.error === 'canceled') return;
      this.emit({ status: 'error', error: event.error });
    };
    this.emit({ index });
    window.speechSynthesis.speak(utterance);
  }

  pause(): void {
    if (!this.supported) return;
    window.speechSynthesis.pause();
    this.emit({ status: 'paused' });
  }

  resume(): void {
    if (!this.supported) return;
    window.speechSynthesis.resume();
    this.emit({ status: 'speaking' });
  }

  stop(): void {
    this.generation += 1;
    if (this.supported) window.speechSynthesis.cancel();
    this.emit({ status: 'idle', index: -1 });
  }
}

export const tts = new TtsController();

export function useTts(): TtsState {
  return useSyncExternalStore(tts.subscribe, tts.getState, tts.getState);
}

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/* ------------------------------------------------------------------ */
/* Voice command recognition                                          */
/* ------------------------------------------------------------------ */

export type VoiceCommand =
  | 'next'
  | 'back'
  | 'read'
  | 'stop'
  | 'quiz'
  | 'home'
  | 'help'
  | 'repeat'
  | 'glossary'
  | 'braille'
  | 'complete'
  | 'scan'
  | `answer:${number}`;

interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResult {
  0: RecognitionAlternative;
  isFinal: boolean;
  length: number;
}
interface RecognitionEvent {
  resultIndex: number;
  results: { length: number; [index: number]: RecognitionResult };
}
interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => RecognitionLike;

function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function recognitionSupported(): boolean {
  return getRecognitionCtor() !== null;
}

const ANSWER_WORDS: Array<[RegExp, number]> = [
  [/\b(a|alpha|one|first|rimwe)\b/, 0],
  [/\b(b|bravo|two|second|kabiri)\b/, 1],
  [/\b(c|charlie|three|third|gatatu)\b/, 2],
  [/\b(d|delta|four|fourth|kane)\b/, 3],
];

export function parseVoiceCommand(raw: string): VoiceCommand | null {
  const text = raw.toLowerCase().replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return null;

  const answerMatch = text.match(/(?:answer|igisubizo|select|hitamo|option)\s+(.+)$/);
  const answerZone = answerMatch ? answerMatch[1] : text;
  if (answerMatch || /\b(answer|igisubizo)\b/.test(text)) {
    for (const [pattern, index] of ANSWER_WORDS) {
      if (pattern.test(answerZone)) return `answer:${index}`;
    }
  }
  for (const [pattern, index] of ANSWER_WORDS) {
    if (new RegExp(`^(select |choose |hitamo )?${pattern.source}$`).test(text)) return `answer:${index}`;
  }

  if (/\b(next|forward|komeza|kurikira|ikindi)\b/.test(text)) return 'next';
  if (/\b(back|previous|subira|inyuma|ibanza)\b/.test(text)) return 'back';
  if (/\b(stop|hagarika|pause|cease)\b/.test(text)) return 'stop';
  if (/\b(read aloud|read|soma)\b/.test(text)) return 'read';
  if (/\b(quiz|igerageza|test|ibibazo)\b/.test(text)) return 'quiz';
  if (/\b(glossary|ibimenyetso|sign|vocabulary)\b/.test(text)) return 'glossary';
  if (/\b(braille)\b/.test(text)) return 'braille';
  if (/\b(complete|finish|rangiye|soza|mark)\b/.test(text)) return 'complete';
  if (/\b(home|dashboard|ahabanza|ikibaho)\b/.test(text)) return 'home';
  if (/\b(help|ubufasha|shortcuts)\b/.test(text)) return 'help';
  if (/\b(repeat|subiramo|again)\b/.test(text)) return 'repeat';
  if (/\b(scan|simbuka)\b/.test(text)) return 'scan';
  return null;
}

export interface VoiceCommandState {
  supported: boolean;
  listening: boolean;
  lastHeard: string;
  lastCommand: VoiceCommand | null;
  error: string;
  start: () => void;
  stop: () => void;
}

export function useVoiceCommands(
  enabled: boolean,
  locale: Locale,
  onCommand: (command: VoiceCommand, raw: string) => void,
): VoiceCommandState {
  const [listening, setListening] = useState(false);
  const [lastHeard, setLastHeard] = useState('');
  const [lastCommand, setLastCommand] = useState<VoiceCommand | null>(null);
  const [error, setError] = useState('');
  const recognitionRef = useRef<RecognitionLike | null>(null);
  const enabledRef = useRef(enabled);
  const handlerRef = useRef(onCommand);
  const restartTimer = useRef<number | null>(null);

  enabledRef.current = enabled;
  handlerRef.current = onCommand;

  const supported = recognitionSupported();

  const stop = (): void => {
    enabledRef.current = false;
    if (restartTimer.current) window.clearTimeout(restartTimer.current);
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onend = null;
      try {
        recognition.stop();
      } catch {
        /* already stopped */
      }
    }
    setListening(false);
  };

  const start = (): void => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setError('unsupported');
      return;
    }
    if (recognitionRef.current) return;
    const recognition = new Ctor();
    recognition.lang = locale === 'rw' ? 'rw-RW' : 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      const trimmed = transcript.trim();
      if (!trimmed) return;
      setLastHeard(trimmed);
      const command = parseVoiceCommand(trimmed);
      if (command) {
        setLastCommand(command);
        handlerRef.current(command, trimmed);
      }
    };
    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setError('not-allowed');
        enabledRef.current = false;
        setListening(false);
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setError(event.error);
      }
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
      if (enabledRef.current) {
        restartTimer.current = window.setTimeout(() => {
          if (enabledRef.current) start();
        }, 500);
      }
    };
    recognitionRef.current = recognition;
    setError('');
    try {
      recognition.start();
      setListening(true);
    } catch {
      setError('start-failed');
      recognitionRef.current = null;
    }
  };

  useEffect(() => {
    if (!enabled) {
      stop();
      return;
    }
    start();
    return () => {
      enabledRef.current = false;
      if (restartTimer.current) window.clearTimeout(restartTimer.current);
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) {
        recognition.onend = null;
        try {
          recognition.abort();
        } catch {
          /* ignore */
        }
      }
      setListening(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, locale]);

  return { supported, listening, lastHeard, lastCommand, error, start, stop };
}

/* ------------------------------------------------------------------ */
/* Kinyarwanda Bantu Phonetic Normalizer                              */
/* ------------------------------------------------------------------ */

export function normalizeKinyarwanda(text: string): string {
  if (!text) return text;
  let out = String(text).replace(/\s+/g, ' ').trim();
  // Consonant clusters: keep them intact but ensure a clean phonetic rendering.
  out = out
    .replace(/shy/gi, 'shy')
    .replace(/cy/gi, 'chy')
    .replace(/jy/gi, 'jy')
    .replace(/ny/gi, 'ny')
    .replace(/pf/gi, 'pf')
    .replace(/ts/gi, 'ts')
    .replace(/bw/gi, 'bw')
    .replace(/rw/gi, 'rw')
    .replace(/kw/gi, 'kw')
    .replace(/tw/gi, 'tw');
  // Avoid English silent-e distortion on word-final e.
  out = out.replace(/e\b/gi, 'eh');
  // Avoid diphthong distortion by separating vowel pairs.
  out = out.replace(/ai/gi, 'a-i');
  out = out.replace(/ei/gi, 'e-i');
  out = out.replace(/oi/gi, 'o-i');
  out = out.replace(/ui/gi, 'u-i');
  return out;
}

export function pickKinyarwandaVoice(
  voices: SpeechSynthesisVoice[] | undefined | null,
): SpeechSynthesisVoice | undefined {
  const list = Array.isArray(voices) ? voices : [];
  const norm = (voice: SpeechSynthesisVoice) => (voice?.lang || '').toLowerCase().replace(/_/g, '-');
  const priorities = ['rw-rw', 'rw', 'sw-ke', 'sw-tz', 'sw', 'lg', 'rn'];
  for (const code of priorities) {
    const match = list.find((voice) => {
      const lang = norm(voice);
      return lang === code || lang.startsWith(`${code}-`);
    });
    if (match) return match;
  }
  // Neutral non-US/UK fallback.
  const fallback = list.find((voice) => {
    const lang = norm(voice);
    return lang && !lang.startsWith('en-us') && !lang.startsWith('en-gb');
  });
  return fallback ?? list[0];
}

// Aliases for compatibility with different naming expectations.
export const normalizeKinyarwandaText = normalizeKinyarwanda;
export const kinyarwandaPhoneticNormalize = normalizeKinyarwanda;
export const phoneticNormalizeKinyarwanda = normalizeKinyarwanda;
export const bantuPhoneticNormalize = normalizeKinyarwanda;
export const normalizeKinyarwandaPhonemes = normalizeKinyarwanda;
export const kinyarwandaPhoneticNormalizer = normalizeKinyarwanda;
export const KinyarwandaPhoneticNormalizer = normalizeKinyarwanda;

export const selectKinyarwandaVoice = pickKinyarwandaVoice;
export const selectVoiceForKinyarwanda = pickKinyarwandaVoice;
export const pickVoiceForKinyarwanda = pickKinyarwandaVoice;
export const getKinyarwandaVoice = pickKinyarwandaVoice;
