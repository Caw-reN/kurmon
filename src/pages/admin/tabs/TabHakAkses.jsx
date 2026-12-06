import { useState, useEffect, useMemo } from 'react';
import { Button, Modal, UISelect } from '../../../components/ui.jsx';
import { 
  UserCog, KeyRound, ShieldCheck, Key, History, Shield, Save, RotateCcw, 
  Search, Sparkles, AlertCircle, Plus, Trash2,
  Eye, Edit3, XCircle, LayoutDashboard
} from 'lucide-react';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import { getRoleKeyLabel } from '../../../utils/constants.js';
import { DEFAULT_ROLE_PERMISSIONS, useAppStore } from '../../../store/useAppStore.js';

// ─── METADATA MODUL & MENU APLIKASI ──────────────────────────────────────────
const ALL_TABS_METADATA = {
  // Utama & Dashboard
  dashboard: { label: 'Dashboard Utama', desc: 'Ringkasan data, statistik kehadiran, dan grafik sekolah' },
  akademik: { label: 'Kalender Pendidikan', desc: 'Kalender akademik, agenda kegiatan, dan hari libur sekolah' },
  pesan: { label: 'Pusat Pesan & Pengumuman', desc: 'Membuat dan membaca pengumuman sekolah' },
  tampilan: { label: 'Tampilan Web & Landing Page', desc: 'Pengaturan tema, logo, sambutan kepsek, dan landing page' },

  // Siswa & Bimbingan
  siswa: { label: 'Data Induk Siswa', desc: 'Daftar biodata siswa lengkap, pencarian, dan NISN' },
  riwayat_prestasi: { label: 'Riwayat Prestasi Siswa', desc: 'Pencatatan prestasi, piagam kejuaraan, dan lomba' },
  siswa_keluar: { label: 'Mutasi & Alumni Siswa', desc: 'Daftar mutasi keluar dan arsip alumni' },
  kedisiplinan_bpbk: { label: 'Bimbingan Konseling (BK)', desc: 'Konseling siswa, pemanggilan ortu, dan catatan khusus BK' },
  kedisiplinan_hub: { label: 'Layanan Terpadu BK & Tatib', desc: 'Monitoring rekap poin dan konseling terpadu' },

  // Kedisiplinan & Piket
  kedisiplinan_piket: { label: 'Piket & Pelanggaran', desc: 'Input poin pelanggaran harian oleh guru piket' },
  tatib_skor: { label: 'Aturan Tatib & Skor', desc: 'Master bobot poin pelanggaran, sanksi, dan PDF tatib' },
  catatan_walikelas: { label: 'Catatan Wali Kelas', desc: 'Catatan kondisi siswa per kelas binaan' },
  walas_report: { label: 'Laporan Rekap Wali Kelas', desc: 'Rekapitulasi ketercapaian kelas binaan' },

  // Guru & KBM
  guru: { label: 'Data Guru & Pendidik', desc: 'Data induk guru, kode pengajar, dan beban JP' },
  data_pegawai: { label: 'Data Pegawai & Beban Kerja', desc: 'Ringkasan jam mengajar dan tugas tambahan' },
  karyawan: { label: 'Data Staf & Karyawan', desc: 'Daftar staf TU, toolman, satpam, dan kebersihan' },
  kelas: { label: 'Data Ruang Kelas', desc: 'Manajemen rombel kelas dan wali kelas' },
  jurusan: { label: 'Data Jurusan / Program Keahlian', desc: 'Manajemen konsentrasi keahlian' },
  mapel: { label: 'Mata Pelajaran', desc: 'Daftar mata pelajaran kurikulum merdeka/nasional' },
  generate: { label: 'Jadwal Mengajar (KBM Otomatis)', desc: 'Pembuatan & modifikasi jadwal pelajaran mingguan' },
  ketersediaan: { label: 'Ketersediaan Waktu Guru', desc: 'Kelola kesediaan waktu mengajar dan jadwal kosong guru' },
  beban: { label: 'Beban Mengajar Guru (JP)', desc: 'Distribusi jam mengajar guru dan plotting mata pelajaran' },

  // Silabus & Mengajar
  silabus: { label: 'Silabus Akademik (Waka Kurikulum)', desc: 'Monitoring capaian silabus seluruh mata pelajaran' },
  silabusguru: { label: 'Modul Saya (Upload Guru)', desc: 'Upload mandiri modul ajar dan silabus oleh masing-masing guru' },
  rpp_guru: { label: 'Silabus & Perangkat Guru', desc: 'Arsip terintegrasi silabus dan perangkat ajar KBM guru' },
  modul_ajar: { label: 'Perangkat Ajar (RPP)', desc: 'Pengaturan modul ajar terintegrasi' },
  jurnal_harian: { label: 'Jurnal Harian KBM', desc: 'Pengisian absensi kelas dan materi ajar per jam tatap muka' },
  rekap_jurnal_kelas: { label: 'Rekap Jurnal Kelas', desc: 'Rekap agenda mengajar harian guru per kelas' },

  // Kehadiran & Absensi
  absensi: { label: 'Jadwal & Sesi Absensi', desc: 'Pengaturan sesi jadwal absensi' },
  absensiguru: { label: 'Absen Mandiri Guru (KBM)', desc: 'Absensi mandiri guru di lokasi sekolah' },
  kedisiplinan_absensi: { label: 'Izin & Sakit Siswa', desc: 'Pengajuan & persetujuan surat izin, sakit, dan dispensasi siswa' },
  keterangan_massal: { label: 'Keterangan Massal Siswa', desc: 'Input keterangan izin, sakit, atau dispensasi serentak per rombel' },
  hikvision_report_siswa: { label: 'Presensi Siswa', desc: 'Rekap matriks presensi harian per kelas' },
  hikvision_report_guru: { label: 'Presensi Guru & Staf', desc: 'Matriks kehadiran mesin/GPS guru dan karyawan' },
  laporan_absensi: { label: 'Rekap Laporan Kehadiran', desc: 'Laporan kehadiran guru dan karyawan per bulan/semester' },

  // Sarpras & Administrasi
  ruangan: { label: 'Data Ruangan & Lab', desc: 'Manajemen ruang teori, bengkel praktikum, dan lab' },
  denah: { label: 'Denah Bangunan Sekolah', desc: 'Visualisasi plot lokasi kelas pada denah sekolah' },
  fasilitas: { label: 'Data Fasilitas & Sarana', desc: 'Inventaris sarana dan prasarana sekolah' },
  esurat: { label: 'Administrasi Surat TU (e-Surat)', desc: 'Pembuatan surat keputusan, izin dinas, dan undangan' },
  kartu_pelajar: { label: 'Cetak Kartu Pelajar', desc: 'Desain dan cetak kartu tanda siswa' },
  struktur: { label: 'Struktur Organisasi', desc: 'Bagan dan struktur kepemimpinan organisasi sekolah' },

  // Praktek Kerja Lapangan (PKL)
  pkl_dashboard: { label: 'Dashboard PKL (Prakerin)', desc: 'Statistik penempatan dan monitoring PKL' },
  pkl_data_siswa: { label: 'Data Siswa PKL', desc: 'Plotting siswa ke lokasi industri DUDI' },
  pkl_data_perusahaan: { label: 'Mitra Industri (DUDI)', desc: 'Daftar perusahaan rekanan PKL' },
  pkl_penugasan: { label: 'Penugasan Guru Pembimbing', desc: 'Penunjukan guru pembimbing per lokasi industri' },
  pkl_administrasi: { label: 'Dokumen Administrasi PKL', desc: 'Surat jalan, permohonan, dan mou kemitraan' },
  pkl_jurnal: { label: 'Jurnal Siswa PKL', desc: 'Monitoring kegiatan kerja harian siswa di industri' },
  pkl_laporan: { label: 'Laporan & Nilai PKL', desc: 'Rekap nilai industri dan sertifikat PKL' },
  pkl_absensi_setting: { label: 'Pengaturan GPS PKL', desc: 'Radius toleransi absen mobile PKL' }
};

// ─── KELOMPOK PERMISSION ──────────────────────────────────────────────────────
const PERMISSION_GROUPS = [
  { key: 'utama', label: 'Utama & Dashboard', color: 'bg-indigo-500', tabs: ['dashboard', 'akademik', 'pesan', 'tampilan'] },
  { key: 'siswa', label: 'Siswa & Bimbingan', color: 'bg-emerald-500', tabs: ['siswa', 'riwayat_prestasi', 'siswa_keluar', 'kedisiplinan_bpbk', 'kedisiplinan_hub'] },
  { key: 'kedisiplinan', label: 'Kedisiplinan & Piket', color: 'bg-rose-500', tabs: ['kedisiplinan_piket', 'tatib_skor', 'catatan_walikelas', 'walas_report'] },
  { key: 'guru', label: 'Guru & KBM', color: 'bg-amber-500', tabs: ['guru', 'data_pegawai', 'karyawan', 'kelas', 'jurusan', 'mapel', 'generate', 'ketersediaan', 'beban'] },
  { key: 'silabus', label: 'Silabus & Mengajar', color: 'bg-indigo-500', tabs: ['silabus', 'silabusguru', 'rpp_guru', 'modul_ajar', 'jurnal_harian', 'rekap_jurnal_kelas'] },
  { key: 'absensi', label: 'Absensi & Kehadiran', color: 'bg-teal-500', tabs: ['absensi', 'absensiguru', 'kedisiplinan_absensi', 'keterangan_massal', 'hikvision_report_siswa', 'hikvision_report_guru', 'laporan_absensi'] },
  { key: 'sarpras', label: 'Sarpras & Surat', color: 'bg-cyan-500', tabs: ['ruangan', 'denah', 'fasilitas', 'esurat', 'kartu_pelajar', 'struktur'] },
  { key: 'pkl', label: 'Prakerin (PKL / Hubin)', color: 'bg-purple-500', tabs: ['pkl_dashboard', 'pkl_data_siswa', 'pkl_data_perusahaan', 'pkl_penugasan', 'pkl_administrasi', 'pkl_jurnal', 'pkl_laporan', 'pkl_absensi_setting'] }
];

// ─── KELOMPOK ROLE UNTUK TABS ─────────────────────────────────────────────────
const ROLE_GROUPS = [
  {
    category: 'Pimpinan & TU',
    roles: [
      { key: 'kepsek', label: 'Kepala Sekolah', desc: 'Monitoring kebijakan & laporan' },
      { key: 'tu', label: 'Tata Usaha (TU)', desc: 'Administrasi data, surat, & kartu' },
      { key: 'sekretaris_tu', label: 'Sekretaris TU', desc: 'Surat menyurat & arsip' },
      { key: 'bendahara', label: 'Bendahara Sekolah', desc: 'Keuangan & administrasi' },
    ]
  },
  {
    category: 'Wakil Kepala Sekolah (Waka)',
    roles: [
      { key: 'waka_kurikulum', label: 'Waka Kurikulum', desc: 'Jadwal KBM, mapel, & silabus' },
      { key: 'waka_kesiswaan', label: 'Waka Kesiswaan', desc: 'Tatib, absensi siswa, & BK' },
      { key: 'waka_hubin', label: 'Waka Hubin (PKL)', desc: 'Mitra industri & prakerin' },
      { key: 'waka_sarpras', label: 'Waka Sarpras', desc: 'Ruangan, lab, & inventaris' },
      { key: 'waka_humas', label: 'Waka Humas', desc: 'Publikasi, landing page, & kemitraan masyarakat' },
    ]
  },
  {
    category: 'Tim Kurikulum',
    roles: [
      { key: 'sekretaris_kurikulum', label: 'Sekretaris Kurikulum', desc: 'Arsip kurikulum & modul ajar' },
      { key: 'anggota_kurikulum', label: 'Anggota Tim Kurikulum', desc: 'Bantuan teknis KBM & Silabus' },
    ]
  },
  {
    category: 'Tim Kesiswaan',
    roles: [
      { key: 'bpbk', label: 'Guru BP / BK', desc: 'Konseling & catatan khusus' },
      { key: 'pembina_osis', label: 'Pembina OSIS', desc: 'Kegiatan kesiswaan & tatib' },
      { key: 'sekretaris_osis', label: 'Sekretaris OSIS', desc: 'Administrasi OSIS' },
      { key: 'sekretaris_kesiswaan', label: 'Sekretaris Kesiswaan', desc: 'Rekap tatib & pelanggaran' },
      { key: 'anggota_kesiswaan', label: 'Anggota Kesiswaan', desc: 'Monitoring & piket kesiswaan' },
    ]
  },
  {
    category: 'Tim Hubin & Sarpras',
    roles: [
      { key: 'sekretaris_hubin', label: 'Sekretaris Hubin', desc: 'Dokumen & surat jalan PKL' },
      { key: 'anggota_hubin', label: 'Anggota Tim PKL', desc: 'Monitoring & pembimbing PKL' },
      { key: 'sekretaris_sarpras', label: 'Sekretaris Sarpras', desc: 'Inventarisasi sarana sekolah' },
      { key: 'anggota_sarpras', label: 'Anggota Tim Sarpras', desc: 'Pemeliharaan fasilitas' },
    ]
  },
  {
    category: 'Pengajar & Staf Umum',
    roles: [
      { key: 'walikelas', label: 'Wali Kelas', desc: 'Laporan kelas binaan' },
      { key: 'guru', label: 'Guru Biasa (Pengajar)', desc: 'Jurnal KBM & silabus mengajar' },
      { key: 'karyawan', label: 'Karyawan / Staf Umum', desc: 'Satpam, toolman, kebersihan' },
    ]
  }
];

export default function TabHakAkses(props) {
  const {
    isSuperAdminRole,
    currentUser,
    rolePermissions,
    ensureDatabaseReadyForWrite,
    updateRolePermissions,
    saveDatabaseNow,
    activeTab,
    setActiveTab,
    showNotification,
    teachers,
    staffs,
    setTeachers,
    setStaffs,
    syncAuthSnapshotNow,
    adminUser,
  } = props;

  const [selectedRoleKey, setSelectedRoleKey] = useState('guru');
  const [localPermissions, setLocalPermissions] = useState({});
  const [isModified, setIsModified] = useState(false);
  const [isSavingPermissions, setIsSavingPermissions] = useState(false);
  const [permissionError, setPermissionError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleSearch, setRoleSearch] = useState('');

  // Modal Create Role
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleKey, setNewRoleKey] = useState('');
  const [isKeyManuallyEdited, setIsKeyManuallyEdited] = useState(false);
  const [templateRoleKey, setTemplateRoleKey] = useState('guru');
  const [isCreating, setIsCreating] = useState(false);
  const [editingRoleKey, setEditingRoleKey] = useState(null);
  const [roleActionError, setRoleActionError] = useState('');

  // Delete Role Confirmation
  const [deleteRoleKey, setDeleteRoleKey] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Sync state with selected role
  useEffect(() => {
    const raw = rolePermissions?.[selectedRoleKey] || DEFAULT_ROLE_PERMISSIONS?.[selectedRoleKey] || {};
    let normalized = {};
    if (Array.isArray(raw)) {
      raw.forEach(t => {
        normalized[t] = 'edit';
      });
    } else {
      normalized = { ...raw };
    }
    setLocalPermissions(normalized);
    setIsModified(false);
    setPermissionError('');
  }, [rolePermissions, selectedRoleKey]);

  const getRoleLabelExtended = (key) => {
    if (!key) return { label: 'Guru', color: 'bg-emerald-50 text-emerald-800 border-emerald-200', short: 'Guru' };
    try {
      if (rolePermissions && rolePermissions[key] && rolePermissions[key].__label) {
        return {
          label: rolePermissions[key].__label,
          color: 'bg-indigo-50 text-indigo-800 border-indigo-200',
          short: rolePermissions[key].__label
        };
      }
    } catch (e) {
      console.error("Error resolving custom role label:", e);
    }
    return getRoleKeyLabel(key);
  };

  // Filter permission groups
  const filteredGroups = useMemo(() => {
    if (!searchQuery) return PERMISSION_GROUPS;
    return PERMISSION_GROUPS.map(group => {
      const filteredTabs = group.tabs.filter(tab => {
        const info = ALL_TABS_METADATA[tab];
        return info && (
          info.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
          info.desc.toLowerCase().includes(searchQuery.toLowerCase())
        );
      });
      return { ...group, tabs: filteredTabs };
    }).filter(group => group.tabs.length > 0);
  }, [searchQuery]);

  if (!isSuperAdminRole(currentUser?.role)) {
    return (
      <div className="ui-card bg-white border border-[var(--ui-card-border-color,transparent)] shadow-[var(--ui-card-shadow,var(--ui-shadow-card))] rounded-[var(--ui-radius-card)] p-10 text-center max-w-md mx-auto mt-10">
        <AlertCircle size={40} className="mx-auto text-slate-300 mb-3" />
        <h3 className="text-base font-black text-slate-700">Akses SuperAdmin Diperlukan</h3>
        <p className="text-sm text-slate-400 mt-1">Hak akses hanya dapat diubah oleh operator SuperAdmin.</p>
      </div>
    );
  }

  const setTabPermission = (tab, level) => {
    setLocalPermissions(prev => {
      const next = { ...prev, [tab]: level };
      setIsModified(true);
      return next;
    });
  };

  const getPermissionState = (tab) => {
    const raw = localPermissions[tab];
    if (!raw || raw === 'nonaktif' || raw === 'none') return 'nonaktif';
    if (raw === 'otomatis' || raw === 'full' || raw === 'edit') return 'edit';
    if (raw === 'view') return 'view';
    return 'nonaktif';
  };

  const handleToggleGroupLevel = (group, targetLevel) => {
    const next = { ...localPermissions };
    group.tabs.forEach(tab => {
      next[tab] = targetLevel;
    });
    setLocalPermissions(next);
    setIsModified(true);
  };

  const handleUpdateRole = async () => {
    setPermissionError('');
    if (!currentUser?.authToken || (typeof ensureDatabaseReadyForWrite === 'function' && !ensureDatabaseReadyForWrite('mengubah hak akses'))) {
      setPermissionError('Sesi atau database belum siap. Masuk ulang atau muat ulang halaman, lalu coba lagi.');
      return;
    }
    setIsSavingPermissions(true);
    try {
      const isCustom = selectedRoleKey.startsWith('custom_');
      const preservedLabel = isCustom ? (rolePermissions?.[selectedRoleKey]?.__label || localPermissions.__label || selectedRoleKey.replace('custom_', '')) : undefined;
      const cleanPermissions = { ...localPermissions };
      if (preservedLabel) {
        cleanPermissions.__label = preservedLabel;
      }

      const nextRolePermissions = {
        ...(rolePermissions || {}),
        [selectedRoleKey]: cleanPermissions
      };
      await saveDatabaseNow({ rolePermissions: nextRolePermissions }, 'menyimpan hak akses role');
      updateRolePermissions({ [selectedRoleKey]: cleanPermissions });
      // Sync auth snapshot agar user yang sedang login langsung merasakan perubahan
      if (syncAuthSnapshotNow && adminUser) {
        await syncAuthSnapshotNow(adminUser, teachers || [], staffs || [], 'sync hak akses role');
      }
      setIsModified(false);
      if (showNotification) {
        const roleLabel = getRoleLabelExtended(selectedRoleKey).label;
        showNotification(`Hak akses untuk role "${roleLabel}" berhasil disimpan & dipersistensikan!`, 'success');
      }
    } catch (err) {
      console.error('Error saving role permissions:', err);
      setPermissionError(err?.message || 'Gagal menyimpan hak akses. Periksa koneksi dan coba lagi.');
      if (showNotification) {
        showNotification(`Gagal menyimpan hak akses: ${err?.message || 'periksa koneksi dan coba lagi.'}`, 'error');
      }
    } finally {
      setIsSavingPermissions(false);
    }
  };

  const handleDeleteRole = async (roleKeyToDelete) => {
    setRoleActionError('');
    if (!currentUser?.authToken || (typeof ensureDatabaseReadyForWrite === 'function' && !ensureDatabaseReadyForWrite('menghapus jabatan'))) {
      setRoleActionError('Sesi atau database belum siap. Masuk ulang atau muat ulang halaman, lalu coba lagi.');
      return;
    }
    if (!roleKeyToDelete?.startsWith('custom_') || !rolePermissions?.[roleKeyToDelete]) {
      setRoleActionError('Hanya jabatan kustom yang dapat dihapus.');
      return;
    }
    setIsDeleting(true);
    try {
      const nextRolePermissions = { ...rolePermissions };
      delete nextRolePermissions[roleKeyToDelete];
      const releaseAssignment = (person, defaultRole) => {
        if (person.role === roleKeyToDelete) {
          return { ...person, role: defaultRole, subrole: '', division: '' };
        }
        if (person.subrole === roleKeyToDelete) return { ...person, role: defaultRole, subrole: '', division: '' };
        return person;
      };
      const nextTeachers = (teachers || []).map(person => releaseAssignment(person, 'guru'));
      const nextStaffs = (staffs || []).map(person => releaseAssignment(person, 'karyawan'));
      await saveDatabaseNow({ rolePermissions: nextRolePermissions, teachers: nextTeachers, staffs: nextStaffs }, 'menghapus jabatan kustom');
      useAppStore.getState().setRolePermissions(nextRolePermissions);
      setTeachers?.(nextTeachers);
      setStaffs?.(nextStaffs);
      if (selectedRoleKey === roleKeyToDelete) setSelectedRoleKey('guru');
      const synced = await syncAuthSnapshotNow?.(adminUser, nextTeachers, nextStaffs, 'sinkronisasi penghapusan jabatan');
      showNotification(synced === false
        ? 'Jabatan kustom dihapus, tetapi sinkronisasi akun login gagal. Ulangi sinkronisasi akun.'
        : 'Jabatan kustom berhasil dihapus dan pengguna terkait kembali ke jabatan dasar.', synced === false ? 'warning' : 'success');
      setDeleteRoleKey(null);
    } catch (err) {
      console.error('Gagal menghapus jabatan:', err);
      setRoleActionError(err?.message || 'Gagal menghapus jabatan. Periksa koneksi dan coba lagi.');
      showNotification(`Gagal menghapus jabatan: ${err?.message || 'periksa koneksi dan coba lagi.'}`, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const applyPreset = (presetKey) => {
    const next = {};
    Object.keys(ALL_TABS_METADATA).forEach(t => { next[t] = 'nonaktif'; });

    if (presetKey === 'full') {
      Object.keys(ALL_TABS_METADATA).forEach(t => { next[t] = 'edit'; });
      showNotification('Preset Akses Penuh diaktifkan.', 'info');
    } else if (presetKey === 'empty') {
      showNotification('Semua akses dinonaktifkan.', 'info');
    } else if (presetKey === 'kepsek_report') {
      Object.keys(ALL_TABS_METADATA).forEach(t => { next[t] = 'view'; });
      showNotification('Preset Kepala Sekolah (Lihat Semua Laporan) diterapkan.', 'info');
    } else if (presetKey === 'kesiswaan') {
      const editList = [
        'dashboard', 'pesan', 'siswa', 'riwayat_prestasi', 'siswa_keluar', 'kedisiplinan_bpbk', 'kedisiplinan_hub',
        'kedisiplinan_piket', 'tatib_skor', 'catatan_walikelas', 'walas_report',
        'absensi', 'absensiguru', 'kedisiplinan_absensi', 'keterangan_massal', 'hikvision_report_siswa', 'laporan_absensi',
        'rekap_jurnal_kelas', 'kelas', 'jurusan'
      ];
      editList.forEach(t => { next[t] = 'edit'; });
      showNotification('Preset Waka Kesiswaan (Akses Full Kesiswaan) diterapkan.', 'info');
    } else if (presetKey === 'kurikulum') {
      const editList = [
        'dashboard', 'guru', 'data_pegawai', 'kelas', 'jurusan', 'mapel', 'generate',
        'silabus', 'silabusguru', 'modul_ajar', 'jurnal_harian', 'absensiguru', 'rekap_jurnal_kelas'
      ];
      editList.forEach(t => { next[t] = 'edit'; });
      showNotification('Preset Waka Kurikulum (Akses Full Kurikulum) diterapkan.', 'info');
    } else if (presetKey === 'hubin') {
      const editList = [
        'dashboard', 'pesan', 'pkl_dashboard', 'pkl_data_siswa', 'pkl_data_perusahaan',
        'pkl_penugasan', 'pkl_administrasi', 'pkl_jurnal', 'pkl_laporan', 'pkl_absensi_setting'
      ];
      editList.forEach(t => { next[t] = 'edit'; });
      showNotification('Preset Waka Hubin (Akses Full PKL) diterapkan.', 'info');
    } else if (presetKey === 'tu') {
      const editList = [
        'dashboard', 'tampilan', 'siswa', 'siswa_keluar', 'guru', 'data_pegawai', 'karyawan',
        'kelas', 'jurusan', 'absensi', 'absensiguru', 'esurat', 'kartu_pelajar'
      ];
      editList.forEach(t => { next[t] = 'edit'; });
      showNotification('Preset Tata Usaha (Full Administrasi) diterapkan.', 'info');
    } else if (presetKey === 'karyawan') {
      const editList = ['dashboard', 'pesan', 'absensiguru', 'akademik'];
      editList.forEach(t => { next[t] = 'edit'; });
      showNotification('Preset Karyawan diterapkan.', 'info');
    } else if (presetKey === 'guru_biasa') {
      next['dashboard'] = 'edit';
      next['silabusguru'] = 'edit';
      next['jurnal_harian'] = 'edit';
      next['absensiguru'] = 'edit';
      next['kedisiplinan_piket'] = 'nonaktif';
      showNotification('Preset Guru Pengajar (KBM & Jurnal) diterapkan.', 'info');
    }

    setLocalPermissions(next);
    setIsModified(true);
  };

  const openCreateRole = () => {
    setEditingRoleKey(null);
    setNewRoleName('');
    setNewRoleKey('');
    setIsKeyManuallyEdited(false);
    setRoleActionError('');
    setCreateModalOpen(true);
  };

  const openEditRole = (roleKey) => {
    setEditingRoleKey(roleKey);
    setNewRoleName(rolePermissions?.[roleKey]?.__label || roleKey.replace('custom_', ''));
    setNewRoleKey(roleKey.replace(/^custom_/, ''));
    setIsKeyManuallyEdited(false);
    setRoleActionError('');
    setCreateModalOpen(true);
  };

  const handleCreateRole = async () => {
    setRoleActionError('');
    if (!currentUser?.authToken || (typeof ensureDatabaseReadyForWrite === 'function' && !ensureDatabaseReadyForWrite(editingRoleKey ? 'mengubah jabatan' : 'menambah jabatan'))) {
      setRoleActionError('Sesi atau database belum siap. Masuk ulang atau muat ulang halaman, lalu coba lagi.');
      return;
    }
    const trimmedName = String(newRoleName || '').trim();
    const trimmedKey = String(newRoleKey || newRoleName || '')
      .trim()
      .toLowerCase()
      .replace(/^custom_+/, '')
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');

    if (!trimmedName) {
      setRoleActionError('Nama jabatan wajib diisi.');
      showNotification('Nama jabatan wajib diisi.', 'warning');
      return;
    }
    if (!editingRoleKey && !trimmedKey) {
      setRoleActionError('Nama jabatan perlu mengandung huruf atau angka untuk membuat kode.');
      showNotification('Nama jabatan harus mengandung huruf atau angka untuk membuat kode.', 'warning');
      return;
    }

    const customRoleKey = editingRoleKey || `custom_${trimmedKey}`;
    if (!editingRoleKey && rolePermissions?.[customRoleKey]) {
      setRoleActionError('Kode jabatan sudah digunakan. Ubah nama atau kode jabatan.');
      showNotification('Kode jabatan ini sudah digunakan. Ubah nama atau kode lanjutannya.', 'warning');
      return;
    }

    setIsCreating(true);

    try {
      let templatePerms = {};
      const sourceTemplate = editingRoleKey ? rolePermissions?.[editingRoleKey] : rolePermissions?.[templateRoleKey] || DEFAULT_ROLE_PERMISSIONS?.[templateRoleKey];
      if (editingRoleKey && !sourceTemplate) throw new Error('Jabatan tidak ditemukan. Muat ulang halaman lalu coba lagi.');
      if (sourceTemplate) {
        templatePerms = { ...sourceTemplate };
        // Hapus __label dari template agar tidak tercopy
        delete templatePerms.__label;
      }
      templatePerms.__label = trimmedName;

      const nextRolePermissions = {
        ...(rolePermissions || {}),
        [customRoleKey]: templatePerms
      };

      await saveDatabaseNow({ rolePermissions: nextRolePermissions }, 'menambah jabatan kustom baru');
      updateRolePermissions({ [customRoleKey]: templatePerms });
      
      setSelectedRoleKey(customRoleKey);
      setCreateModalOpen(false);
      setNewRoleName('');
      setNewRoleKey('');
      setIsKeyManuallyEdited(false);
      setEditingRoleKey(null);
      showNotification(editingRoleKey ? `Nama jabatan diperbarui menjadi "${trimmedName}".` : `Jabatan "${trimmedName}" berhasil dibuat. Sekarang jabatan ini tersedia di penugasan pengguna.`, 'success');
    } catch (err) {
      console.error('Error creating custom role:', err);
      setRoleActionError(err?.message || 'Gagal menyimpan jabatan. Periksa koneksi dan coba lagi.');
      showNotification(`Gagal membuat jabatan: ${err?.message || 'periksa koneksi dan coba lagi.'}`, 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const currentRoleInfo = getRoleLabelExtended(selectedRoleKey);
  const customRoleKeys = Object.keys(rolePermissions || {}).filter(k => k.startsWith('custom_'));
  const roleQuery = roleSearch.trim().toLowerCase();
  const visibleRoleGroups = ROLE_GROUPS.map(group => ({ ...group, roles: group.roles.filter(role => role.label.toLowerCase().includes(roleQuery)) })).filter(group => group.roles.length > 0);
  const visibleCustomRoleKeys = customRoleKeys.filter(key => String(rolePermissions[key]?.__label || key.replace('custom_', '')).toLowerCase().includes(roleQuery));
  const deleteRoleUserCount = deleteRoleKey
    ? [...(teachers || []), ...(staffs || [])].filter(person => person.role === deleteRoleKey || person.subrole === deleteRoleKey).length
    : 0;

  return (
    <div className="space-y-5 w-full animate-in fade-in duration-200 relative pb-20">
      
      {/* Page Header */}
      {!props.hideHeader ? (
        <PageHeader
          title="Hak Akses Jabatan"
          description="Setiap jabatan punya hak akses menu. Atur siapa yang boleh melihat atau mengubah data."
          icon={UserCog}
          tabs={[
            { id: "konfigurasi_sistem", label: "Ringkasan", icon: LayoutDashboard },
            { id: "hak_akses", label: "Hak Akses Jabatan", icon: ShieldCheck },
            { id: "manajemen_role", label: "Jabatan Pengguna", icon: Shield },
            { id: "pengaturanuser", label: "Akun Pengguna", icon: Key },
            { id: "status_password", label: "Log Ganti Password", icon: KeyRound },
            { id: "audit_log", label: "Audit Log & Aktivitas", icon: History }
          ]}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          customButtons={
            <Button
              type="button"
              onClick={openCreateRole}
              className="text-xs font-bold gap-1.5"
            >
              <Plus size={14} /> + Jabatan Kustom
            </Button>
          }
        />
      ) : !props.embedded ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-2">
          <div>
            <h3 className="text-sm font-black text-slate-800 tracking-tight">Hak Akses Jabatan</h3>
            <p className="text-xs text-slate-500 font-medium">Setiap jabatan punya hak akses menu. Atur siapa yang boleh melihat atau mengubah data.</p>
          </div>
          <Button
            type="button"
            onClick={openCreateRole}
            className="text-xs font-bold gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <Plus size={14} /> + Jabatan Kustom
          </Button>
        </div>
      ) : null}

      <div className="rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-bold text-slate-800">Izin menu per jabatan</h3><p className="mt-0.5 text-xs text-slate-500">Pilih jabatan, atur izin, lalu simpan perubahan.</p></div><Button type="button" size="sm" onClick={openCreateRole} className="self-start text-xs sm:self-auto"><Plus size={14} /> Buat jabatan kustom</Button></div>
      </div>

      {/* MAIN WORKSPACE: ROLE TABS + MATRIX */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        
        {/* LEFT COLUMN: ROLE SELECTOR */}
        <div className="w-full lg:w-72 shrink-0 ui-card bg-white border border-slate-200/80 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-slate-700 uppercase tracking-wider">Daftar Jabatan</span>
            <span className="text-[10px] text-slate-500">{ROLE_GROUPS.reduce((count, group) => count + group.roles.length, 0) + customRoleKeys.length} jabatan</span>
          </div>
          <div className="relative"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={roleSearch} onChange={event => setRoleSearch(event.target.value)} placeholder="Cari jabatan..." aria-label="Cari jabatan" className="h-9 w-full rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs focus:border-[var(--ui-primary)] focus:outline-none" /></div>

          <div className="space-y-4">
            {visibleRoleGroups.map(grp => (
              <div key={grp.category} className="space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block px-1">
                  {grp.category}
                </span>
                <div className="space-y-1">
                  {grp.roles.map(r => {
                    const isSelected = selectedRoleKey === r.key;
                    const rolePermObj = rolePermissions?.[r.key] || DEFAULT_ROLE_PERMISSIONS?.[r.key] || {};
                    const count = typeof rolePermObj === 'object' && rolePermObj !== null
                      ? Object.keys(rolePermObj).filter(k => ALL_TABS_METADATA[k] && rolePermObj[k] && rolePermObj[k] !== 'nonaktif' && rolePermObj[k] !== 'none').length
                      : 0;

                    return (
                      <button
                        key={r.key}
                        type="button"
                        onClick={() => setSelectedRoleKey(r.key)}
                        className={`w-full text-left px-3 py-2 rounded-lg transition-all flex items-center justify-between gap-2 border cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] border-[var(--ui-primary)]/30 font-bold'
                            : 'bg-slate-50/70 hover:bg-slate-100 text-slate-700 border-slate-200/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs truncate">{r.label}</p>
                        </div>
                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                          isSelected ? 'bg-white text-[var(--ui-primary)]' : 'bg-white text-slate-500 border border-slate-200'
                        }`}>
                          {count} menu
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Custom Roles Category */}
            {visibleCustomRoleKeys.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-500 block px-1">
                  Jabatan Kustom
                </span>
                <div className="space-y-1">
                  {visibleCustomRoleKeys.map(k => {
                    const isSelected = selectedRoleKey === k;
                    const label = rolePermissions[k]?.__label || k.replace('custom_', '');
                    return (
                      <div key={k} className={`rounded-[var(--ui-radius-control)] border p-2 ${isSelected ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
                        <button
                          type="button"
                          onClick={() => setSelectedRoleKey(k)}
                          className="w-full min-w-0 rounded-[var(--ui-radius-small)] px-1 py-1 text-left text-xs font-bold text-slate-800 hover:text-[var(--ui-primary)]"
                        >
                          <span className="block truncate">{label}</span>
                        </button>
                        <div className="mt-1 flex items-center gap-1">
                          <button type="button" onClick={() => openEditRole(k)} className="inline-flex min-h-8 items-center gap-1 rounded-[var(--ui-radius-small)] px-2 text-[11px] font-semibold text-slate-600 hover:bg-white hover:text-[var(--ui-primary)]" aria-label={`Ubah nama jabatan ${label}`}><Edit3 size={13} /> Ubah nama</button>
                          <button type="button" onClick={() => { setRoleActionError(''); setDeleteRoleKey(k); }} className="inline-flex min-h-8 items-center gap-1 rounded-[var(--ui-radius-small)] px-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-50" aria-label={`Hapus jenis jabatan ${label}`}><Trash2 size={13} /> Hapus</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {visibleRoleGroups.length === 0 && visibleCustomRoleKeys.length === 0 && <p className="rounded-[var(--ui-radius-control)] bg-slate-50 p-3 text-xs text-slate-500">Jabatan tidak ditemukan.</p>}
            <p className="border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500">
              Jabatan bawaan sekolah tidak bisa dihapus. Jabatan kustom dapat ditambah dan dihapus di sini.
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN: PERMISSION MATRIX */}
        <div className="flex-1 w-full space-y-4">
          
          {/* Active Role Bar & Search Toolbar */}
          <div className="ui-card bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-slate-800">
                  Jabatan: <span className="text-[var(--ui-primary)]">{currentRoleInfo.label}</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">
                Atur menu yang dapat dibuka oleh pengguna dengan jabatan ini.
              </p>
            </div>

            <div className="relative w-full sm:w-60">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama modul..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200/80 rounded-lg text-xs font-semibold focus:outline-none focus:bg-white focus:ring-2 focus:ring-[var(--ui-primary)]/20 transition-all"
              />
            </div>
          </div>

          {/* Quick Preset Buttons */}
          <details className="bg-slate-50/80 border border-slate-200/80 rounded-[var(--ui-radius-card)] p-3.5">
            <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-700">
              <Sparkles size={14} className="text-amber-500" />
              <span>Preset izin cepat</span>
            </summary>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {[
                { key: 'full', label: 'Centang Full Semua', color: 'bg-indigo-600 hover:bg-indigo-700 text-white' },
                { key: 'kepsek_report', label: 'Kepsek (Lihat Saja)', color: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200' },
                { key: 'kurikulum', label: 'Full Kurikulum', color: 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200' },
                { key: 'kesiswaan', label: 'Full Kesiswaan', color: 'bg-orange-50 hover:bg-orange-100 text-orange-800 border-orange-200' },
                { key: 'hubin', label: 'Full Hubin / PKL', color: 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200' },
                { key: 'tu', label: 'Full Tata Usaha', color: 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-200' },
                { key: 'guru_biasa', label: 'Guru Biasa (KBM)', color: 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200' },
                { key: 'empty', label: 'Tutup / Kosongkan', color: 'bg-slate-200 hover:bg-slate-300 text-slate-700' },
              ].map(preset => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => applyPreset(preset.key)}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-md border transition-all cursor-pointer ${preset.color}`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </details>

          {/* Groups Matrix Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredGroups.map(group => (
              <div 
                key={group.key}
                className="ui-card bg-white border border-slate-200/80 rounded-xl overflow-hidden flex flex-col"
              >
                {/* Category Header */}
                <div className="bg-slate-50/90 border-b border-slate-200/80 px-4 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${group.color}`} />
                    <span className="font-extrabold text-xs text-slate-800">{group.label}</span>
                  </div>
                  
                  <div className="flex items-center gap-2 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => handleToggleGroupLevel(group, 'edit')}
                      className="text-indigo-600 hover:underline cursor-pointer"
                    >
                      Izinkan semua
                    </button>
                    <span className="text-slate-300">•</span>
                    <button
                      type="button"
                      onClick={() => handleToggleGroupLevel(group, 'nonaktif')}
                      className="text-slate-400 hover:underline cursor-pointer"
                    >
                      Tutup semua
                    </button>
                  </div>
                </div>

                {/* Items List */}
                <div className="p-3 space-y-2 flex-1 divide-y divide-slate-100">
                  {group.tabs.map(tab => {
                    const tabInfo = ALL_TABS_METADATA[tab];
                    if (!tabInfo) return null;
                    const currentLevel = getPermissionState(tab);

                    return (
                      <div key={tab} className="pt-2 first:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-black text-slate-800 truncate">{tabInfo.label}</p>
                          <p className="text-[10px] text-slate-400 truncate">{tabInfo.desc}</p>
                        </div>

                        {/* 3-State Buttons */}
                        <div className="flex items-center bg-slate-100 p-0.5 rounded-md shrink-0 self-start sm:self-center">
                          {/* Tutup */}
                          <button
                            type="button"
                            onClick={() => setTabPermission(tab, 'nonaktif')}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                              currentLevel === 'nonaktif'
                                ? 'bg-rose-500 text-white'
                                : 'text-slate-500 hover:text-slate-700'
                            }`}
                          >
                            <XCircle size={10} /> Tutup
                          </button>

                          {/* Lihat */}
                          <button
                            type="button"
                            onClick={() => setTabPermission(tab, 'view')}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                              currentLevel === 'view'
                                ? 'bg-amber-500 text-white'
                                : 'text-slate-500 hover:text-slate-700'
                            }`}
                          >
                            <Eye size={10} /> Lihat
                          </button>

                          {/* Full */}
                          <button
                            type="button"
                            onClick={() => setTabPermission(tab, 'edit')}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                              currentLevel === 'edit'
                                ? 'bg-emerald-600 text-white'
                                : 'text-slate-500 hover:text-slate-700'
                            }`}
                          >
                            <Edit3 size={10} /> Full
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

        </div>
      </div>

      {/* STICKY SAVE BAR */}
      <div className="sticky bottom-[calc(88px+env(safe-area-inset-bottom))] z-20 flex flex-col gap-3 rounded-[var(--ui-radius-card)] border border-slate-700 bg-slate-900 p-3.5 text-white shadow-lg sm:flex-row sm:items-center sm:justify-between lg:bottom-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={`w-2.5 h-2.5 rounded-full ${isModified ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
          <span className="text-xs font-semibold text-slate-200">
            {isModified ? `Perubahan izin ${currentRoleInfo.label} belum disimpan.` : 'Belum ada perubahan izin.'}
          </span>
        </div>
        {permissionError && <p role="alert" className="text-xs text-rose-200">{permissionError}</p>}
        <div className="flex items-center gap-2 self-end sm:self-auto">
          {isModified && (
            <Button
              variant="outline"
              onClick={() => {
                if (rolePermissions && rolePermissions[selectedRoleKey]) {
                  const saved = rolePermissions[selectedRoleKey];
                  let normalized = {};
                  if (Array.isArray(saved)) {
                    saved.forEach(t => { normalized[t] = 'edit'; });
                  } else {
                    normalized = { ...saved };
                  }
                  setLocalPermissions(normalized);
                }
                setIsModified(false);
              }}
              className="px-3 py-1.5 text-xs font-bold text-slate-300 hover:text-white border-slate-700 bg-slate-800"
            >
              <RotateCcw size={12} /> Batal
            </Button>
          )}

          <Button
            type="button"
            onClick={handleUpdateRole}
            disabled={!isModified || isSavingPermissions}
            className={`px-4 py-1.5 text-xs font-black rounded-lg flex items-center gap-1.5 transition-all ${
              isModified 
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white' 
                : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
            }`}
          >
            <Save size={13} /> {isSavingPermissions ? 'Menyimpan...' : 'Simpan Hak Akses'}
          </Button>
        </div>
      </div>

      {/* MODAL: TAMBAH ROLE KUSTOM BARU */}
      {createModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => { if (!isCreating) { setCreateModalOpen(false); setEditingRoleKey(null); setRoleActionError(''); } }}
          title={editingRoleKey ? 'Ubah Nama Jabatan' : 'Tambah Jabatan Kustom'}
        >
          <div className="p-5 space-y-4 max-w-md w-full">
            <div>
              <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                {editingRoleKey ? 'Nama Jabatan' : 'Nama Jabatan Baru'}
              </label>
              <input
                type="text"
                placeholder="Contoh: Kepala Lab Komputer, Koordinator P5"
                value={newRoleName}
                onChange={e => {
                  const val = e.target.value;
                  setNewRoleName(val);
                  if (!isKeyManuallyEdited) {
                    setNewRoleKey(val.toLowerCase().trim().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '').replace(/_+/g, '_'));
                  }
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] text-xs font-semibold focus:outline-none focus:bg-white focus:ring-2 focus:ring-[var(--ui-primary)]/20"
              />
            </div>

            {!editingRoleKey && <details className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <summary className="cursor-pointer text-xs font-semibold text-slate-600">Kode jabatan (opsional)</summary>
              <label className="mt-2 block text-[11px] font-bold text-slate-700">
                Kode unik untuk integrasi
              </label>
              <input
                type="text"
                placeholder="Contoh: kepala_lab"
                value={newRoleKey}
                onChange={e => {
                  setIsKeyManuallyEdited(true);
                  setNewRoleKey(e.target.value.toLowerCase().replace(/^custom_+/, '').replace(/[^a-z0-9_]/g, '_'));
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] text-xs font-mono font-semibold"
              />
              <p className="text-[10px] text-slate-500 mt-1">Biarkan apa adanya jika tidak perlu kode khusus.</p>
            </details>}

            {!editingRoleKey && <div>
              <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                Salin Template Izin Dari
              </label>
              <UISelect
                value={templateRoleKey}
                onChange={e => setTemplateRoleKey(e.target.value)}
                className="w-full text-xs font-bold"
              >
                <option value="guru">Guru Biasa (Pengajar)</option>
                <option value="waka_kurikulum">Waka Kurikulum</option>
                <option value="waka_kesiswaan">Waka Kesiswaan</option>
                <option value="tu">Tata Usaha (TU)</option>
                <option value="kepsek">Kepala Sekolah</option>
              </UISelect>
            </div>}
            {editingRoleKey && <p className="text-xs text-slate-500">Kode jabatan tetap sama agar penugasan pengguna tidak berubah.</p>}
            {roleActionError && <p role="alert" className="rounded-[var(--ui-radius-control)] border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{roleActionError}</p>}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="ghost"
                onClick={() => { setCreateModalOpen(false); setEditingRoleKey(null); setRoleActionError(''); }}
                disabled={isCreating}
                className="text-xs"
              >
                Batal
              </Button>
              <Button
                type="button"
                onClick={handleCreateRole}
                disabled={isCreating}
                className="text-xs font-black gap-1.5"
              >
                {isCreating ? 'Menyimpan...' : editingRoleKey ? 'Simpan Nama' : 'Buat Jabatan'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL: HAPUS ROLE KUSTOM */}
      {deleteRoleKey && (
        <Modal
          isOpen={true}
          onClose={() => { if (!isDeleting) { setDeleteRoleKey(null); setRoleActionError(''); } }}
          title="Hapus Jabatan Kustom"
        >
          <div className="p-5 space-y-4 max-w-sm w-full text-center">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 size={22} />
            </div>
            <div>
              <h4 className="text-sm font-black text-slate-800">Hapus Jabatan Ini?</h4>
              <p className="text-xs text-slate-600 mt-1">
                Jabatan <strong>{getRoleLabelExtended(deleteRoleKey).label}</strong> akan dihapus.
              </p>
              {deleteRoleUserCount > 0 && (
                <p className="text-xs text-amber-800 mt-2">
                  {deleteRoleUserCount} pengguna yang memakai jabatan ini akan kembali menjadi Guru atau Staf biasa.
                </p>
              )}
              {roleActionError && <p role="alert" className="mt-3 rounded-[var(--ui-radius-control)] border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{roleActionError}</p>}
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => { setDeleteRoleKey(null); setRoleActionError(''); }}
                disabled={isDeleting}
                className="text-xs"
              >
                Batal
              </Button>
              <Button
                type="button"
                onClick={() => handleDeleteRole(deleteRoleKey)}
                disabled={isDeleting}
                className="text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white"
              >
                {isDeleting ? 'Menghapus...' : 'Ya, Hapus Jabatan'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

    </div>
  );
}
