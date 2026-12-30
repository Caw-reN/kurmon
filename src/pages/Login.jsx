import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, EyeOff, Eye, RefreshCw, CheckCircle2 } from '../components/ui/publicIconComponents.js';
import { CustomSelect } from '../components/CustomSelect.jsx';
import ThemeToggleButton from '../components/ui/ThemeToggleButton.jsx';
import { useDataStore } from '../store/useDataStore.js';
import { getDatabaseSnapshot } from '../utils/dataSource.js';
import KaraPeek from '../components/landing/KaraPeek.jsx';
import LoginSuccessOverlay, { firstName } from '../components/landing/LoginSuccessOverlay.jsx';
import SchoolBellStrip from '../components/landing/SchoolBellStrip.jsx';
import LoginWhiteboard from '../components/landing/LoginWhiteboard.jsx';
import '../components/landing/accessCard.css';

export default function Login({ 
  appSettings, username, setUsername, password, setPassword, showPassword, setShowPassword, rememberMe, setRememberMe,
  handleLogin, isLoggingIn, loginError, uiTheme, loginBrandTitle, loginSuccessUser = null
}) {
  const storeAppSettings = useDataStore((state) => state.appSettings);
  const effectiveAppSettings = {
    ...(getDatabaseSnapshot()?.appSettings || {}),
    ...(storeAppSettings || {}),
    ...(appSettings || {})
  };
  const resolvedLogoUrl = 
    effectiveAppSettings?.logoWebUrl || 
    effectiveAppSettings?.logoUrl || 
    getDatabaseSnapshot()?.appSettings?.logoWebUrl || 
    getDatabaseSnapshot()?.appSettings?.logoUrl || 
    "/logo-kg2.png";
  const [viewMode, setViewMode] = React.useState("login"); // "login" | "forgot"
  const [forgotRole, setForgotRole] = React.useState("guru");
  const [forgotUsername, setForgotUsername] = React.useState("");
  const [forgotWhatsapp, setForgotWhatsapp] = React.useState("");
  const [forgotSuccess, setForgotSuccess] = React.useState(false);
  const [forgotError, setForgotError] = React.useState(null);
  const [forgotMessage, setForgotMessage] = React.useState("");
  const [otpChallengeId, setOtpChallengeId] = React.useState(""); // terisi = menunggu kode dari WhatsApp
  const [otpCode, setOtpCode] = React.useState("");
  const [forgotBusy, setForgotBusy] = React.useState(false);
  const [captchaAnswer, setCaptchaAnswer] = React.useState("");
  // FE-MINOR-C FIX: Tambah deklarasi state captcha yang hilang — sebelumnya
  // captcha.id diakses di handleForgotSubmit tanpa useState yang sesuai → ReferenceError
  const [captcha, setCaptcha] = React.useState({ id: '', question: '' });

  // Ekspresi Kara mengikuti isian: penasaran saat isi ID, tutup mata saat isi sandi, kaget saat gagal.
  const [focusField, setFocusField] = React.useState(null);
  const [errorMood, setErrorMood] = React.useState(false);
  const [seenError, setSeenError] = React.useState(loginError);
  const [errorPulse, setErrorPulse] = React.useState(0);
  if (seenError !== loginError) {
    setSeenError(loginError);
    if (loginError) { setErrorMood(true); setErrorPulse((n) => n + 1); }
  }
  const handleFieldFocus = (event) => {
    const id = event.target?.id;
    setErrorMood(false);
    setFocusField(id === 'portal-password' ? 'password' : id === 'portal-username' ? 'username' : null);
  };
  const handleFieldBlur = () => setFocusField(null);
  const karaMood = loginSuccessUser ? 'kara-gembira'
    : viewMode === 'forgot' ? 'kara-berpikir'
    : errorMood ? 'kara-kaget'
    : isLoggingIn ? 'kara-gembira'
    : focusField === 'username' ? 'kara-penasaran'
    : 'kara-senyum';
  
  const fetchCaptcha = async () => {
    try {
      const res = await fetch("/api/auth/captcha");
      const data = await res.json();
      if (data.ok) {
        setCaptcha({ id: data.id, question: data.question });
        setCaptchaAnswer("");
      }
    } catch (e) {
      console.error(e);
    }
  };

  React.useEffect(() => {
    if (viewMode === "forgot") fetchCaptcha();
  }, [viewMode]);

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setForgotError(null);
    setForgotMessage("");
    if (!forgotUsername.trim() || !forgotWhatsapp.trim() || !captchaAnswer.trim()) {
      setForgotError("Harap isi semua kolom termasuk captcha!");
      return;
    }
    if (forgotBusy) return;
    setForgotBusy(true);
    try {
      const response = await fetch("/api/auth/forgot-password-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: forgotRole,
          username: forgotUsername.trim(),
          whatsapp: forgotWhatsapp.trim(),
          captchaId: captcha.id,
          captchaAnswer: captchaAnswer.trim()
        })
      });
      const data = await response.json();
      if (!data.ok) {
        setForgotError(data.message || "Validasi gagal.");
        fetchCaptcha();
        return;
      }
      setForgotMessage(data.message);
      setCaptchaAnswer("");
      if (data.otpRequired) {
        setOtpCode("");
        setOtpChallengeId(data.challengeId);
        return;
      }
      setForgotSuccess(true);
      setForgotUsername("");
      setForgotWhatsapp("");
    } catch (err) {
      console.error(err);
      setForgotError("Terjadi kesalahan sistem saat mengirimkan permintaan.");
      fetchCaptcha();
    } finally {
      setForgotBusy(false);
    }
  };

  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    if (forgotBusy) return;
    setForgotError(null);
    setForgotBusy(true);
    try {
      const response = await fetch("/api/auth/forgot-password-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: otpChallengeId, code: otpCode })
      });
      const data = await response.json();
      if (!data.ok) {
        setForgotError(data.message || "Kode belum cocok.");
        setOtpCode("");
        return;
      }
      setForgotMessage(data.message);
      setForgotSuccess(true);
      setOtpChallengeId("");
      setOtpCode("");
      setForgotUsername("");
      setForgotWhatsapp("");
    } catch (err) {
      console.error(err);
      setForgotError("Terjadi kesalahan sistem saat memeriksa kode.");
    } finally {
      setForgotBusy(false);
    }
  };

  const restartForgot = () => {
    setOtpChallengeId("");
    setOtpCode("");
    setForgotError(null);
    fetchCaptcha();
  };

  const appName = effectiveAppSettings.appName || 'KG2 School';
  const contactDigits = String(effectiveAppSettings?.contactPhone || '').replace(/\D/g, '');
  const helpLink = contactDigits
    ? `https://wa.me/${contactDigits.startsWith('0') ? `62${contactDigits.slice(1)}` : contactDigits}?text=${encodeURIComponent(`Halo Admin, saya butuh bantuan masuk ke ${appName}.`)}`
    : null;

  // Kartu bergoyang di talinya saat gagal; terangkat keluar layar saat berhasil.
  const lanyardRef = React.useRef(null);
  React.useEffect(() => {
    const el = lanyardRef.current;
    if (!errorPulse || !el) return;
    el.classList.remove('is-error');
    void el.offsetWidth;
    el.classList.add('is-error');
  }, [errorPulse]);
  // Panjang tali menyesuaikan tinggi layar supaya kartu selalu tepat di tengah.
  const strapRef = React.useRef(null);
  const cardRef = React.useRef(null);
  React.useLayoutEffect(() => {
    const strap = strapRef.current;
    const card = cardRef.current;
    const lanyard = lanyardRef.current;
    if (!strap || !card || !lanyard) return undefined;
    const fit = () => {
      const desktop = window.matchMedia('(min-width: 900px)').matches;
      const viewH = window.innerHeight - (desktop ? 36 : 0);
      const gap = card.offsetTop - (strap.offsetTop + strap.offsetHeight);
      const want = (viewH - card.offsetHeight) / 2 - lanyard.offsetTop - strap.offsetTop - gap;
      strap.style.height = `${Math.round(Math.min(Math.max(want, desktop ? 40 : 54), 560))}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(card);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, []);
  const [leaving, setLeaving] = React.useState(false);
  React.useEffect(() => {
    if (!loginSuccessUser) return undefined;
    const t = window.setTimeout(() => setLeaving(true), 1050);
    return () => window.clearTimeout(t);
  }, [loginSuccessUser]);

  const hello = viewMode === 'forgot'
    ? (otpChallengeId ? 'Cek WhatsApp-mu, lalu ketik kodenya di sini.' : 'Tenang, isi data di bawah. Admin akan bantu reset sandimu.')
    : errorMood ? 'Hmm, ada yang belum cocok. Coba cek lagi ya.'
    : isLoggingIn ? 'Sebentar, Kara cek kartumu…'
    : focusField === 'password' ? 'Sst… Kara tutup mata dulu. Ketik sandimu ya.'
    : focusField === 'username' ? 'Halo! Siapa nih yang datang?'
    : 'Siswa, guru, dan staf masuk lewat sini.';

  const icon = {
    user: <svg className="ka-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>,
    lock: <svg className="ka-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>,
    phone: <svg className="ka-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></svg>,
    arrow: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>,
  };

  // Sapaan sesuai waktu sekolah (WIB).
  const greeting = (() => {
    const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    if (hour < 11) return 'Selamat pagi';
    if (hour < 15) return 'Selamat siang';
    if (hour < 18) return 'Selamat sore';
    return 'Selamat malam';
  })();
  const quickLinks = [
    ['/jadwal', 'Jadwal'],
    ['/denah', 'Denah'],
    ['/kalender', 'Kalender'],
    ['/materi-ajar', 'Materi'],
  ];

  const copyright = (() => {
    const ft = (appSettings?.footerText || '').trim();
    if (ft) return /^\d{4}$/.test(ft) ? `© ${ft} ${loginBrandTitle}` : ft;
    return `© ${new Date().getFullYear()} ${loginBrandTitle}`;
  })();

  return (
    <div className="ka-page ld-root font-sans dark:bg-[#09090B]" style={uiTheme}>
      <div className="ka-layout">

        {/* Papan tulis interaktif + papan bel (desktop) */}
        <aside className="ka-aside">
          <LoginWhiteboard>
            <Link to="/" className="ka-brand">
              <img src={resolvedLogoUrl} alt="" onError={(e) => { if (!e.currentTarget.src.endsWith('/logo-kg2.png')) e.currentTarget.src = '/logo-kg2.png'; }} />
              <span><b>{appName}</b><small>{loginBrandTitle}</small></span>
            </Link>
            <div className="ka-wb-bottom">
              <p className="ka-greet">{greeting}, warga {appName}!</p>
              <h2>Satu kartu,<br /><span>semua akses.</span></h2>
              <SchoolBellStrip variant="board" />
            </div>
          </LoginWhiteboard>
        </aside>

        <main className="ka-main">
          <div className="ka-topbar">
            <Link to="/" className="ka-chip ka-back" aria-label="Kembali ke beranda">←</Link>
            <span className="ml-auto flex items-center gap-2">
              {helpLink && <a href={helpLink} target="_blank" rel="noopener noreferrer" className="ka-chip">Butuh bantuan?</a>}
              <ThemeToggleButton size={16} className="w-9 h-9 rounded-xl shadow-xs" />
            </span>
          </div>

          <div className="ka-deco" aria-hidden="true"><span className="ka-watermark">KG2</span></div>

          <div ref={lanyardRef} className={`ka-lanyard motion-keep${leaving ? ' is-leaving' : ''}`}>
            <div ref={strapRef} className="ka-strap" aria-hidden="true" />
            <div className="ka-clip" aria-hidden="true" />
            <div ref={cardRef} className={`ka-card${loginSuccessUser ? ' is-success' : ''}`}>
              <span className="ka-slot" aria-hidden="true" />
              {loginSuccessUser && <LoginSuccessOverlay name={firstName(loginSuccessUser)} />}

              <div className="ka-head">
                <div className="ka-kind">KARTU AKSES</div>
                <h1 className="ka-title">{viewMode === 'forgot' ? 'Lupa kata sandi' : `Masuk ${appName}`}</h1>
              </div>
              <div className="ka-photo">
                <KaraPeek mood={karaMood} cover={viewMode === 'login' && focusField === 'password' && !errorMood && !loginSuccessUser} peek={showPassword} fx={loginSuccessUser ? 'success' : errorMood ? 'error' : null} fxKey={errorPulse} />
              </div>

              <div className="ka-body">
                <p className="ka-hello"><span key={hello}>{hello}</span></p>

                {viewMode === 'forgot' ? (
                  forgotSuccess ? (
                    <div className="py-4 flex flex-col items-center gap-3 text-center">
                      <CheckCircle2 size={36} className="text-emerald-500" />
                      <div>
                        <h3 className="text-sm font-black mb-1">Permintaan terkirim!</h3>
                        <p className="text-xs leading-relaxed whitespace-pre-line text-[var(--ka-text-3)]">
                          {forgotMessage || 'Permintaan reset sandi Anda sudah diteruskan ke Administrator.'}
                        </p>
                      </div>
                      <button type="button" className="ka-ghost" onClick={() => { setForgotSuccess(false); setViewMode('login'); }}>Kembali ke login</button>
                    </div>
                  ) : otpChallengeId ? (
                    <form onSubmit={handleOtpSubmit} action="javascript:void(0);">
                      {forgotError ? (
                        <div className="ka-err" role="alert"><AlertCircle size={15} className="mt-0.5 shrink-0" /><span>{forgotError}</span></div>
                      ) : (
                        <p className="ka-note" role="status">{forgotMessage}</p>
                      )}
                      <label className="ka-field" htmlFor="forgot-otp">
                        <span className="ka-label">Kode dari WhatsApp</span>
                        <span className="ka-input plain"><input id="forgot-otp" className="ka-otp" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus value={otpCode} onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" /></span>
                      </label>
                      <p className="ka-note">Kode tidak masuk? Periksa lagi datanya, atau temui Admin langsung dengan kartu identitas.</p>
                      <button type="submit" className="ka-go" disabled={forgotBusy || otpCode.length !== 6}><span>{forgotBusy ? 'Memeriksa…' : 'Verifikasi kode'}</span><span className="ka-arr">{forgotBusy ? <span className="ka-spin" /> : icon.arrow}</span></button>
                      <button type="button" className="ka-ghost" onClick={restartForgot}>Ubah data / minta kode baru</button>
                    </form>
                  ) : (
                    <form onSubmit={handleForgotSubmit} action="javascript:void(0);">
                      {forgotError && (
                        <div className="ka-err" role="alert"><AlertCircle size={15} className="mt-0.5 shrink-0" /><span>{forgotError}</span></div>
                      )}
                      <div className="ka-field">
                        <span className="ka-label">Role Anda</span>
                        <CustomSelect
                          value={forgotRole}
                          onChange={(val) => setForgotRole(val)}
                          searchable={false}
                          options={[
                            { value: 'guru', label: 'Guru / Karyawan' },
                            { value: 'siswa', label: 'Siswa' },
                          ]}
                        />
                      </div>
                      <label className="ka-field">
                        <span className="ka-label">NIS / Kode guru / Username</span>
                        <span className="ka-input">{icon.user}<input type="text" required value={forgotUsername} onChange={(e) => setForgotUsername(e.target.value)} placeholder="Masukkan username atau kode" /></span>
                      </label>
                      <label className="ka-field">
                        <span className="ka-label">Nomor WhatsApp terdaftar</span>
                        <span className="ka-input">{icon.phone}<input type="tel" inputMode="tel" required value={forgotWhatsapp} onChange={(e) => setForgotWhatsapp(e.target.value)} placeholder="Contoh: 08123456789" /></span>
                      </label>
                      <div className="ka-field">
                        <span className="ka-label">Verifikasi</span>
                        <div className="ka-captcha">
                          <div className="q">{captcha.question || 'Memuat…'}</div>
                          <span className="ka-input plain"><input type="text" inputMode="numeric" required value={captchaAnswer} onChange={(e) => setCaptchaAnswer(e.target.value)} placeholder="Jawaban" aria-label="Jawaban captcha" /></span>
                          <button type="button" className="rf" onClick={fetchCaptcha} title="Segarkan captcha" aria-label="Segarkan captcha"><RefreshCw size={15} /></button>
                        </div>
                      </div>
                      <button type="submit" className="ka-go" disabled={forgotBusy}><span>{forgotBusy ? 'Mengirim…' : 'Kirim permintaan reset'}</span><span className="ka-arr">{forgotBusy ? <span className="ka-spin" /> : icon.arrow}</span></button>
                      <button type="button" className="ka-ghost" onClick={() => setViewMode('login')}>Batal, kembali ke login</button>
                    </form>
                  )
                ) : (
                  <form onSubmit={handleLogin} onFocus={handleFieldFocus} onBlur={handleFieldBlur} action="javascript:void(0);">
                    {loginError && (
                      <div key={errorPulse} className="ka-err" role="alert"><AlertCircle size={15} className="mt-0.5 shrink-0" /><span>{loginError}</span></div>
                    )}
                    <label className="ka-field" htmlFor="portal-username">
                      <span className="ka-label">NIS / Kode guru / Username</span>
                      <span className="ka-input">
                        {icon.user}
                        <input id="portal-username" autoComplete="username" autoCapitalize="none" spellCheck="false" type="text" required disabled={isLoggingIn || Boolean(loginSuccessUser)} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Contoh: 2324101 atau G-017" />
                      </span>
                    </label>
                    <label className="ka-field" htmlFor="portal-password">
                      <span className="ka-label">Kata sandi</span>
                      <span className="ka-input">
                        {icon.lock}
                        <input id="portal-password" autoComplete="current-password" type={showPassword ? 'text' : 'password'} required disabled={isLoggingIn || Boolean(loginSuccessUser)} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
                        <button type="button" className="ka-eye" onMouseDown={(e) => e.preventDefault()} onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}>
                          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </span>
                    </label>
                    <div className="ka-row">
                      <label className="ka-check"><input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />Ingat saya</label>
                      <button type="button" className="ka-link" onClick={() => setViewMode('forgot')}>Lupa sandi?</button>
                    </div>
                    <button type="submit" className="ka-go" disabled={isLoggingIn || Boolean(loginSuccessUser)}>
                      <span>{isLoggingIn ? 'Memeriksa…' : 'Masuk ke portal'}</span>
                      <span className="ka-arr">{isLoggingIn ? <span className="ka-spin" /> : icon.arrow}</span>
                    </button>
                  </form>
                )}
              </div>

              <div className="ka-foot">
                <span>{loginBrandTitle}</span>
                <span className="ka-barcode" aria-hidden="true" />
              </div>
            </div>
          </div>

          <nav className="ka-quick" aria-label="Layanan tanpa login">
            <span>Tanpa login:</span>
            {quickLinks.map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}
          </nav>

          <p className="ka-sub">
            <Link to="/">← Kembali ke beranda</Link><br />
            <span>{copyright}</span>
          </p>
        </main>
      </div>
    </div>
  );
}
