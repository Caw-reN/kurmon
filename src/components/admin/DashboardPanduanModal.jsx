import React from 'react';
import { HelpCircle, X as CloseIcon } from '../ui/publicIconComponents.js';

export default function DashboardPanduanModal({ isOpen, onClose, role, division }) {
  if (!isOpen) return null;

  const roleGuides = {
    admin: [
      { title: "Data Master", desc: "Kelola data Guru, Siswa, Kelas, Mata Pelajaran, Ruangan, dan Jurusan sebagai pondasi utama sistem." },
      { title: "Manajemen Kalender & Silabus", desc: "Atur Kalender Akademik, Data Silabus, dan Struktur Organisasi sekolah melalui menu Akademik." },
      { title: "Manajemen Jadwal", desc: "Tentukan beban mengajar, batasan ketersediaan waktu guru, dan gunakan fitur 'Generate Jadwal' otomatis." },
      { title: "Manajemen PKL", desc: "Pantau penuh data perusahaan, penempatan siswa, jurnal harian, serta kelola administrasi surat PKL." },
      { title: "Manajemen Keamanan & Sistem", desc: "Atur device Hikvision, edit profil admin, radius absensi, dan kontrol seluruh modul sistem." },
    ],
    guru: [
      { title: "Dashboard Personal", desc: "Pantau jadwal mengajar hari ini, jumlah jam pelajaran, serta pengumuman terbaru dari sekolah secara langsung." },
      { title: "Absensi & Kehadiran", desc: "Gunakan menu 'Absen Kelas' untuk mencatat kehadiran siswa (Hadir, Izin, Sakit, Alpa) pada jam pelajaran Anda." },
      { title: "Manajemen Pembelajaran", desc: "Akses 'Kelola Silabus' untuk mengunggah dan mendistribusikan Modul Ajar/Materi kepada siswa." },
      { title: "Wali Kelas (Khusus)", desc: "Jika Anda Wali Kelas, akses menu 'Laporan Wali Kelas' untuk memantau rekap kehadiran seluruh siswa di kelas Anda." },
    ],
    waka_kurikulum: [
      { title: "Monitoring Akademik", desc: "Pantau status Kalender Akademik, progres pengisian Silabus, dan struktur kelas secara keseluruhan." },
      { title: "Otomatisasi Jadwal", desc: "Akses menu Generate Jadwal, tentukan waktu istirahat, beban mengajar, dan atur waktu luang guru." },
      { title: "Manajemen Data Sekolah", desc: "Akses lengkap ke Data Guru, Siswa, Kelas, dan Mapel untuk memastikan kesiapan KBM." },
    ],
    waka_kesiswaan: [
      { title: "Monitoring Kehadiran", desc: "Pantau persentase kehadiran seluruh siswa secara real-time melalui menu Rekap Absensi Siswa." },
      { title: "Sistem Kedisiplinan", desc: "Gunakan fitur Poin Kedisiplinan (Pelanggaran/Prestasi) dan atur Jadwal Guru Piket harian." },
      { title: "Media Informasi", desc: "Buat Pengumuman (Pesan Dashboard) yang akan muncul langsung di beranda seluruh pengguna aplikasi." },
    ],
    waka_sarpras: [
      { title: "Manajemen Ruangan", desc: "Kelola daftar ruangan, kapasitas, dan peruntukan ruangan (Teori/Praktik) di lingkungan sekolah." },
      { title: "Visualisasi Denah", desc: "Gunakan fitur Denah Kelas untuk memetakan penempatan zona kelas secara visual." },
    ],
    waka_humas: [
      { title: "Komunikasi Publik", desc: "Buat Pengumuman/Pesan Dashboard untuk menyebarkan informasi resmi dari sekolah." },
      { title: "Pengaturan Tampilan", desc: "Kelola visualisasi sistem dan kalender akademik yang dapat diakses oleh civitas akademika." },
    ],
    waka_hubin: [
      { title: "Data Industri (DUDI)", desc: "Kelola daftar Perusahaan/Mitra Industri tempat pelaksanaan Praktik Kerja Lapangan." },
      { title: "Manajemen Siswa PKL", desc: "Lakukan plotting penempatan Siswa PKL ke berbagai perusahaan menggunakan sistem zonasi/jarak." },
      { title: "Administrasi PKL", desc: "Proses permohonan Surat Pengantar dan Mutasi PKL yang diajukan oleh siswa secara digital." },
      { title: "Monitoring Jurnal", desc: "Pantau laporan jurnal harian yang diisi oleh siswa PKL beserta absensi radius GPS." },
    ],
    kepsek: [
      { title: "Executive Dashboard", desc: "Pantau ringkasan statistik sekolah (Jumlah Siswa, Guru, Kehadiran, dan status Jadwal) secara terpusat." },
      { title: "Monitoring Absensi & PKL", desc: "Akses laporan kehadiran seluruh jenjang kelas, serta laporan akhir pelaksanaan PKL." },
      { title: "Siaran Pengumuman", desc: "Terbitkan pesan instruksi atau pengumuman penting yang akan tampil di seluruh dashboard civitas akademika." },
    ],
    siswa: [
      { title: "Sistem Absensi (GPS)", desc: "Buka menu Presensi untuk mencatat kehadiran harian PKL (Wajib berada di dalam radius lokasi perusahaan)." },
      { title: "Pengisian Jurnal", desc: "Akses menu Jurnal Harian untuk melaporkan kegiatan PKL setiap harinya dengan foto kegiatan." },
      { title: "Administrasi Digital", desc: "Ajukan permohonan Surat Pengantar atau perpindahan lokasi PKL langsung melalui menu Administrasi." },
    ]
  };

  const getGuide = () => {
    if (role === 'admin' || role === 'superadmin') return roleGuides.admin;
    if (role === 'kepsek') return roleGuides.kepsek;
    if (role === 'waka') {
      if (division === 'kurikulum') return roleGuides.waka_kurikulum;
      if (division === 'kesiswaan') return roleGuides.waka_kesiswaan;
      if (division === 'sarpras') return roleGuides.waka_sarpras;
      if (division === 'humas') return roleGuides.waka_humas;
      if (division === 'hubin') return roleGuides.waka_hubin;
      return roleGuides.waka_kurikulum;
    }
    if (role === 'siswa') return roleGuides.siswa;
    return roleGuides.guru;
  };

  const currentRoleName = role === 'waka' ? `WAKA ${String(division || 'KURIKULUM').toUpperCase()}` : String(role).toUpperCase();

  return (
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-md animate-in fade-in duration-300">
      <div className="ui-card bg-white rounded-t-3xl sm:rounded-[var(--ui-radius-card)] w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-300 border-t sm:border border-slate-200/80">
        <div className="w-12 h-1.5 rounded-full bg-slate-200 mx-auto mt-2.5 sm:hidden shrink-0" />
        {/* Header */}
        <div className="flex justify-between items-center gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] flex items-center justify-center shrink-0">
              <HelpCircle size={22} className="opacity-90" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-black text-slate-800 text-base sm:text-lg tracking-tight leading-snug">Buku Panduan Sistem</h2>
              <p className="text-[11px] font-bold text-slate-400 mt-0.5 leading-snug">Petunjuk lengkap penggunaan aplikasi sesuai peran Anda</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup panduan" className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-[var(--ui-radius-small)] transition-all cursor-pointer shrink-0">
            <CloseIcon size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0 flex flex-col gap-4 bg-slate-50/50">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">Hak Akses:</span>
            <span className="text-[10px] font-black px-3 py-1 bg-[var(--ui-primary)] text-white rounded-[var(--ui-radius-small)] tracking-wider">
              {currentRoleName}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {getGuide().map((item, idx) => (
              <div key={idx} className="flex gap-3.5 bg-white p-4 sm:p-5 rounded-[var(--ui-radius-card)] border border-slate-200/80 hover:border-[var(--ui-primary)]/40 transition-colors group">
                <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 font-black text-sm group-hover:bg-[var(--ui-primary)] group-hover:text-white transition-colors">
                  {idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-black text-sm text-slate-800 mb-1.5 group-hover:text-[var(--ui-primary)] transition-colors">{item.title}</h3>
                  <p className="text-[11.5px] font-medium text-slate-500 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:py-4 border-t border-slate-100 bg-white flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 shrink-0">
          <p className="text-[11px] font-bold text-slate-400 text-center sm:text-left leading-snug">
            Butuh bantuan lebih lanjut? Hubungi Tim IT / Administrator
          </p>
          <button type="button" onClick={onClose} className="w-full sm:w-auto px-6 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-[var(--ui-radius-small)] font-bold text-xs transition-all cursor-pointer flex items-center justify-center border-none gap-2 shrink-0">
            Saya Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
