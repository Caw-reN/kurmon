import { useEffect, useRef, useState } from 'react';
import { loginViaServer } from '../../utils/authApi.js';
import { writeSessionUser } from '../../utils/browserSession.js';
import './landingDesktop.css';

const MASKOT = '/maskot/05-Ekspresi/';
const KARA_IMAGES = ['kara-senyum', 'kara-penasaran', 'kara-kaget', 'kara-gembira'];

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

const TABS = [
  { key: 'siswa', label: 'Siswa', icon: 'cap', field: 'NIS', placeholder: 'Contoh: 2324101', sub: 'Masuk pakai NIS dan kata sandimu.' },
  { key: 'guru', label: 'Guru & Staf', icon: 'brief', field: 'Kode guru / NIP', placeholder: 'Contoh: G-017', sub: 'Masuk pakai kode guru, NIP, atau username staf.' },
];

/**
 * Kartu login inline di banner landing desktop. Kara mengintip dari atas kartu:
 * penasaran saat mengisi ID, menutup mata dengan sayap saat mengisi sandi,
 * kaget saat isian kosong/salah, dan gembira saat berhasil masuk.
 */
export default function LandingLoginCard({ onForgotPassword, helpLink, buttonColor }) {
  const [tab, setTab] = useState(0);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState('idle'); // idle | loading | ok
  const [error, setError] = useState('');
  const [errField, setErrField] = useState(null);
  const [kara, setKara] = useState('kara-senyum');
  const [coverEyes, setCoverEyes] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [swapKey, setSwapKey] = useState(0);
  const formRef = useRef(null);
  const idRef = useRef(null);
  const pwRef = useRef(null);
  const active = TABS[tab];

  useEffect(() => {
    // Muat semua ekspresi lebih awal agar pergantian wajah Kara tidak berkedip.
    KARA_IMAGES.forEach((name) => { const img = new Image(); img.src = `${MASKOT}${name}.svg`; });
  }, []);

  const karaRef = useRef('kara-senyum');
  const changeKara = (name) => {
    if (karaRef.current === name) return;
    karaRef.current = name;
    setKara(name);
    setSwapKey((k) => k + 1);
  };

  useEffect(() => {
    // Ulang animasi getar tanpa me-remount form (fokus input tetap terjaga).
    const form = formRef.current;
    if (!shakeKey || !form) return;
    form.classList.remove('shake');
    void form.offsetWidth;
    form.classList.add('shake');
  }, [shakeKey]);

  const fail = (message, field) => {
    setError(message);
    setErrField(field);
    setCoverEyes(false);
    changeKara('kara-kaget');
    setShakeKey((k) => k + 1);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (status !== 'idle') return;
    const user = username.trim();
    if (!user || !password) {
      fail(`${!user ? active.field : 'Kata sandi'} wajib diisi.`, !user ? 'id' : 'pw');
      (!user ? idRef : pwRef).current?.focus();
      return;
    }
    setError('');
    setErrField(null);
    setCoverEyes(false);
    setStatus('loading');
    try {
      const result = await loginViaServer({ username: user, password });
      if (!result?.ok || !result.user?.sessionId) {
        setStatus('idle');
        fail('Username atau kata sandi salah.', 'pw');
        return;
      }
      writeSessionUser(result.user);
      setStatus('ok');
      changeKara('kara-gembira');
      window.location.replace(result.user.role === 'siswa' ? '/student' : '/dashboard');
    } catch (err) {
      setStatus('idle');
      fail(err?.status === 401
        ? 'Username atau kata sandi salah. Silakan periksa kembali.'
        : err?.message || 'Tidak bisa terhubung ke server. Silakan coba lagi.', 'pw');
    }
  };

  const handleBlur = () => {
    // Tunggu fokus berpindah dulu: kalau keluar dari kartu, Kara kembali tersenyum.
    window.setTimeout(() => {
      const inside = formRef.current?.contains(document.activeElement);
      if (document.activeElement !== pwRef.current) setCoverEyes(false);
      if (!inside && status === 'idle') changeKara('kara-senyum');
    }, 0);
  };

  const subtitle = status === 'ok' ? 'Mengarahkan ke dashboard…' : active.sub;
  const btnStyle = buttonColor && status !== 'ok' ? { backgroundColor: buttonColor } : undefined;

  return (
    <div className="ld-root ld-login-wrap motion-keep">
      <div className={`ld-kara-peek${coverEyes ? ' cover' : ''}${coverEyes && showPassword ? ' peek' : ''}`} aria-hidden="true">
        <div key={swapKey} className={`ld-kara-head${swapKey ? ' swap' : ''}`}>
          <img src={`${MASKOT}${kara}.svg`} alt="" draggable="false" />
          <span className="ld-wing l" />
          <span className="ld-wing r" />
        </div>
      </div>

      <form
        ref={formRef}
        className="ld-login"
        onSubmit={handleSubmit}
        noValidate
        aria-label="Masuk ke portal sekolah"
      >
        <h2 className="ld-st" style={{ '--i': 0 }}>Masuk</h2>
        <div className="ld-sub ld-st" style={{ '--i': 1 }}><span key={subtitle}>{subtitle}</span></div>

        <div className="ld-tabs ld-st" style={{ '--i': 2 }} role="tablist" aria-label="Jenis akun" data-i={tab}>
          <span className="ld-pill" />
          {TABS.map((item, index) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === index}
              className={tab === index ? 'on' : ''}
              onClick={() => { setTab(index); setError(''); setErrField(null); idRef.current?.focus(); }}
            >
              <LdIcon name={item.icon} />{item.label}
            </button>
          ))}
        </div>

        <label className={`ld-field ld-st${errField === 'id' ? ' err' : ''}`} style={{ '--i': 3 }}>
          <span className="ld-label"><em key={active.field}>{active.field}</em></span>
          <span className="ld-box">
            <LdIcon name="user" />
            <input
              ref={idRef}
              value={username}
              onChange={(e) => { setUsername(e.target.value); if (errField) { setErrField(null); setError(''); } }}
              onFocus={() => { setCoverEyes(false); changeKara('kara-penasaran'); }}
              onBlur={handleBlur}
              placeholder={active.placeholder}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck="false"
              maxLength={80}
            />
          </span>
        </label>

        <label className={`ld-field ld-st${errField === 'pw' ? ' err' : ''}`} style={{ '--i': 4 }}>
          <span className="ld-label">Kata sandi</span>
          <span className="ld-box">
            <LdIcon name="lock" />
            <input
              ref={pwRef}
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => { setPassword(e.target.value); if (errField) { setErrField(null); setError(''); } }}
              onFocus={() => { changeKara('kara-senyum'); setCoverEyes(true); }}
              onBlur={handleBlur}
              placeholder="••••••••"
              autoComplete="current-password"
              maxLength={128}
            />
            <button
              type="button"
              className="ld-eye"
              title={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
              aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowPassword((v) => !v)}
            >
              <LdIcon name={showPassword ? 'eyeOff' : 'eye'} />
            </button>
          </span>
        </label>

        <div className={`ld-msg${error ? ' show' : ''}`} role="alert" aria-live="assertive">{error}</div>

        <button
          type="submit"
          className={`ld-btn-login ld-st${status === 'ok' ? ' ok' : ''}`}
          style={{ '--i': 5, ...btnStyle }}
          disabled={status !== 'idle'}
        >
          {status === 'loading' ? (
            <><span className="ld-spin" /><span>Memeriksa…</span></>
          ) : status === 'ok' ? (
            <><LdIcon name="check" /><span>Berhasil masuk</span></>
          ) : (
            <><span>Masuk ke Sistem</span><LdIcon name="arrow" className="ld-arr" /></>
          )}
        </button>

        <div className="ld-login-foot ld-st" style={{ '--i': 6 }}>
          <button type="button" onClick={onForgotPassword}>Lupa sandi?</button>
          {helpLink && (
            <a href={helpLink} target="_blank" rel="noopener noreferrer"><LdIcon name="chat" />Hubungi admin</a>
          )}
        </div>
      </form>
    </div>
  );
}
