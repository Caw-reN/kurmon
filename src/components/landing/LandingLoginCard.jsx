import { useEffect, useRef, useState } from 'react';
import { DEFAULT_PASSWORD_TICKET_KEY, loginViaServer } from '../../utils/authApi.js';
import { writeSessionUser } from '../../utils/browserSession.js';
import KaraPeek from './KaraPeek.jsx';
import LoginSuccessOverlay, { firstName } from './LoginSuccessOverlay.jsx';
import './landingDesktop.css';
import './lanyardCard.css';
import './accessCard.css';

const ICON_PATHS = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M3 3l18 18" /><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
  arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
  check: <path d="m5 12 5 5L20 7" />,
  cap: <><path d="M2 9l10-5 10 5-10 5Z" /><path d="M6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" /></>,
  brief: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M3 13h18" /></>,
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />,
};

export function LdIcon({ name, className = '' }) {
  return (
    <svg className={`ld-icon ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name]}
    </svg>
  );
}

// Satu pintu login untuk semua akun: server mengenali peran (siswa/guru/staf) dari ID-nya.
const ID_FIELD = 'NIS / Kode guru / Username';
const ID_PLACEHOLDER = 'Contoh: 2324101 atau G-017';
const LOGIN_SUB = 'Untuk siswa, guru, dan staf.';

/**
 * Kartu login di banner landing desktop, bentuknya sama dengan Kartu Akses di /dashboard. Kara:
 * penasaran saat mengisi ID, menutup mata dengan sayap saat mengisi sandi,
 * kaget saat isian kosong/salah, dan gembira saat berhasil masuk.
 */
export default function LandingLoginCard({ onForgotPassword, helpLink }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState('idle'); // idle | loading | ok
  const [error, setError] = useState('');
  const [otp, setOtp] = useState('');
  const [otpRequired, setOtpRequired] = useState(false);
  const [errField, setErrField] = useState(null);
  const [kara, setKara] = useState('kara-senyum');
  const [coverEyes, setCoverEyes] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [fx, setFx] = useState(null); // null | 'error' | 'success'
  const [welcomeName, setWelcomeName] = useState('');
  const formRef = useRef(null);
  const cardRef = useRef(null);
  const idRef = useRef(null);
  const pwRef = useRef(null);

  useEffect(() => {
    // Ulang animasi ayun tanpa me-remount form (fokus input tetap terjaga).
    const lanyard = cardRef.current?.parentElement;
    if (!shakeKey || !lanyard) return;
    lanyard.classList.remove('is-error');
    void lanyard.offsetWidth;
    lanyard.classList.add('is-error');
  }, [shakeKey]);

  const fail = (message, field) => {
    setError(message);
    setErrField(field);
    setCoverEyes(false);
    setKara('kara-kaget');
    setFx('error');
    setShakeKey((k) => k + 1);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (status !== 'idle') return;
    const user = username.trim();
    if (!user || !password) {
      fail(`${!user ? 'NIS / kode / username' : 'Kata sandi'} wajib diisi.`, !user ? 'id' : 'pw');
      (!user ? idRef : pwRef).current?.focus();
      return;
    }
    setError('');
    setErrField(null);
    setCoverEyes(false);
    setFx(null);
    setStatus('loading');
    try {
      const result = await loginViaServer({ username: user, password, otp: otpRequired ? otp.trim() : '' });
      if (result?.code === 'OTP_REQUIRED') {
        setStatus('idle');
        setOtp('');
        setOtpRequired(true);
        setKara('kara-senyum');
        return;
      }
      if (result?.code === 'DEFAULT_PASSWORD') {
        // Penjelasan dan form nomor kontak ada di halaman login penuh.
        sessionStorage.setItem(DEFAULT_PASSWORD_TICKET_KEY, result.ticket || '');
        window.location.assign('/dashboard');
        return;
      }
      if (!result?.ok || !result.user?.sessionId) {
        setStatus('idle');
        fail('Username atau kata sandi salah.', 'pw');
        return;
      }
      writeSessionUser(result.user);
      setStatus('ok');
      setFx('success');
      setWelcomeName(firstName(result.user));
      setKara('kara-gembira');
      // Beri waktu animasi sukses tampil sebelum pindah halaman.
      window.setTimeout(() => {
        window.location.replace(result.user.role === 'siswa' ? '/student' : '/dashboard');
      }, 1500);
    } catch (err) {
      setStatus('idle');
      setOtp('');
      fail(err?.status === 401 && !otpRequired
        ? 'Username atau kata sandi salah. Silakan periksa kembali.'
        : err?.message || 'Tidak bisa terhubung ke server. Silakan coba lagi.', 'pw');
    }
  };

  const handleBlur = () => {
    // Tunggu fokus berpindah dulu: kalau keluar dari kartu, Kara kembali tersenyum.
    window.setTimeout(() => {
      const inside = formRef.current?.contains(document.activeElement);
      if (document.activeElement !== pwRef.current) setCoverEyes(false);
      if (!inside && status === 'idle') setKara('kara-senyum');
    }, 0);
  };

  const hello = error || (otpRequired ? 'Buka aplikasi autentikator, lalu ketik kodenya.' : LOGIN_SUB);

  return (
    <div className="ld-root ka-scope ld-access motion-keep">
      <div className="ka-lanyard ka-hang">
        <div className="ka-strap" aria-hidden="true" />
        <div className="ka-clip" aria-hidden="true" />
        <div ref={cardRef} className={`ka-card${status === 'ok' ? ' is-success' : ''}`}>
          <span className="ka-slot" aria-hidden="true" />
          {status === 'ok' && <LoginSuccessOverlay name={welcomeName} />}

          <div className="ka-head">
            <div className="ka-kind">KARTU AKSES</div>
            <h2 className="ka-title">Masuk KG2 School</h2>
          </div>
          <div className="ka-photo">
            <KaraPeek mood={kara} cover={coverEyes} peek={showPassword} fx={fx} fxKey={shakeKey} />
          </div>

          <form ref={formRef} onSubmit={handleSubmit} noValidate aria-label="Masuk ke portal sekolah">
            <div className="ka-body">
              <p className={`ka-hello${error ? ' is-error' : ''}`} role={error ? 'alert' : undefined}><span key={hello}>{hello}</span></p>

              {otpRequired ? (
                <label className="ka-field">
                  <span className="ka-label">Kode autentikator</span>
                  <span className="ka-input plain">
                    <input className="ka-otp" value={otp} onChange={(e) => { setOtp(e.target.value); setError(''); }} placeholder="000000" autoComplete="one-time-code" maxLength={12} autoFocus />
                  </span>
                </label>
              ) : (
                <>
                  <label className="ka-field">
                    <span className="ka-label">{ID_FIELD}</span>
                    <span className={`ka-input${errField === 'id' ? ' is-error' : ''}`}>
                      <LdIcon name="user" className="ka-ic" />
                      <input
                        ref={idRef}
                        value={username}
                        onChange={(e) => { setUsername(e.target.value); if (errField) { setErrField(null); setError(''); } }}
                        onFocus={() => { setCoverEyes(false); setKara('kara-penasaran'); }}
                        onBlur={handleBlur}
                        placeholder={ID_PLACEHOLDER}
                        aria-invalid={errField === 'id' || undefined}
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck="false"
                        maxLength={80}
                      />
                    </span>
                  </label>

                  <label className="ka-field">
                    <span className="ka-label">Kata sandi</span>
                    <span className={`ka-input${errField === 'pw' ? ' is-error' : ''}`}>
                      <LdIcon name="lock" className="ka-ic" />
                      <input
                        ref={pwRef}
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => { setPassword(e.target.value); if (errField) { setErrField(null); setError(''); } }}
                        onFocus={() => { setKara('kara-senyum'); setCoverEyes(true); }}
                        onBlur={handleBlur}
                        placeholder="••••••••"
                        aria-invalid={errField === 'pw' || undefined}
                        autoComplete="current-password"
                        maxLength={128}
                      />
                      <button
                        type="button"
                        className="ka-eye"
                        title={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                        aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setShowPassword((v) => !v)}
                      >
                        <LdIcon name={showPassword ? 'eyeOff' : 'eye'} />
                      </button>
                    </span>
                  </label>
                </>
              )}

              <button type="submit" className="ka-go" disabled={status !== 'idle' || (otpRequired && !otp.trim())}>
                <span>{status === 'loading' ? 'Memeriksa…' : status === 'ok' ? 'Berhasil masuk' : otpRequired ? 'Verifikasi' : 'Masuk'}</span>
                <span className="ka-arr">{status === 'loading' ? <span className="ka-spin" /> : <LdIcon name={status === 'ok' ? 'check' : 'arrow'} />}</span>
              </button>

              <div className="ka-row">
                {otpRequired ? (
                  <button type="button" className="ka-link" onClick={() => { setOtpRequired(false); setOtp(''); setPassword(''); setError(''); setErrField(null); }}>Kembali</button>
                ) : (
                  <button type="button" className="ka-link" onClick={onForgotPassword}>Lupa sandi?</button>
                )}
                {helpLink && <a className="ka-link" href={helpLink} target="_blank" rel="noopener noreferrer">Hubungi admin</a>}
              </div>
            </div>
          </form>

          <div className="ka-foot">
            <span>SMK Karya Guna 2</span>
            <span className="ka-barcode" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  );
}
