import { useState, useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { X, Menu, ExternalLink, Sun, SunMedium, CloudSun, CloudRain, CloudDrizzle, CloudLightning, Moon } from '../ui/publicIconComponents.js';
import { PublicHelpModal } from '../landing/LandingModals.jsx';
import { getSchoolName } from '../../utils/schoolIdentity.js';
import ThemeToggleButton from '../ui/ThemeToggleButton.jsx';

const InstagramIcon = ({ size = 14, className = "" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
  </svg>
);

const FacebookIcon = ({ size = 14, className = "" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path>
  </svg>
);

const YoutubeIcon = ({ size = 14, className = "" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33 2.78 2.78 0 0 0 1.94 2c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.33 29 29 0 0 0-.46-5.33z"></path>
    <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" fill="white"></polygon>
  </svg>
);

export default function HeaderNavbar({ setIsLoginModalOpen, appSettings, schoolProfile, onPanduanClick, weatherWidget, containerClassName = 'max-w-[1600px] md:px-10' }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeLang, setActiveLangState] = useState(() => {
    try {
      return localStorage.getItem('kurmon_lang') || 'ID';
    } catch {
      return 'ID';
    }
  });

  const setActiveLang = (lang) => {
    setActiveLangState(lang);
    try {
      localStorage.setItem('kurmon_lang', lang);
      window.dispatchEvent(new CustomEvent('kurmon_lang_change', { detail: lang }));
    } catch {
      // ignore
    }
  };

  const t = (idText, enText) => activeLang === 'EN' ? enText : idText;

  // Modal states
  const [isBantuanOpen, setIsBantuanOpen] = useState(false);
  const [isPanduanOpen, setIsPanduanOpen] = useState(false);
  const [bantuanFaqIndex, setBantuanFaqIndex] = useState(0);

  useEffect(() => {
    const handleLangChange = (e) => {
      if (e?.detail) setActiveLangState(e.detail);
    };
    window.addEventListener('kurmon_lang_change', handleLangChange);
    return () => window.removeEventListener('kurmon_lang_change', handleLangChange);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Resolve dynamic settings from admin
  const logoUrl = appSettings?.logoWebUrl || schoolProfile?.logo_url || appSettings?.logoUrl;
  const logoText = appSettings?.logoText || '2';
  const appName = appSettings?.appName || 'KG2 School';
  const schoolName = getSchoolName(appSettings, schoolProfile || appSettings?.schoolProfile);

  // Official 4-color brand palette
  const primaryColor = '#3DAA37';
  const accentColor = '#FFCC2A';
  const primaryButtonColor = '#2E8B27';
  const contactEmail = appSettings?.contactEmail || 'admin@school.sch.id';
  const contactPhone = appSettings?.contactPhone || '+62 123-456-789';

  // Helper to convert hex to rgba
  const hexToRgba = (hexColor, alpha = 1) => {
    try {
      const cleanHex = String(hexColor).replace('#', '').trim();
      if (cleanHex.length === 3) {
        const r = parseInt(cleanHex[0] + cleanHex[0], 16);
        const g = parseInt(cleanHex[1] + cleanHex[1], 16);
        const b = parseInt(cleanHex[2] + cleanHex[2], 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
      } else if (cleanHex.length === 6) {
        const r = parseInt(cleanHex.slice(0, 2), 16);
        const g = parseInt(cleanHex.slice(2, 4), 16);
        const b = parseInt(cleanHex.slice(4, 6), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
      }
    } catch (e) {
      console.warn("Gagal parse hex color", hexColor, e);
    }
    return hexColor;
  };

  // Format WhatsApp number
  const getWaLink = () => {
    const cleanPhone = String(contactPhone).replace(/\D/g, '');
    const waNumber = cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone;
    return `https://wa.me/${waNumber}?text=Halo%20Admin%2C%20saya%20butuh%20bantuan%20terkait%20aplikasi%20${encodeURIComponent(appName)}...`;
  };

  const getAbsoluteUrl = (url) => {
    if (!url) return '';
    const trimmed = String(url).trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    return `https://${trimmed}`;
  };

  // Improved Crisp Mini Flags for Language Switcher
  const IndoFlagMini = () => (
    <div className="w-4 h-3 rounded-[2px] overflow-hidden border border-slate-300/80 flex flex-col shrink-0 shadow-2xs">
      <div className="bg-[#EF4444] h-1/2 w-full"></div>
      <div className="bg-white h-1/2 w-full"></div>
    </div>
  );

  const UKFlagMini = () => (
    <svg viewBox="0 0 60 30" className="w-4 h-3 rounded-[2px] overflow-hidden border border-slate-300/80 shrink-0 shadow-2xs">
      <rect width="60" height="30" fill="#012169"/>
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6"/>
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#C8102E" strokeWidth="4"/>
      <path d="M30,0 L30,30 M0,15 L60,15" stroke="#fff" strokeWidth="10"/>
      <path d="M30,0 L30,30 M0,15 L60,15" stroke="#C8102E" strokeWidth="6"/>
    </svg>
  );

  const scrollToLayanan = (e) => {
    e?.preventDefault?.();
    if (location.pathname !== '/') {
      navigate('/#layanan-akademik');
      setTimeout(() => {
        document.getElementById('layanan-akademik')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    } else {
      document.getElementById('layanan-akademik')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setMobileMenuOpen(false);
  };

  const scrollToAksesAkun = (e) => {
    e?.preventDefault?.();
    if (location.pathname !== '/') {
      navigate('/#akses-akun');
      setTimeout(() => {
        document.getElementById('akses-akun')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    } else {
      const el = document.getElementById('akses-akun');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (setIsLoginModalOpen) {
        setIsLoginModalOpen(true);
      }
    }
    setMobileMenuOpen(false);
  };

  const handleOpenBantuan = (e) => {
    e?.preventDefault?.();
    setIsBantuanOpen(true);
    setMobileMenuOpen(false);
  };

  // Dynamic Navbar Menus Configuration from appSettings
  const showLayanan = appSettings?.navbarShowLayanan !== false;
  const labelLayanan = (activeLang === 'EN' && appSettings?.navbarLabelLayananEn)
    ? appSettings.navbarLabelLayananEn
    : (appSettings?.navbarLabelLayanan || t('Layanan', 'Services'));
  const typeLayanan = appSettings?.navbarTypeLayanan || 'scroll';
  const targetLayanan = appSettings?.navbarTargetLayanan || '#layanan-akademik';

  const showAksesAkun = appSettings?.navbarShowAksesAkun !== false;
  const labelAksesAkun = (activeLang === 'EN' && appSettings?.navbarLabelAksesAkunEn)
    ? appSettings.navbarLabelAksesAkunEn
    : (appSettings?.navbarLabelAksesAkun || t('Akses Akun', 'Account Access'));
  const typeAksesAkun = appSettings?.navbarTypeAksesAkun || 'scroll';
  const targetAksesAkun = appSettings?.navbarTargetAksesAkun || '#akses-akun';

  const showBantuan = appSettings?.navbarShowBantuan !== false;
  const labelBantuan = (activeLang === 'EN' && appSettings?.navbarLabelBantuanEn)
    ? appSettings.navbarLabelBantuanEn
    : (appSettings?.navbarLabelBantuan || t('Bantuan', 'Help'));
  const typeBantuan = appSettings?.navbarTypeBantuan || 'modal_bantuan';
  const targetBantuan = appSettings?.navbarTargetBantuan || 'modal_bantuan';

  const customMenus = Array.isArray(appSettings?.navbarCustomMenus) ? appSettings.navbarCustomMenus : [];

  const showLoginBtn = appSettings?.navbarShowLoginButton !== false;
  const loginBtnText = (activeLang === 'EN' && appSettings?.navbarLoginButtonTextEn)
    ? appSettings.navbarLoginButtonTextEn
    : (appSettings?.navbarLoginButtonText || t('Masuk Akun', 'Sign In'));

  const showLangSwitch = appSettings?.navbarShowLanguageSwitch !== false;

  // Unified list of active navigation menu items
  const navMenus = [
    showLayanan && {
      id: 'default_layanan',
      label: labelLayanan,
      type: typeLayanan,
      target: targetLayanan,
    },
    showAksesAkun && {
      id: 'default_akses_akun',
      label: labelAksesAkun,
      type: typeAksesAkun,
      target: targetAksesAkun,
    },
    showBantuan && {
      id: 'default_bantuan',
      label: labelBantuan,
      type: typeBantuan,
      target: targetBantuan,
    },
    ...customMenus
      .filter((item) => item && item.isVisible !== false && (item.label || item.labelEn))
      .map((item, idx) => ({
        id: item.id || `custom_nav_${idx}`,
        label: (activeLang === 'EN' && item.labelEn) ? item.labelEn : (item.label || 'Menu'),
        type: item.type || (item.target?.startsWith('http') ? 'external' : item.target?.startsWith('/') ? 'route' : 'scroll'),
        target: item.target || '#',
        openInNewTab: item.openInNewTab,
      }))
  ].filter(Boolean);

  const handleMenuItemClick = (menuItem, e) => {
    e?.preventDefault?.();
    setMobileMenuOpen(false);
    if (!menuItem) return;

    const { type, target, openInNewTab } = menuItem;

    if (type === 'modal_bantuan') {
      setIsBantuanOpen(true);
      return;
    }
    if (type === 'modal_login') {
      if (setIsLoginModalOpen) setIsLoginModalOpen(true);
      return;
    }
    if (type === 'wa_direct') {
      window.open(getWaLink(), '_blank', 'noopener,noreferrer');
      return;
    }
    if (type === 'external' || /^https?:\/\//i.test(target)) {
      const url = getAbsoluteUrl(target);
      if (openInNewTab !== false) {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        window.location.href = url;
      }
      return;
    }
    if (type === 'route' || (target && target.startsWith('/'))) {
      navigate(target);
      return;
    }
    if (type === 'scroll' || (target && target.startsWith('#'))) {
      const elementId = (target || '').replace(/^#/, '');
      if (location.pathname !== '/') {
        navigate(`/#${elementId}`);
        setTimeout(() => {
          document.getElementById(elementId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 150);
      } else {
        const el = document.getElementById(elementId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (elementId === 'akses-akun' && setIsLoginModalOpen) {
          setIsLoginModalOpen(true);
        }
      }
      return;
    }

    // Generic fallback
    if (target?.startsWith('#')) {
      const elId = target.replace(/^#/, '');
      document.getElementById(elId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (target) {
      navigate(target);
    }
  };

  return (
    <>
      <header role="banner" className="landing-navbar fixed top-0 left-0 right-0 w-full z-50 flex flex-col shadow-xs select-none">
        {/* 1. TOP RIBBON: SMK KARYA GUNA 2 BEKASI & PORTAL LAYANAN */}
        <div 
          className={`w-full text-white text-[10.5px] font-bold border-b transition-all duration-300 ${
            scrolled 
              ? 'max-h-0 py-0 opacity-0 overflow-hidden border-b-0 pointer-events-none' 
              : 'max-h-10 py-1 opacity-100'
          }`}
          style={{ 
            backgroundColor: appSettings?.topRibbonColor || primaryColor || '#153f32',
            borderBottomColor: 'rgba(255, 255, 255, 0.15)'
          }}
        >
          <div className={`${containerClassName} mx-auto px-5 flex items-center justify-between`}>
            <span className="tracking-wider uppercase font-mono font-bold text-white">
              {appSettings?.topRibbonLeftText || schoolName.toUpperCase()}
            </span>
            <span className="text-emerald-100/80 font-medium hidden sm:inline text-[10.5px]">
              {appSettings?.topRibbonRightText || `${t('Portal layanan akademik - ', 'Academic service portal - ')}${schoolName}`}
            </span>
          </div>
        </div>

        {/* 2. MAIN NAVBAR: LOGO, BRAND, NAV LINKS, IMPROVED LANGUAGE SWITCHER & MASUK BUTTON */}
        <div 
          className={`w-full transition-all duration-300 ${
            scrolled 
              ? 'bg-white/80 dark:bg-[#0C0C0F]/90 hover:bg-white/95 dark:hover:bg-[#0C0C0F] backdrop-blur-md border-b border-slate-200/40 dark:border-white/10 shadow-xs' 
              : 'bg-white/95 dark:bg-[#0C0C0F]/95 backdrop-blur-xl border-b border-slate-200/90 dark:border-white/10 shadow-2xs'
          }`}
        >
          <div className={`${containerClassName} mx-auto px-3.5 sm:px-5 flex items-center justify-between gap-2 transition-all duration-300 ${
            scrolled ? 'h-[50px] sm:h-[52px]' : 'h-[54px] sm:h-[56px]'
          }`}>
            {/* Kiri: Logo Kotak Hijau & Teks Brand */}
            <Link to="/" className="flex items-center gap-2 sm:gap-2.5 select-none no-underline group min-w-0 flex-1 md:flex-initial">
              <div 
                className="w-8 h-8 lg:w-9 lg:h-9 rounded-[8px] flex items-center justify-center text-white font-black text-sm shadow-2xs group-hover:scale-105 transition-all duration-300 shrink-0"
                style={{ backgroundColor: primaryColor || '#3DAA37' }}
              >
                {logoUrl ? (
                  <img src={logoUrl} alt="Logo" className="w-5 h-5 object-contain" />
                ) : (
                  <span>{logoText || "2"}</span>
                )}
              </div>

              <div className="flex flex-col text-left min-w-0">
                <div className="flex items-baseline min-w-0">
                  <span 
                    className="text-base lg:text-lg font-black tracking-tight leading-none text-slate-900 dark:text-zinc-100 truncate"
                  >
                    {appName}
                  </span>
                  <span className="font-black text-base lg:text-lg leading-none ml-0.5 shrink-0" style={{ color: primaryColor || '#059669' }}>
                    .
                  </span>
                </div>
                <span 
                  className="text-[8.5px] lg:text-[9px] font-black uppercase tracking-[0.14em] sm:tracking-[0.18em] mt-0.5 leading-none font-mono text-slate-500 dark:text-zinc-400 truncate max-w-full"
                >
                  {appSettings?.logoSmallText || t("SISTEM INFORMASI AKADEMIK", "ACADEMIC INFORMATION SYSTEM")}
                </span>
              </div>
            </Link>

            {/* Kanan: Navigasi Menu, Ganti Bahasa, dan Tombol Masuk Akun (Desktop) */}
            <div className="hidden md:flex items-center gap-5 lg:gap-6">
              {navMenus.length > 0 && (
                <nav className="flex items-center gap-4 lg:gap-5 font-sans">
                  {navMenus.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={(e) => handleMenuItemClick(item, e)}
                      className="text-xs font-bold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer bg-transparent border-none p-0 hover:text-[var(--ui-primary)] dark:hover:text-emerald-400 flex items-center gap-1"
                    >
                      <span>{item.label}</span>
                      {item.type === 'external' && <ExternalLink size={11} className="text-slate-400" />}
                    </button>
                  ))}
                </nav>
              )}

              {/* Weather Icon & Temp Pill */}
              {weatherWidget && (
                <button
                  type="button"
                  onClick={weatherWidget.onOpenModal}
                  className={`h-8 ${weatherWidget.temp != null ? 'px-2.5 gap-1.5' : 'w-8'} rounded-lg bg-slate-100/90 dark:bg-white/10 hover:bg-slate-200/80 dark:hover:bg-white/15 border border-slate-200/80 dark:border-white/10 flex items-center justify-center cursor-pointer transition-all active:scale-95 shrink-0`}
                  title={weatherWidget.title || "Info Cuaca Sekolah"}
                  aria-label={weatherWidget.title || "Info Cuaca Sekolah"}
                >
                  {weatherWidget.condition === 'malam' && <Moon size={15} className="text-indigo-500 dark:text-indigo-300 shrink-0" />}
                  {weatherWidget.condition === 'badai' && <CloudLightning size={15} className="text-amber-500 dark:text-amber-300 shrink-0" />}
                  {weatherWidget.condition === 'hujan_lebat' && <CloudRain size={15} className="text-sky-600 dark:text-sky-300 shrink-0" />}
                  {weatherWidget.condition === 'hujan_ringan' && <CloudDrizzle size={15} className="text-sky-500 dark:text-sky-300 shrink-0" />}
                  {weatherWidget.condition === 'terik' && <Sun size={15} className="text-amber-500 dark:text-amber-300 shrink-0" />}
                  {weatherWidget.condition === 'berawan' && <CloudSun size={15} className="text-amber-500 dark:text-amber-300 shrink-0" />}
                  {(!weatherWidget.condition || weatherWidget.condition === 'cerah') && <SunMedium size={15} className="text-amber-500 dark:text-amber-300 shrink-0" />}
                  {weatherWidget.temp != null && (
                    <span className="text-xs font-extrabold text-slate-700 dark:text-zinc-100 tabular-nums leading-none">
                      {weatherWidget.temp}°C
                    </span>
                  )}
                </button>
              )}

              {/* Improved Language Switcher (Segmented Control dengan Radius Serasi) */}
              {showLangSwitch && (
                <div 
                  className={`h-8 inline-flex items-center p-0.5 rounded-lg shadow-2xs transition-all duration-300 ${
                    scrolled ? 'bg-slate-100/60 dark:bg-white/10 border border-slate-200/60 dark:border-white/10' : 'bg-slate-100/90 dark:bg-white/10 border border-slate-200/90 dark:border-white/10'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveLang('ID')}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] transition-all cursor-pointer border-none ${
                      activeLang === 'ID'
                        ? 'bg-white dark:bg-[#27272C] text-slate-900 dark:text-white shadow-2xs font-extrabold'
                        : 'bg-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white font-semibold'
                    }`}
                    title="Bahasa Indonesia"
                  >
                    <IndoFlagMini />
                    <span>ID</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveLang('EN')}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] transition-all cursor-pointer border-none ${
                      activeLang === 'EN'
                        ? 'bg-white dark:bg-[#27272C] text-slate-900 dark:text-white shadow-2xs font-extrabold'
                        : 'bg-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white font-semibold'
                    }`}
                    title="English"
                  >
                    <UKFlagMini />
                    <span>EN</span>
                  </button>
                </div>
              )}

              {/* Dark / Light Theme Toggle (Desktop) */}
              <ThemeToggleButton size={15} className="w-8 h-8 rounded-lg" />

              {/* Tombol Masuk Akun */}
              {showLoginBtn && (
                <button
                  type="button"
                  onClick={() => setIsLoginModalOpen && setIsLoginModalOpen(true)}
                  className="h-8 px-3.5 rounded-lg text-white text-xs font-bold flex items-center gap-1.5 shadow-xs hover:shadow-md hover:scale-[1.02] active:scale-95 transition-all cursor-pointer border-none"
                  style={{ backgroundColor: primaryButtonColor, color: '#ffffff' }}
                  title={t("Buka Portal & Masuk Akun", "Open Portal & Sign In")}
                >
                  <span>{loginBtnText}</span>
                  
                </button>
              )}
            </div>

            {/* Hamburger Menu Button (Mobile) */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 md:hidden shrink-0">
              {/* Quick Language Toggle */}
              {showLangSwitch && (
                <div 
                  className="inline-flex items-center p-0.5 rounded-[8px] bg-slate-100 dark:bg-[#18181C] border border-slate-200/80 dark:border-white/10"
                >
                  <button
                    type="button"
                    onClick={() => setActiveLang('ID')}
                    className={`px-2 py-0.5 rounded-[6px] text-[10.5px] font-bold border-none cursor-pointer ${
                      activeLang === 'ID' ? 'bg-white dark:bg-[#3DAA37] text-slate-900 dark:text-white shadow-2xs font-black' : 'bg-transparent text-slate-400 dark:text-zinc-400'
                    }`}
                  >
                    ID
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveLang('EN')}
                    className={`px-2 py-0.5 rounded-[6px] text-[10.5px] font-bold border-none cursor-pointer ${
                      activeLang === 'EN' ? 'bg-white dark:bg-[#3DAA37] text-slate-900 dark:text-white shadow-2xs font-black' : 'bg-transparent text-slate-400 dark:text-zinc-400'
                    }`}
                  >
                    EN
                  </button>
                </div>
              )}
              
              {/* Dark / Light Theme Toggle (Mobile) */}
              <ThemeToggleButton size={16} className="w-9 h-9 rounded-[8px]" />

              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2 rounded-[8px] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#222228] transition-colors cursor-pointer bg-white dark:bg-[#18181C]"
              >
                {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div 
          className={`md:hidden fixed ${scrolled ? 'top-[58px]' : 'top-[86px]'} left-3.5 right-3.5 max-h-[calc(100dvh-100px)] overflow-y-auto bg-white/98 dark:bg-[#111114]/98 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 rounded-2xl z-50 flex flex-col p-4 sm:p-5 gap-4 animate-in slide-in-from-top-2 duration-200 shadow-lg text-left`}
        >
          <nav className="flex flex-col gap-2">
            {navMenus.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={(e) => handleMenuItemClick(item, e)}
                className="text-sm font-bold text-slate-800 hover:text-[var(--ui-primary)] p-2.5 rounded-xl hover:bg-slate-50 text-left cursor-pointer border-none bg-transparent flex items-center justify-between"
              >
                <span>{item.label}</span>
                {item.type === 'external' && <ExternalLink size={14} className="text-slate-400" />}
              </button>
            ))}
          </nav>
          
          {showLoginBtn && (
            <div className="border-t border-slate-100 pt-3 flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 font-mono">
                {t('Portal & Akses', 'Portal & Access')}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (setIsLoginModalOpen) setIsLoginModalOpen(true);
                }}
                className="flex items-center gap-2 rounded-xl text-xs font-bold text-white px-4 py-2.5 cursor-pointer border-none shadow-xs"
                style={{ backgroundColor: primaryButtonColor }}
              >
                <span>{loginBtnText}</span>
                
              </button>
            </div>
          )}
        </div>
      )}

      {/* MODAL BANTUAN */}
      <PublicHelpModal
        isOpen={isBantuanOpen}
        onClose={() => setIsBantuanOpen(false)}
        appSettings={appSettings}
        primaryColor={primaryColor}
        contactPhone={contactPhone}
        contactEmail={contactEmail}
        appName={appName}
        getWaLink={getWaLink}
        lang={activeLang}
      />

      {/* MODAL PANDUAN (Fallback for subpages where PublicGuideModal is not mounted) */}
      {isPanduanOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/80 animate-in fade-in duration-200">
          <div className="bg-white rounded-[var(--ui-radius-card)] shadow-xs w-full max-w-md overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-150 flex items-center justify-between bg-slate-50/50">
              <h3 className="font-extrabold text-slate-800 text-sm flex items-center gap-2">
                
                Panduan Penggunaan
              </h3>
              <button 
                onClick={() => setIsPanduanOpen(false)} 
                className="text-slate-400 hover:text-slate-600 border-none bg-transparent cursor-pointer p-1"
              >
                <X size={20} />
              </button>
            </div>
            
            {/* Body */}
            <div className="p-6 space-y-4 text-xs font-semibold text-slate-600 max-h-[70vh] overflow-y-auto">
              <div className="space-y-3">
                <div className="flex gap-3 items-start">
                  <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-800 font-black flex items-center justify-center text-[11px] shrink-0">1</div>
                  <div>
                    <p className="font-extrabold text-slate-800 mb-0.5">Cek Jadwal Pelajaran</p>
                    <p className="leading-relaxed text-slate-400 font-medium">Buka halaman utama lalu tekan menu'Jadwal Pelajaran' untuk memantau jam mengajar guru atau jam KBM aktif.</p>
                  </div>
                </div>

                <div className="flex gap-3 items-start">
                  <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-800 font-black flex items-center justify-center text-[11px] shrink-0">2</div>
                  <div>
                    <p className="font-extrabold text-slate-800 mb-0.5">Akses Denah Kelas</p>
                    <p className="leading-relaxed text-slate-400 font-medium">Lihat tata letak ruangan, letak bangku kelas secara interaktif di menu'Denah Kelas'.</p>
                  </div>
                </div>

                <div className="flex gap-3 items-start">
                  <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-800 font-black flex items-center justify-center text-[11px] shrink-0">3</div>
                  <div>
                    <p className="font-extrabold text-slate-800 mb-0.5">Unduh Modul Ajar</p>
                    <p className="leading-relaxed text-slate-400 font-medium">Cari materi belajar digital yang disediakan oleh guru secara online di menu'Modul Ajar'.</p>
                  </div>
                </div>

                <div className="flex gap-3 items-start">
                  <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-800 font-black flex items-center justify-center text-[11px] shrink-0">4</div>
                  <div>
                    <p className="font-extrabold text-slate-800 mb-0.5">Masuk ke Portal Internal</p>
                    <p className="leading-relaxed text-slate-400 font-medium">Gunakan tombol'Masuk' di header kanan untuk masuk ke aplikasi absensi, piket, kedisiplinan, atau logbook PKL.</p>
                  </div>
                </div>
              </div>
            </div>
            
            {/* Footer */}
            <div className="px-6 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-end">
              <button 
                onClick={() => setIsPanduanOpen(false)}
                className="bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-[var(--ui-radius-small)] cursor-pointer border-none transition-colors h-10 px-4 text-sm font-bold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
