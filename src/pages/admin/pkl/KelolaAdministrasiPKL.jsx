import { useState, useEffect, useMemo } from 'react';
import { 
  CheckCircle2, XCircle, FileText, RefreshCw, AlertCircle, 
  GitMerge, Building2, Trash2, Check, Settings, Calendar, ArrowRight,
  BookOpen, PieChart, Printer, Search, FileSpreadsheet, QrCode
} from '../../../components/ui/publicIconComponents.js';
import useAuthStore from '../../../store/monitoring/authStore.js';
import { getDatabaseSnapshot } from '../../../utils/dataSource.js';
import { PageHeader, Avatar } from '../../../components/monitoring/ui/index.js';
import { Button, Modal } from '../../../components/ui.jsx';
import { openPrintDocument, printSuratPengantar } from '../../../utils/pklDocuments.js';
import CekQrSurat from './CekQrSurat.jsx';

const getToken = () => {
  try {
    const raw = sessionStorage.getItem("school_schedule_session_v1") || localStorage.getItem("school_schedule_session_v1");
    if (raw) return JSON.parse(raw)?.sessionId || null;
  } catch (e) {}
  return null;
};

const KelolaAdministrasiPKL = ({ currentUser: propsUser, readOnly, appSettings, activeTab: topActiveTab = 'pkl_administrasi', setActiveTab: setTopActiveTab }) => {
  const { user: storeUser } = useAuthStore();
  const currentUser = propsUser || storeUser;
  const review = new URLSearchParams(window.location.search).get('pklReview');
  const [adminSubTab, setAdminSubTab] = useState(review === 'mutasi' ? 'mutasi' : 'surat');
  const [suratList, setSuratList] = useState([]);
  const [mutasiList, setMutasiList] = useState([]);
  const [pklSettings, setPklSettings] = useState({});
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState(['surat', 'mutasi'].includes(review) ? 'pending' : 'all');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState(null);
  const [isQrCheckOpen, setIsQrCheckOpen] = useState(false);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Auto numbering settings
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [accModal, setAccModal] = useState({ isOpen: false, suratId: null, formattedNumber: "" });

  const effectiveAppSettings = appSettings || (getDatabaseSnapshot()?.appSettings) || {};
  const formatTemplate = pklSettings?.suratFormat || effectiveAppSettings?.suratFormat || "{INDEX}/PKL-SMK/{MONTH}/{YEAR}";
  const nextIndex = Number(pklSettings?.suratNextIndex || effectiveAppSettings?.suratNextIndex || 1);
  const padding = Number(effectiveAppSettings?.suratPadding || 3);
  const monthStyle = effectiveAppSettings?.suratMonthStyle || "romawi";
  const [draftFormat, setDraftFormat] = useState(formatTemplate);
  const [draftNextIndex, setDraftNextIndex] = useState(nextIndex);
  const [savingFormat, setSavingFormat] = useState(false);

  useEffect(() => {
    setDraftFormat(formatTemplate);
    setDraftNextIndex(nextIndex);
  }, [formatTemplate, nextIndex]);

  const generateFormattedNumber = (format, index, padVal, mStyle) => {
    const now = new Date();
    const paddedIndex = String(index).padStart(Number(padVal || 3), '0');
    const romanMonths = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
    const numericMonth = String(now.getMonth() + 1).padStart(2, '0');
    const monthVal = mStyle === 'romawi' ? romanMonths[now.getMonth()] : numericMonth;
    const yearVal = String(now.getFullYear());
    
    return format
      .replace(/{INDEX}/g, paddedIndex)
      .replace(/{MONTH}/g, monthVal)
      .replace(/{YEAR}/g, yearVal);
  };

  const confirmDialog = async (msg) => {
    if (typeof window === 'undefined') return true;
    if (typeof window.confirmAsync === 'function') return Boolean(await window.confirmAsync(msg));
    if (typeof window.confirm === 'function') return Boolean(await Promise.resolve(window.confirm(msg)));
    return true;
  };

  const updateNumberingSettings = async (patch) => {
    try {
      const token = getToken();
      const res = await fetch("/api/settings/pkl", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...(token ? { 'X-Session-Id': `${token}` } : {}) },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) return false;
      setPklSettings(data.data);
      return true;
    } catch (e) {
      console.error(e);
      return false;
    }
  };

  const handleSaveFormatSettings = async () => {
    setSavingFormat(true);
    const ok = await updateNumberingSettings({
      suratFormat: draftFormat.trim() || "{INDEX}/PKL-SMK/{MONTH}/{YEAR}",
      suratNextIndex: Math.max(1, parseInt(draftNextIndex, 10) || 1),
    });
    setSavingFormat(false);
    if (ok) showToast('Format nomor surat berhasil disimpan.');
    else showToast('Gagal menyimpan format nomor surat.', 'error');
  };

  const role = String(currentUser?.role || '').toLowerCase().trim();
  const subrole = String(currentUser?.subrole || '').toLowerCase().trim();
  const division = String(currentUser?.division || '').toLowerCase().trim();
  const isHubinOrAdmin = role !== 'kepsek' && role !== 'kaprog' && role !== 'anggota_hubin' && subrole !== 'anggota_hubin' && (
    ["admin", "superadmin", "super_admin", "hubin", "waka_hubin", "sekretaris_hubin"].includes(role) ||
    (role === "waka" && division === "hubin") ||
    ["waka_hubin", "sekretaris_hubin", "hubin"].includes(subrole) ||
    Boolean(currentUser?.isAdmin || currentUser?.isSuperAdmin || currentUser?.isHubin)
  );
  const effectiveReadOnly = readOnly !== undefined ? Boolean(readOnly) : !isHubinOrAdmin;
  const canViewSurat = isHubinOrAdmin || role === "kepsek" || role === "kaprog" || role === "anggota_hubin" || subrole === "anggota_hubin";

  const fetchSurat = async () => {
    const token = getToken();
    try {
      const res = await fetch("/api/pkl/surat-pengantar", {
        headers: token ? { 'X-Session-Id': `${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) setSuratList(data.data || []);
    } catch (e) { console.error(e); }
  };

  const fetchMutasi = async () => {
    const token = getToken();
    try {
      const res = await fetch("/api/pkl/mutasi", {
        headers: token ? { 'X-Session-Id': `${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) setMutasiList(data.data || []);
    } catch (e) { console.error(e); }
  };

  useEffect(() => {
    fetchSurat();
    fetchMutasi();
    const token = getToken();
    fetch("/api/settings/pkl", { headers: token ? { 'X-Session-Id': `${token}` } : {} })
      .then(r => r.json())
      .then(res => { if (res?.ok && res.data) setPklSettings(res.data); })
      .catch(() => {});
  }, []);

  const accSurat = (id) => {
    const num = generateFormattedNumber(formatTemplate, nextIndex, padding, monthStyle);
    setAccModal({ isOpen: true, suratId: id, formattedNumber: num, index: nextIndex });
  };

  const handleAccConfirm = async (e) => {
    if (e) e.preventDefault();
    if (!accModal.formattedNumber) return;
    setLoading(true);
    const token = getToken();
    try {
      const res = await fetch(`/api/pkl/surat-pengantar/${accModal.suratId}/acc`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...(token ? { 'X-Session-Id': `${token}` } : {}) },
        body: JSON.stringify({ nomor_surat: accModal.formattedNumber, suratIndex: accModal.index })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok !== false) {
        setPklSettings(prev => ({ ...prev, suratNextIndex: data.suratNextIndex }));
        setAccModal({ isOpen: false, suratId: null, formattedNumber: "" });
        showToast('Surat Pengantar berhasil disetujui & nomor resmi diterbitkan!');
        fetchSurat();
      } else {
        if (data.suratNextIndex) {
          setPklSettings(prev => ({ ...prev, suratNextIndex: data.suratNextIndex }));
          setAccModal({ isOpen: false, suratId: null, formattedNumber: "" });
          fetchSurat();
        }
        showToast(data?.error || 'Gagal mem-ACC surat.', 'error');
      }
    } catch (err) { showToast('Terjadi kesalahan.', 'error'); }
    setLoading(false);
  };

  const validasiStempel = async (id) => {
    if (!(await confirmDialog("Konfirmasi stempel/cap basah untuk surat ini? Status akan diperbarui ke Selesai (Sah)."))) return;
    setLoading(true);
    const token = getToken();
    try {
      const res = await fetch(`/api/pkl/surat-pengantar/${id}/stempel`, {
        method: "PUT",
        headers: token ? { 'X-Session-Id': `${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok !== false) {
        showToast('Status surat diperbarui ke Selesai (Sah).'); 
        fetchSurat(); 
      } else {
        showToast(data?.error || 'Gagal memperbarui status.', 'error');
      }
    } catch (err) { showToast('Terjadi kesalahan.', 'error'); }
    setLoading(false);
  };

  const rejectSurat = async (id) => {
    if (!(await confirmDialog("Tolak pengajuan surat pengantar ini? Pengajuan tetap tersimpan di riwayat dengan status Ditolak."))) return;
    setLoading(true);
    const token = getToken();
    try {
      const res = await fetch(`/api/pkl/surat-pengantar/${id}/reject`, {
        method: "PUT",
        headers: token ? { 'X-Session-Id': `${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok !== false) {
        showToast('Pengajuan surat pengantar ditolak.');
        fetchSurat();
      } else {
        showToast(data?.error || 'Gagal menolak surat pengantar.', 'error');
      }
    } catch {
      showToast('Terjadi kesalahan.', 'error');
    }
    setLoading(false);
  };

  const handlePrintSurat = async (surat) => {
    try {
      const snapshot = getDatabaseSnapshot() || {};
      const mergedSettings = { ...(snapshot.appSettings || {}), ...(appSettings || {}) };
      await printSuratPengantar({ surat, appSettings: mergedSettings, pklSettings });
    } catch (err) {
      showToast(err?.message || 'Gagal membuka pratinjau cetak surat.', 'error');
    }
  };

  const accMutasi = async (id, status) => {
    if (!(await confirmDialog(`Yakin ingin ${status === 'acc' ? 'MENYETUJUI' : 'MENOLAK'} permohonan mutasi lokasi PKL ini?`))) return;
    setLoading(true);
    const token = getToken();
    try {
      const res = await fetch(`/api/pkl/mutasi/${id}/acc`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...(token ? { 'X-Session-Id': `${token}` } : {}) },
        body: JSON.stringify({ status })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok !== false) {
        showToast(`Mutasi berhasil ${status === 'acc' ? 'disetujui' : 'ditolak'}.`); 
        fetchMutasi(); 
      } else {
        showToast(data?.error || 'Gagal memproses mutasi.', 'error');
      }
    } catch (err) { showToast('Terjadi kesalahan.', 'error'); }
    setLoading(false);
  };

  const deleteSurat = async (id) => {
    if (!(await confirmDialog("Hapus data permohonan surat pengantar ini secara permanen?"))) return;
    setLoading(true);
    const token = getToken();
    try {
      const res = await fetch(`/api/pkl/surat-pengantar/${id}`, {
        method: "DELETE",
        headers: token ? { 'X-Session-Id': `${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok !== false) {
        showToast('Surat berhasil dihapus.'); 
        fetchSurat(); 
      } else {
        showToast(data?.error || 'Gagal menghapus surat.', 'error');
      }
    } catch (err) { showToast('Terjadi kesalahan.', 'error'); }
    setLoading(false);
  };

  const deleteMutasi = async (id) => {
    if (!(await confirmDialog("Hapus data permohonan mutasi ini secara permanen?"))) return;
    setLoading(true);
    const token = getToken();
    try {
      const res = await fetch(`/api/pkl/mutasi/${id}`, {
        method: "DELETE",
        headers: token ? { 'X-Session-Id': `${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok !== false) {
        showToast('Data mutasi berhasil dihapus.'); 
        fetchMutasi(); 
      } else {
        showToast(data?.error || 'Gagal menghapus mutasi.', 'error');
      }
    } catch (err) { showToast('Terjadi kesalahan.', 'error'); }
    setLoading(false);
  };

  // Computed stats & filtered lists
  const suratPending = suratList.filter(s => s.status === 'pending').length;
  const suratAcc = suratList.filter(s => s.status === 'acc_hubin' || s.status === 'stempel_selesai').length;
  
  const mutasiPending = mutasiList.filter(m => m.final_status === 'pending').length;
  const mutasiAcc = mutasiList.filter(m => m.final_status === 'acc').length;

  const filteredSuratList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return suratList.filter(s => {
      const st = String(s.status || 'pending').toLowerCase();
      if (statusFilter === 'pending' && st !== 'pending') return false;
      if (statusFilter === 'acc' && !['acc_hubin', 'stempel_selesai'].includes(st)) return false;
      if (statusFilter === 'rejected' && !['ditolak', 'rejected'].includes(st)) return false;
      if (!q) return true;
      const studentsText = (s.students || []).map(stItem => `${stItem.nama || ''} ${stItem.nis || ''} ${stItem.kelas || ''}`).join(' ').toLowerCase();
      return String(s.nama_perusahaan || s.pt_name_temp || '').toLowerCase().includes(q) ||
        String(s.nomor_surat || '').toLowerCase().includes(q) ||
        studentsText.includes(q);
    });
  }, [suratList, searchTerm, statusFilter]);

  const filteredMutasiList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return mutasiList.filter(m => {
      const st = String(m.final_status || 'pending').toLowerCase();
      if (statusFilter === 'pending' && st !== 'pending') return false;
      if (statusFilter === 'acc' && st !== 'acc') return false;
      if (statusFilter === 'rejected' && !['rejected', 'ditolak'].includes(st)) return false;
      if (!q) return true;
      return String(m.student_name || '').toLowerCase().includes(q) ||
        String(m.nis || '').toLowerCase().includes(q) ||
        String(m.class_name || '').toLowerCase().includes(q) ||
        String(m.old_pt_name || '').toLowerCase().includes(q) ||
        String(m.new_pt_name || m.new_pt_name_temp || '').toLowerCase().includes(q);
    });
  }, [mutasiList, searchTerm, statusFilter]);

  const formatStatusSuratLabel = (status) => {
    const s = String(status || 'pending').toLowerCase();
    if (s === 'stempel_selesai') return 'Sudah distempel';
    if (s === 'acc_hubin') return 'ACC Hubin (Menunggu Cap)';
    if (s === 'ditolak' || s === 'rejected') return 'Ditolak';
    return 'Menunggu ACC';
  };

  const formatStatusMutasiLabel = (status) => {
    const s = String(status || 'pending').toLowerCase();
    if (s === 'acc' || s === 'approved') return 'Disetujui';
    if (s === 'rejected' || s === 'ditolak') return 'Ditolak';
    return 'Menunggu';
  };

  const formatDateSimple = (val) => {
    if (!val) return '-';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const escapeHtmlText = (v) => String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const handleExportExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const [{ default: ExcelJS }, { saveAs }] = await Promise.all([
        import('exceljs'),
        import('file-saver'),
      ]);
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Kurmon Administrasi PKL';
      workbook.created = new Date();

      const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
      const headerFont = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };

      // Sheet 1: Surat Pengantar
      const wsSurat = workbook.addWorksheet('Surat Pengantar');
      wsSurat.columns = [
        { header: 'No', key: 'no', width: 6 },
        { header: 'Nomor Surat', key: 'nomor', width: 26 },
        { header: 'Perusahaan Tujuan', key: 'perusahaan', width: 32 },
        { header: 'Daftar Siswa', key: 'siswa', width: 42 },
        { header: 'Jumlah Siswa', key: 'jml', width: 14 },
        { header: 'Periode PKL', key: 'periode', width: 24 },
        { header: 'Status', key: 'status', width: 24 },
        { header: 'Tgl Pengajuan', key: 'tgl', width: 16 },
      ];
      wsSurat.getRow(1).eachCell((cell) => {
        cell.fill = headerFill;
        cell.font = headerFont;
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });
      filteredSuratList.forEach((s, idx) => {
        const list = Array.isArray(s.students) ? s.students : [];
        const siswaText = list.map(st => `${st.nama || '-'} (${st.kelas || st.nis || '-'})`).join('; ') || '-';
        const periode = s.tanggal_mulai || s.tanggal_selesai
          ? `${String(s.tanggal_mulai || '').slice(0, 10)} s.d. ${String(s.tanggal_selesai || '').slice(0, 10)}`
          : '-';
        wsSurat.addRow({
          no: idx + 1,
          nomor: s.nomor_surat || 'Belum Terbit',
          perusahaan: s.nama_perusahaan || s.pt_name_temp || '-',
          siswa: siswaText,
          jml: list.length,
          periode,
          status: formatStatusSuratLabel(s.status),
          tgl: formatDateSimple(s.created_at),
        });
      });

      // Sheet 2: Mutasi PKL
      const wsMutasi = workbook.addWorksheet('Mutasi PKL');
      wsMutasi.columns = [
        { header: 'No', key: 'no', width: 6 },
        { header: 'Nama Siswa', key: 'nama', width: 28 },
        { header: 'NIS', key: 'nis', width: 16 },
        { header: 'Kelas', key: 'kelas', width: 14 },
        { header: 'Perusahaan Lama', key: 'lama', width: 28 },
        { header: 'Perusahaan Baru', key: 'baru', width: 28 },
        { header: 'Alasan Mutasi', key: 'alasan', width: 34 },
        { header: 'Walas', key: 'walas', width: 14 },
        { header: 'Kaprog', key: 'kaprog', width: 14 },
        { header: 'Pembimbing', key: 'pembimbing', width: 14 },
        { header: 'Status Akhir', key: 'status', width: 16 },
        { header: 'Tgl Pengajuan', key: 'tgl', width: 16 },
      ];
      wsMutasi.getRow(1).eachCell((cell) => {
        cell.fill = headerFill;
        cell.font = headerFont;
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });
      filteredMutasiList.forEach((m, idx) => {
        wsMutasi.addRow({
          no: idx + 1,
          nama: m.student_name || '-',
          nis: m.nis || '-',
          kelas: m.class_name || '-',
          lama: m.old_pt_name || '-',
          baru: m.new_pt_name || m.new_pt_name_temp || '-',
          alasan: m.alasan || m.reason || '-',
          walas: formatStatusMutasiLabel(m.walas_status),
          kaprog: formatStatusMutasiLabel(m.kaprog_status),
          pembimbing: formatStatusMutasiLabel(m.pembimbing_status),
          status: formatStatusMutasiLabel(m.final_status),
          tgl: formatDateSimple(m.created_at),
        });
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
      saveAs(
        new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        `Rekap-Administrasi-PKL-${todayStr}.xlsx`
      );
      showToast(`Rekap Excel (${filteredSuratList.length} surat, ${filteredMutasiList.length} mutasi) berhasil diunduh.`);
    } catch (err) {
      console.error('[KelolaAdministrasiPKL] Export Excel error:', err);
      showToast('Gagal mengekspor rekap Excel.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handlePrintRecap = async () => {
    try {
      const schoolName = effectiveAppSettings?.schoolName || 'SMK Karya Guna 2 Bekasi';
      const printedAt = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
      const isSuratTab = adminSubTab === 'surat';
      const rowsHtml = isSuratTab
        ? filteredSuratList.map((s, idx) => {
            const list = Array.isArray(s.students) ? s.students : [];
            const siswaText = list.map(st => `${st.nama || '-'} (${st.kelas || '-'})`).join(', ') || '-';
            return `<tr>
              <td style="text-align:center">${idx + 1}</td>
              <td>${escapeHtmlText(s.nomor_surat || 'Belum Terbit')}</td>
              <td>${escapeHtmlText(s.nama_perusahaan || s.pt_name_temp || '-')}</td>
              <td>${escapeHtmlText(siswaText)}</td>
              <td style="text-align:center">${list.length}</td>
              <td>${escapeHtmlText(formatStatusSuratLabel(s.status))}</td>
              <td>${escapeHtmlText(formatDateSimple(s.created_at))}</td>
            </tr>`;
          }).join('')
        : filteredMutasiList.map((m, idx) => `<tr>
            <td style="text-align:center">${idx + 1}</td>
            <td>${escapeHtmlText(m.student_name || '-')}<br/><small>${escapeHtmlText(m.nis || '')} &bull; ${escapeHtmlText(m.class_name || '')}</small></td>
            <td>${escapeHtmlText(m.old_pt_name || '-')}</td>
            <td>${escapeHtmlText(m.new_pt_name || m.new_pt_name_temp || '-')}</td>
            <td>${escapeHtmlText(m.alasan || m.reason || '-')}</td>
            <td>${escapeHtmlText(formatStatusMutasiLabel(m.final_status))}</td>
            <td>${escapeHtmlText(formatDateSimple(m.created_at))}</td>
          </tr>`).join('');

      const tableHead = isSuratTab
        ? '<tr><th>No</th><th>Nomor Surat</th><th>Perusahaan Tujuan</th><th>Daftar Siswa</th><th>Jml</th><th>Status</th><th>Tanggal</th></tr>'
        : '<tr><th>No</th><th>Siswa</th><th>Lokasi Lama</th><th>Lokasi Baru</th><th>Alasan</th><th>Status</th><th>Tanggal</th></tr>';

      const html = `<!doctype html><html lang="id"><head><meta charset="utf-8" /><title>Rekap ${isSuratTab ? 'Surat Pengantar' : 'Mutasi'} PKL</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; color: #0f172a; font-size: 11px; }
          h1 { margin: 0 0 4px; font-size: 16px; }
          p { margin: 0 0 14px; color: #475569; font-size: 11px; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
          th { background: #f1f5f9; font-weight: 700; text-transform: uppercase; font-size: 10px; }
          @media print { body { padding: 0; } }
        </style>
      </head><body>
        <h1>Rekap ${isSuratTab ? 'Surat Pengantar PKL' : 'Permohonan Mutasi PKL'}</h1>
        <p>${escapeHtmlText(schoolName)} &bull; Dicetak pada ${escapeHtmlText(printedAt)} &bull; Total: ${isSuratTab ? filteredSuratList.length : filteredMutasiList.length} data</p>
        <table><thead>${tableHead}</thead><tbody>${rowsHtml || '<tr><td colspan="7" style="text-align:center">Tidak ada data untuk dicetak.</td></tr>'}</tbody></table>
      </body></html>`;
      await openPrintDocument(html);
    } catch (err) {
      showToast(err?.message || 'Gagal membuka pratinjau cetak rekap.', 'error');
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-300 pb-10">
      {/* Clean Page Header */}
      <PageHeader
        icon={FileText}
        title="Administrasi PKL"
        description="Kelola permohonan surat pengantar resmi dan mutasi lokasi PKL siswa."
        tabs={setTopActiveTab ? [
          { id: 'pkl_jurnal', label: 'Jurnal Siswa PKL', icon: BookOpen },
          { id: 'pkl_laporan', label: 'Laporan PKL', icon: PieChart },
          { id: 'pkl_administrasi', label: 'Administrasi PKL', icon: FileText },
          { id: 'pkl_absensi_setting', label: 'Pengaturan GPS PKL', icon: Settings },
        ] : undefined}
        activeTab={topActiveTab || 'pkl_administrasi'}
        onTabChange={setTopActiveTab}
      />

      {/* Unified Tab Navigator & Action Bar */}
      <div className="bg-white p-2 rounded-[var(--ui-radius-card)] border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center p-1 bg-[var(--ui-surface-muted)] rounded-[var(--ui-radius-control)] border border-[var(--ui-border-muted)] w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setAdminSubTab('surat')}
            className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer border-none flex items-center justify-center gap-1.5 ${
              adminSubTab === 'surat'
                ? 'bg-white text-slate-800 shadow-xs'
                : 'bg-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            
            <span>Surat Pengantar ({suratList.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminSubTab('mutasi')}
            className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer border-none flex items-center justify-center gap-1.5 ${
              adminSubTab === 'mutasi'
                ? 'bg-white text-slate-800 shadow-xs'
                : 'bg-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            
            <span>Permohonan Mutasi ({mutasiList.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
          {adminSubTab === 'surat' && (
            <Button type="button" variant="outline" size="sm" onClick={() => setIsQrCheckOpen(true)}>
              <QrCode size={16} /> Cek QR Surat
            </Button>
          )}
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportExcel}
            className="px-3 py-1.5 rounded-[var(--ui-radius-control)] text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
            title="Ekspor rekap Surat Pengantar & Mutasi PKL ke Excel"
          >
            <FileSpreadsheet size={14} />
            <span>{exporting ? 'Mengekspor...' : 'Ekspor Excel'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrintRecap}
            className="px-3 py-1.5 rounded-[var(--ui-radius-control)] text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 flex items-center justify-center gap-1.5 cursor-pointer transition-all"
            title="Cetak atau simpan PDF rekap tab aktif"
          >
            <Printer size={14} />
            <span>Cetak Rekap</span>
          </button>
          {adminSubTab === "surat" && !effectiveReadOnly && (
            <button
              type="button"
              onClick={() => setIsSettingsOpen(!isSettingsOpen)}
              className="px-3 py-1.5 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-700 bg-[var(--ui-surface-muted)] hover:bg-slate-100 border border-[var(--ui-border-soft)] flex items-center justify-center gap-1.5 cursor-pointer transition-all"
            >
              <Settings size={14} />
              <span>Format Nomor Surat</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick KPI Stat Cards */}
      {adminSubTab === "surat" ? (
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <div className="bg-white rounded-[var(--ui-radius-card)] p-3.5 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col justify-between">
            <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-slate-400 block mb-0.5 truncate">
              TOTAL PENGAJUAN
            </span>
            <div className="flex items-baseline gap-1 sm:gap-2">
              <h3 className="text-lg sm:text-3xl font-black text-slate-800 tracking-tight">{suratList.length}</h3>
              <span className="text-[10px] sm:text-xs font-bold text-slate-400">Berkas</span>
            </div>
          </div>

          <div className="bg-white rounded-[var(--ui-radius-card)] p-3.5 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col justify-between">
            <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-amber-600 block mb-0.5 truncate">
              MENUNGGU ACC
            </span>
            <div className="flex items-baseline gap-1 sm:gap-2">
              <h3 className="text-lg sm:text-3xl font-black text-amber-700 tracking-tight">{suratPending}</h3>
              <span className="text-[10px] sm:text-xs font-bold text-amber-600">Perlu Review</span>
            </div>
          </div>

          <div className="bg-white rounded-[var(--ui-radius-card)] p-3.5 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col justify-between">
            <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-emerald-600 block mb-0.5 truncate">
              SUDAH DI-ACC
            </span>
            <div className="flex items-baseline gap-1 sm:gap-2">
              <h3 className="text-lg sm:text-3xl font-black text-emerald-700 tracking-tight">{suratAcc}</h3>
              <span className="text-[10px] sm:text-xs font-bold text-emerald-600">Terbit Resmi</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <div className="bg-white rounded-[var(--ui-radius-card)] p-3.5 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col justify-between">
            <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-slate-400 block mb-0.5 truncate">
              TOTAL PERMOHONAN
            </span>
            <div className="flex items-baseline gap-1 sm:gap-2">
              <h3 className="text-lg sm:text-3xl font-black text-slate-800 tracking-tight">{mutasiList.length}</h3>
              <span className="text-[10px] sm:text-xs font-bold text-slate-400">Siswa</span>
            </div>
          </div>

          <div className="bg-white rounded-[var(--ui-radius-card)] p-3.5 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col justify-between">
            <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-amber-600 block mb-0.5 truncate">
              MENUNGGU ACC
            </span>
            <div className="flex items-baseline gap-1 sm:gap-2">
              <h3 className="text-lg sm:text-3xl font-black text-amber-700 tracking-tight">{mutasiPending}</h3>
              <span className="text-[10px] sm:text-xs font-bold text-amber-600">Pending</span>
            </div>
          </div>

          <div className="bg-white rounded-[var(--ui-radius-card)] p-3.5 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col justify-between">
            <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-emerald-600 block mb-0.5 truncate">
              DISETUJUI (MUTASI)
            </span>
            <div className="flex items-baseline gap-1 sm:gap-2">
              <h3 className="text-lg sm:text-3xl font-black text-emerald-700 tracking-tight">{mutasiAcc}</h3>
              <span className="text-[10px] sm:text-xs font-bold text-emerald-600">Pindah Lokasi</span>
            </div>
          </div>
        </div>
      )}

      {/* Search & Status Filter Bar */}
      <div className="bg-white p-3 rounded-[var(--ui-radius-card)] border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative flex-1">
          <Search size={14} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder={adminSubTab === 'surat' ? 'Cari perusahaan, nomor surat, atau nama/NIS siswa...' : 'Cari nama siswa, NIS, kelas, atau perusahaan...'}
            className="w-full h-9 pl-8 pr-3 text-xs font-medium bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control)] focus:bg-white focus:outline-none focus:border-[var(--ui-primary)]"
          />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { key: 'all', label: 'Semua' },
            { key: 'pending', label: 'Menunggu' },
            { key: 'acc', label: 'Disetujui' },
            { key: 'rejected', label: 'Ditolak' },
          ].map(pill => (
            <button
              key={pill.key}
              type="button"
              onClick={() => setStatusFilter(pill.key)}
              className={`px-2.5 py-1.5 rounded-[var(--ui-radius-small)] text-xs font-bold border cursor-pointer transition-colors ${
                statusFilter === pill.key
                  ? 'bg-[var(--ui-primary)] text-white border-transparent'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── TAB 1: SURAT PENGANTAR ── */}
      {adminSubTab === "surat" && (
        <div className="space-y-4">
          {/* Format Settings Panel */}
          {isSettingsOpen && (
            <div className="bg-white rounded-[var(--ui-radius-card)] p-4 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] space-y-3.5 animate-in fade-in">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--ui-border-muted)]">
                <h4 className="font-extrabold text-xs text-slate-800 flex items-center gap-1.5">
                  Konfigurasi Generator Nomor Surat Otomatis
                </h4>
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 border-none bg-transparent cursor-pointer"
                >
                  <XCircle size={16} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Format Template</label>
                  <input
                    type="text"
                    value={draftFormat}
                    onChange={e => setDraftFormat(e.target.value)}
                    className="w-full h-8 px-2.5 rounded border border-[var(--ui-border-soft)] font-mono text-xs"
                    placeholder="{INDEX}/PKL-SMK/{MONTH}/{YEAR}"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Nomor Urut Selanjutnya</label>
                  <input
                    type="number"
                    min={1}
                    value={draftNextIndex}
                    onChange={e => setDraftNextIndex(parseInt(e.target.value, 10) || 1)}
                    className="w-full h-8 px-2.5 rounded border border-[var(--ui-border-soft)] font-bold text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Contoh Pratinjau</label>
                  <div className="h-8 px-2.5 rounded bg-slate-50 border border-slate-200 flex items-center font-mono font-bold text-indigo-700 text-xs">
                    {generateFormattedNumber(draftFormat, draftNextIndex, padding, monthStyle)}
                  </div>
                </div>
              </div>
              <div className="flex justify-end pt-1">
                <Button type="button" size="sm" variant="primary" disabled={savingFormat} onClick={handleSaveFormatSettings}>
                  {savingFormat ? 'Menyimpan...' : 'Simpan Format'}
                </Button>
              </div>
            </div>
          )}

          {/* List Surat Cards */}
          <div className="space-y-3.5">
            {filteredSuratList.map(surat => {
              const isStempel = surat.status === "stempel_selesai";
              const isAcc = surat.status === "acc_hubin";
              const isRejected = surat.status === "ditolak" || surat.status === "rejected";
              const isPending = !isStempel && !isAcc && !isRejected;

              return (
                <div 
                  key={surat.id} 
                  className="bg-white rounded-[var(--ui-radius-card)] p-4 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-[var(--ui-radius-control)] bg-indigo-50 text-indigo-600 border border-indigo-200/60 flex items-center justify-center shrink-0 shadow-xs">
                      <Building2 size={20} strokeWidth={2.2} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <h3 className="font-extrabold text-sm text-slate-900 truncate">
                          {surat.nama_perusahaan || surat.pt_name_temp || "Perusahaan Mitra"}
                        </h3>
                        <span className={`px-2 py-0.5 rounded-[var(--ui-radius-pill)] text-[9.5px] font-black uppercase border ${
                          isStempel 
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                            : isAcc 
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200' 
                              : isRejected
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}>
                          {isStempel ? 'Sudah distempel' : isAcc ? 'Sudah di-ACC' : isRejected ? 'Ditolak' : 'Menunggu ACC'}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-400 font-medium mb-2.5 flex items-center gap-1.5">
                        <Calendar size={12} className="text-slate-400 shrink-0" />
                        <span>Diajukan: {surat.created_at
                          ? new Date(surat.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                          : 'Tanggal belum tersedia'}</span>
                        {surat.nomor_surat && (
                          <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded ml-1 border border-indigo-100">
                            No: {surat.nomor_surat}
                          </span>
                        )}
                      </p>

                      {/* Students inside this request */}
                      <div className="flex items-center gap-2 flex-wrap">
                        {surat.students?.map((s, idx) => (
                          <span key={idx} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--ui-surface-muted)] text-slate-700 border border-[var(--ui-border-muted)] text-xs font-bold">
                            <Avatar name={s.nama} size="xs" />
                            <span>{s.nama}</span>
                            <span className="text-[10px] text-slate-400 font-normal">({s.kelas || s.nis})</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 justify-end pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                    {(isAcc || isStempel) && (
                      <button
                        type="button"
                        onClick={() => handlePrintSurat(surat)}
                        className="px-3 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-[var(--ui-radius-control)] shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                        title="Cetak Surat Pengantar Resmi"
                      >
                        <Printer size={14} />
                        <span>Cetak Surat</span>
                      </button>
                    )}
                    {!effectiveReadOnly && isPending && (
                      <>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => rejectSurat(surat.id)}
                          className="px-2.5 py-1.5 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-[var(--ui-radius-control)] cursor-pointer disabled:opacity-50"
                        >
                          Tolak
                        </button>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => accSurat(surat.id)}
                          className="px-3 py-1.5 text-xs font-bold text-white bg-[var(--ui-primary)] hover:bg-[var(--ui-primary-hover)] rounded-[var(--ui-radius-control)] shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50"
                        >
                          <span>ACC &amp; Beri Nomor</span>
                        </button>
                      </>
                    )}
                    {!effectiveReadOnly && isAcc && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => validasiStempel(surat.id)}
                        className="px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-[var(--ui-radius-control)] shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <span>Validasi Cap/Stempel</span>
                      </button>
                    )}
                    {!effectiveReadOnly && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => deleteSurat(surat.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded bg-slate-100 hover:bg-rose-50 border border-slate-200 cursor-pointer transition-colors disabled:opacity-50"
                        title="Hapus Surat"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {filteredSuratList.length === 0 && (
              <div className="bg-white rounded-[var(--ui-radius-card)] p-12 text-center border border-slate-200/80">
                <FileText size={36} className="mx-auto text-slate-300 mb-2" />
                <h4 className="text-sm font-bold text-slate-700">
                  {searchTerm || statusFilter !== 'all' ? 'Tidak ada surat yang cocok dengan filter' : 'Tidak ada permohonan surat pengantar'}
                </h4>
                <p className="text-xs text-slate-400 mt-1">
                  {searchTerm || statusFilter !== 'all' ? 'Ubah kata kunci pencarian atau pilih status lain.' : 'Siswa yang mengajukan surat pengantar DUDI akan muncul di sini.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: MUTASI PKL ── */}
      {adminSubTab === "mutasi" && (
        <div className="space-y-3.5">
          {filteredMutasiList.map(mutasi => (
            <div 
              key={mutasi.id} 
              className="bg-white rounded-[var(--ui-radius-card)] p-4 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <Avatar name={mutasi.student_name || "Siswa"} size="sm" />
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900">{mutasi.student_name}</h4>
                    <p className="text-[10.5px] text-slate-400 font-semibold">{mutasi.nis} • Kelas {mutasi.class_name}</p>
                  </div>
                </div>

                {/* Transfer route indicator */}
                <div className="bg-[var(--ui-surface-muted)] p-3 rounded-[var(--ui-radius-control)] border border-[var(--ui-border-muted)] flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-bold text-slate-400 block uppercase">Lokasi Lama</span>
                    <span className="font-bold text-slate-700 truncate block">{mutasi.old_pt_name || "–"}</span>
                  </div>
                  <ArrowRight size={16} className="text-indigo-500 shrink-0" />
                  <div className="min-w-0 flex-1 text-right">
                    <span className="text-[10px] font-bold text-[var(--ui-primary)] block uppercase">Lokasi Baru</span>
                    <span className="font-bold text-[var(--ui-primary)] truncate block">{mutasi.new_pt_name || mutasi.new_pt_name_temp}</span>
                  </div>
                </div>

                <div className="text-xs bg-amber-50/60 p-2.5 rounded border border-amber-100 text-slate-700 italic">
                  "{mutasi.alasan || 'Permohonan mutasi penempatan PKL'}"
                </div>

                {/* Multi-stage approval summary */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {[
                    { label: 'Walas', val: mutasi.acc_walas },
                    { label: 'Pembimbing', val: mutasi.acc_pembimbing },
                    { label: 'Kaprog', val: mutasi.acc_kaprog },
                    { label: 'Hubin', val: mutasi.acc_hubin },
                  ].map(stage => {
                    const st = String(stage.val || 'pending').toLowerCase();
                    const cls = st === 'acc'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : st === 'rejected'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-slate-50 text-slate-500 border-slate-200';
                    const text = st === 'acc' ? 'ACC' : st === 'rejected' ? 'Tolak' : 'Pending';
                    return (
                      <span key={stage.label} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] border text-[10px] font-bold ${cls}`}>
                        <span>{stage.label}:</span>
                        <span>{text}</span>
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Status & Actions */}
              <div className="flex flex-col items-end gap-2.5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                <span className={`px-2.5 py-0.5 rounded-[var(--ui-radius-pill)] text-[10px] font-black uppercase border ${
                  mutasi.final_status === 'acc'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : mutasi.final_status === 'rejected'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}>
                  {mutasi.final_status === 'acc' ? 'Disetujui Final' : mutasi.final_status === 'rejected' ? 'Ditolak' : 'Menunggu Approval'}
                </span>

                {!effectiveReadOnly && mutasi.final_status === 'pending' && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => accMutasi(mutasi.id, 'rejected')}
                      className="px-2.5 py-1 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-[var(--ui-radius-control)] border border-rose-200 cursor-pointer disabled:opacity-50"
                    >
                      Tolak
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => accMutasi(mutasi.id, 'acc')}
                      className="px-3 py-1 text-xs font-bold text-white bg-[var(--ui-primary)] hover:bg-[var(--ui-primary-hover)] rounded-[var(--ui-radius-control)] shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      ACC Mutlak (Hubin)
                    </button>
                  </div>
                )}

                {!effectiveReadOnly && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => deleteMutasi(mutasi.id)}
                    className="text-slate-400 hover:text-rose-600 p-1 border-none bg-transparent cursor-pointer text-xs flex items-center gap-1 disabled:opacity-50"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          ))}

          {filteredMutasiList.length === 0 && (
            <div className="bg-white rounded-[var(--ui-radius-card)] p-12 text-center border border-slate-200/80">
              <GitMerge size={36} className="mx-auto text-slate-300 mb-2" />
              <h4 className="text-sm font-bold text-slate-700">
                {searchTerm || statusFilter !== 'all' ? 'Tidak ada mutasi yang cocok dengan filter' : 'Tidak ada permohonan mutasi'}
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                {searchTerm || statusFilter !== 'all' ? 'Ubah kata kunci pencarian atau pilih status lain.' : 'Pengajuan pindah tempat PKL siswa akan tampil di sini.'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Modal ACC & Penerbitan Nomor Surat */}
      {isQrCheckOpen && <CekQrSurat onClose={() => setIsQrCheckOpen(false)} />}
      {accModal.isOpen && (
        <Modal
          isOpen={accModal.isOpen}
          onClose={() => setAccModal({ isOpen: false, suratId: null, formattedNumber: "" })}
          title="Persetujuan & Terbitkan Nomor Surat"
          maxWidth="max-w-md"
        >
          <form onSubmit={handleAccConfirm} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Nomor Surat Resmi (Auto-Generated)
              </label>
              <input
                type="text"
                required
                value={accModal.formattedNumber}
                onChange={e => setAccModal({ ...accModal, formattedNumber: e.target.value })}
                className="w-full h-9 px-3 text-xs font-mono font-bold rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] bg-white text-slate-800 focus:outline-none focus:border-[var(--ui-primary)]"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Nomor ini akan disimpan dan dicetak pada lembar surat pengantar siswa.
              </p>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => setAccModal({ isOpen: false, suratId: null, formattedNumber: "" })}
              >
                Batal
              </Button>
              <Button
                variant="primary"
                size="sm"
                type="submit"
                disabled={loading}
                className="flex items-center gap-1.5"
              >
                {loading ? <RefreshCw size={13} className="animate-spin" /> : <Check size={14} />}
                <span>Setujui & Terbitkan</span>
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Floating Toast Notification */}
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

export default KelolaAdministrasiPKL;
