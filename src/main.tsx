import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PwaInstallPrompt } from './components/PwaInstallPrompt';
import './index.css';
import { initTelemetry } from './services/telemetry';
import { installPullToRefreshGuard } from './game/pullToRefreshGuard';

declare global {
  interface Window {
    __DARKORIA_MOUNTED__?: boolean;
  }
}

window.__DARKORIA_MOUNTED__ = true;

// Telemetria leve/privada: desligada sem VITE_TELEMETRY_ENDPOINT (ver services/telemetry.ts).
initTelemetry();

// Descer o dedo no jogo não pode atualizar a página e cair no login.
installPullToRefreshGuard();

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
      <PwaInstallPrompt />
    </ErrorBoundary>
  );
}
