import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from '../ui/publicIconComponents.js';
import { sanitizeHtml } from '../../utils/sanitizeHtml.js';
import { getSchoolName } from '../../utils/schoolIdentity.js';

export default function PublicFooter({ 
  appSettings = {}, 
  schoolProfile = null, 
  setIsLoginModalOpen, 
  setShowPublicHelp,
  lang
}) {
  const [activeLang, setActiveLang] = useState(() => {
    if (lang) return lang;
    try {
      return localStorage.getItem('kurmon_lang') || 'ID';
    } catch {
      return 'ID';
    }
  });

  useEffect(() => {
    if (lang) {
      setActiveLang(lang);
      return;
    }
    const handleLangChange = (e) => {
      if (e?.detail) setActiveLang(e.detail);
    };
    window.addEventListener('kurmon_lang_change', handleLangChange);
    return () => window.removeEventListener('kurmon_lang_change', handleLangChange);
  }, [lang]);

  const t = (idText, enText) => (activeLang === 'EN' ? enText : idText);

  // Dynamic colors from admin settings
  const primaryColor = appSettings?.primaryColor || '#059669';

  const schoolName = getSchoolName(appSettings, schoolProfile || appSettings?.schoolProfile);

  const appName = appSettings?.appName || 'KG2 School';
  const logoUrl = appSettings?.logoWebUrl || schoolProfile?.logo_url || appSettings?.logoUrl;
  const logoText = appSettings?.logoText || '2';
  const contactEmail = appSettings?.contactEmail || 'info@smkkg2.sch.id';

  // Addresses
  const addressText = 
    appSettings?.schoolAddress || 
    appSettings?.schoolProfile?.alamat || 
    schoolProfile?.alamat ||
    appSettings?.address ||
    null;

  const contactPhone = appSettings?.contactPhone || '';
  const phoneDigits = String(contactPhone).replace(/\D/g, '');
  const waNumber = phoneDigits.startsWith('0') ? `62${phoneDigits.slice(1)}` : phoneDigits;

  const copyright = (() => {
    const ft = (appSettings?.footerText || '').trim();
    if (ft) {
      if (/^\d{4}$/.test(ft)) return `© ${ft} ${schoolName}`;
      return <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(ft) }} />;
    }
    const desc = (appSettings?.footerDescription || '').trim();
    if (desc && !desc.includes('Inkscod')) return <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(desc) }} />;
    return `© ${new Date().getFullYear()} ${schoolName}`;
  })();

  const linkCls = 'group inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-600 dark:text-zinc-400 hover:text-[var(--ui-primary)] dark:hover:text-white transition-colors no-underline bg-transparent border-none p-0 cursor-pointer text-left';
  const headCls = 'text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-zinc-500 mb-3';
  const services = [
    ['/jadwal', t('Jadwal Pelajaran', 'Class Schedule')],
    ['/materi-ajar', t('Materi Ajar', 'Teaching Materials')],
    ['/kalender', t('Kalender Sekolah', 'School Calendar')],
    ['/pkl-locations', t('Lokasi PKL', 'Internship Locations')],
    ['/prestasi', t('Prestasi Siswa', 'Student Achievements')],
  ];

  return (
    <footer className="landing-footer hidden md:block w-full bg-white dark:bg-[#0C0C0F] border-t border-slate-200/80 dark:border-white/10 select-none relative z-10 text-left print:hidden">
      <div className="max-w-[1280px] mx-auto px-5 md:px-12">
        <div className="grid grid-cols-12 gap-10 py-12">

          {/* Identitas sekolah */}
          <div className="col-span-12 lg:col-span-5">
            <div className="flex items-center gap-3">
              {logoUrl ? (
                <img src={logoUrl} alt="Logo" className="w-11 h-11 object-contain" />
              ) : (
                <div className="w-11 h-11 rounded-[var(--ui-radius-control,8px)] flex items-center justify-center text-white font-black text-lg shrink-0" style={{ backgroundColor: primaryColor }}>
                  {logoText}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-[17px] font-extrabold tracking-tight leading-tight text-slate-900 dark:text-zinc-100">{schoolName}</div>
                <div className="text-xs font-semibold text-slate-500 dark:text-zinc-400 mt-0.5">{appName} · {t('Portal akademik sekolah', 'School academic portal')}</div>
              </div>
            </div>
            <div className="mt-4 text-[13px] leading-relaxed text-slate-500 dark:text-zinc-400 max-w-[420px] whitespace-pre-line">
              {addressText || 'Jl. Karang Satria No. 503, Duren Jaya, Bekasi Timur, Kota Bekasi.'}
            </div>
          </div>

          {/* Layanan */}
          <nav className="col-span-4 lg:col-span-2" aria-label={t('Layanan', 'Services')}>
            <h4 className={headCls}>{t('Layanan', 'Services')}</h4>
            <ul className="flex flex-col gap-2.5 list-none p-0 m-0">
              {services.map(([to, label]) => (
                <li key={to}><Link to={to} className={linkCls}>{label}</Link></li>
              ))}
            </ul>
          </nav>

          {/* Kontak */}
          <div className="col-span-4 lg:col-span-3">
            <h4 className={headCls}>{t('Kontak', 'Contact')}</h4>
            <ul className="flex flex-col gap-2.5 list-none p-0 m-0">
              <li><a href={`mailto:${contactEmail}`} className={linkCls}>{contactEmail}</a></li>
              {waNumber && (
                <li>
                  <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener noreferrer" className={linkCls}>
                    WhatsApp {contactPhone}
                    <ArrowUpRight size={12} strokeWidth={2.4} className="text-slate-400 group-hover:text-current" />
                  </a>
                </li>
              )}
              <li>
                <button type="button" onClick={() => setShowPublicHelp && setShowPublicHelp(true)} className={linkCls}>
                  {t('Pusat bantuan', 'Help center')}
                </button>
              </li>
            </ul>
          </div>

          {/* Akses portal */}
          <div className="col-span-4 lg:col-span-2">
            <h4 className={headCls}>{t('Portal', 'Portal')}</h4>
            <p className="text-[13px] leading-relaxed text-slate-500 dark:text-zinc-400 mb-3">
              {t('Siswa, guru, dan staf masuk dengan akun sekolah.', 'Students and staff sign in with a school account.')}
            </p>
            <button
              type="button"
              onClick={() => { if (setIsLoginModalOpen) setIsLoginModalOpen(true); else window.location.href = '/dashboard'; }}
              className="h-9 px-4 rounded-[var(--ui-radius-control,8px)] text-white text-[13px] font-bold border-none cursor-pointer transition-[filter] hover:brightness-95"
              style={{ backgroundColor: appSettings?.primaryButtonColor || primaryColor }}
            >
              {t('Masuk portal', 'Sign in')}
            </button>
          </div>
        </div>

        <div className="border-t border-slate-200/80 dark:border-white/10 py-5 flex items-center justify-between gap-4 text-xs font-medium text-slate-500 dark:text-zinc-500">
          <p className="m-0">{copyright}</p>
          <p className="m-0">{appName}</p>
        </div>
      </div>
    </footer>
  );
}
