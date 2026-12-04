import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, ShieldAlert, Users } from 'lucide-react';
import { Button } from '../../../components/ui.jsx';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import { changePasswordViaServer } from '../../../utils/authApi.js';

export default function TabKeamanan(props) {
  const { currentUser, showNotification } = props;
  const isAdmin = ['admin', 'superadmin'].includes(String(currentUser?.role || '').toLowerCase());
  const minimumLength = isAdmin ? 15 : 6;
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleChangePassword = async (event) => {
    event.preventDefault();
    if (isSaving) return;
    if (!oldPassword) {
      showNotification?.('Masukkan kata sandi saat ini untuk verifikasi.', 'warning');
      return;
    }
    if (!newPassword.trim() || newPassword.length < minimumLength || newPassword.length > 128) {
      showNotification?.(`Kata sandi baru harus ${minimumLength}–128 karakter.`, 'warning');
      return;
    }
    if (newPassword !== confirmPassword) {
      showNotification?.('Konfirmasi kata sandi baru tidak cocok.', 'warning');
      return;
    }

    setIsSaving(true);
    try {
      const result = await changePasswordViaServer({ oldPassword, newPassword, authToken: currentUser?.authToken });
      showNotification?.(result.message || 'Kata sandi berhasil diperbarui.', 'success');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      showNotification?.(error.message || 'Gagal mengubah kata sandi.', 'danger');
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass = 'w-full rounded-[var(--ui-radius-small)] border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-800 focus:border-[var(--ui-primary)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--ui-primary)]/15';

  return (
    <div className="space-y-4 w-full animate-in fade-in duration-300">
      {!props.hideHeader && (
        <PageHeader title="Keamanan Akun" description="Verifikasi identitas sebelum memperbarui kata sandi akun." icon={Lock} />
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: ShieldCheck, label: 'Verifikasi ulang', detail: 'Sandi saat ini wajib dimasukkan.', color: 'border-sky-200 bg-sky-50 text-sky-700' },
          { icon: KeyRound, label: 'Sandi baru', detail: `Minimal ${minimumLength} karakter; frasa panjang diperbolehkan.`, color: 'border-violet-200 bg-violet-50 text-violet-700' },
          { icon: Users, label: 'Sesi lain', detail: 'Sesi perangkat lain dicabut setelah perubahan.', color: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
        ].map(item => (
          <div key={item.label} className={`flex items-start gap-3 rounded-[var(--ui-radius-card)] border p-4 ${item.color}`}>
            <item.icon size={19} className="mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold">{item.label}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{item.detail}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-[var(--ui-radius-card)] border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-5 flex items-start gap-3 border-b border-slate-100 pb-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] bg-amber-100 text-amber-700"><ShieldAlert size={20} /></span>
          <div>
            <h3 className="text-base font-bold text-slate-800">Ubah kata sandi</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">Gunakan kata sandi unik yang belum dipakai pada layanan lain. Akun di perangkat ini tetap masuk setelah perubahan.</p>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="max-w-xl space-y-4">
          <div>
            <label htmlFor="security-current-password" className="mb-1.5 block text-xs font-bold text-slate-700">Kata sandi saat ini</label>
            <input id="security-current-password" type={showPasswords ? 'text' : 'password'} value={oldPassword} onChange={event => setOldPassword(event.target.value)} autoComplete="current-password" className={inputClass} required />
          </div>
          <div>
            <label htmlFor="security-new-password" className="mb-1.5 block text-xs font-bold text-slate-700">Kata sandi baru</label>
            <input id="security-new-password" type={showPasswords ? 'text' : 'password'} value={newPassword} onChange={event => setNewPassword(event.target.value)} autoComplete="new-password" minLength={minimumLength} maxLength={128} className={inputClass} required />
            <p className="mt-1 text-[11px] text-slate-500">{newPassword.length}/128 karakter · minimum {minimumLength} karakter</p>
          </div>
          <div>
            <label htmlFor="security-confirm-password" className="mb-1.5 block text-xs font-bold text-slate-700">Ulangi kata sandi baru</label>
            <input id="security-confirm-password" type={showPasswords ? 'text' : 'password'} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} autoComplete="new-password" className={inputClass} required />
          </div>
          <button type="button" onClick={() => setShowPasswords(value => !value)} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900">
            {showPasswords ? <EyeOff size={16} /> : <Eye size={16} />}
            {showPasswords ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
          </button>
          <Button variant="primary" type="submit" disabled={isSaving} className="w-full justify-center font-bold sm:w-auto">
            {isSaving ? 'Menyimpan...' : 'Verifikasi dan simpan sandi'}
          </Button>
        </form>
      </div>
    </div>
  );
}
