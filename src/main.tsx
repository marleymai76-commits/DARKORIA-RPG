import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

declare global {
  interface Window {
    __DARKORIA_MOUNTED__?: boolean;
  }
}

window.__DARKORIA_MOUNTED__ = true;

if ('serviceWorker' in navigator && typeof navigator.serviceWorker.getRegistrations === 'function') {
  void navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => Promise.all(registrations.map((reg) => reg.unregister())))
    .catch(() => {});
}

window.addEventListener('vite:preloadError', () => {
  try {
    const key = 'darkoria_preload_reload_ts';
    const lastTs = Number(window.sessionStorage.getItem(key) || '0');
    if (Date.now() - lastTs > 15000) {
      window.sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
