import { Button } from '../../../components/ui.jsx';
import { useState } from'react';
import { Lock } from'lucide-react';
import { PageHeader } from'../../../components/monitoring/ui/index.js';
import { changePasswordViaServer } from '../../../utils/authApi.js';


export default function TabKeamanan(props) {
  const { currentUser, showNotification } = props;
  const [isSaving, setIsSaving] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    if (!newPassword.trim()) {
      if (showNotification) showNotification("Sandi baru tidak boleh kosong!","warning");
      return;
    }
    
    // Match the server password policy.
    if (newPassword.length < 6 || newPassword.length > 128) {
      if (showNotification) showNotification("Panjang password harus antara 6 hingga 128 karakter!","warning");
      return;
    }

    if (newPassword !== confirmPassword) {
      if (showNotification) showNotification("Konfirmasi sandi tidak cocok!","warning");
      return;
    }

    setIsSaving(true);
    try {
      const result = await changePasswordViaServer({ newPassword, authToken: currentUser?.authToken });
      showNotification?.(result.message || 'Kata sandi berhasil diperbarui!', 'success');
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      console.error(err);
      if (showNotification) showNotification(err.message || "Gagal mengubah kata sandi.","danger");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 w-full animate-in fade-in duration-300 relative z-10">
      {!props.hideHeader && (
        <PageHeader
          title="Keamanan Akun"
          description="Ubah kata sandi login Anda secara berkala untuk menjaga keamanan akun Anda."
          icon={Lock}
        />
      )}

      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4 mb-5">
          <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] flex items-center justify-center">
            <Lock size={20} />
          </div>
          <div>
            <h3 className="font-black text-slate-800 text-base tracking-tight">Ubah Kata Sandi</h3>
            <p className="text-[11px] font-bold text-slate-400 mt-0.5">Silakan isi form di bawah ini untuk mengubah kata sandi Anda</p>
          </div>
        </div>

        {/* Password Policy Banner */}
        <div className="bg-slate-50 border border-slate-100 rounded-[var(--ui-radius-small)] p-4 mb-6 text-xs text-slate-600 space-y-1.5 max-w-md">
          <p className="font-black uppercase tracking-widest text-[9px] text-slate-550 mb-2 flex items-center gap-1.5">
            <Lock size={12} className="text-[var(--ui-primary)]" /> Kebijakan Keamanan Password:
          </p>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-[var(--ui-primary)]" />
            <span className="font-semibold text-slate-700">Panjang Karakter:</span> Minimal 6 hingga 128 karakter.
          </div>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-[var(--ui-primary)]" />
            <span className="font-semibold text-slate-700">Keunikan:</span> Tidak bisa menggunakan password yang sama dengan sebelumnya.
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="max-w-md space-y-4">
          <div>
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1.5 ml-1">Sandi Baru</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Masukkan sandi baru"
              className="w-full border border-slate-200 bg-slate-50 p-3.5 rounded-[var(--ui-radius-small)] text-sm font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--ui-primary)]/15"
              required
            />
          </div>
          <div>
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1.5 ml-1">Konfirmasi Sandi Baru</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Konfirmasi sandi baru"
              className="w-full border border-slate-200 bg-slate-50 p-3.5 rounded-[var(--ui-radius-small)] text-sm font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--ui-primary)]/15"
              required
            />
          </div>
          <Button
            variant="primary"
            type="submit"
            disabled={isSaving}
            className="w-full justify-center shadow-xs font-bold"
          >
            Simpan Kata Sandi
          </Button>
        </form>
      </div>
    </div>
  );
}
