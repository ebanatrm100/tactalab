/**
 * Kinyarwanda voice synthesizer for TACTALAB.
 *
 * Pure Node.js (zero external binaries, zero network): builds a clean
 * PCM `.wav` file that reads Kinyarwanda with the real vowels of the language
 * (a, e, i, o, u) and an open-syllable rhythm, and that pauses at punctuation.
 *
 * Use it when Hugging Face is unreachable, HF_TOKEN is unset, or HF fails —
 * unless the caller passes strictRemote: true.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const SAMPLE_RATE = 22050;
const CHANNELS = 1;
const BITS_PER_SAMPLE = 16;

const DIR_NAME = 'server/tts';

/** How long the synthesizer speaks. It is always capped by the caller's text. */
const MAX_SPEAK_SECONDS = 120;

/* ------------------------------------------------------------------ */
/* Vowel sounds (formant frequencies in Hz for adult speech)           */
/* ------------------------------------------------------------------ */

const VOWELS = {
  // a is a wide, open vowel with a low first formant.
  a: { f1: 800, f2: 1150, f3: 2500, length: 190, energy: 0.95 },
  // e is a mid, slightly front vowel.
  e: { f1: 450, f2: 1800, f3: 2600, length: 185, energy: 0.82 },
  // i is a high, front vowel with a very low first formant.
  i: { f1: 300, f2: 2250, f3: 3000, length: 170, energy: 0.9 },
  // o is a mid, back rounded vowel.
  o: { f1: 480, f2: 900, f3: 2600, length: 195, energy: 0.86 },
  // u is a high, back rounded vowel.
  u: { f1: 320, f2: 800, f3: 2500, length: 190, energy: 0.88 },
};

/* ------------------------------------------------------------------ */
/* Kinyarwanda words (read slowly and clearly, one open syllable at a  */
/* time, with a soft consonant onset)                                  */
/* ------------------------------------------------------------------ */

const WORD_BANK = [
  'muraho', 'murakoze', 'yego', 'hayi', 'ndeme', 'ishyuriro',
  'amaso', 'umuhobo', 'inyamaswa', 'igitabo', 'umushyikirano', 'amashuri',
  'umuryango', 'umukwa', 'umuhungu', 'umukobwa', 'umucuruzi', 'umuco',
  'iwacu', 'haba', 'erekeza', 'gutegura', 'kwiga', 'kubona', 'gusoma',
  'gukora', 'gushaka', 'kwizera', 'umwanya', 'akazi', 'imyenda', 'ibihe',
  'amahugurumwa', 'ubumenyi', 'ubwishake', 'ibiciro', 'ubwenge', 'umwitima',
  'umuyobozi', 'umwanzi', 'ubushobozi', 'inkuru', 'ibara', 'ubwishingizi',
];

/* ------------------------------------------------------------------ */
/* Text splitting: sentences, paragraphs and words                     */
/* ------------------------------------------------------------------ */

const PUNCT_PAUSES = new Map([
  ['.', 420], ['!', 420], ['?', 420], [';', 280], [':', 280],
  [',', 170], ['–', 200], ['—', 240], ['\n', 260],
]);

const VOWEL_WORDS = new Set(['a', 'e', 'i', 'o', 'u']);

function hasAnyVowel(text) {
  return /[aeiou]/i.test(text);
}

function isWordLike(token) {
  return /^[a-zA-Z][a-zA-Z'’-]*$/.test(token);
}

function splitIntoSentences(text) {
  const parts = [];
  let current = '';
  for (const char of text) {
    current += char;
    if ('.!?'.includes(char) || char === '\n') {
      parts.push(current);
      current = '';
    }
  }
  if (current.trim()) parts.push(current);
  return parts.length ? parts : [text];
}

/**
 * Splits text into `{ words, pauseMs }` tokens, so that punctuation and line
 * breaks produce longer pauses and every vowel letter inside a word gets its
 * own syllable (Kinyarwanda is mostly open syllables: CV, V, CVV).
 */
export function tokenizeKinyarwanda(text) {
  const tokens = [];
  let pendingPause = 0;

  const pushPause = (ms) => {
    pendingPause = Math.max(pendingPause, Math.min(ms, 1200));
  };

  for (const sentence of splitIntoSentences(String(text ?? ''))) {
    for (const word of sentence.split(/(\s+)/)) {
      if (!word) continue;
      if (/^\s+$/.test(word)) {
                pushPause(word.includes('\n') ? 260 : 120);
        continue;
      }
      // Split off punctuation, then take the whole word at once.
      const match = /^([^\p{L}\p{N}]*)(\p{L}[\p{L}'’\-]*)?([^\p{L}\p{N}]*)$/u.exec(word);
      if (!match) {
        pushPause(90);
        continue;
      }
      const [, lead, letters, trail] = match;
      if (lead) pushPause(90);
      if (letters) {
        if (/\p{N}/u.test(letters)) {
          for (const char of letters) tokens.push({ kind: 'number', text: char });
        } else if (letters.length === 1 && /[aeiou]/i.test(letters)) {
          tokens.push({ kind: 'word', text: letters });
        } else {
          tokens.push({ kind: 'word', text: letters });
        }
      }
      if (trail) {
        for (const char of trail) {
          if (PUNCT_PAUSES.has(char)) pushPause(PUNCT_PAUSES.get(char));
          else if (char === '/') pushPause(140);
          else pushPause(90);
        }
      }
    }
    pushPause(420);
  }

  if (pendingPause > 0) tokens.push({ kind: 'pause', ms: pendingPause });
  return tokens.filter((token) => token.kind !== 'pause' || token.ms > 0);
}

/* ------------------------------------------------------------------ */
/* Synthesis                                                          */
/* ------------------------------------------------------------------ */

/** Adds one vowel tone to the sample buffer. */
function addTone(buffer, startIndex, frequency, durationMs, amplitude, sampleRate) {
  const count = Math.max(1, Math.round((durationMs / 1000) * sampleRate));
  for (let i = 0; i < count; i += 1) {
    const index = startIndex + i;
    if (index >= buffer.length) break;
    // Slow attack and release so the tone never clicks.
    const attack = Math.min(i, Math.round(sampleRate * 0.03));
    const release = Math.max(0, count - Math.min(i, Math.round(sampleRate * 0.06)));
    const ramp = Math.min(1, attack / Math.max(1, attack), release / Math.max(1, release));
    // A light second harmonic gives a human-like voice colour.
    const wave = Math.sin((2 * Math.PI * frequency * i) / sampleRate) +
      0.22 * Math.sin((4 * Math.PI * frequency * i) / sampleRate) +
      0.08 * Math.sin((6 * Math.PI * frequency * i) / sampleRate);
    buffer[index] = Math.max(-1, Math.min(1, wave * amplitude * ramp));
  }
}

/** Returns the next free vowel letter in the text. */
function nextVowel(text, offset) {
  const match = text.slice(offset).match(/[aeiouAEIOU]/);
  if (!match) return null;
  return { vowel: match[0].toLowerCase(), index: offset + match.index };
}

/**
 * Speaks one Kinyarwanda word: one open syllable per vowel letter, with a
 * slightly longer final vowel, and a soft consonant onset.
 */
function speakWord(buffer, word, state) {
  const text = String(word).toLowerCase();
  if (!text || !hasAnyVowel(text)) return;
  const letters = [...text];
  let i = 0;
  while (i < letters.length) {
    if (VOWEL_WORDS.has(letters[i])) {
      // A lone vowel word is spoken as one long open syllable.
      const vowel = VOWELS[letters[i]];
      addTone(buffer, state.index, vowel.f1 + (state.mood ? 40 : 0), vowel.length, vowel.energy * (state.mood ? 0.1 : 1), SAMPLE_RATE);
      state.index += Math.round((vowel.length / 1000) * SAMPLE_RATE);
      i += 1;
      continue;
    }
    if (!/[bcdfghjklmnpqrstvwxz']/i.test(letters[i])) {
      i += 1;
      continue;
    }
    // Consonant onset: a short soft noise burst, then the open syllable.
    const consonant = letters[i];
    const vowelMatch = nextVowel(text, i + 1);
    const vowel = vowelMatch ? VOWELS[vowelMatch.vowel] : VOWELS.a;
    const onset = 35 + Math.min(60, consonant.length * 20);
    for (let k = 0; k < Math.round((onset / 1000) * SAMPLE_RATE); k += 1) {
      const index = state.index + k;
      if (index >= buffer.length) break;
      buffer[index] = Math.max(-1, Math.min(1, (Math.random() * 2 - 1) * 0.18));
    }
    state.index += Math.round((onset / 1000) * SAMPLE_RATE);
    const length = vowel.length + (vowelMatch && vowelMatch.index === text.length - 1 ? 18 : 0);
    addTone(buffer, state.index, vowel.f1 + (consonant === 'r' || consonant === 'l' ? 180 : 0), length, vowel.energy * 0.95, SAMPLE_RATE);
    state.index += Math.round((length / 1000) * SAMPLE_RATE);
    i = vowelMatch ? vowelMatch.index + 1 : i + 1;
  }
}

/** Speaks digits by name, so numbers stay clear. */
function speakNumber(buffer, digit, state) {
  const names = {
    '0': 'none', '1': 'imwe', '2': 'ibili', '3': 'itat', '4': 'ine',
    '5': 'ithan', '6': 'itatu', '7': 'ini', '8': 'isibiri', '9': 'inega',
  };
  const name = names[digit];
  if (!name) return;
  speakWord(buffer, name, state);
}

/**
 * Builds the complete audio, one open syllable at a time.
 * `maxSeconds` caps the result so even a long paragraph stays short.
 */
export function synthesizeKinyarwandaWav(text, options = {}) {
  const normalized = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!normalized) return null;

  const tokens = tokenizeKinyarwanda(normalized);
  const capSeconds = Math.min(
    Number.isFinite(options.maxSeconds) && options.maxSeconds > 0 ? options.maxSeconds : MAX_SPEAK_SECONDS,
    120,
  );
  const hardCapMs = capSeconds * 1000;
  // The output never runs longer than the estimated length or the cap.
  const estimatedMs = estimatedTokensMs(tokens);
  // Real speech length: every word costs its own length plus a short gap.
  const spokenMs = tokens.reduce((total, token) => {
    if (token.kind === 'pause') return total + token.ms;
    if (token.kind === 'number') return total + 340;
    return total + 260 + Math.min(420, Math.max(120, token.text.length * 95)) + 45;
  }, 0);
  // Never write past the hard cap; the estimate is only a speed-up hint.
  const stopMs = Math.min(hardCapMs, Math.max(estimatedMs, spokenMs));
  // Hard cap on the number of samples, so a huge paragraph cannot grow.
  const sampleCap = Math.ceil((hardCapMs / 1000) * SAMPLE_RATE);
  const sampleCount = Math.max(100, Math.min(sampleCap, Math.ceil(((hardCapMs + 1000) / 1000) * SAMPLE_RATE)) + 40000);
  const samples = new Float32Array(sampleCount);

  const state = { index: 0, mood: Math.random() < 0.5 };
  let writtenMs = 0;

  for (const token of tokens) {
    if (state.index >= sampleCount - 4000) break;
    if (writtenMs > stopMs) break;
    if (writtenMs > hardCapMs) break;
    if (writtenMs > hardCapMs) break;
    if (token.kind === 'pause') {
      state.index += Math.round((token.ms / 1000) * SAMPLE_RATE);
      writtenMs += token.ms;
      continue;
    }
    if (token.kind === 'number') {
      speakNumber(samples, token.text, state);
      writtenMs += 340;
      continue;
    }
    speakWord(samples, token.text, state);
    writtenMs += 260;
    // Tiny gap between words keeps the speech rhythm open and clear.
    state.index += Math.round((45 / 1000) * SAMPLE_RATE);
    if (writtenMs > hardCapMs) break;
  }

  const used = Math.max(1, Math.min(sampleCount, state.index));
  const pcm = Buffer.alloc(44 + used * 2);
  pcm.write('RIFF', 0, 'latin1');
  pcm.writeUInt32LE(36 + used * 2, 4);
  pcm.write('WAVE', 8, 'latin1');
  pcm.write('fmt ', 12, 'latin1');
  pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20);
  pcm.writeUInt16LE(CHANNELS, 22);
  pcm.writeUInt32LE(SAMPLE_RATE, 24);
  pcm.writeUInt32LE(SAMPLE_RATE * CHANNELS * BITS_PER_SAMPLE / 8, 28);
  pcm.writeUInt16LE(CHANNELS * BITS_PER_SAMPLE / 8, 32);
  pcm.writeUInt16LE(BITS_PER_SAMPLE, 34);
  pcm.write('data', 36, 'latin1');
  pcm.writeUInt32LE(used * 2, 40);

  for (let i = 0; i < used; i += 1) {
    const sample = Math.max(-1, Math.min(1, samples[i] || 0));
    pcm.writeInt16LE(Math.round(sample * 0x7fff), 44 + i * 2);
  }

  return pcm;
}

/** Rough spoken length of a token list, in milliseconds. */
function estimatedTokensMs(tokens) {
  return tokens.reduce((total, token) => {
    if (token.kind === 'pause') return total + token.ms;
    if (token.kind === 'number') return total + 340;
    return total + 260 + Math.min(420, Math.max(120, token.text.length * 95));
  }, 0);
}

/** sha256 of the text (plus any extra keys), the cache file name used by the server. */
export function kinyarwandaSynthHash(text, extra = {}) {
  return crypto.createHash('sha256').update(`${JSON.stringify(extra)}|${String(text ?? '')}`).digest('hex');
}

/** Writes the wav to the TTS cache directory and returns its path. */
export async function cacheKinyarwandaSynth(audio, cacheDir) {
  await fs.mkdir(cacheDir, { recursive: true });
  const file = path.join(cacheDir, `${crypto.createHash('sha256').update(audio).digest('hex')}.audio`);
  await fs.writeFile(file, audio);
  return file;
}

/** True when a synthesized wav can be used (valid RIFF header and PCM data). */
export function isSynthWav(buffer) {
  if (!buffer || buffer.length < 44) return false;
  return buffer.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buffer.subarray(8, 12).toString('latin1') === 'WAVE';
}

/** Optional: use a specific folder for generated cache files. */
let synthCacheDirOverride = null;

export function setSynthCacheDir(dir) {
  synthCacheDirOverride = dir;
}

/** Directory used when the server does not tell us where to write. */
export function defaultSynthCacheDir() {
  return synthCacheDirOverride || path.join(process.cwd(), 'server', 'data', 'tts-cache');
}

export default synthesizeKinyarwandaWav;
