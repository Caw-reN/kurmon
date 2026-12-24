import { useState, useEffect } from 'react';
import { User, Edit2, Building2, Loader2, Lock, Calendar, X, Shield, GraduationCap, MapPin, Phone } from '../../../components/ui/publicIconComponents.js';
import PageHeader from '../../../components/monitoring/ui/PageHeader.jsx';
import useAuthStore from '../../../store/monitoring/authStore';

/**
 * student/ProfilSiswa.jsx — Full Student Profile synced with admin via useAppStore + API
 */
const ProfilSiswa = () => {
  const { user } = useAuthStore();

  const [studentProfile, setStudentProfile] = useState(null);
  const [pklData, setPklData] = useState(null);
  const [perusahaan, setPerusahaan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passForm, setPassForm] = useState({ oldPass: '', newPass: '', confirmPass: '' });
  const [passError, setPassError] = useState('');
  const [passSuccess, setPassSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showTtlModal, setShowTtlModal] = useState(false);
  const [ttlForm, setTtlForm] = useState({ tempat_lahir: '', tanggal_lahir: '' });
  const [ttlError, setTtlError] = useState('');
  const [ttlSuccess, setTtlSuccess] = useState('');

  const sessionId = user?.sessionId || (() => {
    try {
      const raw = sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1');
      return raw ? JSON.parse(raw)?.sessionId || null : null;
    } catch { return null; }
  })();

  useEffect(() => {
    if (!sessionId) { setLoading(false); return; }
    setLoading(true);
    Promise.all([
      fetch('/api/student/profile', { headers: { 'X-Session-Id': sessionId } }).then(r => r.json()).catch(() => ({})),
      fetch('/api/monitoring/pkl-students', { headers: { 'X-Session-Id': sessionId } }).then(r => r.json()).catch(() => ({})),
    ]).then(([profileRes, studentsRes]) => {
      if (profileRes.ok && profileRes.data) {
        setStudentProfile(profileRes.data);
      }
      if (studentsRes.ok && Array.isArray(studentsRes.data)) {
        const myRecord = studentsRes.data.find(s => s.nis === user?.username || s.nis === user?.nis);
        setPklData(myRecord || null);
        setPerusahaan(myRecord?.location_id ? {
          nama_perusahaan: myRecord.company_name,
          bidang: myRecord.company_field,
          alamat: myRecord.company_address,
          telepon: myRecord.company_phone,
        } : null);
      }
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [sessionId, user]);

  const currentStudent = studentProfile || user || {};

  const nama = currentStudent.name || currentStudent.nama || currentStudent.namaSiswa || user?.name || user?.username || 'Siswa';
  const nis = currentStudent.nis || currentStudent.username || user?.username || user?.nis || '-';
  const nisn = currentStudent.nisn || user?.nisn || '-';
  const ttl = currentStudent.ttl || user?.ttl || '-';
  const hasTtl = Boolean(ttl && !['-', 'belum diisi'].includes(String(ttl).trim().toLowerCase()));
  const kelas = currentStudent.class_name || currentStudent.kelas || user?.class_name || user?.kelas || '-';
  const jurusan = currentStudent.jurusan || currentStudent.major || user?.jurusan || user?.major || '-';
  const photoUrl = currentStudent.photo || currentStudent.foto || pklData?.photo_url || user?.photo || user?.foto || null;
  const initials = nama.substring(0, 2).toUpperCase();

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess('');
    if (!passForm.newPass || passForm.newPass.length < 6) { setPassError('Password baru minimal 6 karakter.'); return; }
    if (passForm.newPass !== passForm.confirmPass) { setPassError('Konfirmasi password tidak cocok.'); return; }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Session-Id': sessionId },
        body: JSON.stringify({ oldPassword: passForm.oldPass, newPassword: passForm.newPass })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        try {
          const raw = sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1');
          if (raw) {
            const parsed = JSON.parse(raw);
            parsed.mustChangePassword = false;
            parsed.isDefaultPassword = false;
            sessionStorage.setItem('school_schedule_session_v1', JSON.stringify(parsed));
            localStorage.setItem('school_schedule_session_v1', JSON.stringify(parsed));
          }
        } catch {}
        setPassSuccess('Password berhasil diperbarui!');
        setPassForm({ oldPass: '', newPass: '', confirmPass: '' });
        setTimeout(() => { setShowPasswordModal(false); setPassSuccess(''); }, 1500);
      } else {
        setPassError(data.message || data.error || 'Gagal mengubah password.');
      }
    } catch { setPassError('Terjadi kesalahan sistem.'); }
    setSubmitting(false);
  };

  const handleTtlSubmit = async (event) => {
    event.preventDefault();
    setTtlError('');
    setTtlSuccess('');
    if (!ttlForm.tempat_lahir.trim() || !ttlForm.tanggal_lahir) {
      setTtlError('Tempat dan tanggal lahir wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch('/api/student/profile/ttl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Session-Id': `${sessionId}` },
        body: JSON.stringify(ttlForm),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || 'Data gagal disimpan.');
      setTtlSuccess(result.message);
      if (result.mode === 'saved' && result.data?.ttl) {
        setStudentProfile(previous => ({ ...(previous || {}), ttl: result.data.ttl }));
      }
      setTimeout(() => {
        setShowTtlModal(false);
        setTtlSuccess('');
        setTtlForm({ tempat_lahir: '', tanggal_lahir: '' });
      }, 1800);
    } catch (error) {
      setTtlError(error.message || 'Data gagal disimpan.');
    } finally {
      setSubmitting(false);
    }
  };

  const pembimbing = pklData?.teacher_name || pklData?.teacher_code || 'Belum ditugaskan';

  return (
    <div className="w-full min-w-0 space-y-3 sm:space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <PageHeader showOnMobile title="Profil" icon={User} />
      <section className="ui-card flex min-w-0 items-center gap-3 bg-white p-3.5 sm:p-4" aria-label="Identitas akun">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[var(--ui-radius-control)] bg-slate-100 text-lg font-semibold text-[var(--ui-primary)] sm:h-16 sm:w-16">
          {loading ? <Loader2 className="h-[22px] w-[22px] animate-spin text-slate-400" aria-label="Memuat foto" />
            : photoUrl ? <img src={photoUrl} alt="Foto siswa" className="h-full w-full object-cover" /> : initials}
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-semibold leading-snug break-words">{nama}</h2>
          <p className="mt-0.5 text-xs text-slate-600">NIS {nis} · {kelas}{jurusan !== '-' && ` · ${jurusan}`}</p>
          {!studentProfile && !loading && <p className="mt-1 text-xs text-slate-600">Menampilkan data dari sesi masuk.</p>}
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Identitas Akun */}
        <div className="ui-card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--ui-border-muted)] bg-[var(--ui-surface-muted)] px-4 py-3 text-[var(--ui-text)]">
            <User className="h-4 w-4" />
            <h3 className="text-sm font-semibold leading-snug text-slate-800">Identitas Siswa</h3>
          </div>
          <div className="grid grid-cols-2 gap-2 p-3">
            {[
              { label: 'NIS / Nomor Induk', value: nis, Icon: Shield, bg: 'bg-indigo-50 border-indigo-200 text-indigo-700' },
              { label: 'NISN', value: nisn, Icon: Shield, bg: 'bg-sky-50 border-sky-200 text-sky-700' },
              { label: 'Nama Lengkap', value: nama, Icon: User, bg: 'bg-slate-100 border-slate-200 text-slate-600' },
              { label: 'Tempat, Tanggal Lahir', value: ttl, Icon: Calendar, bg: 'bg-amber-50 border-amber-200 text-amber-700', editable: true },
              { label: 'Kelas', value: kelas, Icon: GraduationCap, bg: 'bg-cyan-50 border-cyan-200 text-cyan-700' },
              { label: 'Jurusan', value: jurusan, Icon: GraduationCap, bg: 'bg-purple-50 border-purple-200 text-purple-700' },
            ].map(({ label, value, Icon: FieldIcon, bg, editable }) => (
              <div key={label} className={label === 'Nama Lengkap' || editable ? 'col-span-2 flex min-w-0 items-center gap-2 rounded-[var(--ui-radius-small)] bg-slate-50 p-2.5' : 'flex min-w-0 items-center gap-2 rounded-[var(--ui-radius-small)] bg-slate-50 p-2.5'}>
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] border ${bg}`}>
                  <FieldIcon className="h-[15px] w-[15px]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-semibold text-slate-500">{label}</p>
                  <p className="truncate text-xs font-bold leading-snug text-slate-800" title={String(value)}>{value}</p>
                </div>
                {editable && (
                  <button
                    type="button"
                    onClick={() => {
                      setTtlError('');
                      setTtlSuccess('');
                      setTtlForm(previous => ({ ...previous, tempat_lahir: hasTtl ? String(ttl).split(',')[0].trim() : '' }));
                      setShowTtlModal(true);
                    }}
                    className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-[var(--ui-radius-small)] border border-[color-mix(in_srgb,var(--ui-primary,#064e3b)_25%,transparent)] bg-white px-2 text-[11px] font-semibold text-[var(--ui-primary,#064e3b)]"
                  >
                    <Edit2 className="h-3 w-3" /> {hasTtl ? 'Ajukan Perubahan' : 'Isi Data'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Status PKL & Perusahaan */}
        <div className="ui-card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--ui-border-muted)] bg-[var(--ui-surface-muted)] px-4 py-3 text-[var(--ui-text)]">
            <Building2 className="h-4 w-4" />
            <h3 className="text-sm font-semibold leading-snug text-slate-800">Penempatan PKL</h3>
          </div>
          <div className="space-y-3 p-3.5">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-8 gap-2 text-slate-600">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs font-semibold">Memuat data PKL...</span>
              </div>
            ) : perusahaan ? (
              <div className="space-y-3">
                <div className="p-4 rounded-[var(--ui-radius-control)] bg-[color-mix(in_srgb,var(--ui-primary,#064e3b)_8%,transparent)] border border-[color-mix(in_srgb,var(--ui-primary,#064e3b)_20%,transparent)]">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary,#064e3b)] flex items-center justify-center shrink-0">
                      <Building2 className="h-[18px] w-[18px]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-600 font-black uppercase tracking-wider">Perusahaan PKL</p>
                      <p className="text-sm font-black text-slate-800 truncate">{perusahaan.nama_perusahaan || '-'}</p>
                      {perusahaan.bidang && <p className="text-xs text-slate-500 font-medium mt-0.5">{perusahaan.bidang}</p>}
                    </div>
                  </div>
                </div>
                {[
                  { label: 'Alamat', value: perusahaan.alamat || '-', Icon: MapPin },
                  { label: 'Guru Pembimbing', value: pembimbing, Icon: User },
                  { label: 'Kontak / Telp', value: perusahaan.telepon || perusahaan.telp || perusahaan.kontak || '-', Icon: Phone },
                ].map(({ label, value, Icon: InfoIcon }) => (
                  <div key={label} className="flex items-start gap-3 py-1">
                    <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center shrink-0 mt-0.5">
                      <InfoIcon className="h-[15px] w-[15px]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-600 font-black uppercase tracking-wider">{label}</p>
                      <p className="text-xs font-bold text-slate-700 leading-snug">{value}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-[var(--ui-radius-small)] bg-slate-50 p-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] bg-white text-slate-400">
                  <Building2 className="h-[18px] w-[18px] opacity-60" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-700">Belum ada penempatan PKL</p>
                  <p className="mt-0.5 text-xs text-slate-500">Data belum diatur oleh sekolah.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── KEAMANAN AKUN ─────────────────────────────────────── */}
      <div className="ui-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-[var(--ui-border-muted)] bg-[var(--ui-surface-muted)] px-4 py-3 text-[var(--ui-text)]">
          <Lock className="h-4 w-4" />
          <h3 className="text-sm font-semibold leading-snug text-slate-800">Keamanan Akun</h3>
        </div>
        <div className="flex flex-col justify-between gap-2 p-3.5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-bold text-slate-800">Ganti Kata Sandi</p>
            <p className="mt-0.5 text-xs text-slate-600">Gunakan kata sandi yang kuat dan unik.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswordModal(true)}
            className="flex h-9 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[var(--ui-radius-control)] border-none bg-[var(--ui-primary,#064e3b)] px-4 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-95 sm:w-auto"
          >
            Ubah Password
          </button>
        </div>
      </div>

      {showTtlModal && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs" onClick={() => setShowTtlModal(false)}>
          <div className="bg-white w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-[var(--ui-radius-card)] px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4 shadow-xl" onClick={event => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-[color-mix(in_srgb,var(--ui-primary,#3DAA37)_12%,transparent)] text-[var(--ui-primary,#064e3b)] flex items-center justify-center shrink-0"><Calendar className="h-4 w-4" /></div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-semibold leading-snug text-slate-800">Tempat &amp; Tanggal Lahir</h3>
                  <p className="text-xs text-slate-600 font-semibold leading-snug">{hasTtl ? 'Perubahan memerlukan persetujuan Admin/TU.' : 'Pengisian pertama dapat disimpan satu kali.'}</p>
                </div>
              </div>
              <button type="button" onClick={() => setShowTtlModal(false)} aria-label="Tutup formulir data kelahiran" className="w-9 h-9 sm:w-8 sm:h-8 rounded-[var(--ui-radius-small)] bg-slate-100 text-slate-500 flex items-center justify-center border-none cursor-pointer shrink-0"><X className="h-3.5 w-3.5" /></button>
            </div>
            {ttlError && <div className="p-3 rounded-[var(--ui-radius-control)] bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">{ttlError}</div>}
            {ttlSuccess && <div className="p-3 rounded-[var(--ui-radius-control)] bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">{ttlSuccess}</div>}
            <form onSubmit={handleTtlSubmit} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700">Tempat Lahir</label>
                <input type="text" maxLength={100} required value={ttlForm.tempat_lahir} onChange={event => setTtlForm(previous => ({ ...previous, tempat_lahir: event.target.value }))} placeholder="Contoh: Bekasi" className="w-full p-2.5 rounded-[var(--ui-radius-control)] border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)]" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700">Tanggal Lahir</label>
                <input type="date" required max={new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' })} value={ttlForm.tanggal_lahir} onChange={event => setTtlForm(previous => ({ ...previous, tanggal_lahir: event.target.value }))} className="w-full p-2.5 rounded-[var(--ui-radius-control)] border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)]" />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowTtlModal(false)} className="flex-1 py-2.5 rounded-[var(--ui-radius-control)] bg-slate-100 text-slate-700 text-xs font-bold border-none cursor-pointer">Batal</button>
                <button type="submit" disabled={submitting} className="flex-1 py-2.5 rounded-[var(--ui-radius-control)] bg-[var(--ui-primary,#064e3b)] text-white text-xs font-black border-none cursor-pointer disabled:opacity-60">{submitting ? 'Memproses...' : hasTtl ? 'Kirim Pengajuan' : 'Simpan Data'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL GANTI PASSWORD ─────────────────────────────── */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs" onClick={() => setShowPasswordModal(false)}>
          <div className="bg-white w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-[var(--ui-radius-card)] px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4 shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-200"><Lock className="h-4 w-4" /></div>
                <h3 className="text-base font-semibold leading-snug text-slate-800">Ganti Kata Sandi</h3>
              </div>
              <button type="button" onClick={() => { setShowPasswordModal(false); setPassError(''); }} aria-label="Tutup formulir kata sandi" className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 border-none cursor-pointer text-xs font-black transition-colors"><X className="h-3.5 w-3.5" /></button>
            </div>
            {passError && <div className="p-3 rounded-[var(--ui-radius-control)] bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">{passError}</div>}
            {passSuccess && <div className="p-3 rounded-[var(--ui-radius-control)] bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">{passSuccess}</div>}
            <form onSubmit={handleChangePassword} className="space-y-3">
              {[
                { key: 'oldPass', label: 'Password Lama / Bawaan', placeholder: 'Masukkan password saat ini...' },
                { key: 'newPass', label: 'Password Baru', placeholder: 'Minimal 6 karakter...' },
                { key: 'confirmPass', label: 'Konfirmasi Password Baru', placeholder: 'Ulangi password baru...' },
              ].map(({ key, label, placeholder }) => (
                <div key={key} className="space-y-1">
                  <label className="text-xs font-black text-slate-700">{label}</label>
                  <input type="password" value={passForm[key]} onChange={(e) => setPassForm(prev => ({ ...prev, [key]: e.target.value }))} placeholder={placeholder} className="w-full p-2.5 rounded-[var(--ui-radius-control)] border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)]" />
                </div>
              ))}
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowPasswordModal(false)} className="flex-1 py-2.5 rounded-[var(--ui-radius-control)] bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 border-none cursor-pointer">Batal</button>
                <button type="submit" disabled={submitting} className="flex-1 py-2.5 rounded-[var(--ui-radius-control)] bg-[var(--ui-primary,#064e3b)] text-white text-xs font-black hover:opacity-95 border-none cursor-pointer shadow-xs disabled:opacity-60">{submitting ? 'Menyimpan...' : 'Simpan Password'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfilSiswa;
