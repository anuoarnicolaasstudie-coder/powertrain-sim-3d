import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

const SW_CLEAN_FLAG = 'powertrain-sw-cleaned';

async function clearStaleServiceWorkers(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const hadController = Boolean(navigator.serviceWorker.controller);
    const registrations = await navigator.serviceWorker.getRegistrations();
    const hadRegistrations = registrations.length > 0;
    await Promise.all(registrations.map((reg) => reg.unregister()));
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
    if ((hadController || hadRegistrations) && !window.sessionStorage.getItem(SW_CLEAN_FLAG)) {
      window.sessionStorage.setItem(SW_CLEAN_FLAG, '1');
      window.location.reload();
    }
  } catch {
    // Ignore storage/SW errors cleanly in restricted contexts
  }
}

void clearStaleServiceWorkers();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
