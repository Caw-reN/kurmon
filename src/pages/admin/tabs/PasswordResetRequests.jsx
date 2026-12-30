import { useState } from 'react';
import { KeyRound } from '../../../components/ui/publicIconComponents.js';
import { Button } from '../../../components/ui.jsx';
import { useAppStore } from '../../../store/useAppStore.js';
import useFiturStore from '../../../store/monitoring/fiturStore.js';
import { hashPassword } from '../../../utils/auth.js';
import { createTemporaryPassword, resetUserPasswordViaServer } from '../../../utils/authApi.js';

const normalize = value => String(value ?? '').trim().toLowerCase();
const sameAccount = (a, b) => normalize(a.username) === normalize(b.username) && normalize(a.role) === normalize(b.role);

const getTrust = request => {
  if (request.reason === 'default_password') {
    if (request.phoneStatus === 'match') return { safe: true, label: 'Nomor cocok dengan data' };
    return request.phoneStatus === 'different'
      ? { safe: false, label: 'Nomor beda dari data', warning: `Nomor terdaftar akun ini ${request.registeredWhatsapp}, bukan nomor yang diminta. Bisa jadi orang lain yang tahu kode akunnya.` }
      : { safe: false, label: 'Nomor belum terdata', warning: 'Akun ini belum punya nomor terdaftar, jadi pemilik nomor belum bisa dipastikan.' };
  }
  return request.verified === true
    ? { safe: true, label: 'WA terverifikasi' }
    : { safe: false, label: 'Belum terverifikasi', warning: 'Pemohon belum membuktikan memegang nomor ini.' };
};

export default function PasswordResetRequests({ teachers = [], staffs = [], students = [], setTeachers, setStaffs, setStudents, saveDatabaseNow, currentUser, showNotification }) {
  const requests = useAppStore(state => state.passwordResetRequests) || [];
  const updateRequest = useAppStore(state => state.updatePasswordResetRequest);
  const pending = requests.filter(request => request.status === 'pending');
  const [processingIds, setProcessingIds] = useState(new Set());
  const [issuedPassword, setIssuedPassword] = useState(null);
  const [confirmingId, setConfirmingId] = useState(null); // permintaan tanpa OTP wajib konfirmasi dua langkah

  const findTarget = request => {
    const username = normalize(request.username);
    const groups = [
      { category: 'guru', records: teachers, setRecords: setTeachers, key: 'teachers', getCode: person => person.code || person.id },
      { category: 'karyawan', records: staffs, setRecords: setStaffs, key: 'staffs', getCode: person => person.code || person.staff_code || person.id },
      { category: 'siswa', records: students, setRecords: setStudents, key: 'students', getCode: person => person.nis || person.code || person.id },
    ];
    const preferred = groups.filter(group => !request.role || normalize(request.role) === group.category || (normalize(request.role) === 'staff' && group.category === 'karyawan'));
    const candidates = preferred.length ? preferred : groups;
    const exact = candidates.flatMap(group => group.records.filter(person => normalize(group.getCode(person)) === username).map(person => ({ ...group, person })));
    if (exact.length === 1) return exact[0];
    if (exact.length > 1) return null;
    const byName = candidates.flatMap(group => group.records.filter(person => normalize(person.name || person.nama) === username).map(person => ({ ...group, person })));
    return byName.length === 1 ? byName[0] : null;
  };

  const setProcessing = (id, active) => setProcessingIds(previous => {
    const next = new Set(previous);
    if (active) next.add(id); else next.delete(id);
    return next;
  });

  const handleApprove = async request => {
    if (processingIds.has(request.id) || issuedPassword) return;
    if (!getTrust(request).safe && confirmingId !== request.id) {
      setConfirmingId(request.id);
      return;
    }
    setConfirmingId(null);
    const target = findTarget(request);
    if (!target) {
      showNotification?.('Akun tidak ditemukan atau identitas tidak unik. Periksa data pengguna sebelum menyetujui.', 'warning');
      return;
    }
    setProcessing(request.id, true);
    let password = '';
    let passwordChanged = false;
    try {
      password = createTemporaryPassword();
      const hash = await hashPassword(password);
      const userId = target.getCode(target.person);
      await resetUserPasswordViaServer({ userId, category: target.category, newPassword: password, sessionId: currentUser?.sessionId });
      passwordChanged = true;
      const changedAt = new Date().toISOString();
      const nextRecords = target.records.map(person => normalize(target.getCode(person)) === normalize(userId)
        ? { ...person, password: hash, hasChangedPassword: false, passwordChangedAt: changedAt }
        : person);
      target.setRecords?.(nextRecords);
      // Permintaan lain untuk akun yang sama ikut ditutup supaya tidak tersetujui dua kali.
      const duplicates = pending.filter(item => item.id !== request.id && sameAccount(item, request)).map(item => item.id);
      const nextRequests = requests.map(item => item.id === request.id
        ? { ...item, status: 'approved' }
        : duplicates.includes(item.id) ? { ...item, status: 'rejected' } : item);
      await saveDatabaseNow({ [target.key]: nextRecords, passwordResetRequests: nextRequests }, 'menyetujui reset sandi');
      updateRequest(request.id, { status: 'approved' });
      duplicates.forEach(id => updateRequest(id, { status: 'rejected' }));
      setIssuedPassword({ username: request.username, password });

      const waEnabled = useFiturStore.getState().isFiturAktif('wa_auto_password') ?? true;
      let waStatus = '';
      if (waEnabled && request.whatsapp) {
        try {
          const response = await fetch('/api/whatsapp/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Session-Id': `${currentUser?.sessionId}` },
            body: JSON.stringify({ phone: request.whatsapp, recipient_name: target.person.name || target.person.nama || request.username, message: `Sandi akun sekolah Anda (${request.username}) sudah diperbarui oleh Admin.\nSandi sementara: ${password}\nSaat login Anda wajib menggantinya. Jangan berikan sandi ini kepada siapa pun.`, trigger_type: 'reset_password_admin' }),
          });
          const result = await response.json();
          waStatus = response.ok && result.ok ? ' Terkirim melalui WhatsApp.' : ' Pengiriman WhatsApp gagal.';
        } catch {
          waStatus = ' Pengiriman WhatsApp gagal.';
        }
      }
      showNotification?.(`Reset sandi ${request.username} berhasil.${waStatus}`, 'success');
    } catch (error) {
      if (passwordChanged) setIssuedPassword({ username: request.username, password });
      showNotification?.(passwordChanged
        ? `Sandi sudah berubah, tetapi status permintaan belum tersimpan. ${error.message}`
        : `Gagal mereset sandi: ${error.message}`, passwordChanged ? 'warning' : 'error');
    } finally {
      setProcessing(request.id, false);
    }
  };

  const handleReject = async request => {
    if (processingIds.has(request.id)) return;
    setProcessing(request.id, true);
    try {
      const nextRequests = requests.map(item => item.id === request.id ? { ...item, status: 'rejected' } : item);
      await saveDatabaseNow({ passwordResetRequests: nextRequests }, 'menolak reset sandi');
      updateRequest(request.id, { status: 'rejected' });
      showNotification?.('Permintaan reset sandi ditolak.', 'success');
    } catch (error) {
      showNotification?.(`Gagal menolak permintaan: ${error.message}`, 'error');
    } finally {
      setProcessing(request.id, false);
    }
  };

  return (
    <section className="rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-white p-4 sm:p-5">
      <div className="flex items-center gap-2 text-slate-800">
        <KeyRound size={18} className="text-amber-700" />
        <h3 className="text-sm font-bold">Permintaan sandi baru {pending.length > 0 && `(${pending.length})`}</h3>
      </div>
      <p className="mt-1 text-xs text-slate-500">Label hijau berarti sandi dikirim ke nomor yang memang terdaftar. Label merah hanya boleh disetujui setelah identitas orangnya dipastikan.</p>
      {issuedPassword && <div className="mt-3 rounded-[var(--ui-radius-control)] border border-amber-200 bg-amber-50 p-3 text-xs">
        <p className="font-bold text-amber-900">Sandi sementara {issuedPassword.username} — tampil sampai ditutup</p>
        <p className="mt-1 break-all font-mono text-sm text-slate-900">{issuedPassword.password}</p>
        <div className="mt-2 flex gap-2"><Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(issuedPassword.password)}>Salin</Button><Button size="sm" variant="ghost" onClick={() => setIssuedPassword(null)}>Tutup</Button></div>
      </div>}
      {pending.length === 0 ? <p className="mt-4 text-xs text-slate-500">Tidak ada permintaan yang menunggu.</p> : (
        <div className="mt-4 space-y-2">
          {pending.map(request => {
            const trust = getTrust(request);
            const rivals = pending.filter(item => item.id !== request.id && sameAccount(item, request)).length;
            return <div key={request.id} className="flex flex-col gap-2 rounded-[var(--ui-radius-control)] border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-800">
                <span className="truncate">{request.name ? `${request.name} (${request.username})` : request.username}</span>
                <span className={`rounded-[var(--ui-radius-small)] border px-1.5 py-0.5 text-[10px] font-bold ${trust.safe ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>
                  {trust.label}
                </span>
              </p>
              <p className="text-[11px] text-slate-500">{request.reason === 'default_password' ? 'Sandi bawaan' : 'Lupa sandi'} · {request.role || 'Pengguna'} · {request.whatsapp || 'Tanpa WhatsApp'} · {request.requestedAt ? new Date(request.requestedAt).toLocaleString('id-ID') : 'Waktu tidak tersedia'}</p>
              {confirmingId === request.id && <p className="mt-1 text-[11px] font-semibold text-rose-700">{trust.warning} Lanjutkan hanya jika Anda sudah memastikan sendiri orangnya.</p>}
              {rivals > 0 && <p className="mt-1 text-[11px] font-semibold text-rose-700">Ada {rivals} permintaan lain untuk akun ini. Pastikan mana pemilik aslinya.</p>}
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => handleApprove(request)} disabled={processingIds.has(request.id) || Boolean(issuedPassword)}>{processingIds.has(request.id) ? 'Memproses...' : confirmingId === request.id ? 'Sudah dicek, reset' : 'Setujui & reset'}</Button>
              <Button size="sm" variant="outline" onClick={() => handleReject(request)} disabled={processingIds.has(request.id)}>Tolak</Button>
            </div>
          </div>;
          })}
        </div>
      )}
    </section>
  );
}
