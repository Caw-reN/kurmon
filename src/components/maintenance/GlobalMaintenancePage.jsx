import { useEffect, useRef, useState } from 'react';
import { X } from '../ui/publicIconComponents.js';
import './globalMaintenance.css';
import { getSchoolName } from '../../utils/schoolIdentity.js';
import KaraSignalGame from './KaraSignalGame.jsx';
import { writeSessionUser } from '../../utils/browserSession.js';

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

  const title = maintenance?.title || 'Sistem Sedang Dalam Pemeliharaan';
  const message = maintenance?.message || 'Kami sedang memperbarui layanan. Silakan cek kembali beberapa saat lagi.';
  const estimatedEnd = maintenance?.estimatedEnd || '';
  const contactInfo = maintenance?.contactInfo || '';
  const schoolName = getSchoolName(appSettings);
  const appName = appSettings?.appName || 'KG2 School';
  const primaryColor = appSettings?.primaryColor || '#064e3b';
  const Page = preview ? 'div' : 'main';

  const handleRefresh = () => {
    setIsChecking(true);
    setTimeout(() => {
      window.location.reload();
    }, 500);
  };

  const [otp, setOtp] = useState('');
  const [otpRequired, setOtpRequired] = useState(false);
  const handleAdminLogin = async (e) => {
    e.preventDefault();
    if (!adminUsername || !adminPassword) {
      setLoginError('Silakan masukkan username dan password admin.');
      return;
    }
    setLoginError('');
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: adminUsername.trim(),
          password: adminPassword,
          role: 'admin',
          ...(otpRequired ? { otp: otp.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (data.ok && data.user?.sessionId) {
        const sessionPayload = data.user;
        writeSessionUser(sessionPayload);
        if (typeof onAdminLoginSuccess === 'function') {
          onAdminLoginSuccess(sessionPayload);
        } else {
          window.location.href = '/dashboard';
        }
      } else if (data.code === 'OTP_REQUIRED') {
        setOtp('');
        setOtpRequired(true);
      } else {
        setOtp('');
        setLoginError(data.error || 'Gagal masuk. Pastikan akun memiliki hak akses Administrator.');
      }
    } catch (err) {
      console.error('Admin login error:', err);
      setLoginError('Gagal terhubung ke server autentikasi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Page
      className={`maintenance-page ${preview ? 'maintenance-preview' : 'min-h-dvh'}`}
      style={{ '--maintenance-accent': primaryColor }}
    >
      <KaraSignalGame
        title={title}
        message={message}
        estimatedEnd={estimatedEnd}
        contactInfo={contactInfo}
        appName={appName}
        schoolName={schoolName}
        preview={preview}
        isChecking={isChecking}
        onCheckStatus={handleRefresh}
        onOpenAdmin={() => setShowLoginModal(true)}
      />

      <dialog
        ref={dialogRef}
        aria-labelledby="maintenance-admin-title"
        onCancel={(event) => {
          event.preventDefault();
          closeLogin();
        }}
        className="maintenance-dialog m-auto w-[calc(100%-2rem)] max-w-sm rounded-[var(--ui-radius-card)] p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="maintenance-admin-title" className="text-lg font-extrabold tracking-tight text-[#e6f4da]">
            Masuk Admin
          </h2>
          <button
            type="button"
            onClick={closeLogin}
            disabled={isSubmitting}
            aria-label="Tutup dialog"
            className="rounded-[var(--ui-radius-control)] p-2 text-[#c3d7bf] hover:bg-[#28463a] hover:text-[#e6f4da]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {loginError && (
          <p role="alert" className="mb-4 rounded-xl border border-rose-400/40 bg-rose-950/70 p-3 text-sm text-rose-200">
            {loginError}
          </p>
        )}
        <form onSubmit={handleAdminLogin} className="space-y-4">
          <label className="grid gap-1.5 text-sm font-semibold text-[#c3d7bf]">
            Username admin
            <input
              name="username"
              autoComplete="username"
              required
              value={adminUsername}
              onChange={(event) => setAdminUsername(event.target.value)}
              className="rounded-[var(--ui-radius-control)] border border-[#4c6958] bg-[#162d24] px-3 py-2.5 text-[#e6f4da] placeholder:text-[#7c9c87] focus:border-[#d4ec9e] focus:outline-none"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-[#c3d7bf]">
            Kata sandi
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={adminPassword}
              onChange={(event) => setAdminPassword(event.target.value)}
              className="rounded-[var(--ui-radius-control)] border border-[#4c6958] bg-[#162d24] px-3 py-2.5 text-[#e6f4da] placeholder:text-[#7c9c87] focus:border-[#d4ec9e] focus:outline-none"
            />
          </label>
          {otpRequired && (
            <label className="grid gap-1.5 text-sm font-semibold text-[#c3d7bf]">
              Kode autentikator
              <input
                name="otp"
                autoComplete="one-time-code"
                required
                autoFocus
                maxLength={12}
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                className="rounded-[var(--ui-radius-control)] border border-[#4c6958] bg-[#162d24] px-3 py-2.5 text-[#e6f4da] placeholder:text-[#7c9c87] focus:border-[#d4ec9e] focus:outline-none"
              />
            </label>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="kara-dialog-submit w-full rounded-[var(--ui-radius-control)] px-4 py-2.5 text-sm font-extrabold disabled:opacity-60"
          >
            {isSubmitting ? 'Memverifikasi…' : 'Masuk ke Panel Admin'}
          </button>
        </form>
      </dialog>
    </Page>
  );
}
