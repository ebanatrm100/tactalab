import { useEffect, useRef, useState } from 'react';
import type { Locale } from '../types';
import { recognitionSupported, useVoiceCommands } from '../lib/speech';
import { useApp, useT } from '../state/AppContext';

export function VoiceBar({
  enabled,
  locale,
  onCommand,
  notice,
}: {
  enabled: boolean;
  locale: Locale;
  onCommand: (command: string) => void;
  notice?: string | null;
}) {
  const { notify } = useApp();
  const t = useT();
  const [voiceOn, setVoiceOn] = useState(false);
  const [lastHeard, setLastHeard] = useState('');
  const [listening, setListening] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const voice = useVoiceCommands(voiceOn && enabled, locale, (command) => {
    setLastHeard(command);
    onCommand(command);
  });

  useEffect(() => {
    setListening(voice.listening);
  }, [voice.listening]);

  useEffect(() => {
    if (!voiceOn) return;
    if (!recognitionSupported) {
      notify('Voice recognition is not supported in this browser.', 'error');
      setVoiceOn(false);
    }
  }, [notify, voiceOn]);

  if (!enabled) return null;

  return (
    <div ref={wrapperRef} className="surface-muted p-3" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">🎙 {t('voiceControl')}</span>
        <button
          type="button"
          className="btn btn-secondary !min-h-9 !px-3"
          onClick={() => setVoiceOn((value) => !value)}
          aria-pressed={voiceOn}
        >
          {voiceOn ? t('stopListening') : t('startListening')}
        </button>
        <span className="badge" aria-live="polite">
          {listening ? '● ' + t('listening') : t('voiceIdle')}
        </span>
        {lastHeard ? <span className="hint">Heard: "{lastHeard}"</span> : null}
      </div>
      <p className="hint mt-2">{t('voiceCommands')}</p>
      {notice ? (
        <p role="status" className="mt-2 text-sm font-semibold" style={{ color: 'var(--fg)' }}>
          {notice}
        </p>
      ) : null}
    </div>
  );
}
