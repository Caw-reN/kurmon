import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import './index.css';
import { initThemeController } from './utils/themeController.mjs';
import App from './App.jsx';
import { registerSW } from 'virtual:pwa-register';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { hydrateBrowserSession, parseBrowserSession, readSessionUser, SESSION_STORAGE_KEY } from './utils/browserSession.js';
import { loadPublicBootstrap, needsPublicCurriculum } from './utils/publicBootstrap.js';

initThemeController();

// Global fallback safety nets for runtime tab identifiers
if (typeof window !== 'undefined') {
  window.activeTab = 'dashboard';
  window.__activeTab = 'dashboard';
  window.setActiveTab = (tab) => {
    if (typeof window.__setActiveTab === 'function') {
      window.__setActiveTab(tab);
    }
  };
}

// Register Service Worker for PWA with user-friendly update toast
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    console.log('[PWA] Versi baru tersedia, menunggu konfirmasi muat ulang pengguna...');
    window.__kurmonPwaUpdateReady = true;
    window.__kurmonApplyPwaUpdate = async () => {
      await updateSW(true);
    };
    window.dispatchEvent(new CustomEvent('kurmon:pwa-update-available'));
  },
  onOfflineReady() {
    console.log('[PWA] Aplikasi siap offline');
  },
  onRegisteredSW(swUrl, registration) {
    if (registration) {
      // Cek update berkala setiap 15 menit
      setInterval(() => {
        registration.update().catch(() => {});
      }, 15 * 60 * 1000);

      // Cek update otomatis saat tab aktif kembali
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          registration.update().catch(() => {});
        }
      });
      window.addEventListener('focus', () => {
        registration.update().catch(() => {});
      });
    }
  }
});

// Otomatis refresh browser saat ada pembaruan versi (chunk hash lama sudah berganti)
window.addEventListener('vite:preloadError', () => {
  window.location.reload();
});

const reportedClientBugs = new Set();
const reportClientBug = (source, message, stack = '') => {
  const cleanMsg = String(message || '').trim();
  if (!cleanMsg) return;
  const route = window.location?.pathname || '/';
  const key = `${source}:${route}:${cleanMsg.slice(0, 100)}`;
  if (reportedClientBugs.has(key) || reportedClientBugs.size > 15) return;
  reportedClientBugs.add(key);
  fetch('/api/monitoring/client-error', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({
      source,
      message: cleanMsg.slice(0, 280),
      route,
      stack: String(stack || '').slice(0, 550),
    }),
  }).catch(() => {});
};

window.addEventListener('error', (event) => {
  const msg = String(event?.message || event?.error?.message || '');
  if (!msg || msg.includes('ResizeObserver loop')) return;
  reportClientBug('window.error', msg, event?.error?.stack || `${event?.filename || ''}:${event?.lineno || ''}`);
});

window.addEventListener('unhandledrejection', (event) => {
  const msg = String(event?.reason?.message || '');
  console.error("Unhandled Rejection:", msg, event.reason);
  if (msg.includes('Failed to fetch dynamically imported module') || msg.includes('Importing a module script failed')) {
    event.preventDefault();
    const lastReload = sessionStorage.getItem('chunk_unhandled_reload');
    if (!lastReload || Date.now() - parseInt(lastReload) > 5000) {
      sessionStorage.setItem('chunk_unhandled_reload', Date.now().toString());
      console.error("RELOADING DUE TO CHUNK ERROR");
      window.location.reload();
    } else {
      console.error("PREVENTED INFINITE RELOAD LOOP FROM UNHANDLED REJECTION");
    }
    return;
  }
  if (msg && !msg.includes('AbortError') && !msg.includes('Failed to fetch')) {
    reportClientBug('unhandledrejection', msg, event?.reason?.stack || '');
  }
});


// Mulai fetch public shell/curriculum paralel dengan hydrateBrowserSession agar tidak terjadi waterfall serial
void loadPublicBootstrap(needsPublicCurriculum(window.location.pathname) ? 'full' : 'shell').catch(() => {});

hydrateBrowserSession().finally(() => {
  const session = readSessionUser();
  if (session?.sessionId && session.role !== 'siswa' && /^\/dashboard(?:\/|$)/.test(window.location.pathname)) {
    void import('./AdminApp.jsx').catch(() => {});
    void import('./pages/DashboardPage.jsx').catch(() => {});
  }
  window.dispatchEvent(new Event('session-updated'));
  window.addEventListener('storage', event => {
    if (event.key !== SESSION_STORAGE_KEY) return;
    try {
      const incoming = parseBrowserSession(event.newValue);
      const previous = parseBrowserSession(sessionStorage.getItem(SESSION_STORAGE_KEY));
      if ((incoming?.sessionId ?? null) === (previous?.sessionId ?? null)) return;
      if (incoming?.sessionId) sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(incoming));
      else sessionStorage.removeItem(SESSION_STORAGE_KEY);
      window.location.reload();
    } catch { /* Storage may be unavailable. */ }
  });
  mountApp();
});

// Wadah #root bisa hilang bila halaman diubah pihak luar (in-app browser, ekstensi, mode baca).
// Buat ulang agar aplikasi tetap tampil, dan laporkan sekali untuk diagnosis.
function mountApp() {
  if (!document.body) {
    document.addEventListener('DOMContentLoaded', mountApp, { once: true });
    return;
  }
  let container = document.getElementById('root');
  if (!container) {
    reportClientBug('root-missing', 'Elemen #root tidak ditemukan saat mount', `readyState=${document.readyState}; bodyChildren=${document.body.children.length}; ua=${navigator.userAgent.slice(0, 160)}`);
    container = document.createElement('div');
    container.id = 'root';
    document.body.prepend(container);
  }
  createRoot(container).render(
    <React.StrictMode>
      <ErrorBoundary><App /></ErrorBoundary>
    </React.StrictMode>,
  );
}
