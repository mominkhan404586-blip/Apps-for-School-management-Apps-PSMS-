import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const isCapacitorNative = Boolean(
    (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
  );

  if (!isCapacitorNative) {
    if ('caches' in window) {
      void window.caches.delete('psms-image-cache').catch(() => {});
    }
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    const w = window as unknown as {
      __PSMS_SW_UPDATE_READY__?: boolean;
      __PSMS_APPLY_SW_UPDATE__?: () => Promise<void>;
    };

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        w.__PSMS_SW_UPDATE_READY__ = true;
        window.dispatchEvent(new CustomEvent('psms:sw-update-available'));
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        if (registration.waiting) {
          w.__PSMS_SW_UPDATE_READY__ = true;
          window.dispatchEvent(new CustomEvent('psms:sw-update-available'));
        }
        void registration.update();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            void registration.update();
          }
        });
      },
    });

    w.__PSMS_APPLY_SW_UPDATE__ = async () => {
      await updateSW(true);
    };
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
