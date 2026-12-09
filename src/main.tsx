import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './styles/index.css';

// Service Worker: Offline-Unterstützung + automatische Updates
const inFrame = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();
if ('serviceWorker' in navigator && import.meta.env.PROD && !inFrame) {
  try {
    registerSW({ immediate: true, onRegisterError: (e) => console.warn('[pwa] Service Worker nicht verfügbar', e) });
  } catch (e) {
    console.warn('[pwa] Service Worker nicht verfügbar', e);
  }
}

const root = document.getElementById('root')!;
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
