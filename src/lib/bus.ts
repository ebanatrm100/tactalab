import type { VoiceCommand } from './speech';

/** Lightweight in-app command bus shared by keyboard shortcuts, voice and UI. */
const EVENT = 'tactalab:command';

export type AppCommand =
  | VoiceCommand
  | 'open-a11y'
  | 'open-help'
  | 'toggle-language'
  | 'start-quiz';

export function sendCommand(command: AppCommand, detail?: Record<string, unknown>): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { command, ...detail } }));
}

export function onCommand(handler: (command: AppCommand) => void): () => void {
  const listener = (event: Event) => {
    const custom = event as CustomEvent<{ command: AppCommand }>;
    if (custom.detail?.command) handler(custom.detail.command);
  };
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
