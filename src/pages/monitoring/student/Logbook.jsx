import { useState, useEffect, useCallback } from 'react';
import PageHeader from '../../../components/monitoring/ui/PageHeader.jsx';
import { studentIcons } from '../../../components/monitoring/ui/studentIcons.js';
import DataStateNotice from '../../../components/monitoring/ui/DataStateNotice.jsx';
import { publicIcons } from '../../../components/monitoring/ui/publicIcons.js';
import useFiturStore from '../../../store/monitoring/fiturStore';

/**
 * student/Logbook.jsx
 * Halaman Logbook & Jurnal Kegiatan Harian PKL Siswa.
 * Form dan riwayat jurnal memakai ikon SVG publik tanpa emoji.
 */

const Logbook = () => {
  const { isFiturAktif } = useFiturStore();
  const today = new Date();
  const todayStr = today.toLocaleDateString('en-CA');

  const [activeSubTab, setActiveSubTab] = useState('write'); // 'write' | 'history'

  const [form, setForm] = useState({
    tanggal: todayStr,
    kegiatan: '',
    kendala: '',
    solusi: '',
    jamMasuk: '',
    jamKeluar: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitDone, setSubmitDone] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [toast, setToast] = useState(null);

  // History Data State
  const [historyList, setHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const sessionData = JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}');
      const authToken = sessionData?.authToken;
      const res = await fetch('/api/pkl/logbooks/student', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.ok && Array.isArray(data.data)) {
        setHistoryList(data.data);
      }
    } catch (e) {
      console.error(e);
    }
    setLoadingHistory(false);
  }, []);

  useEffect(() => {
    if (activeSubTab === 'history') {
      fetchHistory();
    }
  }, [activeSubTab, fetchHistory]);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const validate = () => {
    const errs = {};
    if (!form.kegiatan.trim() || form.kegiatan.trim().length < 20)
      errs.kegiatan = 'Deskripsi kegiatan minimal 20 karakter.';
    if (!form.kendala.trim())
      errs.kendala = 'Isi kolom kendala (tulis "Tidak ada kendala" jika lancar).';
    if (!form.solusi.trim())
      errs.solusi = 'Isi kolom solusi.';
    if (!/^\d{2}:\d{2}$/.test(form.jamMasuk) || !/^\d{2}:\d{2}$/.test(form.jamKeluar))
      errs.jam = 'Jam masuk dan pulang wajib diisi.';
    else if (form.jamKeluar <= form.jamMasuk)
      errs.jam = 'Jam pulang harus setelah jam masuk.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSubmitError('');
    setIsSubmitting(true);
    try {
      const sessionData = JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}');
      const authToken = sessionData?.authToken;
      const res = await fetch('/api/pkl/logbooks/student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (data.ok) {
        setSubmitDone(true);
        showToast('Jurnal berhasil disimpan');
      } else {
        setSubmitError(data.error || 'Gagal menyimpan logbook');
      }
    } catch {
      setSubmitError('Terjadi kesalahan saat menyimpan');
    }
    setIsSubmitting(false);
  };

  if (!isFiturAktif('jurnal')) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mb-4 border border-slate-200">
          <img src={publicIcons.lock} alt="" className="h-9 w-9 object-contain opacity-60" />
        </div>
        <h2 className="text-xl font-black text-slate-800 mb-2">Fitur Jurnal Dinonaktifkan</h2>
        <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
          Pengisian jurnal harian PKL saat ini dinonaktifkan oleh Admin/Sekolah.
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      
      {/* ── UNIFIED HERO HEADER ──────────────────────────────────────── */}
      <PageHeader showOnMobile title="Jurnal PKL" iconSrc={studentIcons.jurnal} />
      <div className="ui-card grid grid-cols-2 gap-1.5 p-1.5" role="group" aria-label="Tampilan jurnal PKL">
        {[
          ['write', 'Tulis jurnal'],
          ['history', 'Riwayat jurnal'],
        ].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={activeSubTab === id}
            onClick={() => { setActiveSubTab(id); if (id === 'write') setSubmitDone(false); }}
            className={`cursor-pointer rounded-[var(--ui-radius-small)] px-3 py-2 text-sm font-semibold ${activeSubTab === id ? 'bg-[var(--ui-primary)] text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
            {label}
          </button>
        ))}
      </div>
      {submitDone && activeSubTab === 'write' && (
        <div className="ui-card p-8 md:p-10 max-w-xl mx-auto text-center space-y-4 border border-slate-200/80">
          <div className="w-16 h-16 rounded-[var(--ui-radius-card)] bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200 shadow-inner">
            <img src={publicIcons.statusSuccess} alt="" className="h-9 w-9 object-contain" />
          </div>
          <h2 className="text-xl font-black text-slate-800">Jurnal Hari Ini Tersimpan!</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Laporan kegiatan tanggal <span className="font-bold text-slate-800">{new Date(form.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</span> telah berhasil dikirim.
          </p>

          <div className="p-3.5 rounded-[var(--ui-radius-control)] bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center justify-center gap-2">
            <img src={publicIcons.statusLate} alt="" className="h-[15px] w-[15px] shrink-0 object-contain" />
            <span>Menunggu validasi dan tinjauan Guru Pembimbing PKL.</span>
          </div>

          <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSubmitDone(false);
                setForm({ ...form, kegiatan: '', kendala: '', solusi: '', jamMasuk: '', jamKeluar: '' });
              }}
              className="w-full sm:w-auto px-5 py-2.5 rounded-[var(--ui-radius-control)] bg-[var(--ui-primary,#064e3b)] text-white text-xs font-black hover:opacity-95 border-none cursor-pointer shadow-xs"
            >
              + Tulis Jurnal Lainnya
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('history')}
              className="w-full sm:w-auto px-5 py-2.5 rounded-[var(--ui-radius-control)] bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 border-none cursor-pointer"
            >
              Lihat Riwayat Jurnal &rarr;
            </button>
          </div>
        </div>
      )}

      {/* ── WRITE JOURNAL FORM ───────────────────────────────────────── */}
      {!submitDone && activeSubTab === 'write' && (
        <div className="space-y-3 sm:space-y-4">
          {/* Waktu & Tanggal Card */}
          <div className="ui-card space-y-3 border border-slate-200/80 p-3.5 sm:p-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <img src={publicIcons.calendar} alt="" className="h-[18px] w-[18px] object-contain" />
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-800">Waktu &amp; Tanggal Kegiatan PKL</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700 flex items-center gap-1">
                  <img src={publicIcons.calendar} alt="" className="h-[13px] w-[13px] object-contain" /> Tanggal Kegiatan
                </label>
                <input
                  type="date"
                  value={form.tanggal}
                  max={todayStr}
                  onChange={(e) => handleChange('tanggal', e.target.value)}
                  className="w-full p-3 rounded-[var(--ui-radius-control)] border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700 flex items-center gap-1">
                  <img src={publicIcons.clock} alt="" className="h-[13px] w-[13px] object-contain" /> Jam Masuk
                </label>
                <input
                  type="time"
                  required
                  value={form.jamMasuk}
                  onChange={(e) => handleChange('jamMasuk', e.target.value)}
                  className="w-full p-3 rounded-[var(--ui-radius-control)] border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700 flex items-center gap-1">
                  <img src={publicIcons.clock} alt="" className="h-[13px] w-[13px] object-contain" /> Jam Keluar
                </label>
                <input
                  type="time"
                  required
                  value={form.jamKeluar}
                  onChange={(e) => handleChange('jamKeluar', e.target.value)}
                  className="w-full p-3 rounded-[var(--ui-radius-control)] border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)]"
                />
              </div>
            </div>
            {errors.jam && <p className="text-rose-600 text-[11px] font-bold flex items-center gap-1"><img src={publicIcons.statusDanger} alt="" className="h-[13px] w-[13px] object-contain" /> {errors.jam}</p>}
          </div>

          {/* Form Content Cards */}
          <div className="ui-card space-y-4 border border-slate-200/80 p-3.5 sm:p-4">
            {/* Deskripsi */}
            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-800 flex items-center gap-1">
                <img src={publicIcons.document} alt="" className="h-[15px] w-[15px] object-contain" /> Deskripsi Kegiatan Hari Ini *
              </label>
              <textarea
                rows={5}
                value={form.kegiatan}
                onChange={(e) => handleChange('kegiatan', e.target.value)}
                placeholder="Tuliskan secara rinci pekerjaan atau tugas yang Anda laksanakan hari ini..."
                className={`w-full p-3.5 rounded-[var(--ui-radius-control)] border text-xs font-medium text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)] transition-all ${
                  errors.kegiatan ? 'border-rose-500 bg-rose-50' : 'border-slate-200'
                }`}
              />
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                {errors.kegiatan ? (
                  <span className="text-rose-600 font-bold flex items-center gap-1">
                    <img src={publicIcons.statusDanger} alt="" className="h-[13px] w-[13px] object-contain" /> {errors.kegiatan}
                  </span>
                ) : (
                  <span>{form.kegiatan.length} Karakter (Min. 20 Karakter)</span>
                )}
              </div>
            </div>

            {/* Kendala */}
            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-800 flex items-center gap-1">
                <img src={publicIcons.statusLate} alt="" className="h-[15px] w-[15px] object-contain" /> Kendala yang Dihadapi *
              </label>
              <textarea
                rows={2}
                value={form.kendala}
                onChange={(e) => handleChange('kendala', e.target.value)}
                placeholder="Tuliskan kendala atau hambatan. Jika tidak ada, tulis 'Tidak ada kendala'."
                className={`w-full p-3.5 rounded-[var(--ui-radius-control)] border text-xs font-medium text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)] transition-all ${
                  errors.kendala ? 'border-rose-500 bg-rose-50' : 'border-slate-200'
                }`}
              />
              {errors.kendala && (
                <span className="text-rose-600 text-[11px] font-bold flex items-center gap-1">
                  <img src={publicIcons.statusDanger} alt="" className="h-[13px] w-[13px] object-contain" /> {errors.kendala}
                </span>
              )}
            </div>

            {/* Solusi */}
            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-800 flex items-center gap-1">
                <img src={publicIcons.statusSuccess} alt="" className="h-[15px] w-[15px] object-contain" /> Solusi / Langkah Penyelesaian *
              </label>
              <textarea
                rows={2}
                value={form.solusi}
                onChange={(e) => handleChange('solusi', e.target.value)}
                placeholder="Bagaimana langkah Anda mengatasi kendala di atas?"
                className={`w-full p-3.5 rounded-[var(--ui-radius-control)] border text-xs font-medium text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)] transition-all ${
                  errors.solusi ? 'border-rose-500 bg-rose-50' : 'border-slate-200'
                }`}
              />
              {errors.solusi && (
                <span className="text-rose-600 text-[11px] font-bold flex items-center gap-1">
                  <img src={publicIcons.statusDanger} alt="" className="h-[13px] w-[13px] object-contain" /> {errors.solusi}
                </span>
              )}
            </div>

            {submitError && (
              <div className="p-3.5 rounded-[var(--ui-radius-control)] bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <img src={publicIcons.statusDanger} alt="" className="h-4 w-4 object-contain" /> {submitError}
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="w-full py-3.5 rounded-[var(--ui-radius-control)] bg-[var(--ui-primary,#064e3b)] text-white text-xs font-black hover:opacity-95 border-none cursor-pointer shadow-xs flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <img src={publicIcons.loading} alt="" className="h-4 w-4 animate-spin object-contain brightness-0 invert" /> Menyimpan Jurnal Hari Ini...
                </>
              ) : (
                <>
                  <img src={publicIcons.statusSuccess} alt="" className="h-4 w-4 object-contain brightness-0 invert" /> Kirim Jurnal Hari Ini
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ── HISTORY LOGBOOK VIEW ──────────────────────────────────────── */}
      {activeSubTab === 'history' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
              <img src={studentIcons.jurnal} alt="" className="h-[18px] w-[18px] object-contain" /> Riwayat Logbook Jurnal PKL
            </h2>
            <button
              type="button"
              onClick={fetchHistory}
              className="px-3 py-1.5 rounded-[var(--ui-radius-control)] bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border-none cursor-pointer flex items-center gap-1.5"
            >
              <img src={publicIcons.refresh} alt="" className={`h-[13px] w-[13px] object-contain ${loadingHistory ? 'animate-spin' : ''}`} /> Muat Ulang
            </button>
          </div>

          {loadingHistory ? (
            <DataStateNotice state="loading" title="Memuat riwayat jurnal" />
          ) : historyList.length === 0 ? (
            <DataStateNotice state="empty" title="Belum ada riwayat jurnal" description="Jurnal kegiatan harian yang dikirim akan tampil di sini." onAction={() => setActiveSubTab('write')} actionLabel="Tulis jurnal" />
          ) : (
            <div className="space-y-3">
              {historyList.map((item) => (
                <div key={item.id || item.tanggal} className="ui-card p-5 border border-slate-200/80 space-y-3 hover:border-slate-300 transition-colors">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <img src={publicIcons.calendar} alt="" className="h-4 w-4 object-contain" />
                      <span className="font-black text-slate-800 text-sm">
                        {new Date(item.tanggal).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                      </span>
                    </div>

                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ui-radius-small)] text-[10px] font-black uppercase tracking-wider ${
                      item.validated ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}>
                      {item.validated ? (
                        <>
                          <img src={publicIcons.statusSuccess} alt="" className="h-3 w-3 object-contain" />
                          <span>Tervalidasi Guru</span>
                        </>
                      ) : (
                        <>
                          <img src={publicIcons.statusLate} alt="" className="h-3 w-3 object-contain" />
                          <span>Menunggu Validasi</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div>
                      <p className="font-black text-slate-500 uppercase text-[9.5px]">Kegiatan</p>
                      <p className="font-medium text-slate-800 leading-relaxed mt-0.5">{item.kegiatan}</p>
                    </div>

                    {item.kendala && (
                      <div>
                        <p className="font-black text-amber-700 uppercase text-[9.5px]">Kendala</p>
                        <p className="font-medium text-slate-700 mt-0.5">{item.kendala}</p>
                      </div>
                    )}

                    {item.solusi && (
                      <div>
                        <p className="font-black text-emerald-700 uppercase text-[9.5px]">Solusi</p>
                        <p className="font-medium text-slate-700 mt-0.5">{item.solusi}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-[var(--ui-radius-control)] shadow-sm font-bold text-xs flex items-center gap-2 text-white z-[100] ${toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'}`}>
          <img src={toast.type === 'error' ? publicIcons.statusDanger : publicIcons.statusSuccess} alt="" className="h-4 w-4 object-contain brightness-0 invert" /> {toast.message}
        </div>
      )}
    </div>
  );
};

export default Logbook;
