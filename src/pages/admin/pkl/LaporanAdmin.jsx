import { getSchoolDate } from '../../../utils/schoolDate.js';
import { useState, useMemo, useEffect } from "react";
import { 
  FileBarChart2, Calendar, Search, CheckCircle2, 
  AlertCircle, BookOpen, GraduationCap, Building2,
  PieChart, FileText, Settings, MapPin, Award, Printer, Eye, PenLine
} from '../../../components/ui/publicIconComponents.js';
import { saveAs } from "file-saver";
import useAuthStore from "../../../store/monitoring/authStore";
import { getDatabaseSnapshot } from '../../../utils/dataSource.js';
import { PageHeader, Avatar } from '../../../components/monitoring/ui/index.js';
import { Button, Modal } from '../../../components/ui.jsx';
import { usePagination } from '../../../components/ui/PaginationControls.jsx';
import { buildSertifikatPklHtml, calculatePklGradeSummary, openPrintDocument } from '../../../utils/pklDocuments.js';

const getToken = () => {
  try {
    const raw = sessionStorage.getItem("school_schedule_session_v1") || localStorage.getItem("school_schedule_session_v1");
    if (raw) return JSON.parse(raw)?.authToken || null;
  } catch (e) {}
  return null;
};

const extractJurusanFromRow = (jurusan, className) => {
  const j = String(jurusan || '').trim();
  if (j) return j;
  const parts = String(className || '').trim().split(/\s+/);
  return parts.length >= 2 ? parts[1] : 'Umum';
};

const LAPORAN_TYPES = [
  { key: "kehadiran", label: "Laporan Kehadiran", icon: Calendar },
  { key: "jurnal", label: "Laporan Jurnal", icon: BookOpen },
  { key: "rekap_guru", label: "Rekap per Guru", icon: GraduationCap },
  { key: "kunjungan", label: "Kunjungan DUDI", icon: MapPin },
  { key: "nilai", label: "Nilai & Sertifikat", icon: Award },
];

const LaporanAdmin = ({ students = [], teachers = [], readOnly, activeTab = 'pkl_laporan', setActiveTab }) => {
  const user = useAuthStore(state => state.user);
  const snapshotFallback = useMemo(() => getDatabaseSnapshot() || {}, []);
  const resolvedStudents = students.length > 0 ? students : (snapshotFallback.students || []);
  const resolvedTeachers = teachers.length > 0 ? teachers : (snapshotFallback.teachers || []);
  const derivedReadOnly = useMemo(() => {
    if (readOnly !== undefined) return Boolean(readOnly);
    const role = String(user?.role || '').toLowerCase().trim();
    const subrole = String(user?.subrole || '').toLowerCase().trim();
    const division = String(user?.division || '').toLowerCase().trim();
    if (role === 'kepsek' || role === 'kaprog' || role === 'anggota_hubin' || subrole === 'anggota_hubin') return true;
    const isWriter = ['admin', 'superadmin', 'super_admin', 'hubin', 'waka_hubin', 'sekretaris_hubin'].includes(role) ||
      (role === 'waka' && division === 'hubin') ||
      ['waka_hubin', 'sekretaris_hubin', 'hubin'].includes(subrole) ||
      Boolean(user?.isAdmin || user?.isSuperAdmin || user?.isHubin);
    return !isWriter;
  }, [readOnly, user]);
  const [selectedType, setSelectedType] = useState("kehadiran");
  const [filterJurusan, setFilterJurusan] = useState("Semua");
  const [filterKelas, setFilterKelas] = useState("Semua");
  const [searchTerm, setSearchTerm] = useState("");
  const [generating, setGenerating] = useState(false);
  const [pklStudentsMapping, setPklStudentsMapping] = useState([]);
  const [dataJurnal, setDataJurnal] = useState([]);
  const [locations, setLocations] = useState([]);
  const [kunjunganList, setKunjunganList] = useState([]);
  const [gradesMap, setGradesMap] = useState({});
  const [pklSettings, setPklSettings] = useState({});
  const [eligibleClass, setEligibleClass] = useState("XII");
  const [photoPreview, setPhotoPreview] = useState(null);
  const [gradeModal, setGradeModal] = useState({ open: false, student: null, sikap: 85, teknis: 85, laporan: 85, nomorSertifikat: '', catatan: '', saving: false });
  const [toast, setToast] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchData = () => {
    const token = getToken();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    Promise.all([
      fetch("/api/pkl/logbooks?limit=1000", { headers })
        .then(res => res.json()).catch(() => ({ ok: false, data: [] })),
      fetch("/api/monitoring/pkl-students", { headers })
        .then(res => res.json()).catch(() => ({ ok: false, data: [] })),
      fetch("/api/pkl/locations", { headers })
        .then(res => res.json()).catch(() => ({ ok: false, data: [] })),
      fetch("/api/settings/pkl", { headers })
        .then(res => res.json()).catch(() => ({ ok: false })),
      fetch("/api/pkl/kunjungan-guru", { headers })
        .then(res => res.json()).catch(() => ({ ok: false, data: [] })),
      fetch("/api/pkl/grades", { headers })
        .then(res => res.json()).catch(() => ({ ok: false, data: {} }))
    ]).then(([jurnalData, pklData, locData, settingsData, kunjunganData, gradesData]) => {
      if (jurnalData.ok && Array.isArray(jurnalData.data)) setDataJurnal(jurnalData.data);
      if (pklData.ok && Array.isArray(pklData.data)) setPklStudentsMapping(pklData.data);
      if (locData.ok && Array.isArray(locData.data)) setLocations(locData.data);
      if (kunjunganData.ok && Array.isArray(kunjunganData.data)) setKunjunganList(kunjunganData.data);
      if (gradesData.ok && gradesData.data && typeof gradesData.data === 'object') setGradesMap(gradesData.data);
      if (settingsData?.ok && settingsData.data) {
        setPklSettings(settingsData.data);
        if (settingsData.data.eligibleClass) {
          setEligibleClass(String(settingsData.data.eligibleClass).trim().toUpperCase());
        }
      }
    });
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Map all eligible students (sesuai pengaturan eligibleClass) with real database mappings & authentic attendance stats
  const mappedSiswa = useMemo(() => {
    const targetGrade = String(eligibleClass || "XII").trim().toUpperCase();
    const activeNisSet = new Set(pklStudentsMapping.map(m => String(m.nis || '').trim()));
    const eligibleStudents = resolvedStudents.filter(s => {
      const nisKey = String(s.nis || s.code || s.id || '').trim();
      if (s.is_mutasi && !activeNisSet.has(nisKey)) return false;
      const kelasStr = String(s.kelas || s.class_name || '').trim().toUpperCase();
      return kelasStr.split(/\s+/)[0] === targetGrade;
    });

    const studentSource = eligibleStudents.length > 0 ? eligibleStudents : pklStudentsMapping;

    return studentSource.map(s => {
      const studentNis = String(s.nis || s.code || s.id || '').trim();
      const mapping = pklStudentsMapping.find(m => String(m.nis).trim() === studentNis) || {};
      const kelasStr = s.kelas || s.class_name || mapping.class_name || targetGrade;
      const jurusanStr = extractJurusanFromRow(s.jurusan || s.major || mapping.major, kelasStr);
      const locId = mapping.location_id || s.location_id;
      const locObj = locations.find(l => String(l.id) === String(locId));

      // Real attendance from validated logbooks and tracking
      const hadir = Number(mapping.total_hadir || 0);
      const izin = Number(mapping.total_izin || 0);
      const sakit = Number(mapping.total_sakit || 0);
      const alpa = Number(mapping.total_absen || 0);
      const totalHari = hadir + izin + sakit + alpa;
      const persentase = totalHari > 0 ? Math.round((hadir / totalHari) * 100) : (hadir > 0 ? 100 : 0);

      const teacherCode = mapping.teacher_code || s.teacher_code;
      const guruObj = resolvedTeachers.find(g => String(g.code || g.id) === String(teacherCode));

      const companyName = locObj?.nama_perusahaan || mapping.company_name || (locId ? `DUDI #${locId}` : 'Belum Ditempatkan');
      const guruName = guruObj?.name || guruObj?.nama || mapping.teacher_name || (teacherCode ? `Guru (${teacherCode})` : 'Belum Ditugaskan');
      const studentName = s.nama || s.name || mapping.name || mapping.student_name || (studentNis ? `Siswa ${studentNis}` : '-');

      return {
        nis: studentNis,
        nama: studentName,
        kelas: kelasStr,
        jurusan: jurusanStr,
        perusahaan: companyName,
        guruPembimbing: guruName,
        teacher_code: teacherCode,
        totalHadir: hadir,
        totalIzin: izin,
        totalSakit: sakit,
        totalAlpa: alpa,
        totalHariKerja: totalHari,
        persenKehadiran: persentase,
      };
    });
  }, [resolvedStudents, pklStudentsMapping, locations, resolvedTeachers, eligibleClass]);

  const jurusanOptions = useMemo(() => {
    return ["Semua", ...Array.from(new Set(mappedSiswa.map(s => s.jurusan))).filter(Boolean)];
  }, [mappedSiswa]);

  const kelasOptions = useMemo(() => {
    return ["Semua", ...Array.from(new Set(mappedSiswa.map(s => s.kelas))).filter(Boolean)];
  }, [mappedSiswa]);

  // Filtered dataset
  const filteredSiswa = useMemo(() => {
    return mappedSiswa.filter(s => {
      const q = searchTerm.toLowerCase();
      const matchSearch = !searchTerm || s.nama.toLowerCase().includes(q) || String(s.nis).includes(q);
      const matchJurusan = filterJurusan === "Semua" || s.jurusan === filterJurusan;
      const matchKelas = filterKelas === "Semua" || s.kelas === filterKelas;
      return matchSearch && matchJurusan && matchKelas;
    });
  }, [mappedSiswa, searchTerm, filterJurusan, filterKelas]);

  // Filtered logbooks
  const filteredJurnal = useMemo(() => {
    return dataJurnal.filter(j => {
      const q = searchTerm.toLowerCase();
      const jJurusan = extractJurusanFromRow(j.jurusan, j.class_name);
      const matchSearch = !searchTerm || 
        (j.student_name && j.student_name.toLowerCase().includes(q)) ||
        (j.kegiatan && j.kegiatan.toLowerCase().includes(q)) ||
        (j.student_nis && String(j.student_nis).includes(q)) ||
        (j.company_name && j.company_name.toLowerCase().includes(q));
      const matchJurusan = filterJurusan === "Semua" || jJurusan.toUpperCase() === filterJurusan.toUpperCase();
      const matchKelas = filterKelas === "Semua" || j.class_name === filterKelas;
      return matchSearch && matchJurusan && matchKelas;
    });
  }, [dataJurnal, searchTerm, filterJurusan, filterKelas]);

  // Rekap Guru Data
  const rekapGuruData = useMemo(() => {
    const teacherMap = new Map();
    for (const g of resolvedTeachers) {
      const gCode = String(g.code || g.id || '').trim();
      if (gCode) teacherMap.set(gCode, g);
    }
    for (const m of pklStudentsMapping) {
      const gCode = String(m.teacher_code || '').trim();
      if (gCode && !teacherMap.has(gCode)) {
        teacherMap.set(gCode, { code: gCode, name: m.teacher_name || `Guru (${gCode})`, mapel: 'Pembimbing' });
      }
    }
    return Array.from(teacherMap.values()).map(g => {
      const gCode = String(g.code || g.id);
      const siswaBimbingan = mappedSiswa.filter(s => String(s.teacher_code) === gCode);
      const avg = siswaBimbingan.length > 0 
        ? Math.round(siswaBimbingan.reduce((acc, cur) => acc + cur.persenKehadiran, 0) / siswaBimbingan.length)
        : 0;
      
      return {
        code: gCode,
        nama: g.name || g.nama || 'Guru',
        mapel: g.mapel || g.subject || 'Pembimbing',
        jumlahSiswa: siswaBimbingan.length,
        avgKehadiran: avg,
        siswaList: siswaBimbingan
      };
    }).filter(g => {
      const q = searchTerm.toLowerCase();
      return !searchTerm || g.nama.toLowerCase().includes(q) || g.mapel.toLowerCase().includes(q);
    });
  }, [resolvedTeachers, pklStudentsMapping, mappedSiswa, searchTerm]);

  // Filtered kunjungan guru DUDI
  const filteredKunjungan = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return kunjunganList.map(k => {
      const guruObj = resolvedTeachers.find(g => String(g.code || g.id) === String(k.teacher_code));
      return {
        ...k,
        teacherName: guruObj?.name || guruObj?.nama || (k.teacher_code ? `Guru (${k.teacher_code})` : 'Guru Pembimbing'),
      };
    }).filter(k => {
      if (!q) return true;
      return k.teacherName.toLowerCase().includes(q) ||
        String(k.nama_perusahaan || '').toLowerCase().includes(q) ||
        String(k.notes || '').toLowerCase().includes(q);
    });
  }, [kunjunganList, resolvedTeachers, searchTerm]);

  const openGradeModal = (student) => {
    const existing = gradesMap[student.nis] || {};
    setGradeModal({
      open: true,
      student,
      sikap: existing.sikap ?? 85,
      teknis: existing.teknis ?? 85,
      laporan: existing.laporan ?? 85,
      nomorSertifikat: existing.nomorSertifikat || `SERT-PKL/${student.nis}/${new Date().getFullYear()}`,
      catatan: existing.catatan || '',
      saving: false,
    });
  };

  const handleSaveGrade = async (e) => {
    e.preventDefault();
    if (derivedReadOnly || !gradeModal.student) return;
    setGradeModal(prev => ({ ...prev, saving: true }));
    const token = getToken();
    try {
      const res = await fetch(`/api/pkl/grades/${encodeURIComponent(gradeModal.student.nis)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          sikap: Number(gradeModal.sikap),
          teknis: Number(gradeModal.teknis),
          laporan: Number(gradeModal.laporan),
          nomorSertifikat: gradeModal.nomorSertifikat,
          catatan: gradeModal.catatan,
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setGradesMap(prev => ({ ...prev, [gradeModal.student.nis]: data.data }));
        setGradeModal({ open: false, student: null, sikap: 85, teknis: 85, laporan: 85, nomorSertifikat: '', catatan: '', saving: false });
        showToast(`Nilai PKL untuk ${gradeModal.student.nama} berhasil disimpan!`);
      } else {
        showToast(data?.error || 'Gagal menyimpan nilai PKL.', 'error');
        setGradeModal(prev => ({ ...prev, saving: false }));
      }
    } catch {
      showToast('Gagal terhubung ke server.', 'error');
      setGradeModal(prev => ({ ...prev, saving: false }));
    }
  };

  const handlePrintSertifikat = async (student) => {
    const grade = gradesMap[student.nis];
    if (!grade) {
      showToast('Input nilai PKL siswa terlebih dahulu sebelum mencetak sertifikat.', 'error');
      return;
    }
    try {
      const snapshot = getDatabaseSnapshot() || {};
      const html = buildSertifikatPklHtml({
        student,
        grade,
        appSettings: snapshot.appSettings || {},
        pklSettings,
      });
      await openPrintDocument(html);
    } catch (err) {
      showToast(err?.message || 'Gagal membuka jendela cetak sertifikat.', 'error');
    }
  };

  // Pagination setups
  const activeDataset = selectedType === "kehadiran" || selectedType === "nilai"
    ? filteredSiswa
    : selectedType === "jurnal"
      ? filteredJurnal
      : selectedType === "kunjungan"
        ? filteredKunjungan
        : rekapGuruData;
  const { paginatedData: currentList, PaginationBar } = usePagination(activeDataset, 15);

  const handleExport = async () => {
    setGenerating(true);
    try {
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      let sheetName = "";
      let rows = [];

      if (selectedType === 'kehadiran') {
        rows = filteredSiswa.map(s => ({
          'NIS': s.nis,
          'Nama Siswa': s.nama,
          'Kelas': s.kelas,
          'Jurusan': s.jurusan,
          'Perusahaan Mitra': s.perusahaan,
          'Guru Pembimbing': s.guruPembimbing,
          'Total Hadir': s.totalHadir,
          'Izin': s.totalIzin,
          'Sakit': s.totalSakit,
          'Alpa': s.totalAlpa,
          'Total Hari': s.totalHariKerja,
          'Persentase Kehadiran': `${s.persenKehadiran}%`,
        }));
        sheetName = 'Laporan Kehadiran PKL';
      } else if (selectedType === 'jurnal') {
        rows = filteredJurnal.map(j => ({
          'NIS': j.student_nis,
          'Nama Siswa': j.student_name || '-',
          'Kelas': j.class_name || '-',
          'Tanggal': j.tanggal || '-',
          'Kegiatan': j.kegiatan || '-',
          'Kendala': j.kendala || '-',
          'Solusi': j.solusi || '-',
          'Status': j.status === 'approved' ? 'Disetujui' : j.status === 'pending' ? 'Menunggu' : 'Revisi',
          'Catatan Guru': j.catatanGuru || '-',
        }));
        sheetName = 'Laporan Jurnal PKL';
      } else if (selectedType === 'kunjungan') {
        rows = filteredKunjungan.map(k => ({
          'Waktu Kunjungan': k.created_at
            ? new Date(k.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB'
            : '-',
          'Guru Pembimbing': k.teacherName,
          'Kode Guru': k.teacher_code || '-',
          'Perusahaan DUDI': k.nama_perusahaan || '-',
          'Jarak GPS (m)': k.distance_meters !== null && k.distance_meters !== undefined ? Math.round(Number(k.distance_meters)) : '-',
          'Status Radius': k.is_valid_radius ? 'Dalam Radius' : 'Di Luar Radius',
          'Catatan Kunjungan': k.notes || '-',
        }));
        sheetName = 'Rekap Kunjungan DUDI';
      } else if (selectedType === 'nilai') {
        rows = filteredSiswa.map(s => {
          const g = gradesMap[s.nis];
          return {
            'NIS': s.nis,
            'Nama Siswa': s.nama,
            'Kelas': s.kelas,
            'Jurusan': s.jurusan,
            'Perusahaan Mitra': s.perusahaan,
            'Sikap (30%)': g ? g.sikap : '-',
            'Teknis (50%)': g ? g.teknis : '-',
            'Laporan (20%)': g ? g.laporan : '-',
            'Nilai Akhir': g ? g.nilaiAkhir : '-',
            'Predikat': g ? `${g.huruf} (${g.predikat})` : 'Belum Dinilai',
            'Nomor Sertifikat': g?.nomorSertifikat || '-',
          };
        });
        sheetName = 'Rekap Nilai PKL';
      } else {
        rows = rekapGuruData.map(g => ({
          'Nama Guru': g.nama,
          'Mata Pelajaran': g.mapel,
          'Jumlah Siswa Bimbingan': g.jumlahSiswa,
          'Rata-rata Kehadiran Siswa': `${g.avgKehadiran}%`,
        }));
        sheetName = 'Rekap Bimbingan Guru PKL';
      }

      if (!rows.length) {
        showToast("Tidak ada data untuk diekspor.", "error");
        return;
      }
      const ws = wb.addWorksheet(sheetName);
      const keys = Object.keys(rows[0]);
      ws.addRow(keys);
      rows.forEach(item => ws.addRow(keys.map(k => item[k])));
      const buf = await wb.xlsx.writeBuffer();
      saveAs(new Blob([buf]), `PKL_${sheetName.replace(/\s/g, '_')}_${getSchoolDate()}.xlsx`);
      showToast("Laporan Excel berhasil diunduh!");
    } catch (err) {
      console.error("[LaporanAdmin export]", err);
      showToast("Gagal mengekspor laporan Excel.", "error");
    } finally {
      setGenerating(false);
    }
  };

  // KPIs
  const totalSiswa = mappedSiswa.length;
  const avgKehadiranGlobal = totalSiswa > 0 ? Math.round(mappedSiswa.reduce((a, b) => a + b.persenKehadiran, 0) / totalSiswa) : 0;
  const totalJurnalApproved = dataJurnal.filter(j => j.status === 'approved').length;

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-300 pb-10">
      {/* Clean Page Header */}
      <PageHeader
        icon={FileBarChart2}
        title="Monitoring & Laporan PKL"
        description="Pantau rekap kehadiran siswa, jurnal kegiatan industri, dan evaluasi guru pembimbing."
        tabs={setActiveTab ? [
          { id: 'pkl_jurnal', label: 'Jurnal Siswa PKL', icon: BookOpen },
          { id: 'pkl_laporan', label: 'Laporan PKL', icon: PieChart },
          { id: 'pkl_administrasi', label: 'Administrasi PKL', icon: FileText },
          { id: 'pkl_absensi_setting', label: 'Pengaturan GPS PKL', icon: Settings },
        ] : undefined}
        activeTab={activeTab || 'pkl_laporan'}
        onTabChange={setActiveTab}
        rightContent={
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={generating}
            className="flex items-center gap-1.5 font-bold shadow-[var(--ui-shadow-control)]"
          >
            
            <span>{generating ? 'Mengekspor...' : 'Ekspor Excel'}</span>
          </Button>
        }
      />

      {/* 3 KPI Summary Cards */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="bg-white rounded-[var(--ui-radius-card)] p-3 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col justify-between">
          <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-slate-400 block mb-0.5 truncate">
            TOTAL SISWA PKL
          </span>
          <div className="flex items-baseline gap-1 sm:gap-2">
            <h3 className="text-lg sm:text-3xl font-black text-slate-800 tracking-tight">{totalSiswa}</h3>
            <span className="text-[10px] sm:text-xs font-bold text-slate-400 hidden sm:inline">Peserta</span>
          </div>
        </div>

        <div className="bg-white rounded-[var(--ui-radius-card)] p-3 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col justify-between">
          <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-emerald-600 block mb-0.5 truncate">
            RATA-RATA KEHADIRAN
          </span>
          <div className="flex items-baseline gap-1 sm:gap-2">
            <h3 className="text-lg sm:text-3xl font-black text-emerald-700 tracking-tight">{avgKehadiranGlobal}%</h3>
            <span className="text-[10px] sm:text-xs font-bold text-emerald-600 hidden sm:inline">Aktif</span>
          </div>
        </div>

        <div className="bg-white rounded-[var(--ui-radius-card)] p-3 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col justify-between">
          <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-indigo-600 block mb-0.5 truncate">
            JURNAL DISETUJUI
          </span>
          <div className="flex items-baseline gap-1 sm:gap-2">
            <h3 className="text-lg sm:text-3xl font-black text-indigo-700 tracking-tight">{totalJurnalApproved}</h3>
            <span className="text-[10px] sm:text-xs font-bold text-indigo-600 hidden sm:inline">Valid</span>
          </div>
        </div>
      </div>

      {/* Unified Main Navigation & Filter Panel */}
      <div className="bg-white rounded-[var(--ui-radius-card)] p-3.5 sm:p-4 border border-slate-200/80 shadow-[var(--ui-shadow-card)] space-y-3">
        {/* Row 1: Mode Tab Selector + Search Input */}
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Segmented Tab Buttons */}
          <div className="flex items-center p-1 bg-[var(--ui-surface-muted)] rounded-[var(--ui-radius-control)] border border-[var(--ui-border-muted)] shrink-0 overflow-x-auto no-scrollbar">
            {LAPORAN_TYPES.map(tab => {
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSelectedType(tab.key)}
                  className={`flex-1 md:flex-none px-3.5 py-1.5 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer border-none flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    selectedType === tab.key
                      ? 'bg-white text-slate-800 shadow-xs'
                      : 'bg-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <TabIcon size={14} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search Bar */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              type="text"
              placeholder={selectedType === "rekap_guru" ? "Cari nama guru pembimbing..." : "Cari nama siswa, NIS, atau kata kunci..."}
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 bg-[var(--ui-surface-muted)] hover:bg-white border border-[var(--ui-border-soft)] rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:shadow-[var(--ui-focus-ring)] focus:border-[var(--ui-primary)] transition-all"
            />
          </div>
        </div>

        {/* Row 2: Filter Pills (Jurusan & Kelas) */}
        {selectedType !== "rekap_guru" && selectedType !== "kunjungan" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-[var(--ui-border-muted)]">
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1 block">Filter Jurusan:</label>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {jurusanOptions.map(j => (
                  <button
                    key={j}
                    type="button"
                    onClick={() => setFilterJurusan(j)}
                    className={`px-3 py-1 rounded-[var(--ui-radius-small)] text-xs font-bold whitespace-nowrap cursor-pointer border transition-all ${
                      filterJurusan === j 
                        ? 'bg-[var(--ui-primary)] text-white border-[var(--ui-primary)] shadow-xs' 
                        : 'bg-[var(--ui-surface-muted)] text-slate-600 border-[var(--ui-border-muted)] hover:bg-slate-200/60'
                    }`}
                  >
                    {j === 'Semua' ? 'Semua Jurusan' : j}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1 block">Filter Kelas:</label>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {kelasOptions.map(k => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilterKelas(k)}
                    className={`px-3 py-1 rounded-[var(--ui-radius-small)] text-xs font-bold whitespace-nowrap cursor-pointer border transition-all ${
                      filterKelas === k 
                        ? 'bg-[var(--ui-primary)] text-white border-[var(--ui-primary)] shadow-xs' 
                        : 'bg-[var(--ui-surface-muted)] text-slate-600 border-[var(--ui-border-muted)] hover:bg-slate-200/60'
                    }`}
                  >
                    {k === 'Semua' ? 'Semua Kelas' : k}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main Table View (Desktop) + Card List (Mobile) */}
      <div className="bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 shadow-[var(--ui-shadow-card)] overflow-hidden">
        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-[var(--ui-border-muted)]">
          {selectedType === "kehadiran" && currentList.map(s => (
            <div key={s.nis} className="p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={s.nama} size="sm" />
                  <div className="min-w-0">
                    <p className="font-extrabold text-slate-800 text-xs truncate">{s.nama}</p>
                    <p className="text-[10.5px] font-semibold text-slate-400">{s.nis} • {s.kelas}</p>
                  </div>
                </div>
                <span className="font-black text-xs font-mono px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-slate-100 text-slate-800 shrink-0">{s.persenKehadiran}%</span>
              </div>
              <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 truncate">
                <Building2 size={12} className="text-slate-400 shrink-0" />
                <span className="truncate">{s.perusahaan}</span>
              </p>
              <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-bold">
                <span className="py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-100">Hadir: {s.totalHadir}</span>
                <span className="py-1 rounded bg-amber-50 text-amber-700 border border-amber-100">I/S: {s.totalIzin + s.totalSakit}</span>
                <span className="py-1 rounded bg-rose-50 text-rose-700 border border-rose-100">Alpa: {s.totalAlpa}</span>
              </div>
            </div>
          ))}
          {selectedType === "jurnal" && currentList.map(j => (
            <div key={j.id} className="p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-extrabold text-slate-800 text-xs truncate">{j.student_name}</p>
                  <p className="text-[10px] text-slate-400 font-semibold">{j.student_nis} • {j.class_name} • {j.tanggal || '-'}</p>
                </div>
                <span className={`shrink-0 px-2 py-0.5 rounded-[var(--ui-radius-pill)] text-[10px] font-black border ${
                  j.status === 'approved' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : j.status === 'pending' ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {j.status === 'approved' ? 'Disetujui' : j.status === 'pending' ? 'Menunggu' : 'Revisi'}
                </span>
              </div>
              <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">{j.kegiatan}</p>
            </div>
          ))}
          {selectedType === "rekap_guru" && currentList.map(g => (
            <div key={g.code} className="p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar name={g.nama} size="sm" />
                <div className="min-w-0">
                  <p className="font-extrabold text-slate-800 text-xs truncate">{g.nama}</p>
                  <p className="text-[10px] text-slate-400 font-semibold truncate">{g.mapel} • Kode {g.code}</p>
                </div>
              </div>
              <div className="text-right shrink-0 space-y-0.5">
                <span className="inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-black font-mono text-[10.5px] border border-indigo-100">{g.jumlahSiswa} Siswa</span>
                <p className="font-black text-emerald-700 font-mono text-[11px]">{g.avgKehadiran}%</p>
              </div>
            </div>
          ))}
          {selectedType === "kunjungan" && currentList.map(k => (
            <div key={k.id} className="p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-extrabold text-slate-800 text-xs truncate">{k.teacherName}</p>
                  <p className="text-[10.5px] font-semibold text-indigo-700 truncate">{k.nama_perusahaan || `Lokasi #${k.location_id}`}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {k.created_at ? new Date(k.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB' : '-'}
                    {k.distance_meters !== null && k.distance_meters !== undefined ? ` • ${Math.round(Number(k.distance_meters))} m` : ''}
                  </p>
                </div>
                <span className={`shrink-0 px-2 py-0.5 rounded-[var(--ui-radius-pill)] text-[10px] font-black border ${
                  k.is_valid_radius ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}>
                  {k.is_valid_radius ? 'Dalam Radius' : 'Luar Radius'}
                </span>
              </div>
              {k.notes && <p className="text-xs text-slate-600 italic">&ldquo;{k.notes}&rdquo;</p>}
              {k.photo && (
                <button type="button" onClick={() => setPhotoPreview(k)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-slate-100 text-slate-700 text-[11px] font-bold border border-slate-200 cursor-pointer">
                  <Eye size={12} /> Lihat Foto Bukti
                </button>
              )}
            </div>
          ))}
          {selectedType === "nilai" && currentList.map(s => {
            const g = gradesMap[s.nis];
            return (
              <div key={`n-${s.nis}`} className="p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-extrabold text-slate-800 text-xs truncate">{s.nama}</p>
                    <p className="text-[10px] text-slate-400 font-semibold">{s.nis} • {s.kelas} • {s.perusahaan}</p>
                  </div>
                  <span className={`shrink-0 px-2 py-0.5 rounded-[var(--ui-radius-pill)] text-[10.5px] font-black border ${
                    g ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}>
                    {g ? `${g.nilaiAkhir} (${g.huruf})` : 'Belum Dinilai'}
                  </span>
                </div>
                <div className="flex items-center justify-end gap-2">
                  {!derivedReadOnly && (
                    <button type="button" onClick={() => openGradeModal(s)} className="px-2.5 py-1 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-[var(--ui-radius-small)] cursor-pointer inline-flex items-center gap-1">
                      <PenLine size={12} /> {g ? 'Edit Nilai' : 'Input Nilai'}
                    </button>
                  )}
                  <button type="button" disabled={!g} onClick={() => handlePrintSertifikat(s)} className="px-2.5 py-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-[var(--ui-radius-small)] cursor-pointer disabled:opacity-45 inline-flex items-center gap-1">
                    <Printer size={12} /> Sertifikat
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden md:block overflow-x-auto">
          {selectedType === "kehadiran" && (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-[var(--ui-surface-muted)] border-b border-[var(--ui-border-muted)] text-slate-500 text-[11px] font-black uppercase tracking-wider">
                  <th className="px-4 py-3.5">SISWA</th>
                  <th className="px-4 py-3.5">PERUSAHAAN DUDI</th>
                  <th className="px-4 py-3.5 text-center">HADIR</th>
                  <th className="px-4 py-3.5 text-center">IZIN / SAKIT</th>
                  <th className="px-4 py-3.5 text-center">ALPA</th>
                  <th className="px-4 py-3.5 text-center">PERSENTASE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ui-border-muted)]">
                {currentList.map(s => (
                  <tr key={s.nis} className="hover:bg-[var(--ui-surface-muted)] transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={s.nama} size="sm" />
                        <div className="min-w-0">
                          <p className="font-extrabold text-slate-800 text-xs truncate max-w-[180px]" title={s.nama}>{s.nama}</p>
                          <p className="text-[10.5px] font-semibold text-slate-400 mt-0.5">{s.nis} • {s.kelas}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-bold text-slate-700 text-xs flex items-center gap-1.5 truncate max-w-[200px]" title={s.perusahaan}>
                        <Building2 size={13} className="text-slate-400 shrink-0" />
                        {s.perusahaan}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-emerald-700">
                      <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-100 font-mono">
                        {s.totalHadir}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-amber-700">
                      <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-100 font-mono">
                        {s.totalIzin + s.totalSakit}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-rose-700">
                      <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-100 font-mono">
                        {s.totalAlpa}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-16 h-2 bg-slate-100 rounded-full overflow-hidden hidden sm:block">
                          <div 
                            className="h-full rounded-full transition-all bg-[var(--ui-primary)]" 
                            style={{ width: `${s.persenKehadiran}%` }} 
                          />
                        </div>
                        <span className="font-black text-slate-800 text-xs font-mono">{s.persenKehadiran}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {selectedType === "jurnal" && (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-[var(--ui-surface-muted)] border-b border-[var(--ui-border-muted)] text-slate-500 text-[11px] font-black uppercase tracking-wider">
                  <th className="px-4 py-3.5">SISWA</th>
                  <th className="px-4 py-3.5">TANGGAL</th>
                  <th className="px-4 py-3.5">KEGIATAN PKL</th>
                  <th className="px-4 py-3.5 text-center">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ui-border-muted)]">
                {currentList.map(j => (
                  <tr key={j.id} className="hover:bg-[var(--ui-surface-muted)] transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={j.student_name || "Siswa"} size="sm" />
                        <div>
                          <p className="font-extrabold text-slate-800 text-xs truncate max-w-[160px]">{j.student_name}</p>
                          <p className="text-[10px] text-slate-400 font-semibold">{j.student_nis} • {j.class_name}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-bold text-slate-700">
                      {j.tanggal || (j.created_at ? new Date(j.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-')}
                    </td>
                    <td className="px-4 py-3 max-w-[300px]">
                      <p className="text-slate-700 font-medium line-clamp-2 leading-relaxed" title={j.kegiatan}>{j.kegiatan}</p>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`inline-block px-2.5 py-0.5 rounded-[var(--ui-radius-pill)] text-[10px] font-black border ${
                        j.status === 'approved' 
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                          : j.status === 'pending'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        {j.status === 'approved' ? 'Disetujui' : j.status === 'pending' ? 'Menunggu' : 'Revisi'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {selectedType === "rekap_guru" && (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-[var(--ui-surface-muted)] border-b border-[var(--ui-border-muted)] text-slate-500 text-[11px] font-black uppercase tracking-wider">
                  <th className="px-4 py-3.5">GURU PEMBIMBING</th>
                  <th className="px-4 py-3.5">MATA PELAJARAN</th>
                  <th className="px-4 py-3.5 text-center">SISWA BIMBINGAN</th>
                  <th className="px-4 py-3.5 text-center">RATA-RATA KEHADIRAN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ui-border-muted)]">
                {currentList.map(g => (
                  <tr key={g.code} className="hover:bg-[var(--ui-surface-muted)] transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={g.nama} size="sm" />
                        <div>
                          <p className="font-extrabold text-slate-800 text-xs truncate max-w-[180px]">{g.nama}</p>
                          <p className="text-[10px] text-slate-400 font-semibold">Kode: {g.code}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-700">
                      {g.mapel}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="px-2.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-black font-mono border border-indigo-100">
                        {g.jumlahSiswa} Siswa
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="font-black text-emerald-700 font-mono text-xs">
                        {g.avgKehadiran}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {selectedType === "kunjungan" && (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-[var(--ui-surface-muted)] border-b border-[var(--ui-border-muted)] text-slate-500 text-[11px] font-black uppercase tracking-wider">
                  <th className="px-4 py-3.5">GURU PEMBIMBING</th>
                  <th className="px-4 py-3.5">PERUSAHAAN DUDI</th>
                  <th className="px-4 py-3.5">WAKTU KUNJUNGAN</th>
                  <th className="px-4 py-3.5 text-center">JARAK &amp; RADIUS</th>
                  <th className="px-4 py-3.5">CATATAN</th>
                  <th className="px-4 py-3.5 text-right">BUKTI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ui-border-muted)]">
                {currentList.map(k => (
                  <tr key={k.id} className="hover:bg-[var(--ui-surface-muted)] transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={k.teacherName} size="sm" />
                        <div>
                          <p className="font-extrabold text-slate-800 text-xs truncate max-w-[170px]">{k.teacherName}</p>
                          <p className="text-[10px] text-slate-400 font-semibold">Kode: {k.teacher_code || '-'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-700">
                      <span className="flex items-center gap-1.5 truncate max-w-[200px]">
                        <Building2 size={13} className="text-slate-400 shrink-0" />
                        {k.nama_perusahaan || `Lokasi #${k.location_id}`}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-semibold text-slate-600">
                      {k.created_at
                        ? new Date(k.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB'
                        : '-'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex flex-col items-center gap-1">
                        <span className={`px-2 py-0.5 rounded-[var(--ui-radius-pill)] text-[10px] font-black border ${
                          k.is_valid_radius ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}>
                          {k.is_valid_radius ? 'Dalam Radius' : 'Di Luar Radius'}
                        </span>
                        {k.distance_meters !== null && k.distance_meters !== undefined && (
                          <span className="text-[10px] font-mono text-slate-400">{Math.round(Number(k.distance_meters))} m</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 max-w-[220px]">
                      <p className="text-slate-600 line-clamp-2">{k.notes || '-'}</p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {k.photo ? (
                        <button
                          type="button"
                          onClick={() => setPhotoPreview(k)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ui-radius-control)] bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold border border-slate-200 cursor-pointer"
                        >
                          <Eye size={13} /> Foto
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {selectedType === "nilai" && (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-[var(--ui-surface-muted)] border-b border-[var(--ui-border-muted)] text-slate-500 text-[11px] font-black uppercase tracking-wider">
                  <th className="px-4 py-3.5">SISWA</th>
                  <th className="px-4 py-3.5">MITRA DUDI</th>
                  <th className="px-4 py-3.5 text-center">SIKAP (30%)</th>
                  <th className="px-4 py-3.5 text-center">TEKNIS (50%)</th>
                  <th className="px-4 py-3.5 text-center">LAPORAN (20%)</th>
                  <th className="px-4 py-3.5 text-center">NILAI AKHIR</th>
                  <th className="px-4 py-3.5 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ui-border-muted)]">
                {currentList.map(s => {
                  const g = gradesMap[s.nis];
                  return (
                    <tr key={`grade-${s.nis}`} className="hover:bg-[var(--ui-surface-muted)] transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={s.nama} size="sm" />
                          <div className="min-w-0">
                            <p className="font-extrabold text-slate-800 text-xs truncate max-w-[170px]">{s.nama}</p>
                            <p className="text-[10px] text-slate-400 font-semibold">{s.nis} • {s.kelas}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700 truncate max-w-[180px]">{s.perusahaan}</td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-slate-700">{g ? g.sikap : '-'}</td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-slate-700">{g ? g.teknis : '-'}</td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-slate-700">{g ? g.laporan : '-'}</td>
                      <td className="px-4 py-3 text-center">
                        {g ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--ui-radius-pill)] bg-emerald-50 text-emerald-800 border border-emerald-200 font-black font-mono text-[11px]">
                            {g.nilaiAkhir} · {g.huruf}
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-400">Belum Dinilai</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!derivedReadOnly && (
                            <button
                              type="button"
                              onClick={() => openGradeModal(s)}
                              className="px-2.5 py-1 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-[var(--ui-radius-control)] cursor-pointer inline-flex items-center gap-1"
                            >
                              <PenLine size={12} /> {g ? 'Edit' : 'Nilai'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!g}
                            onClick={() => handlePrintSertifikat(s)}
                            className="px-2.5 py-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-[var(--ui-radius-control)] cursor-pointer disabled:opacity-40 inline-flex items-center gap-1"
                            title={g ? 'Cetak Sertifikat PKL PDF' : 'Input nilai terlebih dahulu'}
                          >
                            <Printer size={12} /> Sertifikat
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {activeDataset.length === 0 && (
          <div className="p-12 text-center">
            <FileBarChart2 size={36} className="mx-auto text-slate-300 mb-2" />
            <h4 className="text-sm font-bold text-slate-700">Tidak ada data ditemukan</h4>
            <p className="text-xs text-slate-400 mt-1">Coba sesuaikan kata kunci pencarian atau filter jurusan/kelas.</p>
          </div>
        )}

        <PaginationBar />
      </div>

      {/* Modal Pratinjau Foto Kunjungan DUDI */}
      {photoPreview && (
        <Modal
          isOpen={Boolean(photoPreview)}
          onClose={() => setPhotoPreview(null)}
          title={`Bukti Kunjungan — ${photoPreview.nama_perusahaan || 'Mitra DUDI'}`}
          maxWidth="max-w-lg"
        >
          <div className="space-y-3">
            <img src={photoPreview.photo} alt="Foto bukti kunjungan DUDI" className="w-full max-h-[60vh] object-contain rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50" />
            <div className="text-xs text-slate-600 space-y-1">
              <p><strong>Pembimbing:</strong> {photoPreview.teacherName}</p>
              <p><strong>Jarak GPS:</strong> {photoPreview.distance_meters !== null && photoPreview.distance_meters !== undefined ? `${Math.round(Number(photoPreview.distance_meters))} meter` : '-'} ({photoPreview.is_valid_radius ? 'Dalam Radius' : 'Di Luar Radius'})</p>
              {photoPreview.notes && <p><strong>Catatan:</strong> {photoPreview.notes}</p>}
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Input / Edit Nilai Industri PKL */}
      {gradeModal.open && gradeModal.student && (() => {
        const previewSummary = calculatePklGradeSummary(gradeModal);
        return (
          <Modal
            isOpen={gradeModal.open}
            onClose={() => !gradeModal.saving && setGradeModal(prev => ({ ...prev, open: false }))}
            title={`Penilaian PKL — ${gradeModal.student.nama}`}
            maxWidth="max-w-md"
          >
            <form onSubmit={handleSaveGrade} className="space-y-4">
              <div className="p-3 rounded-[var(--ui-radius-small)] bg-slate-50 border border-slate-200/80 text-xs">
                <p className="font-bold text-slate-800">{gradeModal.student.nis} · {gradeModal.student.kelas}</p>
                <p className="text-slate-500 mt-0.5">{gradeModal.student.perusahaan}</p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Sikap (30%)</label>
                  <input
                    type="number" min={0} max={100} required
                    value={gradeModal.sikap}
                    onChange={e => setGradeModal(prev => ({ ...prev, sikap: e.target.value }))}
                    className="w-full h-9 px-2.5 text-xs font-mono font-bold rounded-[var(--ui-radius-control)] border border-slate-200 focus:outline-none focus:border-[var(--ui-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Teknis (50%)</label>
                  <input
                    type="number" min={0} max={100} required
                    value={gradeModal.teknis}
                    onChange={e => setGradeModal(prev => ({ ...prev, teknis: e.target.value }))}
                    className="w-full h-9 px-2.5 text-xs font-mono font-bold rounded-[var(--ui-radius-control)] border border-slate-200 focus:outline-none focus:border-[var(--ui-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Laporan (20%)</label>
                  <input
                    type="number" min={0} max={100} required
                    value={gradeModal.laporan}
                    onChange={e => setGradeModal(prev => ({ ...prev, laporan: e.target.value }))}
                    className="w-full h-9 px-2.5 text-xs font-mono font-bold rounded-[var(--ui-radius-control)] border border-slate-200 focus:outline-none focus:border-[var(--ui-primary)]"
                  />
                </div>
              </div>

              <div className="p-3 rounded-[var(--ui-radius-small)] bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-800">Pratinjau Nilai Akhir</span>
                <span className="font-black font-mono text-emerald-900 text-sm">
                  {previewSummary.nilaiAkhir} · {previewSummary.huruf} ({previewSummary.predikat})
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Nomor Sertifikat PKL</label>
                <input
                  type="text"
                  value={gradeModal.nomorSertifikat}
                  onChange={e => setGradeModal(prev => ({ ...prev, nomorSertifikat: e.target.value }))}
                  placeholder="SERT-PKL/NIS/2026"
                  className="w-full h-9 px-3 text-xs font-mono font-bold rounded-[var(--ui-radius-control)] border border-slate-200 focus:outline-none focus:border-[var(--ui-primary)]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Catatan Pembimbing / Industri (Opsional)</label>
                <textarea
                  rows={2}
                  value={gradeModal.catatan}
                  onChange={e => setGradeModal(prev => ({ ...prev, catatan: e.target.value }))}
                  placeholder="Catatan capaian kompetensi siswa selama PKL..."
                  className="w-full p-2.5 text-xs rounded-[var(--ui-radius-control)] border border-slate-200 focus:outline-none focus:border-[var(--ui-primary)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" disabled={gradeModal.saving} onClick={() => setGradeModal(prev => ({ ...prev, open: false }))}>
                  Batal
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={gradeModal.saving}>
                  {gradeModal.saving ? 'Menyimpan...' : 'Simpan Nilai'}
                </Button>
              </div>
            </form>
          </Modal>
        );
      })()}

      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-[var(--ui-radius-control)] shadow-[var(--ui-shadow-modal)] font-bold text-xs flex items-center gap-2 animate-in slide-in-from-bottom-5 text-white z-[100] ${
          toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
        }`}>
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />} 
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

export default LaporanAdmin;
