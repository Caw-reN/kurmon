import { useEffect, useRef, useState } from 'react';
import { Shield, Clock, Phone, RefreshCw, X } from '../ui/publicIconComponents.js';
import './globalMaintenance.css';
import { getSchoolName } from '../../utils/schoolIdentity.js';
import KaraSignalGame from './KaraSignalGame.jsx';

export default function GlobalMaintenancePage({ maintenance, appSettings, onAdminLoginSuccess, preview = false }) {
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const dialogRef = useRef(null);

  useEffect(() => {
    if (showLoginModal && !dialogRef.current?.open) dialogRef.current?.showModal();
  }, [showLoginModal]);

  function closeLogin() {
    if (isSubmitting) return;
    dialogRef.current?.close();
    setShowLoginModal(false);
    setAdminPassword('');
    setLoginError('');
  }

  const title = maintenance?.title || "Sistem Sedang Dalam Pemeliharaan";
  const message = maintenance?.message || "Kami sedang memperbarui layanan. Silakan cek kembali beberapa saat lagi.";
  const estimatedEnd = maintenance?.estimatedEnd || "";
  const contactInfo = maintenance?.contactInfo || "";
  const schoolName = getSchoolName(appSettings);
  const appName = appSettings?.appName || "KG2 School";
  const primaryColor = appSettings?.primaryColor || "#064e3b";
  const Page = preview ? 'div' : 'main';

  const handleRefresh = () => {
    setIsChecking(true);
    setTimeout(() => {
      window.location.reload();
    }, 500);
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    if (!adminUsername || !adminPassword) {
      setLoginError("Silakan masukkan username dan password admin.");
      return;
    }
    setLoginError('');
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: adminUsername.trim(),
          password: adminPassword,
          role: "admin"
        })
      });
      const data = await res.json();
      const token = data.token || data.user?.authToken || data.authToken;
      if (data.ok && token) {
        const userObj = data.user || {};
        const sessionPayload = {
          authToken: token,
          role: userObj.role || data.role || 'admin',
          username: userObj.username || data.username || adminUsername,
          name: userObj.name || data.name || 'Administrator',
          userId: userObj.id || data.userId || 'admin',
          extraData: data.extraData || {}
        };
        const SESSION_KEY = "school_schedule_session_v1";
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionPayload));
        localStorage.setItem(SESSION_KEY, JSON.stringify(sessionPayload));
        if (typeof onAdminLoginSuccess === 'function') {
          onAdminLoginSuccess(sessionPayload);
        } else {
          window.location.href = "/dashboard";
        }
      } else {
        setLoginError(data.error || "Gagal masuk. Pastikan akun memiliki hak akses Administrator.");
      }
    } catch (err) {
      console.error("Admin login error:", err);
      setLoginError("Gagal terhubung ke server autentikasi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Page className={`maintenance-page ${preview ? 'maintenance-preview px-4 py-4' : 'min-h-dvh px-5 py-6 sm:px-10'} text-slate-900 dark:text-zinc-100`} style={{ '--maintenance-accent': primaryColor }}>
      <div className="mx-auto flex min-h-[calc(100dvh-3rem)] w-full max-w-5xl flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-5 dark:border-zinc-800">
          <div className="min-w-0">
            <p className="text-base font-extrabold tracking-tight">{appName}</p>
            <p className="break-words text-xs text-slate-600 dark:text-zinc-400">{schoolName}</p>
          </div>
          <button type="button" disabled={preview} onClick={() => setShowLoginModal(true)}
            className="inline-flex shrink-0 items-center gap-2 rounded-[var(--ui-radius-control)] border border-slate-200/80 bg-white px-3 py-2 text-xs font-semibold shadow-2xs hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800">
            <Shield size={15} aria-hidden="true" />
            Masuk Admin
          </button>
        </header>

        <section aria-labelledby="maintenance-title" className="maintenance-enter my-auto grid items-center gap-8 py-9 md:grid-cols-[1.05fr_1fr] md:gap-14">
          <div className="order-2 space-y-5 md:order-1">
            <p className="flex w-fit items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-900 dark:text-amber-200">
              <span className="maintenance-dot h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
              Pemeliharaan
            </p>
            <div className="space-y-3">
              <h1 id="maintenance-title" className="max-w-[16ch] text-balance break-words text-[clamp(2rem,5vw,3.8rem)] font-extrabold leading-[1.1] tracking-tight">
                {title}
              </h1>
              <p className="max-w-xl whitespace-pre-line break-words text-sm leading-7 text-slate-600 dark:text-zinc-300 sm:text-base">{message}</p>
            </div>
            {(estimatedEnd || contactInfo) && (
              <dl className="grid gap-3 border-y border-slate-200/80 py-3 sm:grid-cols-2 dark:border-zinc-800">
                {estimatedEnd && (
                  <div className="min-w-0">
                    <dt className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-zinc-300"><Clock size={15} aria-hidden="true" /> Estimasi selesai</dt>
                    <dd className="mt-1 break-words text-sm font-bold">{estimatedEnd}</dd>
                  </div>
                )}
                {contactInfo && (
                  <div className="min-w-0">
                    <dt className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-zinc-300"><Phone size={15} aria-hidden="true" /> Kontak bantuan</dt>
                    <dd className="mt-1 break-words text-sm font-bold">{contactInfo}</dd>
                  </div>
                )}
              </dl>
            )}
            <button type="button" onClick={handleRefresh} disabled={preview || isChecking} aria-busy={isChecking}
              className="maintenance-primary inline-flex w-full items-center justify-center gap-2 rounded-[var(--ui-radius-control)] px-4 py-3 text-sm font-bold shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60 sm:w-auto">
              <RefreshCw size={16} className={isChecking ? 'motion-safe:animate-spin' : ''} aria-hidden="true" />
              {isChecking ? 'Memeriksa status…' : 'Cek status'}
            </button>
          </div>

          <div className="order-3 min-w-0 md:order-2">
            <KaraSignalGame />
          </div>
        </section>
      </div>

      <dialog ref={dialogRef} aria-labelledby="maintenance-admin-title" onCancel={event => { event.preventDefault(); closeLogin(); }}
        className="maintenance-dialog m-auto w-[calc(100%-2rem)] max-w-sm rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-white p-5 text-slate-900 shadow-xl dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="maintenance-admin-title" className="text-lg font-extrabold">Masuk Admin</h2>
          <button type="button" onClick={closeLogin} disabled={isSubmitting} aria-label="Tutup dialog"
            className="rounded-[var(--ui-radius-control)] p-2 hover:bg-slate-100 dark:hover:bg-zinc-800">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {loginError && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950 dark:text-rose-200">{loginError}</p>}
        <form onSubmit={handleAdminLogin} className="space-y-4">
          <label className="grid gap-1.5 text-sm font-semibold">Username admin
            <input name="username" autoComplete="username" required value={adminUsername} onChange={event => setAdminUsername(event.target.value)}
              className="rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-950" />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">Kata sandi
            <input name="password" type="password" autoComplete="current-password" required value={adminPassword} onChange={event => setAdminPassword(event.target.value)}
              className="rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-950" />
          </label>
          <button type="submit" disabled={isSubmitting} className="maintenance-primary w-full rounded-[var(--ui-radius-control)] px-4 py-2.5 text-sm font-bold disabled:opacity-60">
            {isSubmitting ? 'Memverifikasi…' : 'Masuk ke Panel Admin'}
          </button>
        </form>
      </dialog>
    </Page>
  );
}
