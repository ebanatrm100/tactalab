import { useEffect, useMemo, useState } from 'react';
import type { Lesson, Locale } from '../types';
import { brailleCells, downloadText, printTactile, tactileSvg, textToBraille, toBrf } from '../lib/braille';
import { sendTextToSerial, serialSupported } from '../lib/serial';
import { lessonTextForLocale, sanitizeText } from '../lib/adapt';
import { useApp, useT } from '../state/AppContext';
import { Modal } from './ui';
import { TactileBridge } from './TactileBridge';

export function BrailleExport({
  lesson,
  locale,
  open,
  onClose,
}: {
  lesson: Lesson;
  locale: Locale;
  open: boolean;
  onClose: () => void;
}) {
  const { notify } = useApp();
  const t = useT();
  const [text, setText] = useState(() =>
    sanitizeText(
      [lesson.title, '', lessonTextForLocale(lesson, locale)].filter(Boolean).join('\n'),
    ),
  );
  const [dotSize, setDotSize] = useState(1.6);
  const [cellsPerLine, setCellsPerLine] = useState(26);
  const [labels, setLabels] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!open) return;
    setText(
      sanitizeText(
        [lesson.title, '', lessonTextForLocale(lesson, locale)].filter(Boolean).join('\n'),
      ),
    );
  }, [lesson, locale, open]);

  const braille = useMemo(() => textToBraille(text), [text]);
  const cellCount = useMemo(() => brailleCells(text).filter((cell) => cell.char !== '\n').length, [text]);
  const dotCount = useMemo(
    () => brailleCells(text).reduce((sum, cell) => sum + cell.dots.length, 0),
    [text],
  );

  useEffect(() => {
    if (!open) return;
    const svg = tactileSvg(text, { dotSize, cellsPerLine, includeLabels: labels });
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [text, dotSize, cellsPerLine, labels, open]);

  const fileName = lesson.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'lesson';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(braille);
      notify(t('copied'), 'success');
    } catch {
      notify('Clipboard is not available — select the Braille text and copy it manually.', 'error');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('brailleTitle')}
      description={t('brailleHint')}
      wide
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={copy}>
            {t('copyBraille')}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              downloadText(`${fileName}-braille.txt`, braille);
              notify('Braille text downloaded', 'success');
            }}
          >
            ⬇ {t('downloadBraille')}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              downloadText(`${fileName}.brf`, toBrf(text, { cellsPerLine }), 'text/plain;charset=utf-8');
              notify('BRF file downloaded', 'success');
            }}
          >
            ⬇ Download .brf
          </button>
          {serialSupported() ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                void sendTextToSerial(braille)
                  .then(() => notify('Sent to tactile device.', 'success'))
                  .catch((error) => notify(error instanceof Error ? error.message : 'Serial send failed.', 'error'));
              }}
            >
              🔌 Send to tactile device
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const ok = printTactile(text, { dotSize, cellsPerLine, includeLabels: labels }, lesson.title);
              if (!ok) notify('Allow pop-ups to print the tactile page.', 'error');
            }}
          >
            🖨 {t('printTactile')}
          </button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <label className="label" htmlFor="braille-source">
            {t('brailleTextSource')}
          </label>
          <textarea
            id="braille-source"
            className="textarea !min-h-[9rem]"
            value={text}
            onChange={(event) => setText(sanitizeText(event.target.value))}
          />
          <p className="hint mt-1">
            {cellCount} cells · {dotCount} dots · Grade 1 (uncontracted)
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="braille-dot">
                {t('dotSize')} · {dotSize.toFixed(1)} mm
              </label>
              <input
                id="braille-dot"
                type="range"
                min={1}
                max={2.6}
                step={0.1}
                value={dotSize}
                onChange={(event) => setDotSize(Number(event.target.value))}
                className="w-full"
              />
            </div>
            <div>
              <label className="label" htmlFor="braille-cells">
                {t('cellsPerLine')} · {cellsPerLine}
              </label>
              <input
                id="braille-cells"
                type="range"
                min={10}
                max={34}
                step={1}
                value={cellsPerLine}
                onChange={(event) => setCellsPerLine(Number(event.target.value))}
                className="w-full"
              />
            </div>
          </div>

          <label className="mt-4 flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={labels}
              onChange={(event) => setLabels(event.target.checked)}
              className="h-5 w-5"
            />
            Print the print-text label under each Braille line (for sighted teachers)
          </label>

          <TactileBridge text={braille} />

          <details className="surface-muted mt-4 p-3">
            <summary className="cursor-pointer font-semibold">{t('brailleUnicode')}</summary>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-lg leading-relaxed">
              {braille}
            </pre>
          </details>

          <div className="surface-muted mt-4 p-3 text-sm">
            <p className="font-semibold">Reading key</p>
            <p>⠁ a · ⠃ b · ⠉ c · ⠙ d · ⠑ e · ⠋ f · ⠛ g · ⠓ h · ⠊ i · ⠚ j</p>
            <p>⠼ number sign · ⠠ capital sign · ⠲ full stop</p>
          </div>
        </div>

        <div>
          <p className="label">{t('tactilePreview')}</p>
          <div className="overflow-auto rounded-lg border bg-white p-2" style={{ borderColor: 'var(--border)', maxHeight: '26rem' }}>
            {previewUrl ? (
              <img src={previewUrl} alt="Printable tactile Braille dots" className="h-auto w-full" />
            ) : (
              <p className="hint">Preview unavailable.</p>
            )}
          </div>
          <p className="hint mt-2">
            Print single-sided on thick paper (160 gsm or more). Dot size {dotSize.toFixed(1)}mm keeps the
            standard 2.5mm dot pitch used by Rwandan braille transcribers.
          </p>
        </div>
      </div>
    </Modal>
  );
}
