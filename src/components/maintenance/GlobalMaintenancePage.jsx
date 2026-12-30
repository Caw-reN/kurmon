import { useState } from 'react';
import { AlertCircle, Lock, RefreshCw, Wrench } from '../ui/publicIconComponents.js';
import '../landing/lanyardCard.css';
import '../landing/accessCard.css';
import './globalMaintenance.css';
import KaraSignalGame from './KaraSignalGame.jsx';
import { writeSessionUser } from '../../utils/browserSession.js';

export default function GlobalMaintenancePage({ maintenance, onAdminLoginSuccess, preview = false }) {
  const [showLogin, setShowLogin] = useState(false);
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpRequired, setOtpRequired] = useState(false);
  const [trustAvailable, setTrustAvailable] = useState(false);
  const [trustDevice, setTrustDevice] = useState(false);

  const title = maintenance?.title || 'Sistem sedang dalam pemeliharaan';
  const message = maintenance?.message || 'Kami sedang memperbarui layanan. Silakan cek kembali beberapa saat lagi.';
  const estimatedEnd = maintenance?.estimatedEnd;
  const contactInfo = maintenance?.contactInfo;
  const Page = preview ? 'div' : 'main';

  const closeLogin = () => {
    setShowLogin(false);
    setAdminPassword('');
    setOtp('');
    setOtpRequired(false);
    setTrustDevice(false);
    setLoginError('');
  };

  const handleAdminLogin = async (event) => {
    event.preventDefault();
    if (isSubmitting || preview) return;
    setLoginError('');
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: adminUsername.trim(),
          password: adminPassword,
          role: 'admin',
          ...(otpRequired ? { otp: otp.trim(), trustDevice: trustAvailable && trustDevice } : {}),
        }),
      });
      const data = await response.json();
      if (data.ok && data.user?.sessionId && ['admin', 'superadmin'].includes(data.user.role)) {
        writeSessionUser(data.user);
        if (onAdminLoginSuccess) onAdminLoginSuccess(data.user);
        else window.location.replace('/dashboard');
      } else if (data.code === 'OTP_REQUIRED') {
        setOtp('');
        setOtpRequired(true);
        setTrustAvailable(data.trustAvailable === true);
      } else {
        setOtp('');
        setLoginError(data.error || 'Masuk dengan akun Administrator.');
      }
    } catch {
      setLoginError('Gagal terhubung ke server autentikasi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Page className={`ka-scope mt-page${preview ? ' is-preview' : ''}`}>
      <div className="mt-layout">
        <header className="mt-sign">
          <span className="mt-sign-icon"><Wrench size={23} aria-hidden="true" /></span>
          <div>
            <h1 className="mt-title">{title}</h1>
            <p className="mt-message">{message}</p>
            {(estimatedEnd || contactInfo) && <dl className="mt-facts">
              {estimatedEnd && <div><dt>Perkiraan selesai</dt><dd>{estimatedEnd}</dd></div>}
              {contactInfo && <div><dt>Kontak</dt><dd>{contactInfo}</dd></div>}
            </dl>}
          </div>
        </header>

        <KaraSignalGame preview={preview} />

        <footer className="mt-controls">
          <button type="button" onClick={() => window.location.reload()} disabled={preview}><RefreshCw size={15} aria-hidden="true" /> Cek kembali</button>
          <button type="button" onClick={() => showLogin ? closeLogin() : setShowLogin(true)} disabled={preview || isSubmitting} aria-expanded={showLogin}>
            <Lock size={15} aria-hidden="true" /> {showLogin ? 'Tutup login admin' : 'Masuk sebagai admin'}
          </button>
        </footer>

        {showLogin && (
          <form className="mt-admin-form" aria-label="Masuk sebagai admin" onSubmit={handleAdminLogin}>
            {loginError && <p className="ka-err" role="alert"><AlertCircle size={15} aria-hidden="true" />{loginError}</p>}
            {otpRequired ? (
              <>
                <label className="ka-field"><span className="ka-label">Kode autentikator</span>
                  <span className="ka-input plain"><input autoComplete="one-time-code" autoFocus required maxLength={12} value={otp} onChange={e => setOtp(e.target.value)} /></span>
                </label>
                {trustAvailable && <label className="ka-note flex items-center gap-2"><input type="checkbox" checked={trustDevice} onChange={e => setTrustDevice(e.target.checked)} /> Percayai browser pribadi ini selama 14 hari</label>}
              </>
            ) : (
              <>
                <label className="ka-field"><span className="ka-label">Username admin</span>
                  <span className="ka-input plain"><input autoComplete="username" autoCapitalize="none" spellCheck="false" autoFocus required value={adminUsername} onChange={e => setAdminUsername(e.target.value)} /></span>
                </label>
                <label className="ka-field"><span className="ka-label">Kata sandi</span>
                  <span className="ka-input plain"><input type="password" autoComplete="current-password" required value={adminPassword} onChange={e => setAdminPassword(e.target.value)} /></span>
                </label>
              </>
            )}
            <button type="submit" className="ka-go" disabled={isSubmitting}>{isSubmitting ? 'Memeriksa…' : otpRequired ? 'Verifikasi' : 'Masuk'}</button>
          </form>
        )}
      </div>
    </Page>
  );
}
