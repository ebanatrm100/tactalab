import type { ContrastTheme, Mode, ReadingTheme } from '../types';
import { MODE_META, MODE_ORDER } from '../data/modes';
import { tts } from '../lib/speech';
import { useApp, useT } from '../state/AppContext';
import { Modal, Toggle } from './ui';

const CONTRASTS: { value: ContrastTheme; key: string; bg: string; fg: string }[] = [
  { value: 'default', key: 'contrastDefault', bg: '#ffffff', fg: '#0f231c' },
  { value: 'yellow-black', key: 'contrastYellowBlack', bg: '#000000', fg: '#ffe100' },
  { value: 'white-black', key: 'contrastWhiteBlack', bg: '#000000', fg: '#ffffff' },
  { value: 'black-white', key: 'contrastBlackWhite', bg: '#ffffff', fg: '#000000' },
];

const READING_THEMES: { value: ReadingTheme; label: string; bg: string; fg: string }[] = [
  { value: 'standard', label: 'Standard', bg: '#E8F0F2', fg: '#173344' },
  { value: 'low-vision-dark', label: 'Low-Vision Dark', bg: '#000000', fg: '#FFE600' },
  { value: 'low-vision-light', label: 'Low-Vision Light', bg: '#FFFFFF', fg: '#000000' },
  { value: 'warm-paper', label: 'Warm Paper', bg: '#FAF5E4', fg: '#1E242B' },
];

export function A11yPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { a11y, setA11y, setMode, toggleMode, setLocale, notify, activeStudent } = useApp();
  const t = useT();

  const applyMode = (mode: Mode) => {
    setMode(mode);
    notify(`${t('mode')}: ${t(MODE_META[mode].labelKey)}`, 'flash');
  };

  const speakSample = () => {
    tts.setConfig({ rate: a11y.ttsRate, pitch: a11y.ttsPitch, lang: a11y.locale });
    tts.speak(
      [
        a11y.locale === 'rw'
          ? 'TACTALAB. Uru ni uko amasomo yawe azumvikana.'
          : 'TACTALAB. This is how your lesson will sound.',
      ],
      a11y.locale,
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('accessibilitySettings')}
      description={
        activeStudent
          ? `${activeStudent.name} · ${t('mode')}: ${t(MODE_META[a11y.mode].labelKey)}`
          : t('accessibility')
      }
      wide
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {t('close')}
        </button>
      }
    >
      <div className="space-y-8">
        <section aria-labelledby="mode-heading">
          <h3 id="mode-heading" className="section-title mb-1">
            {t('mode')}
          </h3>
          <p className="hint mb-3">
            {t('tagline')} · {t(MODE_META[a11y.mode].descKey)}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {MODE_ORDER.map((mode) => {
              const meta = MODE_META[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  className="mode-tile"
                  aria-pressed={a11y.mode === mode}
                  onClick={() => applyMode(mode)}
                >
                  <span className="text-lg font-bold">
                    <span aria-hidden="true">{meta.icon}</span> {t(meta.labelKey)}
                  </span>
                  <span className="hint">{t(meta.descKey)}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="stacked-heading">
          <h3 id="stacked-heading" className="section-title mb-2">Combined disabilities (stackable)</h3>
          <p className="hint mb-3">Activate several supports at once — they compose instead of replacing each other.</p>
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {(['visual', 'hearing', 'motor', 'cognitive'] as Mode[]).map((mode) => (
              <label key={mode} className="flex items-center justify-between gap-3 py-2">
                <span className="font-semibold">
                  {MODE_META[mode].icon} {t(MODE_META[mode].labelKey)}
                </span>
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={(a11y.modes ?? [a11y.mode]).includes(mode)}
                  onChange={() => toggleMode(mode)}
                  aria-label={t(MODE_META[mode].labelKey)}
                />
              </label>
            ))}
          </div>
        </section>

        <section aria-labelledby="display-heading">
          <h3 id="display-heading" className="section-title mb-3">
            {t('textSize')} &amp; {t('contrast')}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="font-scale" className="label mb-0">
              {t('textSize')}
            </label>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setA11y({ fontScale: Math.max(1, Number((a11y.fontScale - 0.1).toFixed(2))) })}
              aria-label="Decrease text size"
            >
              A−
            </button>
            <output htmlFor="font-scale" className="badge">
              {Math.round(a11y.fontScale * 100)}%
            </output>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setA11y({ fontScale: Math.min(2.5, Number((a11y.fontScale + 0.1).toFixed(2))) })}
              aria-label="Increase text size"
            >
              A+
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setA11y({ fontScale: 1 })}>
              Reset 100%
            </button>
          </div>
          <input
            id="font-scale"
            type="range"
            min={1}
            max={2.5}
            step={0.05}
            value={a11y.fontScale}
            onChange={(event) => setA11y({ fontScale: Number(event.target.value) })}
            className="mt-3 w-full accent-current"
            aria-valuetext={`${Math.round(a11y.fontScale * 100)} percent`}
          />

          <fieldset className="mt-4">
            <legend className="label">Reading theme</legend>
            <div className="flex flex-wrap gap-2">
              {READING_THEMES.map((theme) => (
                <button
                  key={theme.value}
                  type="button"
                  className="chip"
                  aria-pressed={a11y.readingTheme === theme.value}
                  onClick={() => setA11y({ readingTheme: theme.value })}
                >
                  <span
                    aria-hidden="true"
                    className="grid h-6 w-6 place-items-center rounded border text-xs font-bold"
                    style={{ background: theme.bg, color: theme.fg, borderColor: theme.fg }}
                  >
                    Aa
                  </span>
                  {theme.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-4">
            <legend className="label">{t('contrast')}</legend>
            <div className="flex flex-wrap gap-2">
              {CONTRASTS.map((theme) => (
                <button
                  key={theme.value}
                  type="button"
                  className="chip"
                  aria-pressed={a11y.contrast === theme.value}
                  onClick={() => setA11y({ contrast: theme.value })}
                >
                  <span
                    aria-hidden="true"
                    className="grid h-6 w-6 place-items-center rounded border text-xs font-bold"
                    style={{ background: theme.bg, color: theme.fg, borderColor: theme.fg }}
                  >
                    Aa
                  </span>
                  {t(theme.key)}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-4">
            <legend className="label">{t('language')}</legend>
            <div className="flex gap-2">
              <button
                type="button"
                className="chip"
                aria-pressed={a11y.locale === 'en'}
                onClick={() => setLocale('en')}
              >
                🇬🇧 {t('english')}
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={a11y.locale === 'rw'}
                onClick={() => setLocale('rw')}
              >
                🇷🇼 {t('kinyarwanda')}
              </button>
            </div>
          </fieldset>
        </section>

        <section aria-labelledby="reading-heading">
          <h3 id="reading-heading" className="section-title mb-2">
            {t('readMode')}
          </h3>
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            <Toggle
              checked={a11y.dyslexiaFont}
              onChange={(value) => setA11y({ dyslexiaFont: value })}
              label={t('dyslexiaFont')}
              description="Uses a high-contrast system font so it works offline."
            />
            <Toggle
              checked={a11y.readingRuler}
              onChange={(value) => setA11y({ readingRuler: value })}
              label={t('readingRuler')}
              description="Follows your pointer; Alt + ↑/↓ also moves it."
            />
            <Toggle
              checked={a11y.easyRead}
              onChange={(value) => setA11y({ easyRead: value })}
              label={t('easyRead')}
              description={t('targetCognitive')}
            />
            <Toggle
              checked={a11y.reduceMotion}
              onChange={(value) => setA11y({ reduceMotion: value })}
              label={t('reduceMotion')}
            />
            <Toggle
              checked={a11y.largeTargets}
              onChange={(value) => setA11y({ largeTargets: value })}
              label={t('largeTargets')}
            />
          </div>
        </section>

        <section aria-labelledby="sensory-heading">
          <h3 id="sensory-heading" className="section-title mb-2">
            {t('captions')} &amp; {t('voiceControl')}
          </h3>
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            <Toggle
              checked={a11y.captions}
              onChange={(value) => setA11y({ captions: value })}
              label={t('captions')}
              description={t('targetHearing')}
            />
            <Toggle
              checked={a11y.visualAlerts}
              onChange={(value) => setA11y({ visualAlerts: value })}
              label={t('visualAlerts')}
              description="Notifications also flash the screen edge."
            />
            <Toggle
              checked={a11y.dwell}
              onChange={(value) => setA11y({ dwell: value })}
              label={t('dwellClick')}
            />
            <Toggle
              checked={a11y.scan}
              onChange={(value) => setA11y({ scan: value })}
              label={t('switchScan')}
            />
            <Toggle
              checked={a11y.voice}
              onChange={(value) => setA11y({ voice: value })}
              label={t('voiceControl')}
            />
          </div>
        </section>

        <section aria-labelledby="tts-heading">
          <h3 id="tts-heading" className="section-title mb-2">
            {t('readAloud')}
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="tts-rate">
                {t('speed')} · {a11y.ttsRate.toFixed(2)}×
              </label>
              <input
                id="tts-rate"
                type="range"
                min={0.5}
                max={2}
                step={0.05}
                value={a11y.ttsRate}
                onChange={(event) => setA11y({ ttsRate: Number(event.target.value) })}
                className="w-full"
              />
            </div>
            <div>
              <label className="label" htmlFor="tts-pitch">
                {t('pitch')} · {a11y.ttsPitch.toFixed(2)}
              </label>
              <input
                id="tts-pitch"
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={a11y.ttsPitch}
                onChange={(event) => setA11y({ ttsPitch: Number(event.target.value) })}
                className="w-full"
              />
            </div>
          </div>
          <button type="button" className="btn btn-secondary mt-3" onClick={speakSample}>
            🔊 {t('readAloud')} ({t('speed')} {a11y.ttsRate.toFixed(2)}×)
          </button>
        </section>

        <p className="surface-muted p-3 text-sm">
          <strong>{t('secureSession')}:</strong> {t('privacyNote')}
        </p>
      </div>
    </Modal>
  );
}
