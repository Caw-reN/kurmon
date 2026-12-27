import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Loader2, ShieldCheck, User, CheckCircle2,
  XCircle, Lock, ShieldAlert, Check, ArrowLeft,
  FileText, Search, Building2, Users
} from '../components/ui/publicIconComponents.js';

export default function ValidasiSiswa() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('v') || searchParams.get('token');
  const rawNis = searchParams.get('nis');
  const initialSuratNomor = searchParams.get('surat') || '';

  const [mode, setMode] = useState(() => (initialSuratNomor && !token && !rawNis ? 'surat' : 'kartu'));

  // State Validasi Kartu Pelajar
  const [status, setStatus] = useState(() => (token || rawNis ? 'loading' : 'invalid'));
  const [errorMessage, setErrorMessage] = useState('');
  const [student, setStudent] = useState(null);
  const [schoolName, setSchoolName] = useState('SMK Karya Guna 2 Bekasi');
  const [imgLoaded, setImgLoaded] = useState(false);

  // State Verifikasi Surat Pengantar PKL
  const [suratQuery, setSuratQuery] = useState(initialSuratNomor);
  const [suratStatus, setSuratStatus] = useState('idle'); // idle | loading | valid | invalid
  const [suratResult, setSuratResult] = useState(null);
  const [suratError, setSuratError] = useState('');

  useEffect(() => {
    if (!token && !rawNis) {
      setStatus('invalid');
      setErrorMessage('Link verifikasi kartu belum berisi kode QR terenkripsi. Pindai QR Code pada kartu pelajar atau gunakan tab Verifikasi Surat PKL.');
      return;
    }

    const fetchValidationData = async () => {
      setStatus('loading');
      try {
        const verifyUrl = token
          ? `/api/student/verify?v=${encodeURIComponent(token)}`
          : `/api/student/verify?nis=${encodeURIComponent(rawNis)}`;

        const response = await fetch(verifyUrl);
        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
          if (response.status === 403 || result?.tampered) {
            setStatus('tampered');
            setErrorMessage(result?.message || 'Akses ditolak: Mengganti NIS langsung di link dilarang demi keamanan data.');
          } else if (response.status === 404) {
            setStatus('invalid');
            setErrorMessage(result?.message || 'Data kartu pelajar ini tidak terdaftar di sistem sekolah.');
          } else {
            setStatus('error');
            setErrorMessage(result?.message || 'Gagal mengambil data dari server.');
          }
          return;
        }

        if (result.ok && result.student) {
          if (result.school && result.school.name) {
            setSchoolName(result.school.name);
          }
          setStudent(result.student);
          setStatus('valid');
        } else {
          setStatus('invalid');
          setErrorMessage(result?.message || 'Data siswa tidak valid.');
        }
      } catch (err) {
        console.error('Validation Error:', err);
        setStatus('error');
        setErrorMessage('Terjadi gangguan jaringan saat memverifikasi kartu.');
      }
    };

    fetchValidationData();
  }, [token, rawNis]);

  const verifySurat = useCallback(async (nomorValue) => {
    const cleanNomor = String(nomorValue || '').trim();
    if (cleanNomor.length < 3) {
      setSuratStatus('invalid');
      setSuratResult(null);
      setSuratError('Masukkan nomor surat pengantar PKL yang lengkap (minimal 3 karakter).');
      return;
    }
    setSuratStatus('loading');
    setSuratError('');
    setSuratResult(null);
    try {
      const res = await fetch(`/api/pkl/surat-pengantar/verify?nomor=${encodeURIComponent(cleanNomor)}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok && data.surat) {
        setSuratResult(data.surat);
        setSuratStatus('valid');
      } else {
        setSuratStatus('invalid');
        setSuratError(data.error || 'Nomor surat pengantar PKL tidak ditemukan atau belum disetujui resmi.');
      }
    } catch {
      setSuratStatus('invalid');
      setSuratError('Terjadi gangguan jaringan saat memverifikasi nomor surat PKL.');
    }
  }, []);

  useEffect(() => {
    if (initialSuratNomor) {
      setMode('surat');
      verifySurat(initialSuratNomor);
    }
  }, [initialSuratNomor, verifySurat]);

  if (mode === 'kartu' && status === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#09090B] flex flex-col items-center justify-center font-sans text-slate-800 dark:text-zinc-100 p-4">
        <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 flex items-center justify-center mb-4 shadow-sm">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600 dark:text-emerald-400" />
        </div>
        <h2 className="text-lg font-black text-slate-900 dark:text-zinc-100 tracking-tight">Memverifikasi Tanda Tangan Digital...</h2>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 text-center max-w-sm">
          Mohon tunggu, sistem sedang memverifikasi keaslian kode kartu pelajar dan mendekripsi data dari server.
        </p>
      </div>
    );
  }

  const isHeaderGreen = mode === 'kartu'
    ? status === 'valid'
    : suratStatus === 'valid' || suratStatus === 'idle' || suratStatus === 'loading';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#09090B] flex items-center justify-center p-4 font-sans text-slate-800 dark:text-zinc-100">
      <div className="max-w-md w-full bg-white dark:bg-[#111114] rounded-2xl shadow-xl overflow-hidden border border-slate-200/80 dark:border-white/10 animate-in fade-in zoom-in-95 duration-300">

        {/* Header Banner */}
        <div className={`p-6 text-white flex flex-col items-center justify-center text-center relative overflow-hidden ${
          isHeaderGreen ? 'bg-emerald-600' : 'bg-rose-600'
        }`}>
          <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center mb-2 shadow-inner border border-white/30">
            {isHeaderGreen ? (
              <ShieldCheck size={36} className="text-white" strokeWidth={2.2} />
            ) : (
              <ShieldAlert size={36} className="text-white" strokeWidth={2.2} />
            )}
          </div>

          <h1 className="text-xl font-black uppercase tracking-wider text-white">
            {mode === 'kartu'
              ? (status === 'valid' ? 'Kartu Sah & Tervalidasi' : (status === 'tampered' ? 'Verifikasi Ditolak' : 'Pusat Verifikasi Resmi'))
              : (suratStatus === 'valid' ? 'Surat PKL Sah & Resmi' : suratStatus === 'invalid' ? 'Surat Tidak Ditemukan' : 'Verifikasi Surat PKL')}
          </h1>
          <p className="text-white/90 text-xs mt-1 font-medium max-w-xs">
            {mode === 'kartu'
              ? (status === 'valid' ? `Identitas Resmi Pelajar ${schoolName}` : `Sistem Pengamanan Data Siswa ${schoolName}`)
              : `Cek keaslian Surat Pengantar PKL resmi ${schoolName}`}
          </p>

          {mode === 'kartu' && status === 'valid' && (
            <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 bg-white/15 backdrop-blur-md rounded-full border border-white/25 text-[10px] font-extrabold tracking-wide text-white">
              <Lock size={11} className="text-emerald-200" />
              <span>Tanda Tangan Digital Terenkripsi AES-256</span>
            </div>
          )}
        </div>

        {/* Mode Switcher Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#18181C] border border-slate-200/70 dark:border-white/10">
            <button
              type="button"
              onClick={() => setMode('kartu')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-extrabold transition-all border-none cursor-pointer ${
                mode === 'kartu'
                  ? 'bg-white dark:bg-[#27272C] text-slate-900 dark:text-white shadow-xs'
                  : 'bg-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
              }`}
            >
              <ShieldCheck size={14} />
              <span>Kartu Pelajar</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('surat')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-extrabold transition-all border-none cursor-pointer ${
                mode === 'surat'
                  ? 'bg-white dark:bg-[#27272C] text-slate-900 dark:text-white shadow-xs'
                  : 'bg-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
              }`}
            >
              <FileText size={14} />
              <span>Surat PKL</span>
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5">
          {mode === 'surat' ? (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  verifySurat(suratQuery);
                }}
                className="space-y-2.5"
              >
                <label htmlFor="verify-surat-nomor" className="block text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-zinc-300">
                  Nomor Surat Pengantar PKL
                </label>
                <div className="flex gap-2">
                  <input
                    id="verify-surat-nomor"
                    type="text"
                    value={suratQuery}
                    onChange={(e) => setSuratQuery(e.target.value)}
                    placeholder="Contoh: 012/PKL/SMK-KG2/XII/2026"
                    className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#18181C] px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                  <button
                    type="submit"
                    disabled={suratStatus === 'loading'}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-black border-none cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    {suratStatus === 'loading' ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                    <span>Cek</span>
                  </button>
                </div>
              </form>

              {suratStatus === 'valid' && suratResult && (
                <div className="space-y-3 animate-in fade-in duration-200">
                  <div className="inline-flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 px-3 py-1 rounded-full text-xs font-black border border-emerald-200 dark:border-emerald-500/30">
                    <CheckCircle2 size={14} />
                    <span>{suratResult.status_label}</span>
                  </div>

                  <div className="bg-slate-50/80 dark:bg-[#18181C] rounded-xl p-4 border border-slate-200/70 dark:border-white/10 space-y-3">
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider block">Nomor Surat Resmi</span>
                      <span className="font-mono font-black text-slate-900 dark:text-zinc-100 text-sm block mt-0.5">{suratResult.nomor_surat}</span>
                    </div>
                    <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 flex items-start gap-2.5">
                      <Building2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider block">Mitra Industri / Perusahaan Tujuan</span>
                        <span className="font-bold text-slate-800 dark:text-zinc-100 text-xs block">{suratResult.nama_perusahaan}</span>
                        {suratResult.alamat_perusahaan && (
                          <span className="text-[11px] text-slate-500 dark:text-zinc-400 block mt-0.5">{suratResult.alamat_perusahaan}</span>
                        )}
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-zinc-200">
                        <Users size={14} className="text-slate-400" />
                        <span>{suratResult.jumlah_siswa} Peserta PKL</span>
                      </div>
                      {Array.isArray(suratResult.kelas_list) && suratResult.kelas_list.length > 0 && (
                        <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                          Kelas: {suratResult.kelas_list.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {suratStatus === 'invalid' && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 p-3.5 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                  <XCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{suratError}</span>
                </div>
              )}

              {suratStatus === 'idle' && (
                <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed text-center py-2">
                  Masukkan nomor surat yang tercetak pada Surat Pengantar PKL untuk memverifikasi keaslian dokumen yang diterbitkan oleh HUBIN {schoolName}.
                </p>
              )}
            </div>
          ) : status === 'valid' && student ? (
            <>
              {/* Foto & Status Keaktifan */}
              <div className="flex flex-col items-center gap-3">
                <div className="relative w-28 h-36 rounded-xl overflow-hidden bg-slate-100 dark:bg-[#18181C] border-2 border-emerald-300 dark:border-emerald-500/50 shadow-md flex items-center justify-center shrink-0">
                  {student.photo ? (
                    <>
                      <img
                        src={student.photo}
                        alt={student.name || student.namaSiswa}
                        onLoad={() => setImgLoaded(true)}
                        className={`w-full h-full object-cover transition-opacity duration-300 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
                      />
                      {!imgLoaded && (
                        <div className="absolute inset-0 flex items-center justify-center bg-slate-100 dark:bg-[#18181C]">
                          <Loader2 size={20} className="animate-spin text-emerald-600" />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center text-slate-300 dark:text-zinc-600 gap-1 p-2 text-center">
                      <User size={44} strokeWidth={1.5} />
                      <span className="text-[9px] font-bold text-slate-400 dark:text-zinc-500 leading-tight">Foto Belum Tersedia</span>
                    </div>
                  )}

                  <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                    <Check size={12} strokeWidth={3} />
                  </div>
                </div>

                <div className="text-center">
                  <div className="inline-flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 px-3 py-1 rounded-full text-xs font-black border border-emerald-200 dark:border-emerald-500/30 shadow-2xs">
                    <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" /> Siswa Aktif &amp; Terdaftar
                  </div>
                </div>
              </div>

              {/* Data Detail Siswa */}
              <div className="bg-slate-50/80 dark:bg-[#18181C] rounded-xl p-4 border border-slate-200/70 dark:border-white/10 space-y-3">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider block">Nama Lengkap</span>
                  <span className="font-black text-slate-900 dark:text-zinc-100 text-base leading-tight block">
                    {student.name || student.namaSiswa || '-'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60 dark:border-white/10">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider block">NIS</span>
                    <span className="font-mono font-extrabold text-slate-800 dark:text-zinc-200 text-xs">
                      {student.nis || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider block">Kelas</span>
                    <span className="font-bold text-slate-800 dark:text-zinc-200 text-xs">
                      {student.class_name || student.kelas || '-'}
                    </span>
                  </div>
                </div>

                <div className="pt-1 border-t border-slate-200/60 dark:border-white/10">
                  <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider block">Kompetensi Keahlian / Jurusan</span>
                  <span className="font-bold text-slate-800 dark:text-zinc-200 text-xs block">
                    {student.major || student.jurusan || '-'}
                  </span>
                </div>

                <div className="pt-1 border-t border-slate-200/60 dark:border-white/10">
                  <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider block">Tempat, Tanggal Lahir</span>
                  <span className="font-semibold text-slate-700 dark:text-zinc-300 text-xs block">
                    {student.ttl || '-'}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-emerald-50/60 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 rounded-xl text-center">
                <p className="text-[11px] text-emerald-900 dark:text-emerald-200 font-semibold leading-relaxed">
                  Kartu pelajar ini adalah identitas resmi dan sah yang dikeluarkan oleh sistem informasi <strong>{schoolName}</strong>.
                </p>
              </div>
            </>
          ) : (
            <div className="text-center py-4 space-y-3">
              <div className="w-14 h-14 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto shadow-2xs">
                <XCircle size={32} />
              </div>

              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-zinc-100">
                  {status === 'tampered' ? 'Kode Verifikasi Tidak Cocok' : 'Kartu Tidak Terdaftar'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed max-w-sm mx-auto">
                  {errorMessage || 'Tanda tangan digital kartu tidak sah atau telah dimodifikasi secara manual.'}
                </p>
              </div>

              {status === 'tampered' && (
                <div className="p-3 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-xl text-left space-y-1">
                  <div className="flex items-center gap-1.5 text-amber-900 dark:text-amber-300 font-bold text-xs">
                    <Lock size={13} className="text-amber-700 dark:text-amber-400 shrink-0" />
                    <span>Perlindungan Privasi Siswa Aktif</span>
                  </div>
                  <p className="text-[11px] text-amber-800/90 dark:text-amber-200/85 leading-relaxed">
                    Untuk mencegah manipulasi URL dan melindungi privasi data siswa, validasi kartu <strong>hanya dapat dibuka melalui pemindaian QR Code resmi</strong> yang tercetak pada kartu pelajar fisik.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="pt-2">
            <Link
              to="/"
              className="w-full flex justify-center items-center gap-1.5 bg-slate-900 dark:bg-white/10 hover:bg-slate-800 dark:hover:bg-white/15 active:scale-98 text-white rounded-xl transition-all h-10 px-4 text-xs font-black shadow-xs cursor-pointer no-underline"
            >
              <ArrowLeft size={14} />
              <span>Kembali ke Beranda Sekolah</span>
            </Link>
          </div>
        </div>

      </div>
    </div>
  );
}
