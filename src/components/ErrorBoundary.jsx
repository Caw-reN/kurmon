import React from"react";
import { getDatabaseSnapshot } from"../utils/dataSource.js";
import './landing/lanyardCard.css';
import './errorPage.css';

const CHUNK_ERROR = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;

const isChunkFailure = (error) => CHUNK_ERROR.test(String(error?.message || '')) || error?.name === 'ChunkLoadError';

/** Kode pendek yang tetap sama untuk error yang sama, agar laporan pengguna bisa dicocokkan dengan log. */
function errorCode(error) {
  const text = `${error?.name || ''}:${error?.message || ''}`;
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `KG-${hash.toString(36).toUpperCase().padStart(6, '0').slice(-6)}`;
}

const VIEWS = {
  crash: {
    kind: 'KARTU TERLEPAS', head: 'Ada gangguan', kara: '05-Ekspresi/kara-terkejut',
    title: 'Halaman ini gagal dibuka',
    text: 'Muat ulang halaman untuk mencoba lagi. Kalau masih muncul, kirim kode di bawah ke admin.',
    action: 'Muat ulang',
  },
  update: {
    kind: 'KARTU BARU', head: 'Versi baru', kara: '05-Ekspresi/kara-gembira',
    title: 'Aplikasi sudah diperbarui',
    text: 'Halaman ini masih memakai versi lama. Muat ulang untuk membuka versi terbaru.',
    action: 'Buka versi terbaru',
  },
  offline: {
    kind: 'KARTU AKSES', head: 'Tidak terhubung', kara: '05-Ekspresi/kara-sedih',
    title: 'Server belum bisa dihubungi',
    text: 'Periksa koneksi internetmu. Halaman akan dimuat ulang sendiri saat internet tersambung lagi.',
    action: 'Coba sambungkan lagi',
  },
};

/**
 * ErrorBoundary - Mencegah seluruh app blank saat komponen crash.
 * Wrap komponen/halaman yang berpotensi error untuk tampilkan UI recovery.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidMount() {
    // Hapus flag penanda hanya jika aplikasi berhasil berjalan dengan normal selama beberapa detik,
    // untuk mencegah infinite loop jika error terjadi segera setelah reload.
    this.reloadTimeout = setTimeout(() => {
      sessionStorage.removeItem('chunk_failed_reload');
    }, 5000);
    window.addEventListener('online', this.handleOnline);
  }

  componentWillUnmount() {
    window.removeEventListener('online', this.handleOnline);
    if (this.reloadTimeout) clearTimeout(this.reloadTimeout);
  }

  componentDidCatch(error, errorInfo) {
    const errorMsg = String(error?.message || '');
    const isChunkError = isChunkFailure(error);

    if (isChunkError) {
      const hasReloaded = sessionStorage.getItem('chunk_failed_reload');
      if (!hasReloaded) {
        sessionStorage.setItem('chunk_failed_reload', 'true');
        window.location.reload();
        return;
      }
    }

    this.setState({ errorInfo });
    console.error("[ErrorBoundary] Komponen mengalami crash:", error, errorInfo);
    try {
      fetch('/api/monitoring/client-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          source: 'ErrorBoundary',
          message: `${error?.name || 'Error'}: ${errorMsg || 'Unknown React crash'}`.slice(0, 280),
          route: typeof window !== 'undefined' ? window.location.pathname : '/',
          stack: `[${errorCode(error)}] ${error?.stack || errorInfo?.componentStack || ''}`.slice(0, 550),
        }),
      }).catch(() => {});
    } catch { /* ignore telemetry failure */ }
  }

  getView() {
    const { error } = this.state;
    if (error?.code === 'OFFLINE' || navigator.onLine === false) return 'offline';
    return isChunkFailure(error) ? 'update' : 'crash';
  }

  handleOnline = () => {
    if (this.state.hasError && this.state.error?.code === 'OFFLINE') window.location.reload();
    else if (this.state.hasError) this.forceUpdate();
  };

  handleReload = () => {
    const { error } = this.state;
    if (isChunkFailure(error) || String(error?.message || '').includes('Minified React error #310')) {
      this.handleHardReload();
      return;
    }
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  handleHardReload = async () => {
    // Tanpa koneksi, cache adalah satu-satunya salinan aplikasi: jangan dihapus.
    if (this.getView() === 'offline') {
      window.location.reload();
      return;
    }
    try {
      // 1. Unregister all service workers so stale chunks are evicted
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const reg of registrations) {
          await reg.unregister();
        }
      }
      // 2. Clear all cache storage keys
      if (typeof window !== 'undefined' && 'caches' in window) {
        const cacheKeys = await caches.keys();
        for (const key of cacheKeys) {
          await caches.delete(key);
        }
      }
    } catch (e) {
      console.warn("Gagal membersihkan cache worker:", e);
    }
    // 3. Force cache-busting hard reload
    try {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.set('_cb', Date.now().toString());
      window.location.replace(cleanUrl.toString());
    } catch {
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    if (this.props.fallback) return this.props.fallback;

    let appName = 'KG2 School';
    try { appName = getDatabaseSnapshot()?.appSettings?.appName || appName; } catch { /* data lokal rusak: pakai nama bawaan */ }
    const { error, errorInfo } = this.state;
    const name = this.getView();
    const view = VIEWS[name];
    const isCrash = name === 'crash';

    return (
      <main className={`ka-scope er-page er-${name}`}>
        <div className={`er-rig motion-keep${isCrash ? '' : ' er-hang'}`}>
          <div className="er-top" aria-hidden="true">
            <div className="ka-strap" />
            <div className="ka-clip" />
          </div>
          <div className="ka-card" role="alert">
            <span className="ka-slot" aria-hidden="true" />
            <div className="ka-head">
              <div className="ka-kind">{view.kind}</div>
              <div className="ka-title">{view.head}</div>
            </div>
            <img
              className="er-kara"
              src={`/maskot/${view.kara}.svg`}
              alt=""
              onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
            />
            <div className="er-body">
              <h1>{view.title}</h1>
              <p>{view.text}</p>
              {isCrash && (
                <details className="er-code">
                  <summary><span>Kode laporan</span><b>{errorCode(error)}</b></summary>
                  <pre>{error?.message || 'Tidak ada keterangan.'}{import.meta.env?.DEV && errorInfo ? `\n${errorInfo.componentStack}` : ''}</pre>
                </details>
              )}
              <button type="button" className="ka-go" onClick={this.handleHardReload}>
                <span>{view.action}</span>
                <span className="ka-arr">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6.3" /><path d="M20 4v7h-7" /></svg>
                </span>
              </button>
              {isCrash && (
                <div className="er-alt">
                  <button type="button" className="ka-ghost" onClick={this.handleReload}>Coba tanpa muat ulang</button>
                  <a className="ka-ghost" href="/">Ke beranda</a>
                </div>
              )}
            </div>
            <div className="ka-foot">
              <span>{appName}</span>
              <span className="ka-barcode" aria-hidden="true" />
            </div>
          </div>
        </div>
      </main>
    );
  }
}
