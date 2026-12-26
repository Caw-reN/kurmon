import React from"react";
import { getDatabaseSnapshot } from"../utils/dataSource.js";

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
  }

  componentWillUnmount() {
    if (this.reloadTimeout) clearTimeout(this.reloadTimeout);
  }

  componentDidCatch(error, errorInfo) {
    const errorMsg = String(error?.message || '');
    const isChunkError = 
      errorMsg.includes('Failed to fetch dynamically imported module') || 
      errorMsg.includes('Importing a module script failed') ||
      errorMsg.includes('error loading dynamically imported module') ||
      error?.name === 'ChunkLoadError';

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
          stack: String(error?.stack || errorInfo?.componentStack || '').slice(0, 550),
        }),
      }).catch(() => {});
    } catch { /* ignore telemetry failure */ }
  }

  handleReload = () => {
    const errorMsg = String(this.state.error?.message || '');
    if (
      errorMsg.includes('Failed to fetch dynamically imported module') || 
      errorMsg.includes('Importing a module script failed') ||
      errorMsg.includes('error loading dynamically imported module') ||
      errorMsg.includes('Minified React error #310')
    ) {
      this.handleHardReload();
      return;
    }
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  handleHardReload = async () => {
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

    const snapshot = getDatabaseSnapshot();
    const primaryColor = snapshot?.appSettings?.primaryColor || "#064e3b";
    const appName = snapshot?.appSettings?.appName || "KG2 School";
    const isDev = import.meta.env?.DEV;

    const errorMsg = String(this.state.error?.message || '');
    const isChunkError = 
      errorMsg.includes('Failed to fetch dynamically imported module') || 
      errorMsg.includes('Importing a module script failed') ||
      errorMsg.includes('error loading dynamically imported module');

    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--ui-bg-page, #f8fafc)", fontFamily: '"Plus Jakarta Sans",sans-serif', padding: 24 }}>
        <div style={{ maxWidth: 480, width: "100%", background: "var(--ui-card-bg, #fff)", borderRadius: 16, padding: "40px 32px", boxShadow: "none", border: "none", textAlign: "center" }}>
          {/* Mascot Brand Avatar / Illustration */}
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", marginBottom: 16 }}>
            {isChunkError ? (
              <img 
                src="/maskot/03-Gerak/kara-berlari.svg" 
                alt="Kara Pembaruan Sistem" 
                style={{ width: 96, height: 96, objectFit: "contain", filter: "drop-shadow(0 4px 12px rgba(61,170,55,0.18))" }}
                onError={(e) => { e.currentTarget.src = "/maskot/07-Adaptasi/kara-avatar.svg"; }}
              />
            ) : (
              <img 
                src="/maskot/05-Ekspresi/kara-terkejut.svg" 
                alt="Kara Perlu Perhatian" 
                style={{ width: 96, height: 96, objectFit: "contain", filter: "drop-shadow(0 4px 12px rgba(244,63,94,0.18))" }}
                onError={(e) => { e.currentTarget.src = "/maskot/07-Adaptasi/kara-avatar.svg"; }}
              />
            )}
          </div>
          <h1 style={{ fontSize: 20, fontWeight: 900, color: "var(--ui-text, #1e293b)", marginBottom: 8, letterSpacing: "-0.5px" }}>
            {isChunkError ? "Pembaruan Aplikasi Tersedia" : "Halaman Mengalami Kesalahan"}
          </h1>
          <p style={{ fontSize: 13, color: "var(--ui-text-muted, #64748b)", fontWeight: 500, lineHeight: 1.6, marginBottom: 24 }}>
            {isChunkError 
              ? `Versi baru dari ${appName} telah terpasang di server. Silakan muat ulang halaman untuk memuat fitur terbaru.`
              : `Terjadi error tak terduga pada halaman ${appName}. Anda dapat mencoba muat ulang atau kembali ke halaman utama.`
            }
          </p>
          <div style={{ background: isChunkError ? "var(--ui-surface-muted, #f8fafc)" : "rgba(244, 63, 94, 0.12)", border: "none", borderRadius: 12, padding: "12px 16px", marginBottom: 24, textAlign: "left" }}>
            <p style={{ fontSize: 11, fontWeight: 800, color: isChunkError ? "var(--ui-text-muted, #475569)" : "#f43f5e", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
              {isChunkError ? "Info Sistem" : "Detail Error"}
            </p>
            <p style={{ fontSize: 12, color: isChunkError ? "var(--ui-text, #334155)" : "#e11d48", fontWeight: 600, wordBreak: "break-word", margin: 0 }}>
              {isChunkError ? "Modul versi terbaru siap dimuat ke browser." : (this.state.error?.message || "Unknown error")}
            </p>
          </div>
          {isDev && this.state.errorInfo && (
            <details style={{ marginBottom: 24, textAlign: "left" }}>
              <summary style={{ fontSize: 11, color: "var(--ui-text-muted, #94a3b8)", cursor: "pointer", fontWeight: 700 }}>Stack Trace (dev only)</summary>
              <pre style={{ fontSize: 10, color: "var(--ui-text-muted, #64748b)", background: "var(--ui-surface-muted, #f8fafc)", borderRadius: 8, padding: "8px 12px", overflow: "auto", maxHeight: 160, marginTop: 8, lineHeight: 1.5 }}>
                {this.state.errorInfo.componentStack}
              </pre>
            </details>
          )}
          <div style={{ display: "flex", gap: 12, flexDirection: "column" }}>
            <button onClick={this.handleHardReload} style={{ padding: "12px 24px", background: primaryColor, color: "#fff", border: "none", borderRadius: 8, fontWeight: 800, fontSize: 13, cursor: "pointer", width: "100%", fontFamily: "inherit" }}>
              Muat Ulang Halaman
            </button>
            {!isChunkError && (
              <button onClick={this.handleReload} style={{ padding: "12px 24px", background: "var(--ui-surface-muted, #f1f5f9)", color: "var(--ui-text, #475569)", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer", width: "100%", fontFamily: "inherit" }}>
                Coba Lagi
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
