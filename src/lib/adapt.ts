import type { Locale, QuizQuestion } from '../types';

/** Strip control characters, normalise whitespace and cap the size. */
export function sanitizeText(input: string, maxLength = 60_000): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeLine(input: string, maxLength = 200): string {
  return sanitizeText(input, maxLength).replace(/\n+/g, ' ').trim();
}

export function splitParagraphs(text: string): string[] {
  return sanitizeText(text)
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\n/g, ' ').trim())
    .filter(Boolean);
}

export function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const matches = cleaned.match(/[^.!?…]+[.!?…]+(?:\s|$)|[^.!?…]+$/g);
  return (matches ?? [cleaned]).map((sentence) => sentence.trim()).filter(Boolean);
}

export function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

export function readingMinutes(text: string): number {
  return Math.max(1, Math.round(wordCount(text) / 130));
}

const ICONS: Array<[RegExp, string]> = [
  [/amazi|water|rain|imvura|river|umugezi|lake|icyaga/i, '💧'],
  [/mudasobwa|computer|keyboard|klavye|mouse|imbeba|screen|ecran|digital/i, '💻'],
  [/ibicu|cloud|sky|ikirere|vapour|umwuka/i, '☁️'],
  [/izuba|sun|heat|ubushyuhe|light/i, '☀️'],
  [/ibimera|plant|leaf|amababi|tree|igiti|root|imizi/i, '🌿'],
  [/inyuguti|letter|alphabet|vowel/i, '🔤'],
  [/ijambo|word|vocabulary/i, '📝'],
  [/interuro|sentence|paragraph|story|inkuru/i, '📖'],
  [/gusoma|reading|read|soma/i, '👀'],
  [/kwandika|writing|write|wandika/i, '✏️'],
  [/umwana|child|pupil|student|umunyeshuri/i, '🧒'],
  [/ishuri|school|class|icyiciro/i, '🏫'],
  [/imibare|number|count|digit/i, '🔢'],
  [/amabwiriza|rule|step|intambwe/i, '🪜'],
  [/umutekano|safety|safe|care|kwitabwaho/i, '🛟'],
  [/ingufu|power|energy|electric/i, '🔌'],
  [/igihe|time|clock|isaha/i, '⏰'],
  [/ahandi|place|where|location/i, '📍'],
];

export function iconForText(text: string): string {
  for (const [pattern, icon] of ICONS) {
    if (pattern.test(text)) return icon;
  }
  return '📌';
}

export interface EasyReadChunk {
  id: string;
  icon: string;
  text: string;
}

function breakLongSentence(sentence: string, maxWords = 12): string[] {
  const words = sentence.split(/\s+/);
  if (words.length <= maxWords) return [sentence];
  const parts: string[] = [];
  let current: string[] = [];
  for (const word of words) {
    current.push(word);
    const endsClause = /[,;:]$/.test(word) || /\b(and|but|because|then|kandi|ariko|kubera|hanyuma)$/i.test(word);
    if (current.length >= maxWords || (endsClause && current.length >= 5)) {
      parts.push(current.join(' '));
      current = [];
    }
  }
  if (current.length) parts.push(current.join(' '));
  return parts.map((part) => part.replace(/[,;:]$/, '').trim()).filter(Boolean);
}

/**
 * Converts long prose into short, icon-labelled bullet chunks — one idea per
 * line, the core of the easy-read cognitive mode.
 */
export function toEasyRead(text: string, _locale: Locale): EasyReadChunk[] {
  const chunks: EasyReadChunk[] = [];
  splitParagraphs(text).forEach((paragraph, pIndex) => {
    const sentences = splitSentences(paragraph);
    let buffer = '';
    sentences.forEach((sentence, sIndex) => {
      const pieces = breakLongSentence(sentence);
      pieces.forEach((piece, pieceIndex) => {
        const isHeadingCandidate = sentences.length === 1 && wordCount(piece) <= 6;
        const asHeading = pIndex === 0 && sIndex === 0 && pieceIndex === 0 && isHeadingCandidate;
        if (asHeading && !buffer) {
          chunks.push({ id: `er-${pIndex}-${sIndex}-${pieceIndex}`, icon: '🔎', text: piece });
          return;
        }
        buffer = buffer ? `${buffer} ${piece}` : piece;
        if (wordCount(buffer) >= 8 || pieceIndex === pieces.length - 1) {
          chunks.push({
            id: `er-${pIndex}-${sIndex}-${pieceIndex}`,
            icon: iconForText(buffer),
            text: buffer.replace(/\s+/g, ' ').trim(),
          });
          buffer = '';
        }
      });
    });
    if (buffer) {
      chunks.push({ id: `er-${pIndex}-tail`, icon: iconForText(buffer), text: buffer });
    }
  });
  return chunks;
}

const STOPWORDS = new Set(
  `a an the and or but if then than that this these those is are was were be been being of to in on at by for with from as it its into their there here we you they he she i not no do does did have has had can could should would will may might must about after before also more most some such only own same so very just because while during over under between through up down out off again further once all any both each few other more most other. 
  ni na muri ku kwa gu cya bya ya wa za mu no nta kandi ariko cyangwa kuba ari ubu none uko iyo niba kugira ngo buri hano hari bene benshi wese yose aya ayo ibi ibyo uwo uwu aba nk\'uko`.split(
    /\s+/,
  ),
);

export function extractKeywords(text: string, minLength = 5): string[] {
  const counts = new Map<string, { display: string; count: number }>();
  const tokens = text.match(/[\p{L}][\p{L}'-]*/gu) ?? [];
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower.length < minLength || STOPWORDS.has(lower)) continue;
    const entry = counts.get(lower);
    if (entry) entry.count += 1;
    else counts.set(lower, { display: token, count: 1 });
  }
  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count || b.display.length - a.display.length)
    .map((entry) => entry.display)
    .filter((word, index, arr) => arr.findIndex((w) => w.toLowerCase() === word.toLowerCase()) === index);
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Builds cloze-style multiple-choice questions from real lesson sentences.
 * Distractors are other key terms from the same lesson, so questions stay on
 * topic. Returns [] when the text is too short to make an honest question.
 */
export function autoQuiz(text: string, locale: Locale, count = 4): QuizQuestion[] {
  const sentences = splitSentences(text).filter((sentence) => wordCount(sentence) >= 7);
  const keywords = extractKeywords(text, 4);
  if (sentences.length === 0 || keywords.length < 4) return [];

  const usedKeywords = new Set<string>();
  const usedSentences = new Set<string>();
  const questions: QuizQuestion[] = [];

  const candidates = sentences.map((sentence) => {
    const inside = keywords.filter((keyword) =>
      new RegExp(`\\b${escapeRegExp(keyword)}\\b`, 'i').test(sentence),
    );
    return { sentence, keyword: inside[0] };
  }).filter((candidate) => !!candidate.keyword);

  for (const candidate of candidates) {
    if (questions.length >= count) break;
    const keyword = candidate.keyword as string;
    const key = keyword.toLowerCase();
    if (usedKeywords.has(key) || usedSentences.has(candidate.sentence)) continue;

    const distractors = shuffle(keywords.filter((word) => word.toLowerCase() !== key)).slice(0, 3);
    if (distractors.length < 3) continue;

    const blankPrompt = candidate.sentence.replace(
      new RegExp(`\\b${escapeRegExp(keyword)}\\b`, 'i'),
      '＿＿＿＿',
    );
    if (!blankPrompt.includes('＿＿＿＿')) continue;

    const options = shuffle([keyword, ...distractors]);
    const id = `auto-${questions.length + 1}-${Math.random().toString(36).slice(2, 7)}`;
    const prompt =
      locale === 'rw'
        ? `Uzuza umwanya: "${blankPrompt}"`
        : `Fill in the missing word: "${blankPrompt}"`;
    questions.push({
      id,
      prompt,
      options,
      answerIndex: options.findIndex((option) => option.toLowerCase() === key),
      explanation:
        locale === 'rw'
          ? `Ijambo ryari ribuze ni "${keyword}".`
          : `The missing word is "${keyword}".`,
      icon: iconForText(candidate.sentence),
    });
    usedKeywords.add(key);
    usedSentences.add(candidate.sentence);
  }

  return questions;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function lessonTextForLocale(
  lesson: { content: string; contentRw: string; language: Locale },
  locale: Locale,
): string {
  if (locale === 'rw' && lesson.contentRw) return lesson.contentRw;
  return lesson.content;
}

export function percent(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}
