import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { AppProvider } from './state/AppContext';

const container = document.getElementById('root');
if (!container) throw new Error('Root element missing');

createRoot(container).render(
  <BrowserRouter>
    <AppProvider>
      <App />
    </AppProvider>
  </BrowserRouter>,
);

// Register the service worker for every origin. It keeps /api/* strictly
// network-only and preloads the app shell, so the app can be installed and used offline.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Dev-only safety: do not register a stale manifest while editing source.
    if (import.meta.env.DEV) {
      navigator.serviceWorker
        .getRegistration()
        .then((registration) => registration?.unregister())
        .catch(() => undefined);
      return;
    }
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        if (!registration) return;
        registration.addEventListener('updatefound', () => {
          const installingWorker = registration.installing;
          if (!installingWorker) return;
          installingWorker.addEventListener('statechange', () => {
            if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
              installingWorker.postMessage('TACTALAB_SKIP_WAITING');
            }
          });
        });
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          window.location.reload();
        });
      })
      .catch(() => {
        /* offline mode still works from IndexedDB; caching is best-effort */
      });
  });
}
