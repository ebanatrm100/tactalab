import { useCallback, useEffect, useRef, useState } from 'react';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

interface InstallAppButtonProps {
  className?: string;
  /** Optional accessible label when the button is shown. */
  label?: string;
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const displayMode = window.matchMedia?.('(display-mode: standalone)').matches;
  const legacy = (window.navigator as Navigator & { standalone?: boolean }).standalone;
  return Boolean(displayMode || legacy === true);
}

/**
 * One-click install button for the PWA.
 *
 * It appears only while `beforeinstallprompt` has fired and the app is not
 * already installed. Clicking it calls `deferredPrompt.prompt()` on the user
 * gesture. If the browser has no deferred prompt (already installed, or the
 * app cannot be installed from a browser), this component renders nothing.
 */
export function InstallAppButton({ className = '', label }: InstallAppButtonProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(() => isStandalone());
  const promptRef = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (isStandalone()) {
      setInstalled(true);
      setDeferredPrompt(null);
      promptRef.current = null;
      return undefined;
    }

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      promptRef.current = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      promptRef.current = null;
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const clickInstall = useCallback(async () => {
    const promptEvent = promptRef.current ?? deferredPrompt;
    if (!promptEvent) return;
    setDeferredPrompt(null);
    promptRef.current = null;
    try {
      await promptEvent.prompt();
      await promptEvent.userChoice?.catch(() => undefined);
    } catch {
      /* the prompt can fail; the browser keeps showing its own install UI */
    }
  }, [deferredPrompt]);

  if (installed || deferredPrompt === null) return null;

  const accessibleLabel = label ?? 'Install Offline App';

  return (
    <button
      type="button"
      className="btn btn-secondary !min-h-11 !px-4 text-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E9B85B]"
      onClick={() => void clickInstall()}
      aria-label={accessibleLabel}
      title={accessibleLabel}
    >
      <span aria-hidden="true">⤓</span>
      <span>Install Offline App</span>
    </button>
  );
}

export default InstallAppButton;
