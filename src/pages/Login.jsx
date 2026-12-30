import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, EyeOff, Eye, ArrowRight, RefreshCw, CheckCircle2 } from '../components/ui/publicIconComponents.js';
import { Button } from '../components/ui.jsx';
import { CustomSelect } from '../components/CustomSelect.jsx';
import ThemeToggleButton from '../components/ui/ThemeToggleButton.jsx';
import { useDataStore } from '../store/useDataStore.js';
import { getDatabaseSnapshot } from '../utils/dataSource.js';
import KaraPeek from '../components/landing/KaraPeek.jsx';
import LoginSuccessOverlay, { firstName } from '../components/landing/LoginSuccessOverlay.jsx';
import { getPublicHeroSources } from '../utils/publicBootstrap.js';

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
  const cardRef = React.useRef(null);
  React.useEffect(() => {
    // Getarkan kartu tiap kali login gagal (tanpa remount agar fokus input aman).
    const card = cardRef.current;
    if (!errorPulse || !card) return;
    card.classList.remove('ld-shake');
    void card.offsetWidth;
    card.classList.add('ld-shake');
  }, [errorPulse]);
  const heroSources = getPublicHeroSources(effectiveAppSettings?.heroImage);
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
      setForgotSuccess(true);
      setForgotUsername("");
      setForgotWhatsapp("");
      setCaptchaAnswer("");
    } catch (err) {
      console.error(err);
      setForgotError("Terjadi kesalahan sistem saat mengirimkan permintaan.");
      fetchCaptcha();
    }
  };

  const inputClass = "w-full border border-[var(--ui-border-soft,#e5e5e5)] dark:border-white/10 bg-[var(--ui-surface-muted,#f7f7f7)] dark:bg-[#18181C] py-3 md:py-2.5 px-3.5 text-base md:text-sm font-medium text-[var(--ui-text,#4b4b4b)] dark:text-zinc-100 placeholder:text-[#afafaf] dark:placeholder:text-zinc-500 transition-colors focus:outline-none focus:bg-white dark:focus:bg-[#1F1F25] focus:border-[var(--ui-primary,#58cc02)] hover:border-[#d4d4d4] dark:hover:border-white/20 rounded-lg";

  return (
    <div
      className="ld-root min-h-[100dvh] w-full flex flex-col md:justify-center md:items-center md:p-8 relative bg-white md:bg-[#f5f7f4] dark:bg-[#09090B] text-[#4b4b4b] dark:text-zinc-100 font-sans overflow-x-hidden transition-colors"
      style={uiTheme}
    >
      <div className="fixed top-[max(1rem,env(safe-area-inset-top))] right-4 z-30">
        <ThemeToggleButton size={16} className="w-9 h-9 rounded-xl shadow-xs" />
      </div>

      {/* MOBILE: hero foto sekolah + identitas, form muncul sebagai sheet di bawahnya */}
      <div className="md:hidden relative h-[34vh] min-h-[220px] max-h-[320px] w-full overflow-hidden bg-[#0d2a0c] text-white shrink-0">
        <img {...heroSources} alt="" className="absolute inset-0 w-full h-full object-cover object-[center_35%]" onError={(e) => { e.currentTarget.removeAttribute('srcset'); e.currentTarget.src = '/hero_illustration.jpg'; }} />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(8,22,7,.55) 0%, rgba(8,22,7,.35) 45%, rgba(8,22,7,.85) 100%)' }} />
        <Link to="/" className="absolute left-4 top-[max(1rem,env(safe-area-inset-top))] z-10 h-9 px-3 rounded-xl bg-black/30 border border-white/20 backdrop-blur-md text-white text-[13px] font-bold inline-flex items-center gap-1.5 no-underline">
          <span aria-hidden="true">←</span> Beranda
        </Link>
        <div className="absolute left-5 right-5 bottom-14 z-10">
          <div className="flex items-center gap-2.5">
            <img src={resolvedLogoUrl} alt="" className="w-10 h-10 object-contain drop-shadow" onError={(e) => { if (!e.currentTarget.src.endsWith('/logo-kg2.png')) e.currentTarget.src = '/logo-kg2.png'; }} />
            <div className="min-w-0">
              <div className="text-[17px] font-extrabold leading-tight truncate">{effectiveAppSettings.appName || 'KG2 School'}</div>
              <div className="text-[12px] font-semibold text-white/75 truncate">{loginBrandTitle}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="relative w-full md:max-w-[380px] -mt-[88px] md:mt-0 pt-[64px] flex-1 md:flex-none flex flex-col z-10">
      <KaraPeek mood={karaMood} cover={viewMode === 'login' && focusField === 'password' && !errorMood && !loginSuccessUser} peek={showPassword} fx={loginSuccessUser ? 'success' : errorMood ? 'error' : null} fxKey={errorPulse} />
      <div ref={cardRef} className="w-full flex-1 md:flex-none bg-white dark:bg-[#111114] md:border border-slate-200/80 dark:border-white/10 rounded-t-[24px] md:rounded-[var(--ui-radius-card,16px)] px-6 pt-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:p-8 flex flex-col relative z-10 shadow-[0_-12px_30px_-18px_rgba(0,0,0,0.35)] md:shadow-[0_18px_50px_-28px_rgba(15,23,42,0.35)] dark:shadow-xl">
        {loginSuccessUser && <LoginSuccessOverlay name={firstName(loginSuccessUser)} />}

        {/* Logo (desktop; di mobile sudah tampil di hero) */}
        <div className="hidden md:flex justify-center mb-5">
          <img 
            src={resolvedLogoUrl} 
            alt={effectiveAppSettings?.appName || "Logo Sekolah"} 
            onError={(e) => {
              if (!e.currentTarget.src.endsWith("/logo-kg2.png")) {
                e.currentTarget.src = "/logo-kg2.png";
              }
            }}
            className="w-[68px] h-[68px] object-contain"
          />
        </div>

          {/* Title */}
          <div className="text-left md:text-center mb-6 md:mb-7 pr-24 md:pr-0">
            <h1 className="text-2xl font-bold text-[#4b4b4b] dark:text-zinc-100 mb-1.5 tracking-tight">
              {viewMode === "forgot" ? "Lupa Kata Sandi" : "Masuk ke Akun"}
            </h1>
            <p className="text-sm text-[#777777] dark:text-zinc-400 font-medium">
              {viewMode === "forgot"
                ? "Minta reset kata sandi ke Administrator"
                : <span>Portal akademik <span className="text-[var(--ui-primary,#58cc02)] font-bold">{effectiveAppSettings.appName || "KG2 School"}</span></span>
              }
            </p>
          </div>

          {/* ── Forgot Password Flow ──────────────────────────────── */}
          {viewMode === "forgot" ? (
            forgotSuccess ? (
              <div className="text-center py-6 flex flex-col items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center">
                  <CheckCircle2 size={28} className="text-emerald-500" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800 mb-1">Permintaan Terkirim!</h3>
                  <p className="text-[11px] text-slate-500 leading-relaxed whitespace-pre-line">
                    {forgotMessage || "Permintaan reset sandi Anda sudah diteruskan ke Administrator."}
                  </p>
                </div>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => { setForgotSuccess(false); setViewMode("login"); }}
                  className="w-full"
                >
                  Kembali ke Login
                </Button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} action="javascript:void(0);" className="space-y-4">
                {forgotError && (
                  <div className="flex items-start gap-2 rounded-[var(--ui-radius-control)] border border-rose-100 bg-rose-50 p-3 text-[11px] font-semibold text-rose-600">
                    <AlertCircle size={14} className="mt-0.5 shrink-0 text-rose-500" />
                    <span className="leading-snug">{forgotError}</span>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-[11px] font-black text-slate-600 uppercase tracking-wider">Role Anda</label>
                  <CustomSelect
                    value={forgotRole}
                    onChange={val => setForgotRole(val)}
                    searchable={false}
                    options={[
                      { value: 'guru', label: 'Guru / Karyawan' },
                      { value: 'siswa', label: 'Siswa' },
                    ]}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-black text-slate-600 uppercase tracking-wider">
                    Username / NIS / Kode Guru <span className="text-rose-500 normal-case">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={forgotUsername}
                    onChange={e => setForgotUsername(e.target.value)}
                    placeholder="Masukkan username atau kode"
                    className={inputClass}
                    style={{ borderRadius: "var(--ui-radius-control, 12px)" }}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-black text-slate-600 uppercase tracking-wider">
                    Nomor WhatsApp Aktif <span className="text-rose-500 normal-case">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={forgotWhatsapp}
                    onChange={e => setForgotWhatsapp(e.target.value)}
                    placeholder="Contoh: 08123456789"
                    className={inputClass}
                    style={{ borderRadius: "var(--ui-radius-control, 12px)" }}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-black text-slate-600 uppercase tracking-wider">
                    Verifikasi Captcha <span className="text-rose-500 normal-case">*</span>
                  </label>
                  <div className="flex gap-2 items-stretch">
                    <div className="bg-[var(--ui-surface-muted)] dark:bg-[#18181C] border border-[var(--ui-border-soft)] dark:border-white/10 h-10 flex items-center justify-center text-[12px] font-black text-slate-700 dark:text-zinc-100 select-none rounded-[var(--ui-radius-control)] w-24 shrink-0 text-center shadow-[var(--ui-shadow-control)]">
                      {captcha.question || "Memuat..."}
                    </div>
                    <input
                      type="text"
                      required
                      value={captchaAnswer}
                      onChange={e => setCaptchaAnswer(e.target.value)}
                      placeholder="Jawaban"
                      className={`flex-1 min-w-0 h-10 ${inputClass}`}
                      style={{ borderRadius: "var(--ui-radius-control, 12px)" }}
                    />
                    <button
                      type="button"
                      onClick={fetchCaptcha}
                      title="Segarkan captcha"
                      className="shrink-0 w-10 h-10 rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] bg-white text-slate-500 hover:bg-[var(--ui-surface-muted)] hover:text-[var(--ui-primary)] transition-all shadow-[var(--ui-shadow-control)] flex items-center justify-center cursor-pointer"
                    >
                      <RefreshCw size={14} />
                    </button>
                  </div>
                </div>

                <Button type="submit" className="w-full">
                  Kirim Permintaan Reset
                </Button>
                <button
                  type="button"
                  onClick={() => setViewMode("login")}
                  className="w-full h-9 rounded-[var(--ui-radius-control)] text-[12px] font-bold text-slate-500 hover:text-[var(--ui-primary)] transition-colors border-none bg-transparent cursor-pointer"
                >
                  Batal & Kembali ke Login
                </button>
              </form>
            )
          ) : (
            /* ── Login Form ──────────────────────────────────────── */
            <>
              {loginError && (
                <div key={errorPulse} role="alert" style={{ animation: 'ldRise .35s cubic-bezier(.2,.9,.3,1) both' }} className="mb-4 flex items-start gap-2 rounded-[var(--ui-radius-control)] border border-rose-100 bg-rose-50 p-3 text-[11px] font-semibold text-rose-600">
                  <AlertCircle size={14} className="mt-0.5 shrink-0 text-rose-500" />
                  <span className="leading-snug">{loginError}</span>
                </div>
              )}

              <form onSubmit={handleLogin} onFocus={handleFieldFocus} onBlur={handleFieldBlur} action="javascript:void(0);" className="space-y-4">
                <div>
                  <label htmlFor="portal-username" className="mb-1.5 block text-[11px] font-black text-slate-600 uppercase tracking-wider">
                    Username / Kode Guru <span className="text-rose-500 normal-case">*</span>
                  </label>
                  <input
                    id="portal-username"
                    autoComplete="username"
                    type="text"
                    required
                    disabled={isLoggingIn}
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="Masukkan username atau kode"
                    className={inputClass}
                    style={{ borderRadius: "var(--ui-radius-control, 12px)" }}
                  />
                </div>

                <div>
                  <label htmlFor="portal-password" className="mb-1.5 block text-[11px] font-black text-slate-600 uppercase tracking-wider">
                    Kata Sandi <span className="text-rose-500 normal-case">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="portal-password"
                      autoComplete="current-password"
                      type={showPassword ? "text" : "password"}
                      required
                      disabled={isLoggingIn}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`${inputClass} pr-10`}
                      style={{ borderRadius: "var(--ui-radius-control, 12px)" }}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer border-none bg-transparent text-slate-400 hover:text-slate-600 transition-colors flex items-center justify-center"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                {/* Remember me + Forgot */}
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2.5 text-[13px] font-semibold text-slate-600 cursor-pointer group">
                    <div className="relative flex items-center justify-center">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={e => setRememberMe(e.target.checked)}
                        className="peer absolute h-5 w-5 cursor-pointer opacity-0"
                      />
                      <div className={`print-keep-border flex h-5 w-5 items-center justify-center rounded-[6px] border transition-all ${rememberMe ? 'border-[var(--ui-primary)] bg-[var(--ui-primary)]' : 'border-slate-300 dark:border-white/20 bg-white dark:bg-[#18181C] group-hover:border-[var(--ui-primary)]'}`}>
                        {rememberMe && (
                          <svg className="h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                    </div>
                    <span className="group-hover:text-slate-900 transition-colors select-none">Ingat saya</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setViewMode("forgot")}
                    className="text-xs font-bold text-[var(--ui-primary,#58cc02)] hover:underline cursor-pointer border-none bg-transparent p-0"
                  >
                    Lupa Sandi?
                  </button>
                </div>

                <Button
                  type="submit"
                  disabled={isLoggingIn}
                  className="w-full flex items-center justify-center gap-2 h-12 text-sm font-bold"
                >
                  {isLoggingIn ? (
                    <span className="flex items-center gap-2">
                      <svg className="animate-spin h-4.5 w-4.5" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Memproses...
                    </span>
                  ) : (
                    <>Masuk ke Akun <ArrowRight size={16} strokeWidth={2.5} /></>
                  )}
                </Button>
              </form>
            </>
          )}

          {/* Footer links */}
          <div className="mt-7 text-center text-xs font-medium text-[#777777] dark:text-zinc-400 space-y-1.5">
            <Link to="/" className="block text-[var(--ui-primary,#58cc02)] hover:underline font-bold">
              ← Kembali ke Beranda
            </Link>
            <p>
              {(() => {
                const ft = (appSettings?.footerText || "").trim();
                if (ft) {
                  if (/^\d{4}$/.test(ft)) return `© ${ft} ${loginBrandTitle}.`;
                  return ft;
                }
                return `© ${new Date().getFullYear()} ${loginBrandTitle}.`;
              })()}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
