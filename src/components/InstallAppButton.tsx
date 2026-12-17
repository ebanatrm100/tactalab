import { useCallback, useEffect, useState } from 'react';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

interface InstallAppButtonProps {
  className?: string;
  /** Optional extra text shown while the app is installed. */
  readyLabel?: string;
  /** Hide the button when the browser cannot install. */
  unavailable?: boolean;
}

const PROMPT_STATE_STORAGE_KEY = 'tactalab.installPromptSeen';

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const displayMode = window.matchMedia?.('(display-mode: standalone)').matches;
  const legacy = (window.navigator as Navigator & { standalone?: boolean }).standalone;
  return Boolean(displayMode || legacy === true);
}

export function InstallAppButton({
  className = '',
  readyLabel,
  unavailable = false,
}: InstallAppButtonProps) {
  const [installed, setInstalled] = useState<boolean>(() => isStandalone());
  const [hint, setHint] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (isStandalone() || unavailable) {
      setInstalled(true);
      setHint(false);
      return undefined;
    }

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      // Keep the event so the click can call prompt() on the user gesture.
      (globalThis as unknown as { __tactalabInstallPrompt?: BeforeInstallPromptEvent }).__tactalabInstallPrompt =
        promptEvent;
      setHint(false);
    };

    const onInstalled = () => {
      setInstalled(true);
      setHint(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [unavailable]);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(PROMPT_STATE_STORAGE_KEY) === 'true');
    } catch {
      /* storage can be blocked; showing the hint is still safe */
    }
  }, []);

  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      localStorage.setItem(PROMPT_STATE_STORAGE_KEY, 'true');
    } catch {
      /* ignore */
    }
  }, []);

  const clickInstall = useCallback(async () => {
    const promptEvent =
      (globalThis as unknown as { __tactalabInstallPrompt?: BeforeInstallPromptEvent }).__tactalabInstallPrompt;
    if (promptEvent) {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice?.outcome === 'accepted') {
        setInstalled(true);
        setHint(false);
      }
      return;
    }
    // Some browsers only expose the install UI after a short delay or via the menu.
    setHint(true);
  }, []);

  const label = installed ? 'Installed & Ready Offline' : 'Install Offline App';
  const title = installed
    ? readyLabel ?? 'TACTALAB is installed and available offline.'
    : 'Install TACTALAB once, then use every page and lesson offline.';

  if (unavailable && !installed) return null;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {!installed && dismissed ? null : (
        <button
          type="button"
          className="btn btn-secondary !min-h-11 !px-4 text-sm"
          onClick={installed ? dismiss : clickInstall}
          aria-label={label}
          title={title}
          aria-pressed={installed}
          aria-describedby="install-offline-app-help"
        >
          <span aria-hidden="true">{installed ? '✓' : '⤓'}</span>
          <span>{installed ? 'Installed & Ready Offline' : 'Install Offline App'}</span>
        </button>
      )}
      {!installed && hint ? (
        <p id="install-offline-app-help" className="hint">
          Use your browser menu (⋮ or ⤓) and choose “Install app” or “Add to Home screen”.
        </p>
      ) : null}
    </div>
  );
}