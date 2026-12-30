import { useRef, useState } from 'react';
import { AlertCircle, RefreshCw } from '../ui/publicIconComponents.js';
import KaraPeek from '../landing/KaraPeek.jsx';
import { LdIcon } from '../landing/LandingLoginCard.jsx';
import '../landing/lanyardCard.css';
import '../landing/accessCard.css';
import './globalMaintenance.css';
import { getSchoolName } from '../../utils/schoolIdentity.js';
import KaraSignalGame from './KaraSignalGame.jsx';
import { writeSessionUser } from '../../utils/browserSession.js';

/**
 * Halaman pemeliharaan: kartu lanyard berisi info (atau form masuk admin)
 * di samping papan tulis dengan mini-game Kara. Tata letak mengikuti lebar
 * wadahnya, karena juga dipakai sebagai pratinjau di panel admin.
 */
export default function GlobalMaintenancePage({ maintenance, appSettings, onAdminLoginSuccess, preview = false }) {
  const [showLogin, setShowLogin] = useState(false);
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [errorPulse, setErrorPulse] = useState(0);
  const lanyardRef = useRef(null);

  function closeLogin() {
    if (isSubmitting) return;
    setShowLogin(false);
    setAdminPassword('');
    setOtp('');
    setOtpRequired(false);
    setLoginError('');
    setPasswordFocused(false);
  }

  function failLogin(message) {
    setLoginError(message);
    setErrorPulse((n) => n + 1);
    const lanyard = lanyardRef.current;
    if (!lanyard) return;
    lanyard.classList.remove('is-error');
    void lanyard.offsetWidth;
    lanyard.classList.add('is-error');
  }

  const title = maintenance?.title || 'Sistem Sedang Dalam Pemeliharaan';
  const message = maintenance?.message || 'Kami sedang memperbarui layanan. Silakan cek kembali beberapa saat lagi.';
  const estimatedEnd = maintenance?.estimatedEnd || '';
  const contactInfo = maintenance?.contactInfo || '';
  const schoolName = getSchoolName(appSettings);
  const appName = appSettings?.appName || 'KG2 School';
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
      failLogin('Silakan masukkan username dan password admin.');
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
        failLogin(data.error || 'Gagal masuk. Pastikan akun memiliki hak akses Administrator.');
      }
    } catch (err) {
      console.error('Admin login error:', err);
      failLogin('Gagal terhubung ke server autentikasi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const karaMood = loginError ? 'kara-kaget' : showLogin ? 'kara-senyum' : 'kara-penasaran';

  return (
    <Page className={`ka-scope mt-page${preview ? ' is-preview' : ''}`}>
      <div className="mt-layout">
        <div className="mt-side">
          <div ref={lanyardRef} className="ka-lanyard ka-hang motion-keep">
            <div className="ka-strap" aria-hidden="true" />
            <div className="ka-clip" aria-hidden="true" />
            <div className="ka-card">
              <span className="ka-slot" aria-hidden="true" />
              <div className="ka-head">
                <div className="ka-kind">{showLogin ? 'KARTU ADMIN' : 'PEMBERITAHUAN'}</div>
                <div className="ka-title">{showLogin ? 'Masuk admin' : 'Pemeliharaan'}</div>
              </div>
              <div className="ka-photo">
                <KaraPeek mood={karaMood} cover={showLogin && passwordFocused && !loginError} fx={loginError ? 'error' : null} fxKey={errorPulse} />
              </div>

              {showLogin ? (
                <form className="ka-body" onSubmit={handleAdminLogin} noValidate>
                  <p className="ka-hello">{otpRequired ? 'Buka aplikasi autentikator, lalu ketik kodenya.' : 'Khusus admin selama pemeliharaan.'}</p>
                  {loginError && <div className="ka-err" role="alert"><AlertCircle size={15} className="mt-0.5 shrink-0" /><span>{loginError}</span></div>}
                  {otpRequired ? (
                    <label className="ka-field">
                      <span className="ka-label">Kode autentikator</span>
                      <span className="ka-input plain"><input key="otp" name="otp" className="ka-otp" autoComplete="one-time-code" autoFocus maxLength={12} placeholder="000000" value={otp} onChange={(e) => { setOtp(e.target.value); setLoginError(''); }} /></span>
                    </label>
                  ) : (
                    <>
                      <label className="ka-field">
                        <span className="ka-label">Username admin</span>
                        <span className="ka-input"><LdIcon name="user" className="ka-ic" /><input name="username" autoComplete="username" autoCapitalize="none" spellCheck="false" autoFocus value={adminUsername} onChange={(e) => { setAdminUsername(e.target.value); setLoginError(''); }} /></span>
                      </label>
                      <label className="ka-field">
                        <span className="ka-label">Kata sandi</span>
                        <span className="ka-input"><LdIcon name="lock" className="ka-ic" /><input name="password" type="password" autoComplete="current-password" value={adminPassword} onFocus={() => setPasswordFocused(true)} onBlur={() => setPasswordFocused(false)} onChange={(e) => { setAdminPassword(e.target.value); setLoginError(''); }} /></span>
                      </label>
                    </>
                  )}
                  <button type="submit" className="ka-go" disabled={isSubmitting || (otpRequired && !otp.trim())}>
                    <span>{isSubmitting ? 'Memeriksa…' : otpRequired ? 'Verifikasi' : 'Masuk'}</span>
                    <span className="ka-arr">{isSubmitting ? <span className="ka-spin" /> : <LdIcon name="arrow" />}</span>
                  </button>
                  <button type="button" className="ka-ghost" onClick={closeLogin} disabled={isSubmitting}>Kembali</button>
                </form>
              ) : (
                <div className="ka-body">
                  <h1 className="mt-title">{title}</h1>
                  <p className="mt-message">{message}</p>
                  {(estimatedEnd || contactInfo) && (
                    <dl className="mt-facts">
                      {estimatedEnd && <div><dt>Perkiraan selesai</dt><dd>{estimatedEnd}</dd></div>}
                      {contactInfo && <div><dt>Kontak</dt><dd>{contactInfo}</dd></div>}
                    </dl>
                  )}
                  <button type="button" className="ka-go" onClick={handleRefresh} disabled={preview || isChecking} aria-busy={isChecking}>
                    <span>{isChecking ? 'Memeriksa…' : 'Cek apakah sudah selesai'}</span>
                    <span className="ka-arr">{isChecking ? <span className="ka-spin" /> : <RefreshCw size={18} aria-hidden="true" />}</span>
                  </button>
                  <button type="button" className="ka-ghost" onClick={() => setShowLogin(true)} disabled={preview}>Masuk sebagai admin</button>
                </div>
              )}

              <div className="ka-foot">
                <span>{appName} · {schoolName}</span>
                <span className="ka-barcode" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
        <KaraSignalGame preview={preview} />
      </div>
    </Page>
  );
}
