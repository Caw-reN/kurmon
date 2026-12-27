import React, { useState, useEffect, useMemo } from 'react';
import { ShieldAlert, Eye, EyeOff, X, Lock } from '../ui/publicIconComponents.js';
import { writeSessionUser } from '../../utils/adminHelpers.js';
import { useAppStore } from '../../store/useAppStore.js';
import { useDataStore } from '../../store/useDataStore.js';

function evaluatePasswordStrength(pw, minLen = 6) {
  if (!pw) return { score: 0, label: '', color: 'bg-slate-200 dark:bg-zinc-700', textColor: 'text-slate-400' };
  let score = 0;
  if (pw.length >= minLen) score += 1;
  if (pw.length >= Math.max(minLen + 3, 10)) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;
  else if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 0.5;

  if (score < 2) {
    return { score: 1, label: 'Lemah', color: 'bg-rose-500', textColor: 'text-rose-600 dark:text-rose-400' };
  }
  if (score < 3.2) {
    return { score: 2, label: 'Sedang', color: 'bg-amber-500', textColor: 'text-amber-600 dark:text-amber-400' };
  }
  return { score: 3, label: 'Kuat', color: 'bg-emerald-500', textColor: 'text-emerald-600 dark:text-emerald-400' };
}

export default function DefaultPasswordModal({ currentUser, setCurrentUser, showNotification }) {
  const appSettingsA = useAppStore((state) => state.appSettings);
  const appSettingsB = useDataStore((state) => state.appSettings);
  const forceChangePolicy = Boolean(
    appSettingsA?.forceChangeDefaultPassword ?? appSettingsB?.forceChangeDefaultPassword
  );
  const isAdminAccount = ['admin', 'superadmin'].includes(String(currentUser?.role || '').toLowerCase());
  const minimumLength = isAdminAccount ? 15 : 6;
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isDismissed, setIsDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('skip_default_pw_modal') === 'true';
    } catch {
      return false;
    }
  });

  const userKey = String(currentUser?.code || currentUser?.username || currentUser?.id || '').trim().toLowerCase();

  // Whenever currentUser identity changes, ensure modal state aligns
  useEffect(() => {
    if (currentUser) {
      const isChanged = typeof localStorage !== 'undefined' && localStorage.getItem(`pwd_changed_${userKey}`) === 'true';
      if (currentUser.hasChangedPassword === true || currentUser.isDefaultPassword === false || isChanged) {
        setIsDismissed(true);
        return;
      }
      const lastPromptedUser = sessionStorage.getItem('last_prompted_pw_user');
      if (lastPromptedUser !== userKey) {
        sessionStorage.removeItem('skip_default_pw_modal');
        sessionStorage.setItem('last_prompted_pw_user', userKey);
        setIsDismissed(false);
      }
    }
  }, [userKey, currentUser?.hasChangedPassword, currentUser?.isDefaultPassword]);

  // Check if password has been changed in localStorage for this user
  const isChangedInStorage = typeof localStorage !== 'undefined' && (
    localStorage.getItem(`pwd_changed_${userKey}`) === 'true'
  );

  // Strictly ONLY show if user has default password, has NOT changed password, and has NOT marked changed
  const isEnforced = Boolean(isAdminAccount || currentUser?.mustChangePassword || forceChangePolicy);
  const isDefaultPassword = Boolean(
    currentUser &&
    currentUser.isDefaultPassword === true &&
    currentUser.hasChangedPassword !== true &&
    (isEnforced || !isChangedInStorage)
  );
  const strength = useMemo(() => evaluatePasswordStrength(newPassword, minimumLength), [newPassword, minimumLength]);

  if (!isDefaultPassword || (isDismissed && !isEnforced)) return null;

  const handleDismiss = () => {
    setIsDismissed(true);
    try {
      sessionStorage.setItem('skip_default_pw_modal', 'true');
    } catch (e) {
      console.error(e);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const pw = newPassword;
    const confirmPw = confirmPassword;

    if (isAdminAccount && !oldPassword) {
      setErrorMessage('Masukkan kata sandi saat ini untuk memverifikasi akun admin.');
      return;
    }

    if (!pw.trim()) {
      setErrorMessage('Kata sandi baru tidak boleh kosong!');
      return;
    }

    if (pw.length < minimumLength || pw.length > 128) {
      setErrorMessage(`Panjang kata sandi harus antara ${minimumLength} hingga 128 karakter!`);
      return;
    }

    const usernameStr = String(currentUser?.code || currentUser?.username || currentUser?.id || '').trim().toLowerCase();
    if (pw.toLowerCase() === usernameStr || pw === '123' || pw === '123456' || pw === 'admin123') {
      setErrorMessage('Kata sandi terlalu mudah ditebak! Silakan buat kata sandi lain yang lebih aman.');
      return;
    }

    if (pw !== confirmPw) {
      setErrorMessage('Konfirmasi kata sandi tidak cocok!');
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Session-Id': `${currentUser?.sessionId || ''}`
        },
        body: JSON.stringify({ oldPassword: isAdminAccount ? oldPassword : undefined, newPassword: pw })
      });

      const data = await response.json();
      if (data.ok) {
        setIsDismissed(true);
        try {
          sessionStorage.setItem('skip_default_pw_modal', 'true');
          if (userKey) {
            localStorage.setItem(`pwd_changed_${userKey}`, 'true');
          }
        } catch (e) {
          console.error(e);
        }

        const updatedUser = {
          ...currentUser,
          isDefaultPassword: false,
          hasChangedPassword: true,
          mustChangePassword: false
        };
        writeSessionUser(updatedUser);
        if (setCurrentUser) setCurrentUser(updatedUser);

        if (showNotification) {
          showNotification(data.message || 'Kata sandi berhasil diperbarui!', 'success');
        }
        setNewPassword('');
        setConfirmPassword('');
        setOldPassword('');
      } else {
        setErrorMessage(data.message || 'Gagal mengubah kata sandi. Silakan coba lagi.');
      }
    } catch (err) {
      console.error('DefaultPasswordModal error:', err);
      setErrorMessage('Terjadi kesalahan jaringan saat mengubah kata sandi.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-300">
      <div className="bg-white dark:bg-[#111114] rounded-[var(--ui-radius-card)] shadow-2xl border border-slate-100/80 dark:border-white/10 w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden transform transition-all animate-in zoom-in-95 duration-200">
        
        {/* Dynamic Theme Banner Header */}
        <div className="bg-white dark:bg-[#111114] px-5 py-6 sm:px-8 sm:py-8 text-slate-800 dark:text-zinc-100 text-center relative shrink-0 border-b border-slate-100/60 dark:border-white/10">
          {!isEnforced && <button
            type="button"
            onClick={handleDismiss}
            title="Nanti Saja"
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-50 dark:bg-white/10 hover:bg-slate-100 dark:hover:bg-white/15 text-slate-400 hover:text-slate-600 dark:text-zinc-300 flex items-center justify-center transition-all cursor-pointer"
          >
            <X size={16} />
          </button>}
          
          <div className="flex flex-col items-center justify-center relative z-10">
            <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-slate-50 dark:bg-white/5 mb-4 shadow-sm border border-slate-100 dark:border-white/10">
              {isEnforced ? <Lock size={26} className="text-amber-600 dark:text-amber-400" /> : <ShieldAlert size={28} className="text-slate-700 dark:text-zinc-200" />}
            </div>

            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-zinc-100">
              {isEnforced ? 'Wajib Ubah Kata Sandi' : 'Ubah Kata Sandi'}
            </h2>
            <p className="text-sm font-medium text-slate-500 dark:text-zinc-400 mt-2 max-w-sm mx-auto leading-relaxed">
              {isEnforced
                ? 'Kebijakan keamanan sekolah mewajibkan penggantian kata sandi bawaan sebelum melanjutkan aktivitas.'
                : 'Silakan perbarui kata sandi bawaan Anda ke kata sandi yang lebih aman untuk melindungi akun Anda.'}
            </p>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-8 space-y-5 overflow-y-auto custom-scrollbar bg-white dark:bg-[#111114]">

          {errorMessage && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-[var(--ui-radius-small)] text-xs font-bold animate-in shake duration-200 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0"></span>
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isAdminAccount && (
              <div>
                <label htmlFor="default-admin-current-password" className="text-[11px] font-black uppercase tracking-wider text-slate-700 block mb-1.5">Kata Sandi Saat Ini <span className="text-rose-500">*</span></label>
                <input id="default-admin-current-password" type="password" value={oldPassword} onChange={event => setOldPassword(event.target.value)} autoComplete="current-password" required className="w-full bg-slate-50/80 border border-slate-200 rounded-[var(--ui-radius-small)] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:border-[var(--ui-primary)] focus:ring-2 focus:ring-[var(--ui-primary)]/20 outline-none transition-all" />
              </div>
            )}
            <div>
              <label className="text-[11px] font-black uppercase tracking-wider text-slate-700 block mb-1.5">
                Kata Sandi Baru <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={`Masukkan kata sandi baru (${minimumLength}–128 karakter)`}
                  minLength={minimumLength}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                  className="w-full bg-slate-50/80 border border-slate-200 rounded-[var(--ui-radius-small)] px-3.5 py-2.5 pr-10 text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:border-[var(--ui-primary)] focus:ring-2 focus:ring-[var(--ui-primary)]/20 outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer p-1"
                >
                  {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {newPassword && (
                <div className="mt-2 space-y-1">
                  <div className="grid grid-cols-3 gap-1.5">
                    {[1, 2, 3].map((step) => (
                      <div
                        key={step}
                        className={`h-1.5 rounded-full transition-colors ${
                          strength.score >= step ? strength.color : 'bg-slate-200 dark:bg-zinc-700'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-slate-400 dark:text-zinc-500">Kekuatan sandi</span>
                    <span className={strength.textColor}>{strength.label}</span>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="text-[11px] font-black uppercase tracking-wider text-slate-700 block mb-1.5">
                Konfirmasi Kata Sandi Baru <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showConfirmPw ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  autoComplete="new-password"
                  required
                  className="w-full bg-slate-50/80 border border-slate-200 rounded-[var(--ui-radius-small)] px-3.5 py-2.5 pr-10 text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:border-[var(--ui-primary)] focus:ring-2 focus:ring-[var(--ui-primary)]/20 outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPw(!showConfirmPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer p-1"
                >
                  {showConfirmPw ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {newPassword && (
                <div className="mt-2 space-y-1">
                  <div className="grid grid-cols-3 gap-1.5">
                    {[1, 2, 3].map((step) => (
                      <div
                        key={step}
                        className={`h-1.5 rounded-full transition-colors ${
                          strength.score >= step ? strength.color : 'bg-slate-200 dark:bg-zinc-700'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-slate-400 dark:text-zinc-500">Kekuatan sandi</span>
                    <span className={strength.textColor}>{strength.label}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 flex flex-col sm:flex-row gap-3">
              {!isEnforced && <button
                type="button"
                onClick={handleDismiss}
                className="w-full sm:w-auto px-5 py-3 bg-white dark:bg-[#18181C] hover:bg-slate-50 dark:hover:bg-white/10 active:scale-95 text-slate-600 dark:text-zinc-300 font-bold rounded-2xl transition-all text-sm flex items-center justify-center gap-2 cursor-pointer border border-slate-200 dark:border-white/10"
              >
                <span>Nanti Saja</span>
              </button>}
              <button
                type="submit"
                disabled={isLoading}
                className="flex-1 bg-[var(--ui-primary)] hover:opacity-90 active:scale-95 text-white font-black py-3 px-5 rounded-2xl shadow-sm shadow-[var(--ui-primary)]/20 transition-all flex items-center justify-center gap-2 text-sm disabled:opacity-50 cursor-pointer border-none"
              >
                {isLoading ? (
                  <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <>
                    <span>Simpan Sandi Baru</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
