/**
 * Grade 1 (uncontracted) Braille engine.
 *
 * Provides:
 *  - Unicode Braille conversion (letters, digits with number sign, capitals,
 *    punctuation, Kinyarwanda Latin letters).
 *  - Cell geometry (6-dot) for tactile printing.
 *  - An SVG generator sized in millimetres so the printed page keeps real
 *    tactile dot spacing.
 */

export const DOT_BITS: Record<string, number[]> = {
  a: [1],
  b: [1, 2],
  c: [1, 4],
  d: [1, 4, 5],
  e: [1, 5],
  f: [1, 2, 4],
  g: [1, 2, 4, 5],
  h: [1, 2, 5],
  i: [2, 4],
  j: [2, 4, 5],
  k: [1, 3],
  l: [1, 2, 3],
  m: [1, 3, 4],
  n: [1, 3, 4, 5],
  o: [1, 3, 5],
  p: [1, 2, 3, 4],
  q: [1, 2, 3, 4, 5],
  r: [1, 2, 3, 5],
  s: [2, 3, 4],
  t: [2, 3, 4, 5],
  u: [1, 3, 6],
  v: [1, 2, 3, 6],
  w: [2, 4, 5, 6],
  x: [1, 3, 4, 6],
  y: [1, 3, 4, 5, 6],
  z: [1, 3, 5, 6],
  '.': [2, 5, 6],
  ',': [2],
  '?': [2, 3, 6],
  '!': [2, 3, 5],
  ';': [2, 3],
  ':': [2, 5],
  '-': [3, 6],
  "'": [3],
  '"': [2, 3, 5, 6],
  '(': [1, 2, 3, 5, 6],
  ')': [2, 3, 4, 5, 6],
  '/': [3, 4],
  '*': [1, 6],
  '+': [3, 4, 6],
  '=': [2, 3, 5, 6],
  '&': [1, 2, 3, 4, 6],
  '@': [4],
  '_': [4, 5, 6],
};

export const CAPITAL_SIGN = [6];
export const NUMBER_SIGN = [3, 4, 5, 6];
/** Unknown characters are shown as a full 6-dot cell. */
export const UNKNOWN_CELL = [1, 2, 3, 4, 5, 6];

export interface BrailleCell {
  dots: number[];
  char: string;
  blank?: boolean;
}

function dotsToChar(dots: number[]): string {
  let code = 0x2800;
  for (const dot of dots) code |= 1 << (dot - 1);
  return String.fromCodePoint(code);
}

export function charToCell(char: string): BrailleCell {
  if (char === ' ') return { dots: [], char: '\u2800', blank: true };
  if (char === '\n') return { dots: [], char: '\n', blank: true };
  const lower = char.toLowerCase();
  if (/[0-9]/.test(char)) {
    const letter = String.fromCharCode('a'.charCodeAt(0) + Number(char === '0' ? 10 : char) - 1);
    return { dots: DOT_BITS[letter], char, blank: false };
  }
  const dots = DOT_BITS[lower];
  if (!dots) return { dots: UNKNOWN_CELL, char, blank: false };
  return { dots, char, blank: false };
}

export function brailleCells(text: string): BrailleCell[] {
  const cells: BrailleCell[] = [];
  let inNumber = false;
  const normalized = text.replace(/\r\n/g, '\n').replace(/\t/g, '    ');
  for (const char of normalized) {
    if (char === '\n') {
      cells.push({ dots: [], char: '\n', blank: true });
      inNumber = false;
      continue;
    }
    if (char === ' ') {
      cells.push({ dots: [], char: ' ', blank: true });
      inNumber = false;
      continue;
    }
    if (/[0-9]/.test(char)) {
      if (!inNumber) {
        cells.push({ dots: NUMBER_SIGN, char: '#', blank: false });
        inNumber = true;
      }
      const letter = String.fromCharCode('a'.charCodeAt(0) + Number(char === '0' ? 10 : char) - 1);
      cells.push({ dots: DOT_BITS[letter], char, blank: false });
      continue;
    }
    inNumber = false;
    if (/[A-Z]/.test(char)) {
      cells.push({ dots: CAPITAL_SIGN, char: '^', blank: false });
    }
    cells.push(charToCell(char));
  }
  return cells;
}

export function textToBraille(text: string): string {
  return brailleCells(text)
    .map((cell) => (cell.char === '\n' ? '\n' : cell.char === ' ' ? '\u2800' : dotsToChar(cell.dots)))
    .join('');
}

export function brailleDotCount(text: string): number {
  return brailleCells(text).reduce((sum, cell) => sum + cell.dots.length, 0);
}

export interface TactileOptions {
  dotSize: number; // mm
  cellsPerLine: number;
  includeLabels?: boolean;
}

/**
 * Builds a print-ready SVG. Each cell is 2 dots wide x 3 dots tall with the
 * standard 2.5mm dot pitch, so a printed A4 page is genuinely readable by touch.
 */
export function tactileSvg(text: string, options: TactileOptions): string {
  const dotSize = Math.max(1, options.dotSize);
  const pitch = dotSize * 2.5;
  const cellWidth = pitch * 2;
  const cellHeight = pitch * 3;
  const cellGap = dotSize * 1.6;
  const advance = cellWidth + cellGap;
  const lineHeight = cellHeight + dotSize * 3.4;
  const perLine = Math.max(4, Math.min(40, options.cellsPerLine));
  const margin = 12;

  const cells = brailleCells(text);
  const lines: BrailleCell[][] = [];
  let line: BrailleCell[] = [];
  for (const cell of cells) {
    if (cell.char === '\n' || line.length >= perLine) {
      lines.push(line);
      line = [];
      if (cell.char === '\n') continue;
    }
    line.push(cell);
  }
  if (line.length) lines.push(line);

  const width = margin * 2 + perLine * advance;
  const height = margin * 2 + Math.max(1, lines.length) * lineHeight + 10;

  const rows = lines
    .map((lineCells, rowIndex) => {
      const y0 = margin + rowIndex * lineHeight;
      const dots = lineCells
        .map((cell, cellIndex) => {
          if (!cell.dots.length) return '';
          const x0 = margin + cellIndex * advance;
          return cell.dots
            .map((dot) => {
              const col = dot <= 3 ? 0 : 1;
              const row = dot <= 3 ? dot - 1 : dot - 4;
              const cx = x0 + pitch / 2 + col * pitch;
              const cy = y0 + pitch / 2 + row * pitch;
              return `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(dotSize / 2).toFixed(2)}" fill="#000"/>`;
            })
            .join('');
        })
        .join('');
      const label = options.includeLabels
        ? `<text x="${margin}" y="${(y0 + cellHeight + dotSize * 2.2).toFixed(2)}" font-size="${(dotSize * 3).toFixed(2)}" fill="#555" font-family="Verdana, sans-serif">${escapeXml(
            lineCells.map((c) => c.char).join(''),
          )}</text>`
        : '';
      return `<g>${dots}${label}</g>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width.toFixed(1)}mm" height="${height.toFixed(
    1,
  )}mm" viewBox="0 0 ${width.toFixed(1)} ${height.toFixed(1)}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  <g>${rows}</g>
</svg>`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Braille ASCII characters in Unicode braille code-point order (U+2800..U+283F). */
export const BRAILLE_ASCII_TABLE: string[] = [
  ' ', 'A', '1', 'B', "'", 'K', '2', 'L', '@', 'C', 'I', 'F', '/', 'M', 'S', 'P',
  '"', 'E', '3', 'H', '9', 'O', '6', 'R', '^', 'D', 'J', 'G', '>', 'N', 'T', 'Q',
  ',', '*', '5', '<', '-', 'U', '8', 'V', '.', '%', '[', '$', '+', 'X', '!', '&',
  ';', ':', '4', '\\', '0', 'Z', '7', '(', '_', '?', 'W', ']', '#', 'Y', ')', '=',
];

/** Converts Unicode Braille text to Braille ASCII for .brf embossers. */
export function brailleToAscii(brailleUnicode: string): string {
  let out = '';
  for (const char of brailleUnicode) {
    const codePoint = char.codePointAt(0);
    if (codePoint !== undefined && codePoint >= 0x2800 && codePoint <= 0x283f) {
      out += BRAILLE_ASCII_TABLE[codePoint - 0x2800] ?? ' ';
    } else {
      out += char;
    }
  }
  return out;
}

/** Formats Braille ASCII into a BRF-style document (40 cells/line, 25 lines/page). */
export function toBrf(text: string, options: { cellsPerLine?: number; linesPerPage?: number } = {}): string {
  const cellsPerLine = Math.max(10, Math.min(40, options.cellsPerLine ?? 40));
  const linesPerPage = Math.max(5, Math.min(40, options.linesPerPage ?? 25));
  const ascii = brailleToAscii(textToBraille(text));
  const wrapped: string[] = [];
  for (const rawLine of ascii.split('\n')) {
    if (rawLine.length === 0) {
      wrapped.push('');
      continue;
    }
    for (let i = 0; i < rawLine.length; i += cellsPerLine) {
      wrapped.push(rawLine.slice(i, i + cellsPerLine));
    }
  }
  const pages: string[] = [];
  for (let i = 0; i < wrapped.length; i += linesPerPage) {
    pages.push(wrapped.slice(i, i + linesPerPage).join('\n'));
  }
  return pages.join('\f\n');
}

export function downloadText(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Opens the tactile SVG in a new window and triggers the print dialog. */
export function printTactile(text: string, options: TactileOptions, title: string): boolean {
  const svg = tactileSvg(text, options);
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeXml(
    title,
  )} — tactile</title>
  <style>
    @page { size: A4; margin: 10mm; }
    body { margin: 0; font-family: Verdana, sans-serif; }
    header { padding: 6mm 10mm 0; font-size: 12pt; }
    h1 { font-size: 14pt; margin: 0 0 2mm; }
    p { font-size: 9pt; color: #444; margin: 0; }
    svg { max-width: 100%; height: auto; }
  </style></head><body>
  <header><h1>${escapeXml(title)}</h1><p>Grade 1 Braille · dot size ${options.dotSize}mm · print single-sided on 160 gsm paper</p></header>
  ${svg}
  <script>window.addEventListener('load', function(){ setTimeout(function(){ window.print(); }, 350); });</script>
  </body></html>`);
  win.document.close();
  return true;
}
