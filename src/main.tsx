import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Clean up any stale dev service worker (dev-sw.js) left over in preview iframes
if (import.meta.env.DEV && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      regs.forEach((reg) => {
        void reg.unregister();
      });
    })
    .catch(() => {});
  if ('caches' in window) {
    caches
      .keys()
      .then((keys) => {
        keys.forEach((k) => {
          void caches.delete(k);
        });
      })
      .catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary
    title="TRAP TRIAL ERROR"
    description="Could not load the game view. Tap below to reload."
    actionLabel="RELOAD GAME"
    onReset={() => window.location.reload()}
  >
    <App />
  </ErrorBoundary>
);
