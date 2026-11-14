import { useEffect, useState } from 'react';
import { useApp, useT } from '../state/AppContext';
import { readKv, writeKv } from '../lib/storage';
import { tts } from '../lib/speech';

interface SosEvent {
  id: string;
  assistance: string;
  location: string;
  at: number;
  silent: boolean;
}

interface BroadcastState {
  active: boolean;
  title: string;
  steps: string[];
  at: number;
}

const ASSISTANCE_OPTIONS = [
  'Need wheelchair evacuation assistance',
  'Medical / sensory support needed',
  'Sign interpreter needed',
  'Braille / guidance assistance needed',
  'General emergency support',
];

export function EmergencySos() {
  const { sessionUser, effectiveRole, notify, a11y } = useApp();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [assistance, setAssistance] = useState(ASSISTANCE_OPTIONS[0]);
  const [location, setLocation] = useState('');
  const [broadcast, setBroadcast] = useState<BroadcastState | null>(null);

  useEffect(() => {
    const applyBroadcast = (state: BroadcastState | null) => {
      setBroadcast(state);
      if (state?.active) {
        if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 500]);
        tts.speak([state.title, ...state.steps], a11y.locale);
      }
    };
    const load = () => {
      void readKv<BroadcastState>('emergency-broadcast').then((value) => {
        if (value?.active) applyBroadcast(value);
      });
    };
    load();
    const onCustom = (event: Event) => {
      const detail = (event as CustomEvent<BroadcastState>).detail;
      if (detail) applyBroadcast(detail);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key.includes('emergency-broadcast')) load();
    };
    window.addEventListener('tactalab:emergency', onCustom as EventListener);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('tactalab:emergency', onCustom as EventListener);
      window.removeEventListener('storage', onStorage);
    };
  }, [a11y.locale]);

  const triggerSos = async () => {
    const event: SosEvent = {
      id: `sos-${Date.now()}`,
      assistance,
      location: location.trim() || 'Current classroom',
      at: Date.now(),
      silent: true,
    };
    const existing = (await readKv<SosEvent[]>('sos-events')) ?? [];
    await writeKv('sos-events', [event, ...existing].slice(0, 100));
    if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    notify('Silent SOS sent to school support team.', 'success');
    setOpen(false);
    setLocation('');
  };

  const triggerBroadcast = async () => {
    const state: BroadcastState = {
      active: true,
      title: 'School emergency alert. Evacuate calmly.',
      steps: [
        '1. Stop what you are doing.',
        '2. Follow the nearest safe route.',
        '3. Wait with your teacher or buddy.',
      ],
      at: Date.now(),
    };
    await writeKv('emergency-broadcast', state);
    window.dispatchEvent(new CustomEvent('tactalab:emergency', { detail: state }));
    notify('Emergency broadcast triggered.', 'flash');
    setOpen(false);
  };

  const dismissBroadcast = async () => {
    await writeKv('emergency-broadcast', { active: false, title: '', steps: [], at: Date.now() });
    setBroadcast(null);
    tts.stop();
  };

  return (
    <>
      <button
        type="button"
        className="fixed bottom-4 right-4 z-[90] rounded-full px-4 py-3 text-sm font-black shadow-lg"
        style={{ background: '#b00020', color: '#ffffff' }}
        onClick={() => setOpen(true)}
        aria-label="Emergency SOS"
      >
        SOS
      </button>

      {open ? (
        <div className="fixed inset-0 z-[95] grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true">
          <div className="card w-full max-w-lg space-y-3">
            <h2 className="text-xl font-black">Accessible Emergency & Silent SOS</h2>
            <p className="hint">Silently alert your school SNECO, teacher or caregiver.</p>
            <select className="select" value={assistance} onChange={(event) => setAssistance(event.target.value)}>
              {ASSISTANCE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <input
              className="input"
              placeholder="Classroom / location"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={() => void triggerSos()}>
                Send silent SOS
              </button>
              {effectiveRole === 'sneco' || effectiveRole === 'teacher' ? (
                <button type="button" className="btn btn-secondary" onClick={() => void triggerBroadcast()}>
                  Trigger school alert broadcast
                </button>
              ) : null}
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {broadcast?.active ? (
        <div
          className="fixed inset-0 z-[100] grid place-items-center p-6"
          style={{
            background: '#000000',
            color: '#ffff00',
            animation: 'flash 0.8s infinite',
          }}
          role="alert"
          aria-live="assertive"
        >
          <div className="max-w-2xl text-center space-y-4">
            <p className="text-4xl font-black">{broadcast.title}</p>
            <ul className="space-y-2 text-2xl">
              {broadcast.steps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ul>
            <button type="button" className="btn btn-primary" onClick={() => void dismissBroadcast()}>
              Acknowledge
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}