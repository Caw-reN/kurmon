import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { 
  CreditCard, 
  Printer, 
  Download, 
  Search, 
  Plus, 
  Eye, 
  Edit2, 
  X, 
  AlertCircle, 
  CheckCircle2, 
  User, 
  QrCode, 
  Sparkles, 
  Palette, 
  FileText, 
  Check, 
  RefreshCw, 
  Filter, 
  Clock, 
  RotateCcw,
  Sliders,
  Layers,
  Upload,
  Trash2,
  Calendar,
  Save,
  CheckSquare,
  FileSpreadsheet,
  UploadCloud,
  Camera,
  Image as ImageIcon
} from 'lucide-react';
import { saveAs } from 'file-saver';
import useAuthStore from '../../../store/monitoring/authStore.js';
import { useAppStore } from '../../../store/useAppStore.js';
import { useDataStore } from '../../../store/useDataStore.js';
import { compressImage } from '../../../utils/imageUtils.js';
import { PageHeader, Avatar } from '../../../components/monitoring/ui/index.js';
import AdminSummaryStrip from '../../../components/admin/AdminSummaryStrip.jsx';
import { Button, UISelect, Modal } from '../../../components/ui.jsx';

const DEFAULT_CARD_CONFIG = {
  bg_color: '#064e3b',
  text_color: '#0f172a',
  accent_color: '#a3e635',
  header_text: 'KARTU TANDA PELAJAR',
  auto_abbreviate_name: true,
  max_name_length: 22,
  show_photo: true,
  show_barcode: true,
  show_nisn: true,
  show_kelas: true,
  show_jurusan: true,
  show_tahun: true,
  front_template: '',
  back_template: '',
};

const PRESET_THEMES = [
  { id: 'emerald', label: 'Emerald School', bg_color: '#064e3b', text_color: '#0f172a', accent_color: '#10b981' },
  { id: 'navy', label: 'Classic Navy', bg_color: '#1e3a8a', text_color: '#0f172a', accent_color: '#3b82f6' },
  { id: 'gold', label: 'Crimson Gold', bg_color: '#881337', text_color: '#0f172a', accent_color: '#f59e0b' },
  { id: 'dark', label: 'Slate Corporate', bg_color: '#0f172a', text_color: '#ffffff', accent_color: '#64748b' },
];

const MAJOR_EXPANSION_MAP = {
  'TKJ': 'Teknik Komputer dan Jaringan',
  'TJKT': 'Teknik Jaringan Komputer dan Telekomunikasi',
  'RPL': 'Rekayasa Perangkat Lunak',
  'PPLG': 'Pengembangan Perangkat Lunak dan Gim',
  'TKR': 'Teknik Kendaraan Ringan',
  'TKRO': 'Teknik Kendaraan Ringan Otomotif',
  'TSM': 'Teknik Sepeda Motor',
  'TBSM': 'Teknik dan Bisnis Sepeda Motor',
  'AK': 'Akuntansi dan Keuangan Lembaga',
  'AKL': 'Akuntansi dan Keuangan Lembaga',
  'MP': 'Manajemen Perkantoran',
  'MPLB': 'Manajemen Perkantoran dan Layanan Bisnis',
  'OTKP': 'Otomatisasi dan Tata Kelola Perkantoran',
  'DKV': 'Desain Komunikasi Visual',
  'MM': 'Multimedia',
  'TITL': 'Teknik Instalasi Tenaga Listrik',
  'TP': 'Teknik Pemesinan',
  'TFLM': 'Teknik Fabrikasi Logam dan Manufaktur',
  'TAV': 'Teknik Audio Video',
  'EI': 'Elektronika Industri',
  'TB': 'Tata Boga',
  'ULP': 'Usaha Layanan Pariwisata',
  'PH': 'Perhotelan',
  'BS': 'Busana',
  'TBG': 'Tata Busana',
  'KUL': 'Kuliner'
};

export const expandMajorName = (rawMajor) => {
  if (!rawMajor || typeof rawMajor !== 'string') return 'Umum';
  const trimmed = rawMajor.trim();
  if (!trimmed) return 'Umum';

  const upper = trimmed.toUpperCase();
  if (MAJOR_EXPANSION_MAP[upper]) {
    return MAJOR_EXPANSION_MAP[upper];
  }

  for (const [code, fullName] of Object.entries(MAJOR_EXPANSION_MAP)) {
    if (upper === code || upper.startsWith(code + ' ') || upper.endsWith(' ' + code)) {
      return fullName;
    }
  }

  return trimmed;
};

export const formatAbbreviatedName = (rawName, maxLength = 22) => {
  if (!rawName || typeof rawName !== 'string') return '';
  const trimmed = rawName.trim();
  if (!trimmed) return '';

  if (trimmed.length <= maxLength) return trimmed;

  const words = trimmed.split(/\s+/);
  if (words.length <= 1) return trimmed;

  const resultWords = [...words];

  for (let i = resultWords.length - 1; i >= 1; i--) {
    const currentWord = resultWords[i];
    if (currentWord.length > 2 || !currentWord.endsWith('.')) {
      const initial = currentWord[0].toUpperCase() + '.';
      resultWords[i] = initial;
      const joined = resultWords.join(' ');
      if (joined.length <= maxLength) {
        return joined;
      }
    }
  }

  return resultWords.join(' ');
};

const formatIndonesianDate = (dateString) => {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return dateString;
  }
};

// ─── Student Card Render Component ──────────────────────────────────────────
export function StudentCard({ student, school, config, cardRef, side = 'both', highRes = false }) {
  const frontBg = config.front_template || '';
  const backBg = config.back_template || '';
  const [qrCode, setQrCode] = useState("");
  const appClassesRaw = useAppStore(state => state.classes);
  const appClasses = appClassesRaw || [];

  const getStudentMajor = (s) => {
    if (!s) return 'Umum';
    let raw = '';
    
    if (s.major && String(s.major).trim()) raw = s.major;
    else if (s.jurusan && String(s.jurusan).trim()) raw = s.jurusan;

    if (!raw) {
      const storeStudents = useDataStore.getState().students || [];
      const foundStore = storeStudents.find(item => (s.nis && item.nis === s.nis) || (s.id && item.id === s.id));
      if (foundStore) {
        if (foundStore.major && String(foundStore.major).trim()) raw = foundStore.major;
        else if (foundStore.jurusan && String(foundStore.jurusan).trim()) raw = foundStore.jurusan;
      }
    }

    if (!raw) {
      const className = s.class_name || s.kelas;
      if (className) {
        const cls = appClasses.find(c => String(c.name).toLowerCase() === String(className).toLowerCase());
        if (cls && cls.major) raw = cls.major;
        else {
          const parts = String(className).trim().split(/\s+/);
          if (parts.length >= 2) {
            const candidate = parts[1];
            if (candidate && candidate.length >= 2 && !['KBM', 'AK', 'SEKOLAH', 'ISLAM'].includes(candidate.toUpperCase())) {
              raw = candidate;
            }
          }
        }
      }
    }
    return expandMajorName(raw || 'Umum');
  };

  useEffect(() => {
    if (!student) return;
    let isMounted = true;
    if (config.show_barcode) {
      import("qrcode").then(async (QRCode) => {
        const origin = window.location.origin;
        let token = student.card_token;
        if (!token && student.nis) {
          try {
            const res = await fetch(`/api/student/card-token?nis=${encodeURIComponent(student.nis)}`);
            const data = await res.json();
            if (data.ok && data.token) {
              token = data.token;
            }
          } catch (e) {
            console.error('Gagal mengambil token kartu:', e);
          }
        }
        const qrData = token
          ? `${origin}/validasi-siswa?v=${encodeURIComponent(token)}`
          : `${origin}/validasi-siswa?nis=${student.nis}&nama=${encodeURIComponent(student.name || student.namaSiswa || '')}`;
        const qrSize = highRes ? 400 : 200;
        QRCode.default.toDataURL(qrData, { margin: 1, width: qrSize })
          .then(url => {
            if (isMounted) setQrCode(url);
          })
          .catch(console.error);
      }).catch(console.error);
    }
    return () => { isMounted = false; };
  }, [student, config.show_barcode, highRes]);

  const renderFront = (
    <div 
      className={`student-card-face relative overflow-hidden shrink-0 border border-slate-200/80 transition-all select-none font-inherit ${
        highRes 
          ? 'w-[1012px] h-[638px] rounded-[24px]' 
          : 'w-[320px] h-[200px] rounded-[var(--ui-radius-card)] shadow-xs'
      }`}
      style={{ 
        backgroundImage: frontBg ? `url(${frontBg})` : 'none', 
        backgroundSize: 'cover', 
        backgroundPosition: 'center',
        backgroundColor: frontBg ? 'transparent' : (config.bg_color || 'var(--ui-primary, #064e3b)') 
      }}
    >
      {!frontBg && (
        <div className={`absolute inset-0 flex items-center justify-center font-extrabold text-white/40 z-0 ${
          highRes ? 'text-2xl' : 'text-[10px]'
        }`}>
          Belum ada gambar background depan
        </div>
      )}
      
      {/* Photo Box (Top Left) */}
      {config.show_photo && (
        <div className={`absolute top-[35%] left-[11%] w-[14%] h-[35%] overflow-hidden z-10 flex items-center justify-center bg-white shadow-xs border border-slate-200 ${
          highRes ? 'rounded-xl p-1.5' : 'rounded-[var(--ui-radius-small)] p-0.5'
        }`}>
          {(student?.photo || student?.foto) ? (
            <img 
              src={student.photo || student.foto} 
              alt="Foto" 
              className={`w-full h-full object-cover ${highRes ? 'rounded-lg' : 'rounded-[var(--ui-radius-small)]'}`} 
              onError={(e) => { e.target.style.display = 'none'; }}
            />
          ) : (
            <User size={highRes ? 84 : 28} className="w-full h-full text-slate-300" />
          )}
        </div>
      )}

      {/* Data Box (Top Right) */}
      <div 
        className={`absolute top-[35%] left-[30%] w-[58%] h-[40%] z-10 flex flex-col justify-start ${
          highRes ? 'pt-1 gap-1 pl-2' : 'pt-0.5 gap-[1.5px] pl-1'
        }`} 
        style={{ color: config.text_color || '#000000' }}
      >
        <p className={`${highRes ? 'text-[24px]' : 'text-[8px]'} font-bold leading-tight`}>
          NIS: {student?.nis || '000'}
        </p>
        <p 
          className={`${
            highRes ? 'text-[30px] mt-1 mb-1' : 'text-[10px] mt-0.5 mb-0.5'
          } font-black uppercase leading-tight truncate`} 
          title={student?.name || student?.namaSiswa}
        >
          {config.auto_abbreviate_name !== false
            ? formatAbbreviatedName(student?.name || student?.namaSiswa || 'NAMA SISWA', config.max_name_length || 22)
            : (student?.name || student?.namaSiswa || 'NAMA SISWA')}
        </p>
        <p className={`${highRes ? 'text-[24px]' : 'text-[8px]'} font-bold leading-tight`}>
          TTL: {student?.ttl || '-'}
        </p>
        <p className={`${highRes ? 'text-[24px]' : 'text-[8px]'} font-bold leading-tight truncate`}>
          Jurusan: {getStudentMajor(student)}
        </p>
        
        <div className={`absolute ${highRes ? 'bottom-2 left-2' : 'bottom-0.5 left-1'}`}>
          <p className={`${highRes ? 'text-[15px]' : 'text-[5px]'} italic font-semibold opacity-75`}>
            *Berlaku selama menjadi siswa {school?.name || 'Sekolah'}
          </p>
        </div>
      </div>

      {/* QR & Kepsek Box (Bottom Right) */}
      <div 
        className="absolute bottom-[4%] right-[4%] w-[24%] flex flex-col items-center justify-end z-10" 
        style={{ color: config.text_color || '#000000' }}
      >
        <p className={`${highRes ? 'text-[15px] mb-1.5' : 'text-[5px] mb-0.5'} opacity-80 font-semibold`}>
          {new Date(student?.updated_at || student?.created_at || new Date()).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
        </p>
        {config.show_barcode && (
          <div className={`w-[50%] aspect-square flex items-center justify-center bg-white/70 shadow-xs ${
            highRes ? 'rounded-xl p-1.5' : 'rounded-[var(--ui-radius-small)] p-0.5'
          }`}>
            {qrCode ? (
              <img src={qrCode} alt="QR TTD" className="w-full h-full object-contain mix-blend-multiply" />
            ) : (
              <QrCode size={highRes ? 36 : 12} className="text-slate-400" />
            )}
          </div>
        )}
        <p className={`${
          highRes ? 'text-[18px] mt-1.5 pb-1 border-b-2' : 'text-[6px] mt-0.5 pb-0.5 border-b'
        } font-bold leading-tight text-center border-black/20`}>
          {school?.kepala_sekolah || 'Kepala Sekolah'}
        </p>
      </div>
    </div>
  );

  const renderBack = (
    <div 
      className={`student-card-face relative overflow-hidden shrink-0 border border-slate-200/80 transition-all select-none font-inherit ${
        highRes 
          ? 'w-[1012px] h-[638px] rounded-[24px]' 
          : 'w-[320px] h-[200px] rounded-[var(--ui-radius-card)] shadow-xs'
      }`}
      style={{ 
        backgroundImage: backBg ? `url(${backBg})` : 'none', 
        backgroundSize: 'cover', 
        backgroundPosition: 'center',
        backgroundColor: backBg ? 'transparent' : (config.bg_color || 'var(--ui-primary, #064e3b)') 
      }}
    >
      {!backBg && (
        <div className={`absolute inset-0 flex items-center justify-center font-extrabold text-white/40 z-0 ${
          highRes ? 'text-2xl' : 'text-[10px]'
        }`}>
          Belum ada gambar background belakang
        </div>
      )}
    </div>
  );

  return (
    <div ref={cardRef} className={`student-card-wrapper flex flex-wrap ${highRes ? 'gap-8' : 'gap-4'} items-start justify-center`}>
      {(side === 'both' || side === 'front') && renderFront}
      {(side === 'both' || side === 'back') && renderBack}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function KartuPelajar({ students: propStudents = [] }) {
  const [students, setStudents] = useState(propStudents);
  const [school, setSchool] = useState({});
  const [config, setConfig] = useState(DEFAULT_CARD_CONFIG);
  const [templateId, setTemplateId] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClass, setSelectedClass] = useState('all');
  const [selectedMajor, setSelectedMajor] = useState('all');
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [previewStudent, setPreviewStudent] = useState(null);
  const [previewSide, setPreviewSide] = useState('front');
  const pdfRenderRef = useRef(null); // hidden container for PDF rendering
  
  const [editForm, setEditForm] = useState(null);
  const [activeTab, setActiveTab] = useState('cetak');
  const [toast, setToast] = useState(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printingStudentsList, setPrintingStudentsList] = useState(null);
  const authToken = useAuthStore(state => state.user?.authToken);

  const [requests, setRequests] = useState([]);
  const [requestStats, setRequestStats] = useState({});
  const [showRequestModal, setShowRequestModal] = useState(null);
  const [requestReason, setRequestReason] = useState('Kartu Hilang');
  const [requestStatusFilter, setRequestStatusFilter] = useState('all');
  const [requestSearch, setRequestSearch] = useState('');
  const [rejectDialog, setRejectDialog] = useState({ isOpen: false, item: null, note: '' });
  const [approveDialog, setApproveDialog] = useState({ isOpen: false, item: null, note: '' });
  const [imageZoomUrl, setImageZoomUrl] = useState(null);
  const [isProcessingAction, setIsProcessingAction] = useState(false);

  // ─── Mass Update TTL Modal State ───
  const [showMassTtlModal, setShowMassTtlModal] = useState(false);
  const [massTtlMode, setMassTtlMode] = useState('serentak');
  const [massPlace, setMassPlace] = useState('Bekasi');
  const [massDate, setMassDate] = useState('');
  const [massCustomTTL, setMassCustomTTL] = useState('');
  const [massStudentItems, setMassStudentItems] = useState([]);
  const [isSavingMassTTL, setIsSavingMassTTL] = useState(false);

  // ─── Excel / CSV Mass Import Modal State ───
  const [showExcelModal, setShowExcelModal] = useState(false);
  const [excelParsedRows, setExcelParsedRows] = useState([]);
  const [excelFileName, setExcelFileName] = useState('');
  const [isSavingExcel, setIsSavingExcel] = useState(false);

  // ─── Temporary In-Memory Student Photos State (Not saved to DB) ───
  const [tempPhotos, setTempPhotos] = useState({});

  const cleanStudentsForServer = (studentsList) => {
    if (!Array.isArray(studentsList)) return [];
    return studentsList.map(s => {
      const copy = { ...s };
      delete copy.photo;
      delete copy.foto;
      return copy;
    });
  };

  const appClassesRaw = useAppStore(state => state.classes);
  const appClasses = appClassesRaw || [];

  const getStudentMajor = (s) => {
    if (!s) return 'Umum';
    let raw = '';
    if (s.major && String(s.major).trim()) raw = s.major;
    else if (s.jurusan && String(s.jurusan).trim()) raw = s.jurusan;

    if (!raw) {
      const storeStudents = useDataStore.getState().students || [];
      const foundStore = storeStudents.find(item => (s.nis && item.nis === s.nis) || (s.id && item.id === s.id));
      if (foundStore) {
        if (foundStore.major && String(foundStore.major).trim()) raw = foundStore.major;
        else if (foundStore.jurusan && String(foundStore.jurusan).trim()) raw = foundStore.jurusan;
      }
    }

    if (!raw) {
      const className = s.class_name || s.kelas;
      if (className) {
        const cls = appClasses.find(c => String(c.name).toLowerCase() === String(className).toLowerCase());
        if (cls && cls.major) raw = cls.major;
        else {
          const parts = String(className).trim().split(/\s+/);
          if (parts.length >= 2) {
            const candidate = parts[1];
            if (candidate && candidate.length >= 2 && !['KBM', 'AK', 'SEKOLAH', 'ISLAM'].includes(candidate.toUpperCase())) {
              raw = candidate;
            }
          }
        }
      }
    }
    return expandMajorName(raw || 'Umum');
  };

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    const fetchData = async () => {
      if (!authToken) return;
      
      let fetchedSchool = {};
      let fetchedStudents = propStudents || [];

      setIsLoading(true);
      try {
        const [studRes, schoolRes, templateRes] = await Promise.all([
          (!propStudents || propStudents.length === 0) 
            ? fetch('/api/data/load', { headers: { Authorization: `Bearer ${authToken}` } }) 
            : Promise.resolve(null),
          fetch('/api/school-profile', { headers: { Authorization: `Bearer ${authToken}` } }),
          fetch('/api/student-cards', { headers: { Authorization: `Bearer ${authToken}` } })
        ]);

        if (studRes) {
          const studData = await studRes.json();
          if (studData.payload && studData.payload.students) fetchedStudents = studData.payload.students;
        }
        
        if (schoolRes) {
          const schoolData = await schoolRes.json();
          if (schoolData.ok) fetchedSchool = schoolData.data || {};
        }

        if (templateRes) {
          const templateData = await templateRes.json();
          if (templateData.ok && templateData.data && templateData.data.length > 0) {
            const defaultTemplate = templateData.data[0];
            setTemplateId(defaultTemplate.id);
            if (defaultTemplate.config) {
              setConfig(prev => ({ ...prev, ...defaultTemplate.config }));
            }
          }
        }
      } catch (e) { 
        console.error(e); 
      }
      
      setStudents(fetchedStudents);
      setSchool(fetchedSchool);
      setIsLoading(false);
    };
    fetchData();
  }, [authToken, propStudents]);

  const fetchRequests = async () => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/student-card-requests', { headers: { Authorization: `Bearer ${authToken}` } });
      const data = await res.json();
      if (data.ok) {
        setRequests(data.data || []);
        const statsLookup = {};
        (data.stats || []).forEach(s => {
          statsLookup[s.nis] = parseInt(s.count || 0);
        });
        setRequestStats(statsLookup);
      }
    } catch (e) { 
      console.error(e); 
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [authToken]);

  const logPrintAction = async (student) => {
    try {
      await fetch('/api/student-card-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          action: 'create',
          nis: student.nis,
          nama: student.namaSiswa || student.name,
          kelas: student.class_name || 'Umum',
          alasan: 'Cetak/Download Langsung (Tanpa Antrean)',
          status: 'selesai'
        })
      });
      fetchRequests();
    } catch (e) { 
      console.error(e); 
    }
  };

  const reloadDataAfterApproval = async () => {
    fetchRequests();
    if (authToken) {
      try {
        const studRes = await fetch('/api/data/load', { headers: { Authorization: `Bearer ${authToken}` } });
        const studData = await studRes.json();
        if (studData?.payload?.students) {
          setStudents(studData.payload.students);
        }
      } catch {}
    }
  };

  const handleApproveRequest = async (item, note = '') => {
    setIsProcessingAction(true);
    try {
      const response = await fetch('/api/student-card-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ 
          action: 'approve', 
          id: item.id,
          admin_note: note || 'Disetujui oleh Admin / Tata Usaha'
        })
      });
      const data = await response.json();
      if (data.ok) {
        showToast('Pengajuan disetujui (ACC) & data master siswa berhasil diperbarui!');
        setApproveDialog({ isOpen: false, item: null, note: '' });
        await reloadDataAfterApproval();
      } else {
        showToast(data.error || 'Gagal menyetujui pengajuan', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Gagal menghubungi server', 'error');
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handleRejectRequest = async (item, note) => {
    setIsProcessingAction(true);
    try {
      const response = await fetch('/api/student-card-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ 
          action: 'reject', 
          id: item.id,
          admin_note: note || 'Ditolak oleh Admin / TU'
        })
      });
      const data = await response.json();
      if (data.ok) {
        showToast('Pengajuan telah ditolak.');
        setRejectDialog({ isOpen: false, item: null, note: '' });
        fetchRequests();
      } else {
        showToast(data.error || 'Gagal menolak pengajuan', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Gagal menghubungi server', 'error');
    } finally {
      setIsProcessingAction(false);
    }
  };

  const classes = useMemo(() => ['all', ...new Set(students.map(s => s.class_name).filter(Boolean).sort())], [students]);
  
  const majors = useMemo(() => {
    const list = new Set();
    (appClasses || []).forEach(c => { if (c.major) list.add(expandMajorName(c.major)); });
    (useDataStore.getState().students || []).forEach(s => { 
      if (s.major) list.add(expandMajorName(s.major)); 
      if (s.jurusan) list.add(expandMajorName(s.jurusan)); 
    });
    students.forEach(s => {
      const m = getStudentMajor(s);
      if (m && m !== 'Umum') list.add(m);
    });
    return ['all', ...Array.from(list).sort()];
  }, [students, appClasses]);

  const filteredStudents = useMemo(() => {
    return students.filter(s => {
      const matchSearch = !searchTerm || 
        (s.namaSiswa || s.name)?.toLowerCase().includes(searchTerm.toLowerCase()) || 
        s.nis?.includes(searchTerm);
      const matchClass = selectedClass === 'all' || s.class_name === selectedClass;
      
      const sMajor = getStudentMajor(s);
      const matchMajor = selectedMajor === 'all' || sMajor === selectedMajor;
      return matchSearch && matchClass && matchMajor;
    });
  }, [students, searchTerm, selectedClass, selectedMajor]);

  const [isUploadingBatchPhotos, setIsUploadingBatchPhotos] = useState(false);

  const handleUploadSinglePhoto = async (student, file) => {
    if (!file || !student?.nis) return;
    try {
      showToast(`Mengompres foto siswa ${student.namaSiswa || student.name}...`, 'info');
      const compressedBase64 = await compressImage(file, { maxWidth: 400, maxHeight: 500, quality: 0.82 });

      // Simpan langsung ke database PostgreSQL
      const res = await fetch('/api/students/photo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          nis: student.nis,
          photo: compressedBase64
        })
      });

      const resData = await res.json().catch(() => ({}));
      if (res.ok && resData.ok) {
        setStudents(prev => prev.map(s => s.nis === student.nis ? { ...s, photo: compressedBase64 } : s));
        setTempPhotos(prev => ({ ...prev, [student.nis]: compressedBase64 }));
        if (previewStudent?.nis === student.nis) {
          setPreviewStudent(prev => ({ ...prev, photo: compressedBase64 }));
        }
        showToast(`Foto siswa ${student.namaSiswa || student.name} berhasil disimpan permanen ke database!`, 'success');
      } else {
        setStudents(prev => prev.map(s => s.nis === student.nis ? { ...s, photo: compressedBase64 } : s));
        setTempPhotos(prev => ({ ...prev, [student.nis]: compressedBase64 }));
        showToast(resData.message || 'Foto dimuat di memori (Gagal sinkron server)', 'error');
      }
    } catch (err) {
      console.error('Upload foto error:', err);
      showToast('Gagal memproses foto siswa', 'error');
    }
  };

  const handleBatchPhotosUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsUploadingBatchPhotos(true);
    showToast(`Memproses ${files.length} file foto siswa...`, 'info');

    try {
      const currentStudents = students || [];
      const nisSet = new Set(currentStudents.map(s => String(s.nis).trim()));
      const photosToUpload = [];

      for (const file of files) {
        const rawName = file.name.replace(/\.[^/.]+$/, "");
        const matchedNis = rawName.split(/[-_ ]/)[0].trim();

        if (matchedNis && nisSet.has(matchedNis)) {
          try {
            const base64 = await compressImage(file, { maxWidth: 400, maxHeight: 500, quality: 0.82 });
            photosToUpload.push({ nis: matchedNis, photo: base64 });
          } catch (compressErr) {
            console.warn(`Gagal kompres foto ${file.name}:`, compressErr);
          }
        }
      }

      if (photosToUpload.length === 0) {
        showToast('Tidak ada foto yang cocok dengan nomor NIS siswa yang terdaftar!', 'error');
        setIsUploadingBatchPhotos(false);
        e.target.value = '';
        return;
      }

      showToast(`Mengunggah ${photosToUpload.length} foto yang cocok ke server...`, 'info');

      const res = await fetch('/api/students/photos/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ photos: photosToUpload })
      });
      const resData = await res.json().catch(() => ({}));

      if (res.ok && resData.ok) {
        const photoLookup = {};
        photosToUpload.forEach(p => { photoLookup[p.nis] = p.photo; });

        setStudents(prev => prev.map(s => photoLookup[s.nis] ? { ...s, photo: photoLookup[s.nis] } : s));
        setTempPhotos(prev => ({ ...prev, ...photoLookup }));

        if (previewStudent && photoLookup[previewStudent.nis]) {
          setPreviewStudent(prev => ({ ...prev, photo: photoLookup[prev.nis] }));
        }

        showToast(`Berhasil menyimpan ${resData.updated || photosToUpload.length} foto siswa secara permanen!`, 'success');
      } else {
        showToast(resData.message || 'Gagal menyimpan foto siswa massal ke database', 'error');
      }
    } catch (err) {
      console.error('Batch upload error:', err);
      showToast('Terjadi kesalahan saat mengunggah foto massal', 'error');
    } finally {
      setIsUploadingBatchPhotos(false);
      e.target.value = '';
    }
  };

  const handlePrint = (specificStudent = null) => {
    let targetList = [];
    if (specificStudent && (specificStudent.nis || specificStudent.name)) {
      targetList = [specificStudent];
    } else if (selectedStudents.length > 0) {
      targetList = students.filter(s => selectedStudents.includes(s.nis));
    } else if (previewStudent) {
      targetList = [previewStudent];
    } else if (students.length > 0) {
      targetList = [students[0]];
    }

    if (targetList.length === 0) return showToast('Pilih minimal satu siswa untuk dicetak!', 'error');

    setPrintingStudentsList(targetList);
    setIsPrinting(true);
    targetList.forEach(student => logPrintAction(student));
    setTimeout(() => {
      window.print();
      setIsPrinting(false);
      setPrintingStudentsList(null);
    }, 350);
  };

  const handleDownloadPDF = useCallback((specificStudent = null) => {
    let targetList = [];
    if (specificStudent && (specificStudent.nis || specificStudent.name)) {
      targetList = [specificStudent];
    } else if (selectedStudents.length > 0) {
      targetList = students.filter(s => selectedStudents.includes(s.nis));
    } else if (previewStudent) {
      targetList = [previewStudent];
    } else if (students.length > 0) {
      targetList = [students[0]];
    }

    if (targetList.length === 0) {
      return showToast('Tidak ada data siswa untuk diunduh', 'error');
    }

    setIsPrinting(true);
    const targetLabel = targetList.length === 1
      ? (targetList[0].namaSiswa || targetList[0].name || targetList[0].nis)
      : `${targetList.length} Siswa`;
    showToast(`Menyiapkan kartu PDF (${targetLabel})...`, 'success');

    // Update students to print → React will re-render pdfRenderRef content
    setPrintingStudentsList(targetList);

    // Give React time to mount the cards into pdfRenderRef
    setTimeout(async () => {
      try {
        let container = pdfRenderRef.current;
        let cardFaces = container ? Array.from(container.querySelectorAll('.student-card-face')) : [];

        // Fallback: Jika render container belum siap dan hanya 1 kartu aktif, ambil dari wrapper
        if ((!cardFaces || cardFaces.length === 0) && targetList.length === 1) {
          const previewCard = document.querySelector('.student-card-wrapper');
          if (previewCard) {
            cardFaces = Array.from(previewCard.querySelectorAll('.student-card-face'));
            if (!cardFaces.length) cardFaces = [previewCard];
          }
        }

        if (!cardFaces || cardFaces.length === 0) {
          throw new Error('Elemen kartu belum selesai dirender, silakan coba beberapa detik lagi');
        }

        // Tunggu semua gambar (foto & QR barcode) selesai dimuat
        const images = Array.from(container?.querySelectorAll('img') || []);
        if (images.length > 0) {
          await Promise.all(images.map(img => {
            if (img.complete) return Promise.resolve();
            return new Promise(resolve => {
              img.onload = resolve;
              img.onerror = resolve;
              setTimeout(resolve, 800);
            });
          }));
        }

        // Standar Fisik ID-Card ISO CR80: 85.6 mm x 54 mm
        const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
          import('jspdf'),
          import('html2canvas-pro')
        ]);
        const pdf = new jsPDF({
          orientation: 'landscape',
          unit: 'mm',
          format: [85.6, 54]
        });

        for (let i = 0; i < cardFaces.length; i++) {
          const face = cardFaces[i];
          const canvas = await html2canvas(face, {
            scale: 2, // 1012 * 2 = 2024px width, kualitas cetak tajam 600 DPI
            useCORS: true,
            allowTaint: true,
            logging: false,
            backgroundColor: null,
            imageTimeout: 5000
          });
          const imgData = canvas.toDataURL('image/png');
          if (i > 0) pdf.addPage([85.6, 54], 'landscape');
          pdf.addImage(imgData, 'PNG', 0, 0, 85.6, 54, undefined, 'FAST');
        }

        const safeName = (targetList[0].namaSiswa || targetList[0].name || targetList[0].nis || 'siswa')
          .replace(/[^a-zA-Z0-9]/g, '_');
        const fileName = targetList.length === 1
          ? `Kartu_Pelajar_${safeName}.pdf`
          : `Kartu_Pelajar_Batch_${Date.now()}.pdf`;

        pdf.save(fileName);
        targetList.forEach(st => logPrintAction(st));
        showToast('PDF berhasil diunduh!');
      } catch (err) {
        console.error('[PDF]', err);
        showToast('Gagal memproses PDF: ' + (err.message || 'Kesalahan rendering kartu'), 'error');
      } finally {
        setIsPrinting(false);
        setPrintingStudentsList(null);
      }
    }, 700);
  }, [selectedStudents, students, previewStudent, previewSide, showToast, logPrintAction]);

  const handleSaveManual = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/data/load', { headers: { Authorization: `Bearer ${authToken}` } });
      const data = await res.json();
      if (data.payload) {
        let updatedStudents = data.payload.students || [];
        const expandedMajor = expandMajorName(editForm.data.major || editForm.data.jurusan || '');
        const updatedItem = {
          ...editForm.data,
          major: expandedMajor,
          jurusan: expandedMajor
        };

        if (editForm.isNew) {
          updatedItem.created_at = new Date().toISOString();
          if (updatedStudents.find(s => s.nis === editForm.data.nis)) {
            return showToast('NIS sudah terdaftar', 'error');
          }
          updatedStudents.push(updatedItem);
        } else {
          updatedItem.updated_at = new Date().toISOString();
          updatedStudents = updatedStudents.map(s => s.nis === editForm.data.nis ? { ...s, ...updatedItem } : s);
        }
        
        data.payload.students = cleanStudentsForServer(updatedStudents);
        
        const saveRes = await fetch('/api/data/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ payload: data.payload })
        });
        
        if (saveRes.ok) {
          if (editForm.data.photo) {
            fetch('/api/students/photo', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
              body: JSON.stringify({ nis: editForm.data.nis, photo: editForm.data.photo })
            }).catch(e => console.error('Gagal sinkron foto saat edit manual:', e));
          }
          showToast('Data berhasil disimpan');
          setStudents(updatedStudents);
          setEditForm(null);
        } else {
          showToast('Gagal menyimpan ke server', 'error');
        }
      }
    } catch(e) {
      console.error(e);
      showToast('Terjadi kesalahan', 'error');
    }
  };

  // ─── Open Mass Update TTL Modal ───
  const handleOpenMassTtlModal = () => {
    const targetList = selectedStudents.length > 0
      ? students.filter(s => selectedStudents.includes(s.nis))
      : filteredStudents;

    if (targetList.length === 0) {
      return showToast('Tidak ada siswa yang dipilih atau ditemukan!', 'error');
    }

    setMassStudentItems(targetList.map(s => ({
      nis: s.nis,
      name: s.namaSiswa || s.name,
      class_name: s.class_name,
      ttl: s.ttl || ''
    })));

    setMassPlace('Bekasi');
    setMassDate('');
    setMassCustomTTL('');
    setShowMassTtlModal(true);
  };

  // ─── Save Mass Update TTL ───
  const handleSaveMassTTL = async () => {
    setIsSavingMassTTL(true);
    try {
      showToast('Menyimpan pembaruan TTL massal…', 'success');
      const res = await fetch('/api/data/load', { headers: { Authorization: `Bearer ${authToken}` } });
      const data = await res.json();
      
      if (data.payload) {
        let updatedStudents = data.payload.students || [];
        let updatedCount = 0;

        if (massTtlMode === 'serentak') {
          let computedTTL = massCustomTTL.trim();
          if (!computedTTL) {
            const formattedDate = massDate ? formatIndonesianDate(massDate) : '';
            computedTTL = `${massPlace || 'Bekasi'}${formattedDate ? `, ${formattedDate}` : ''}`;
          }

          const targetNisSet = new Set(massStudentItems.map(item => item.nis));
          updatedStudents = updatedStudents.map(s => {
            if (targetNisSet.has(s.nis)) {
              updatedCount++;
              return {
                ...s,
                ttl: computedTTL,
                updated_at: new Date().toISOString()
              };
            }
            return s;
          });

          setStudents(prev => prev.map(s => targetNisSet.has(s.nis) ? { ...s, ttl: computedTTL } : s));

        } else {
          const ttlMap = {};
          massStudentItems.forEach(item => {
            ttlMap[item.nis] = item.ttl;
          });

          updatedStudents = updatedStudents.map(s => {
            if (ttlMap[s.nis] !== undefined) {
              updatedCount++;
              return {
                ...s,
                ttl: ttlMap[s.nis],
                updated_at: new Date().toISOString()
              };
            }
            return s;
          });

          setStudents(prev => prev.map(s => ttlMap[s.nis] !== undefined ? { ...s, ttl: ttlMap[s.nis] } : s));
        }

        data.payload.students = cleanStudentsForServer(updatedStudents);
        
        const saveRes = await fetch('/api/data/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ payload: data.payload })
        });
        
        if (saveRes.ok) {
          showToast(`Berhasil memperbarui Tanggal Lahir (TTL) untuk ${updatedCount} siswa!`);
          setShowMassTtlModal(false);
          if (useDataStore.getState().setStudents) {
            useDataStore.getState().setStudents(updatedStudents);
          }
        } else {
          showToast('Gagal menyimpan pembaruan ke server', 'error');
        }
      }
    } catch (e) {
      console.error(e);
      showToast('Terjadi kesalahan saat pembaruan massal', 'error');
    } finally {
      setIsSavingMassTTL(false);
    }
  };

  // ─── Excel / CSV File Download Sample Template ───
  const handleDownloadExcelTemplate = async () => {
    const ExcelJS = (await import('exceljs')).default;
    const templateData = [
      {
        "NIS": "1001",
        "Nama Siswa": "BUDI SANTOSO",
        "Kelas": "X TKJ 1",
        "Jurusan": "Teknik Komputer dan Jaringan",
        "Tempat Lahir": "Bekasi",
        "Tanggal Lahir": "2008-08-12",
        "TTL": "Bekasi, 12 Agustus 2008"
      },
      {
        "NIS": "1002",
        "Nama Siswa": "SITI AMINAH",
        "Kelas": "XI RPL 2",
        "Jurusan": "Rekayasa Perangkat Lunak",
        "Tempat Lahir": "Jakarta",
        "Tanggal Lahir": "2007-05-20",
        "TTL": "Jakarta, 20 Mei 2007"
      }
    ];

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Template_Data_Siswa");
    const keys = Object.keys(templateData[0]);
    ws.addRow(keys);
    templateData.forEach(item => ws.addRow(keys.map(k => item[k])));
    wb.xlsx.writeBuffer().then(buf => {
      saveAs(new Blob([buf]), "Template_Mass_Upload_TTL_Kartu_Pelajar.xlsx");
    });
  };

  // ─── Handle Excel / CSV File Upload & Parsing ───
  const handleExcelFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setExcelFileName(file.name);
    const reader = new FileReader();

    reader.onload = async (evt) => {
      try {
        const buffer = evt.target.result;
        const ExcelJS = (await import('exceljs')).default;
        const wb = new ExcelJS.Workbook();
        
        const fileExt = file.name.split('.').pop().toLowerCase();
        let rawJson = [];
        if (fileExt === 'csv') {
           const text = new TextDecoder().decode(buffer);
           let row = [], currentVal = '', inQuotes = false;
           for (let i = 0; i < text.length; i++) {
             const char = text[i];
             if (char === '"') {
               if (inQuotes && text[i+1] === '"') { currentVal += '"'; i++; }
               else { inQuotes = !inQuotes; }
             } else if (char === ',' && !inQuotes) {
               row.push(currentVal); currentVal = '';
             } else if ((char === '\n' || char === '\r') && !inQuotes) {
               if (char === '\r' && text[i+1] === '\n') i++;
               row.push(currentVal);
               if (row.length > 0 || currentVal !== '') rawJson.push(row);
               row = []; currentVal = '';
             } else { currentVal += char; }
           }
           if (currentVal !== '' || row.length > 0) { row.push(currentVal); rawJson.push(row); }
           
           if (rawJson.length > 1) {
             const headers = rawJson[0];
             rawJson = rawJson.slice(1).map(r => {
               const obj = {};
               headers.forEach((h, i) => obj[h] = r[i] || '');
               return obj;
             });
           } else rawJson = [];
        } else {
           await wb.xlsx.load(buffer);
           const ws = wb.worksheets[0];
           let headers = [];
           ws.eachRow((row, rowNumber) => {
             if (rowNumber === 1) {
               headers = row.values;
               return;
             }
             const rowData = {};
             row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
               rowData[headers[colNumber]] = cell.value ?? '';
             });
             rawJson.push(rowData);
           });
        }

        if (!rawJson || rawJson.length === 0) {
          showToast('File Excel / CSV kosong atau format tidak sesuai!', 'error');
          return;
        }

        const parsedRows = rawJson.map(row => {
          const nis = String(row['NIS'] || row['nis'] || row['Nomor Induk'] || row['NO_INDUK'] || row['Nis'] || '').trim();
          const nama = String(row['Nama Siswa'] || row['Nama'] || row['nama'] || row['Nama Lengkap'] || row['NAMA'] || '').trim();
          const kelas = String(row['Kelas'] || row['kelas'] || row['class_name'] || row['KELAS'] || '').trim();
          const rawJurusan = String(row['Jurusan'] || row['jurusan'] || row['major'] || row['JURUSAN'] || '').trim();
          
          const tempat = String(row['Tempat Lahir'] || row['tempat_lahir'] || row['TempatLahir'] || row['Tempat'] || '').trim();
          const tglRaw = String(row['Tanggal Lahir'] || row['tanggal_lahir'] || row['TanggalLahir'] || row['Tgl Lahir'] || '').trim();
          const ttlRaw = String(row['TTL'] || row['ttl'] || row['Tempat, Tgl Lahir'] || '').trim();

          let computedTTL = ttlRaw;
          if (!computedTTL && (tempat || tglRaw)) {
            const formattedDate = formatIndonesianDate(tglRaw);
            computedTTL = `${tempat || 'Bekasi'}${formattedDate ? `, ${formattedDate}` : ''}`;
          }

          const fullMajor = expandMajorName(rawJurusan || 'Umum');

          return {
            nis,
            name: nama,
            class_name: kelas,
            major: fullMajor,
            jurusan: fullMajor,
            ttl: computedTTL,
            isValid: Boolean(nis && nama)
          };
        }).filter(r => r.nis);

        if (parsedRows.length === 0) {
          showToast('Tidak ada data NIS & Nama yang valid di file ini!', 'error');
          return;
        }

        setExcelParsedRows(parsedRows);
        showToast(`Berhasil membaca ${parsedRows.length} data siswa dari file Excel!`);
      } catch (err) {
        console.error(err);
        showToast('Gagal membaca file Excel / CSV', 'error');
      }
    };

    reader.readAsArrayBuffer(file);
  };

  // ─── Save Excel Import to DB ───
  const handleSaveExcelImport = async () => {
    if (excelParsedRows.length === 0) return;
    setIsSavingExcel(true);
    try {
      showToast('Menyimpan data impor Excel ke server…', 'success');
      const res = await fetch('/api/data/load', { headers: { Authorization: `Bearer ${authToken}` } });
      const data = await res.json();

      if (data.payload) {
        let updatedStudents = data.payload.students || [];
        let importedCount = 0;

        excelParsedRows.forEach(excelRow => {
          const existingIdx = updatedStudents.findIndex(s => String(s.nis) === String(excelRow.nis));
          if (existingIdx !== -1) {
            updatedStudents[existingIdx] = {
              ...updatedStudents[existingIdx],
              name: excelRow.name || updatedStudents[existingIdx].name,
              namaSiswa: excelRow.name || updatedStudents[existingIdx].namaSiswa,
              class_name: excelRow.class_name || updatedStudents[existingIdx].class_name,
              major: excelRow.major || updatedStudents[existingIdx].major,
              jurusan: excelRow.major || updatedStudents[existingIdx].jurusan,
              ttl: excelRow.ttl || updatedStudents[existingIdx].ttl,
              updated_at: new Date().toISOString()
            };
            importedCount++;
          } else {
            updatedStudents.push({
              nis: excelRow.nis,
              name: excelRow.name,
              namaSiswa: excelRow.name,
              class_name: excelRow.class_name,
              major: excelRow.major,
              jurusan: excelRow.major,
              ttl: excelRow.ttl,
              created_at: new Date().toISOString()
            });
            importedCount++;
          }
        });

        data.payload.students = cleanStudentsForServer(updatedStudents);

        const saveRes = await fetch('/api/data/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ payload: data.payload })
        });

        if (saveRes.ok) {
          showToast(`Berhasil mengimpor & memperbarui ${importedCount} data siswa dari Excel!`);
          setStudents(updatedStudents);
          setShowExcelModal(false);
          setExcelParsedRows([]);
          setExcelFileName('');
          if (useDataStore.getState().setStudents) {
            useDataStore.getState().setStudents(updatedStudents);
          }
        } else {
          showToast('Gagal menyimpan hasil impor ke server', 'error');
        }
      }
    } catch (e) {
      console.error(e);
      showToast('Terjadi kesalahan saat menyimpan data Excel', 'error');
    } finally {
      setIsSavingExcel(false);
    }
  };

  const [isSavingDesign, setIsSavingDesign] = useState(false);
  const handleSaveDesignToDB = async () => {
    setIsSavingDesign(true);
    showToast('Menyimpan desain ke database...', 'success');
    try {
      const res = await fetch('/api/student-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          id: templateId,
          name: 'Desain Utama',
          config: config,
          is_default: true
        })
      });
      const data = await res.json();
      if (data.ok) {
        showToast('Desain berhasil disimpan di database!');
      } else {
        showToast('Gagal menyimpan desain: ' + (data.error || ''), 'error');
      }
    } catch (error) {
      console.error(error);
      showToast('Gagal menghubungi server', 'error');
    } finally {
      setIsSavingDesign(false);
    }
  };

  const activeStudentForPreview = useMemo(() => {
    let base = previewStudent;
    if (!base && selectedStudents.length > 0) {
      base = students.find(s => s.nis === selectedStudents[0]);
    }
    if (!base) base = students[0] || { name: 'BUDI SANTOSO', nis: '12345', ttl: 'Bekasi, 12 Agu 2008', class_name: 'X TKJ 1', major: 'Teknik Komputer dan Jaringan' };
    return {
      ...base,
      photo: tempPhotos[base.nis] || base.photo || null
    };
  }, [previewStudent, selectedStudents, students, tempPhotos]);

  const studentsToPrint = useMemo(() => {
    if (printingStudentsList && printingStudentsList.length > 0) {
      return printingStudentsList.map(s => ({
        ...s,
        photo: tempPhotos[s.nis] || s.photo || null
      }));
    }
    const list = previewStudent 
      ? [previewStudent] 
      : (selectedStudents.length > 0 
          ? students.filter(s => selectedStudents.includes(s.nis)) 
          : (activeStudentForPreview ? [activeStudentForPreview] : []));
    return list.map(s => ({
      ...s,
      photo: tempPhotos[s.nis] || s.photo || null
    }));
  }, [students, selectedStudents, previewStudent, tempPhotos, printingStudentsList, activeStudentForPreview]);


  const pendingRequestsCount = useMemo(() => {
    return requests.filter(r => r.status === 'pending').length;
  }, [requests]);

  const TABS = [
    { id: 'cetak', label: 'Pilih & Cetak', icon: Printer },
    { id: 'desain', label: 'Desain Kartu', icon: Palette },
    { id: 'pengajuan', label: `Pengajuan (${pendingRequestsCount})`, icon: Clock },
  ];

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-300 w-full font-inherit pb-10">
      <PageHeader 
        title="Kartu Pelajar"
        description="Pilih siswa, siapkan desain, dan tinjau pengajuan kartu."
        icon={CreditCard}
        tabs={TABS}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      <AdminSummaryStrip items={[
        { label: 'Siswa terdaftar', value: students.length, icon: User },
        { label: 'Dipilih untuk cetak', value: selectedStudents.length, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
        { label: 'Pengajuan menunggu', value: pendingRequestsCount, icon: Clock, tone: 'bg-amber-50 text-amber-700' },
      ]} />

      {/* ─── TAB 1: PILIH & CETAK ───────────────────────────────────────────── */}
      {activeTab === 'cetak' && (
        <div className="space-y-5 animate-in fade-in duration-200">
          
          {/* Main Workspace Layout (Table on left, Live Card Preview on right) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            
            {/* Left Column: Student Selector Table (7 cols) */}
            <div className="xl:col-span-7 bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-4 sm:p-5 shadow-xs space-y-4">
              
              {/* Filter & Toolbar Header */}
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-4">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-black text-slate-800 text-sm flex items-center gap-2">
                      <Printer size={16} className="text-[var(--ui-primary)]" />
                      Pilih Siswa &amp; Cetak Massal
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                      Centang siswa di bawah untuk mencetak kartu fisik, download PDF, atau update TTL serentak.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap sm:justify-end">
                    <details className="w-full sm:w-auto rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-700">Impor &amp; pembaruan data</summary>
                      <div className="flex flex-wrap gap-2 pt-2">
                    <label
                      className={`bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200/80 font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all ${
                        isUploadingBatchPhotos ? 'opacity-70 pointer-events-none' : ''
                      }`}
                      title="Upload Banyak Foto Siswa Sekaligus (Nama file: NIS.jpg atau NIS.png)"
                    >
                      <Camera size={14} className="text-indigo-600" />
                      <span>{isUploadingBatchPhotos ? 'Mengunggah...' : 'Upload Foto Massal'}</span>
                      <input 
                        type="file" 
                        accept="image/*" 
                        multiple 
                        onChange={handleBatchPhotosUpload} 
                        disabled={isUploadingBatchPhotos}
                        className="hidden" 
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => setShowExcelModal(true)}
                      className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
                      title="Upload File Excel / CSV Data Siswa & TTL"
                    >
                      <FileSpreadsheet size={14} className="text-emerald-600" />
                      <span>Upload Excel / CSV</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenMassTtlModal}
                      className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
                      title="Mass Update Tanggal Lahir / TTL Siswa"
                    >
                      <Calendar size={14} className="text-amber-600" />
                      <span>Mass Update TTL</span>
                    </button>
                      </div>
                    </details>

                    <button 
                      type="button"
                      onClick={() => setEditForm({ isNew: true, data: { name: '', nis: '', ttl: '', major: '', class_name: '' } })} 
                      className="bg-[var(--ui-primary)] hover:opacity-90 text-white font-semibold text-xs px-3.5 py-2 rounded-[var(--ui-radius-control)] flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                    >
                      <Plus size={14} strokeWidth={2.5} />
                      <span>Tambah Siswa</span>
                    </button>
                  </div>
                </div>

                {/* Filter Inputs Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                    <input 
                      type="text"
                      value={searchTerm} 
                      onChange={e => setSearchTerm(e.target.value)} 
                      placeholder="Cari nama atau NIS…"
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-control)] text-xs font-semibold focus:outline-none focus:bg-white focus:ring-2 focus:ring-[var(--ui-primary)]/20 focus:border-[var(--ui-primary)] transition-all" 
                    />
                  </div>

                  <UISelect 
                    value={selectedClass} 
                    onChange={e => setSelectedClass(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-700"
                  >
                    {classes.map(c => <option key={c} value={c}>{c === 'all' ? 'Semua Kelas' : c}</option>)}
                  </UISelect>

                  <UISelect 
                    value={selectedMajor} 
                    onChange={e => setSelectedMajor(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-700"
                  >
                    {majors.map(m => <option key={m} value={m}>{m === 'all' ? 'Semua Jurusan (Lengkap)' : m}</option>)}
                  </UISelect>
                </div>

                {/* Quick Selection Buttons Bar */}
                <div className="flex items-center justify-between pt-1 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedStudents(filteredStudents.map(s => s.nis))}
                      className="text-[11px] font-bold text-[var(--ui-primary)] hover:underline cursor-pointer"
                    >
                      Pilih Semua ({filteredStudents.length})
                    </button>
                    <span className="text-slate-300">•</span>
                    <button
                      type="button"
                      onClick={() => setSelectedStudents([])}
                      className="text-[11px] font-bold text-slate-400 hover:underline cursor-pointer"
                    >
                      Reset Pilihan
                    </button>
                  </div>

                  <span className="text-[11px] font-black text-slate-600">
                    {selectedStudents.length} dari {filteredStudents.length} siswa dipilih
                  </span>
                </div>
              </div>

              {/* Students Table */}
              <div className="border border-slate-200/80 rounded-[var(--ui-radius-control)] overflow-hidden max-h-[460px] overflow-y-auto overflow-x-auto">
                {isLoading ? (
                  <div className="p-10 text-center text-slate-400">
                    <RefreshCw size={24} className="animate-spin mx-auto mb-2 opacity-40" />
                    <p className="text-xs font-bold">Memuat data siswa…</p>
                  </div>
                ) : filteredStudents.length === 0 ? (
                  <div className="p-10 text-center text-slate-400 bg-slate-50/50">
                    <User size={32} className="mx-auto mb-2 opacity-30" />
                    <p className="text-xs font-bold">Tidak ada data siswa ditemukan.</p>
                    <p className="text-[10px] text-slate-400 mt-1">Sesuaikan kata kunci pencarian atau filter kelas.</p>
                  </div>
                ) : (
                  <>
                  <div className="divide-y divide-slate-100 md:hidden">
                    {filteredStudents.map(student => {
                      const selected = selectedStudents.includes(student.nis);
                      return <div key={student.nis} className="space-y-2.5 p-3">
                        <label className="flex items-start gap-3 cursor-pointer">
                          <input type="checkbox" checked={selected} onChange={event => setSelectedStudents(previous => event.target.checked ? [...previous, student.nis] : previous.filter(nis => nis !== student.nis))} className="mt-1 h-4 w-4 shrink-0 accent-[var(--ui-primary)]" />
                          <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-900">{student.namaSiswa || student.name}</span><span className="block text-xs text-slate-500">{student.nis} · {student.class_name || 'Kelas belum diisi'}</span></span>
                        </label>
                        <div className="flex flex-wrap items-center gap-2 pl-7">
                          <button type="button" onClick={() => setPreviewStudent(student)} className="rounded-[var(--ui-radius-control)] border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700">Pratinjau</button>
                          <button type="button" onClick={() => setEditForm({ isNew: false, data: student })} className="rounded-[var(--ui-radius-control)] border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700">Edit data</button>
                          <details className="text-xs text-slate-600"><summary className="cursor-pointer rounded-[var(--ui-radius-control)] border border-slate-200 px-2.5 py-1.5 font-semibold">Lainnya</summary><div className="mt-2 flex flex-wrap gap-2">
                            <label className="cursor-pointer rounded-[var(--ui-radius-control)] border border-slate-200 px-2.5 py-1.5">Unggah foto<input type="file" accept="image/*" className="sr-only" onChange={event => { const file = event.target.files?.[0]; if (file) handleUploadSinglePhoto(student, file); event.target.value = ''; }} /></label>
                            <button type="button" onClick={() => handleDownloadPDF(student)} disabled={isPrinting} className="rounded-[var(--ui-radius-control)] border border-slate-200 px-2.5 py-1.5">Unduh PDF</button>
                            <button type="button" onClick={() => setShowRequestModal(student)} className="rounded-[var(--ui-radius-control)] border border-slate-200 px-2.5 py-1.5">Cetak ulang</button>
                          </div></details>
                        </div>
                      </div>;
                    })}
                  </div>
                  <table className="hidden w-full text-left border-collapse md:table">
                    <thead className="sticky top-0 bg-slate-100 border-b border-slate-200/80 text-[10px] font-black uppercase text-slate-500 tracking-wider">
                      <tr>
                        <th className="p-3 w-10 text-center">
                          <input 
                            type="checkbox" 
                            checked={selectedStudents.length === filteredStudents.length && filteredStudents.length > 0}
                            onChange={e => setSelectedStudents(e.target.checked ? filteredStudents.map(s => s.nis) : [])}
                            className="w-4 h-4 accent-[var(--ui-primary)] rounded-[var(--ui-radius-small)] cursor-pointer" 
                          />
                        </th>
                        <th className="p-3">Siswa</th>
                        <th className="p-3">NIS</th>
                        <th className="p-3">Kelas &amp; Jurusan</th>
                        <th className="p-3">TTL (Tgl Lahir)</th>
                        <th className="p-3 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredStudents.map(student => {
                        const isSelected = selectedStudents.includes(student.nis);
                        const isPreviewing = previewStudent?.nis === student.nis;
                        const studentMajor = getStudentMajor(student);

                        return (
                          <tr 
                            key={student.nis} 
                            className={`transition-colors ${
                              isPreviewing ? 'bg-[var(--ui-primary)]/10 font-semibold' : isSelected ? 'bg-slate-50/80' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="p-3 text-center">
                              <input 
                                type="checkbox" 
                                checked={isSelected}
                                onChange={e => {
                                  if (e.target.checked) setSelectedStudents(prev => [...prev, student.nis]);
                                  else setSelectedStudents(prev => prev.filter(n => n !== student.nis));
                                }}
                                className="w-4 h-4 accent-[var(--ui-primary)] rounded-[var(--ui-radius-small)] cursor-pointer" 
                              />
                            </td>
                            <td className="p-3">
                              <div className="flex items-center gap-2.5">
                                {student.photo || tempPhotos[student.nis] ? (
                                  <img 
                                    src={student.photo || tempPhotos[student.nis]} 
                                    alt="Foto" 
                                    className="w-8 h-8 rounded-xl object-cover shrink-0 border border-emerald-300 shadow-2xs" 
                                  />
                                ) : (
                                  <Avatar name={student.namaSiswa || student.name || 'Siswa'} size="xs" />
                                )}
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-800 truncate text-xs">{student.namaSiswa || student.name}</p>
                                  {student.photo ? (
                                    <span className="text-[9px] font-bold text-emerald-600 flex items-center gap-0.5 mt-0.5">
                                      <Check size={9} strokeWidth={2.5} /> Foto Tersimpan
                                    </span>
                                  ) : tempPhotos[student.nis] ? (
                                    <span className="text-[9px] font-bold text-amber-600 mt-0.5">Foto Ready (Memori)</span>
                                  ) : null}
                                </div>
                              </div>
                            </td>
                            <td className="p-3 font-mono font-bold text-slate-600 text-xs">{student.nis}</td>
                            <td className="p-3">
                              <span className="font-bold text-slate-700 text-xs">{student.class_name || '-'}</span>
                              <div className="mt-1">
                                <span className="inline-block px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-700 border border-slate-200/80">
                                  {studentMajor}
                                </span>
                              </div>
                            </td>
                            <td className="p-3 font-medium text-slate-600 text-xs">
                              {student.ttl ? (
                                <span className="font-semibold text-slate-700">{student.ttl}</span>
                              ) : (
                                <span className="text-slate-400 italic text-[11px]">Belum diisi</span>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              <div className="inline-flex items-center gap-1 bg-slate-50/90 p-1 rounded-xl border border-slate-200/70 shadow-2xs">
                                <label 
                                  className={`p-1.5 rounded-lg border transition-all cursor-pointer flex items-center justify-center ${
                                    (student.photo || tempPhotos[student.nis])
                                      ? 'bg-emerald-50 text-emerald-600 border-emerald-300 shadow-2xs'
                                      : 'bg-white text-slate-500 hover:text-emerald-600 border-slate-200/80 hover:bg-emerald-50/50'
                                  }`}
                                  title={(student.photo || tempPhotos[student.nis]) ? "Ubah Foto Siswa" : "Upload Foto Siswa"}
                                >
                                  <Upload size={12} strokeWidth={2.2} />
                                  <input 
                                    type="file" 
                                    accept="image/*" 
                                    onChange={e => {
                                      const file = e.target.files?.[0];
                                      if (file) handleUploadSinglePhoto(student, file);
                                      e.target.value = '';
                                    }} 
                                    className="hidden" 
                                  />
                                </label>

                                <button
                                  type="button"
                                  onClick={() => setPreviewStudent(previewStudent?.nis === student.nis ? null : student)}
                                  className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                                    isPreviewing 
                                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs' 
                                      : 'bg-white text-slate-500 hover:text-emerald-600 border-slate-200/80 hover:bg-emerald-50/50'
                                  }`}
                                  title="Pratinjau Kartu"
                                >
                                  <Eye size={12} strokeWidth={2.2} />
                                </button>
                                
                                <button
                                  type="button"
                                  onClick={() => handleDownloadPDF(student)}
                                  disabled={isPrinting}
                                  className="p-1.5 rounded-lg bg-white text-slate-500 hover:text-emerald-700 border border-slate-200/80 hover:bg-emerald-50/50 transition-all cursor-pointer"
                                  title="Download PDF Kartu Siswa Ini"
                                >
                                  <Download size={12} strokeWidth={2.2} />
                                </button>
                                
                                <button
                                  type="button"
                                  onClick={() => setShowRequestModal(student)}
                                  className="p-1.5 rounded-lg bg-white text-slate-500 hover:text-amber-600 border border-slate-200/80 hover:bg-amber-50/50 transition-all cursor-pointer"
                                  title="Ajukan Cetak Ulang"
                                >
                                  <CreditCard size={12} strokeWidth={2.2} />
                                </button>
                                
                                <button
                                  type="button"
                                  onClick={() => setEditForm({ isNew: false, data: student })}
                                  className="p-1.5 rounded-lg bg-white text-slate-500 hover:text-emerald-600 border border-slate-200/80 hover:bg-emerald-50/50 transition-all cursor-pointer"
                                  title="Edit Data TTL / Siswa"
                                >
                                  <Edit2 size={12} strokeWidth={2.2} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </>
                )}
              </div>

              {/* Bottom Batch Actions Footer */}
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                  Aksi Massal ({selectedStudents.length} Siswa Terpilih)
                </span>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Button 
                    variant="outline" 
                    type="button" 
                    onClick={() => handleDownloadPDF()} 
                    disabled={isPrinting}
                    className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 text-xs font-bold border-slate-200 rounded-[var(--ui-radius-control)] shadow-xs hover:border-[var(--ui-primary)]"
                    title="Download kartu siswa terpilih atau pratinjau aktif ke file PDF"
                  >
                    <Download size={14} className="text-[var(--ui-primary)]" />
                    <span>Download PDF {selectedStudents.length > 0 ? `(${selectedStudents.length})` : '(Pratinjau)'}</span>
                  </Button>

                  <Button 
                    type="button" 
                    onClick={() => handlePrint()} 
                    disabled={isPrinting}
                    className="flex-1 sm:flex-initial bg-[var(--ui-primary-btn,var(--ui-primary))] hover:opacity-90 active:scale-98 text-white font-black text-xs px-4 py-2 rounded-[var(--ui-radius-control)] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all"
                  >
                    <Printer size={14} /> Cetak {selectedStudents.length > 0 ? `(${selectedStudents.length})` : '(Pratinjau)'}
                  </Button>
                </div>
              </div>

            </div>

            {/* Right Column: Live Interactive Card Preview Studio (5 cols) */}
            <div className="xl:col-span-5 bg-slate-900 text-white border border-slate-800 rounded-[var(--ui-radius-card)] p-4 sm:p-5 shadow-sm space-y-4 sticky top-4">
              
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-amber-400 shrink-0" />
                  <h3 className="font-black text-xs uppercase tracking-widest text-slate-200">
                    Live Preview Studio
                  </h3>
                </div>

                {/* Flip Side Segmented Buttons */}
                <div className="flex items-center bg-slate-800 border border-slate-700/80 rounded-[var(--ui-radius-control)] p-1 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setPreviewSide('front')}
                    className={`px-2.5 py-1 rounded-[var(--ui-radius-small)] transition-all cursor-pointer ${
                      previewSide === 'front' ? 'bg-[var(--ui-primary)] text-white font-black shadow-xs' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Depan
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewSide('back')}
                    className={`px-2.5 py-1 rounded-[var(--ui-radius-small)] transition-all cursor-pointer ${
                      previewSide === 'back' ? 'bg-[var(--ui-primary)] text-white font-black shadow-xs' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Belakang
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewSide('both')}
                    className={`px-2.5 py-1 rounded-[var(--ui-radius-small)] transition-all cursor-pointer ${
                      previewSide === 'both' ? 'bg-[var(--ui-primary)] text-white font-black shadow-xs' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Keduanya
                  </button>
                </div>
              </div>

              {/* Active Student Selector Info */}
              <div className="bg-slate-800/80 border border-slate-700/60 rounded-[var(--ui-radius-control)] p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Kartu Yang Ditampilkan</p>
                  <p className="text-xs font-black text-white truncate mt-0.5">
                    {activeStudentForPreview.namaSiswa || activeStudentForPreview.name || 'NAMA SISWA'}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono">
                    NIS: {activeStudentForPreview.nis || '-'} • Kelas: {activeStudentForPreview.class_name || '-'} • Jurusan: {getStudentMajor(activeStudentForPreview)}
                  </p>
                </div>

                {previewStudent && (
                  <button
                    type="button"
                    onClick={() => setPreviewStudent(null)}
                    className="p-1.5 rounded-[var(--ui-radius-small)] bg-slate-700/80 hover:bg-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer shrink-0"
                    title="Tutup Preview Khusus"
                  >
                    Reset
                  </button>
                )}
              </div>

              {/* Card Canvas Container */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-[var(--ui-radius-control)] p-4 flex flex-col items-center justify-center min-h-[250px] overflow-hidden relative">
                <StudentCard 
                  student={activeStudentForPreview} 
                  school={school} 
                  config={config} 
                  side={previewSide}
                />
              </div>

              {/* Single Student Quick Action Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row justify-between items-center gap-2 text-[11px] text-slate-400 font-medium border-t border-slate-800/80 mt-2">
                <span className="truncate">Ukuran: Standar ID-Card (86x54mm)</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrint(activeStudentForPreview)}
                    disabled={isPrinting}
                    className="px-2.5 py-1.5 rounded-[var(--ui-radius-small)] bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                    title="Cetak kartu ini langsung"
                  >
                    <Printer size={12} />
                    <span>Cetak</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadPDF(activeStudentForPreview)}
                    disabled={isPrinting}
                    className="px-3 py-1.5 rounded-[var(--ui-radius-small)] bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-98"
                    title="Download PDF untuk kartu ini"
                  >
                    <Download size={12} />
                    <span>Download PDF</span>
                  </button>
                </div>
              </div>

            </div>

          </div>

        </div>
      )}

      {/* ─── TAB 2: STUDIO DESAIN & KUSTOMISASI ────────────────────────────── */}
      {activeTab === 'desain' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start animate-in fade-in duration-200">
          
          {/* Controls Column (7 cols) */}
          <div className="xl:col-span-7 bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-5 shadow-xs space-y-6">
            
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-black text-slate-800 text-sm flex items-center gap-2">
                  <Palette size={16} className="text-purple-600" />
                  Kustomisasi &amp; Template Desain
                </h3>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                  Atur gambar background template, tema warna, dan elemen data pada kartu.
                </p>
              </div>

              <Button
                type="button"
                onClick={handleSaveDesignToDB}
                disabled={isSavingDesign}
                className="bg-[var(--ui-primary-btn,var(--ui-primary))] hover:opacity-90 active:scale-98 text-white font-black text-xs px-4 py-2 rounded-[var(--ui-radius-control)] flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
              >
                {isSavingDesign ? 'Menyimpan…' : 'Simpan Desain Permanen'}
              </Button>
            </div>

            {/* Quick Preset Color Themes */}
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                Pilih Tema Warna Prasetel (Quick Preset)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PRESET_THEMES.map(theme => {
                  const isActive = config.bg_color === theme.bg_color && config.accent_color === theme.accent_color;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => setConfig(p => ({
                        ...p,
                        bg_color: theme.bg_color,
                        text_color: theme.text_color,
                        accent_color: theme.accent_color
                      }))}
                      className={`p-2.5 rounded-[var(--ui-radius-control)] border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                        isActive ? 'border-[var(--ui-primary)] bg-[var(--ui-primary)]/10 ring-2 ring-[var(--ui-primary)]/20' : 'border-slate-200/80 bg-slate-50/60 hover:bg-slate-100'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full shrink-0 border border-black/10 shadow-xs" style={{ backgroundColor: theme.bg_color }} />
                      <span className="text-xs font-bold text-slate-800 truncate">{theme.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Upload Template Backgrounds */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
              {/* Front Template */}
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-[var(--ui-radius-control)] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-800">Template Depan (Gambar)</span>
                  {config.front_template && (
                    <button
                      type="button"
                      onClick={() => setConfig(p => ({ ...p, front_template: '' }))}
                      className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={11} /> Hapus
                    </button>
                  )}
                </div>

                {config.front_template ? (
                  <div className="relative w-full h-24 rounded-[var(--ui-radius-small)] overflow-hidden border border-slate-300 group">
                    <img src={config.front_template} className="w-full h-full object-cover" alt="Template Depan" />
                  </div>
                ) : (
                  <div className="p-4 border-2 border-dashed border-slate-300 rounded-[var(--ui-radius-control)] text-center bg-white">
                    <Upload size={20} className="mx-auto mb-1 text-slate-400" />
                    <p className="text-[11px] font-bold text-slate-600">Upload Desain Depan</p>
                    <p className="text-[9px] text-slate-400 mt-0.5">PNG / JPG (Rasio 86:54)</p>
                  </div>
                )}

                <input 
                  type="file" 
                  accept="image/*" 
                  onChange={e => {
                    const file = e.target.files[0];
                    if (file) {
                      compressImage(file, { maxWidth: 1000, maxHeight: 600, quality: 0.8 }).then(compressedBase64 => {
                        setConfig(p => ({ ...p, front_template: compressedBase64 }));
                      });
                    }
                  }} 
                  className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-[var(--ui-radius-small)] file:border-0 file:text-xs file:font-bold file:bg-[var(--ui-primary)]/10 file:text-[var(--ui-primary)] hover:file:bg-[var(--ui-primary)]/20 cursor-pointer" 
                />
              </div>

              {/* Back Template */}
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-[var(--ui-radius-control)] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-800">Template Belakang (Gambar)</span>
                  {config.back_template && (
                    <button
                      type="button"
                      onClick={() => setConfig(p => ({ ...p, back_template: '' }))}
                      className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={11} /> Hapus
                    </button>
                  )}
                </div>

                {config.back_template ? (
                  <div className="relative w-full h-24 rounded-[var(--ui-radius-small)] overflow-hidden border border-slate-300 group">
                    <img src={config.back_template} className="w-full h-full object-cover" alt="Template Belakang" />
                  </div>
                ) : (
                  <div className="p-4 border-2 border-dashed border-slate-300 rounded-[var(--ui-radius-control)] text-center bg-white">
                    <Upload size={20} className="mx-auto mb-1 text-slate-400" />
                    <p className="text-[11px] font-bold text-slate-600">Upload Desain Belakang</p>
                    <p className="text-[9px] text-slate-400 mt-0.5">PNG / JPG (Rasio 86:54)</p>
                  </div>
                )}

                <input 
                  type="file" 
                  accept="image/*" 
                  onChange={e => {
                    const file = e.target.files[0];
                    if (file) {
                      compressImage(file, { maxWidth: 1000, maxHeight: 600, quality: 0.8 }).then(compressedBase64 => {
                        setConfig(p => ({ ...p, back_template: compressedBase64 }));
                      });
                    }
                  }} 
                  className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-[var(--ui-radius-small)] file:border-0 file:text-xs file:font-bold file:bg-[var(--ui-primary)]/10 file:text-[var(--ui-primary)] hover:file:bg-[var(--ui-primary)]/20 cursor-pointer" 
                />
              </div>
            </div>

            {/* Custom Colors Overlay Controls */}
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Warna Teks Overlay</label>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 p-1.5 rounded-[var(--ui-radius-control)]">
                  <input 
                    type="color" 
                    value={config.text_color} 
                    onChange={e => setConfig(p => ({ ...p, text_color: e.target.value }))}
                    className="w-8 h-8 rounded-[var(--ui-radius-small)] border-none cursor-pointer" 
                  />
                  <span className="text-xs font-mono text-slate-600 font-bold">{config.text_color}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Warna Fallback Background</label>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 p-1.5 rounded-[var(--ui-radius-control)]">
                  <input 
                    type="color" 
                    value={config.bg_color} 
                    onChange={e => setConfig(p => ({ ...p, bg_color: e.target.value }))}
                    className="w-8 h-8 rounded-[var(--ui-radius-small)] border-none cursor-pointer" 
                  />
                  <span className="text-xs font-mono text-slate-600 font-bold">{config.bg_color}</span>
                </div>
              </div>
            </div>

            {/* Element Display Switches & Name Abbreviation Options */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                Tampilkan Elemen Informasi &amp; Format Nama Kartu
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { key: 'show_photo', label: 'Foto Siswa' },
                  { key: 'show_barcode', label: 'QR Validasi / TTD' },
                  { key: 'show_nisn', label: 'Nomor NIS' },
                  { key: 'show_kelas', label: 'Kelas' },
                  { key: 'show_jurusan', label: 'Jurusan' },
                  { key: 'auto_abbreviate_name', label: 'Singkat Nama Panjang' },
                ].map(item => (
                  <label key={item.key} className="flex items-center gap-2.5 p-2.5 rounded-[var(--ui-radius-control)] border border-slate-200/80 bg-slate-50/60 hover:bg-slate-100 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={config[item.key] !== false} 
                      onChange={e => setConfig(p => ({ ...p, [item.key]: e.target.checked }))}
                      className="w-4 h-4 accent-[var(--ui-primary)] rounded-[var(--ui-radius-small)] cursor-pointer" 
                    />
                    <span className="text-xs font-bold text-slate-700">{item.label}</span>
                  </label>
                ))}
              </div>

              {config.auto_abbreviate_name !== false && (
                <div className="p-3 bg-[var(--ui-primary)]/10 border border-[var(--ui-primary)]/20 rounded-[var(--ui-radius-control)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-[var(--ui-primary)]">Penyingkatan Otomatis Nama Panjang Aktif</p>
                    <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                      Nama yang melebihi batas akan disingkat kata terakhirnya menjadi 1 huruf depan (Contoh: <strong className="text-slate-800 font-bold">MUHAMMAD RIZKY P. R.</strong>)
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-bold text-slate-500 uppercase">Maks Huruf:</span>
                    <input 
                      type="number" 
                      min="12" 
                      max="35"
                      value={config.max_name_length || 22}
                      onChange={e => setConfig(p => ({ ...p, max_name_length: Number(e.target.value) || 22 }))}
                      className="w-16 px-2 py-1 bg-white border border-slate-300 rounded-[var(--ui-radius-small)] text-xs font-bold text-center"
                    />
                  </div>
                </div>
              )}
            </div>

          </div>

          {/* Right Live Preview Column (5 cols) */}
          <div className="xl:col-span-5 bg-slate-900 text-white border border-slate-800 rounded-[var(--ui-radius-card)] p-5 shadow-sm space-y-4 sticky top-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-amber-400 shrink-0" />
                <h3 className="font-black text-xs uppercase tracking-widest text-slate-200">
                  Pratinjau Hasil Desain
                </h3>
              </div>

              <div className="flex items-center bg-slate-800 border border-slate-700/80 rounded-[var(--ui-radius-control)] p-1 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setPreviewSide('front')}
                  className={`px-2.5 py-1 rounded-[var(--ui-radius-small)] cursor-pointer ${previewSide === 'front' ? 'bg-[var(--ui-primary)] text-white font-black' : 'text-slate-400'}`}
                >
                  Depan
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewSide('back')}
                  className={`px-2.5 py-1 rounded-[var(--ui-radius-small)] cursor-pointer ${previewSide === 'back' ? 'bg-[var(--ui-primary)] text-white font-black' : 'text-slate-400'}`}
                >
                  Belakang
                </button>
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-[var(--ui-radius-control)] p-4 flex flex-col items-center justify-center min-h-[250px] overflow-hidden">
              <StudentCard 
                student={{ name: 'BUDI SANTOSO', nis: '12345', ttl: 'Bekasi, 12 Agu 2008', class_name: 'XI TKJ 2', major: 'Teknik Komputer dan Jaringan' }} 
                school={school} 
                config={config} 
                side={previewSide}
              />
            </div>

            <p className="text-[11px] text-slate-400 text-center font-medium">
              Semua perubahan warna, background &amp; elemen akan langsung terlihat di sini secara realtime.
            </p>
          </div>

        </div>
      )}

      {/* ─── TAB 3: LOG & PERSETUJUAN PENGAJUAN DATA / CETAK ULANG ────────────────── */}
      {activeTab === 'pengajuan' && (() => {
        const filteredRequests = requests.filter(req => {
          if (requestStatusFilter !== 'all' && req.status !== requestStatusFilter) return false;
          if (requestSearch) {
            const q = requestSearch.toLowerCase();
            const matchName = String(req.nama || '').toLowerCase().includes(q);
            const matchNis = String(req.nis || '').toLowerCase().includes(q);
            const matchReason = String(req.alasan || '').toLowerCase().includes(q);
            if (!matchName && !matchNis && !matchReason) return false;
          }
          return true;
        });

        const pendingCount = requests.filter(r => r.status === 'pending').length;
        const approvedCount = requests.filter(r => r.status === 'disetujui').length;
        const doneCount = requests.filter(r => r.status === 'selesai').length;
        const rejectedCount = requests.filter(r => r.status === 'ditolak').length;

        return (
          <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-5 shadow-xs space-y-4 animate-in fade-in duration-200 font-inherit">
            
            {/* Header with Stats & Actions */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-black text-slate-800 text-sm flex items-center gap-2">
                  <Clock size={16} className="text-amber-500" />
                  Daftar Permohonan &amp; Approval Data Siswa
                </h3>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                  Tinjau dan ACC pembaruan pas foto resmi, TTL, atau cetak ulang kartu pelajar dari siswa secara langsung.
                </p>
              </div>

              <button
                type="button"
                onClick={fetchRequests}
                className="p-2 rounded-[var(--ui-radius-control)] bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <RefreshCw size={14} /> Refresh
              </button>
            </div>

            {/* Filter Pills & Search */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              {/* Status Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 md:pb-0">
                {[
                  { id: 'all', label: 'Semua', count: requests.length, color: 'bg-slate-100 text-slate-700' },
                  { id: 'pending', label: 'Menunggu ACC', count: pendingCount, color: 'bg-amber-100 text-amber-800' },
                  { id: 'disetujui', label: 'Disetujui', count: approvedCount, color: 'bg-emerald-100 text-emerald-800' },
                  { id: 'selesai', label: 'Selesai', count: doneCount, color: 'bg-sky-100 text-sky-800' },
                  { id: 'ditolak', label: 'Ditolak', count: rejectedCount, color: 'bg-rose-100 text-rose-800' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRequestStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-[var(--ui-radius-control)] text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all shrink-0 ${
                      requestStatusFilter === tab.id
                        ? 'bg-[var(--ui-primary-btn,var(--ui-primary))] text-white shadow-xs'
                        : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      requestStatusFilter === tab.id ? 'bg-white/25 text-white' : tab.color
                    }`}>
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>

              {/* Search Box */}
              <div className="relative min-w-[220px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={requestSearch}
                  onChange={e => setRequestSearch(e.target.value)}
                  placeholder="Cari siswa atau NIS..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control)] focus:outline-none focus:border-emerald-500 font-medium"
                />
              </div>
            </div>

            {/* Request Table */}
            <div className="border border-slate-200/80 rounded-[var(--ui-radius-control)] overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-100 border-b border-slate-200/80 text-[10px] font-black uppercase text-slate-500 tracking-wider">
                  <tr>
                    <th className="p-3.5">Nama &amp; NIS Siswa</th>
                    <th className="p-3.5">Jenis Pengajuan</th>
                    <th className="p-3.5">Rincian Data yang Diajukan</th>
                    <th className="p-3.5">Waktu</th>
                    <th className="p-3.5 text-center">Status</th>
                    <th className="p-3.5 text-right">Aksi Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRequests.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-slate-400 bg-slate-50/50">
                        <Clock size={32} className="mx-auto mb-2 opacity-30" />
                        <p className="font-bold text-xs">Tidak ada permohonan yang sesuai filter.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredRequests.map(reqItem => {
                      const proposed = reqItem.proposed_data || {};
                      const studentRecord = students.find(s => String(s.nis).trim() === String(reqItem.nis).trim()) || {};
                      const currentPhoto = studentRecord.photo || studentRecord.foto || null;
                      const currentTtl = studentRecord.ttl || '-';

                      return (
                        <tr key={reqItem.id} className="hover:bg-slate-50 transition-colors">
                          {/* Nama & NIS */}
                          <td className="p-3.5">
                            <div className="font-black text-slate-800">{reqItem.nama}</div>
                            <div className="text-[11px] font-mono text-slate-500 font-bold flex items-center gap-1.5 mt-0.5">
                              <span>NIS: {reqItem.nis}</span>
                              <span>&bull;</span>
                              <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded text-[10px] border border-emerald-200">
                                {reqItem.kelas}
                              </span>
                            </div>
                          </td>

                          {/* Jenis Pengajuan */}
                          <td className="p-3.5">
                            <span className="inline-flex px-2.5 py-1 rounded-[var(--ui-radius-small)] text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                              {reqItem.request_type === 'update_foto_ttl' ? 'Foto & TTL' :
                               reqItem.request_type === 'update_foto' ? 'Pas Foto Saja' :
                               reqItem.request_type === 'update_ttl' ? 'TTL Saja' : 'Cetak Fisik'}
                            </span>
                          </td>

                          {/* Rincian Data yang Diajukan */}
                          <td className="p-3.5 max-w-xs">
                            <div className="space-y-1.5">
                              <p className="text-slate-700 font-medium leading-relaxed">
                                <span className="font-bold text-slate-900">Alasan:</span> {reqItem.alasan}
                              </p>

                              {/* Preview Usulan Foto */}
                              {proposed.photo && (
                                <div className="flex items-center gap-2 bg-slate-100/80 p-1.5 rounded-[var(--ui-radius-small)] border border-slate-200/80">
                                  <div className="relative group cursor-pointer" onClick={() => setImageZoomUrl(proposed.photo)}>
                                    <img
                                      src={proposed.photo}
                                      alt="Foto Usulan"
                                      className="w-9 h-11 object-cover rounded-[var(--ui-radius-small)] border border-slate-300 shadow-2xs group-hover:opacity-80 transition-all"
                                    />
                                    <span className="absolute inset-0 bg-black/30 rounded-[var(--ui-radius-small)] opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[9px] font-black transition-opacity">
                                      Zoom
                                    </span>
                                  </div>
                                  <div className="text-[10px] min-w-0">
                                    <span className="font-bold text-slate-800 block text-emerald-700">Usulan Foto Baru</span>
                                    <span className="text-slate-400 block truncate">Klik foto untuk perbesar</span>
                                  </div>
                                </div>
                              )}

                              {/* Usulan TTL */}
                              {proposed.ttl && (
                                <div className="text-[11px] p-1.5 rounded-[var(--ui-radius-small)] bg-amber-50/80 border border-amber-200 text-amber-900">
                                  <div><span className="text-slate-400 font-semibold">TTL Usulan:</span> <strong className="text-slate-900">{proposed.ttl}</strong></div>
                                  <div className="text-[10px] text-slate-500 mt-0.5"><span className="text-slate-400">Saat ini:</span> {currentTtl}</div>
                                </div>
                              )}

                              {/* Catatan Admin jika ada */}
                              {reqItem.admin_note && (
                                <div className="text-[10px] p-1.5 rounded bg-slate-100 text-slate-600 font-medium">
                                  <span className="font-bold text-slate-700">Respon TU:</span> {reqItem.admin_note}
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Waktu */}
                          <td className="p-3.5 text-slate-400 text-[11px] whitespace-nowrap">
                            {new Date(reqItem.created_at).toLocaleDateString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </td>

                          {/* Status */}
                          <td className="p-3.5 text-center">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-[var(--ui-radius-small)] text-[10px] font-black uppercase tracking-wider ${
                              reqItem.status === 'pending' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                              reqItem.status === 'disetujui' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                              reqItem.status === 'selesai' ? 'bg-sky-50 text-sky-700 border border-sky-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}>
                              {reqItem.status === 'pending' ? 'Menunggu ACC' :
                               reqItem.status === 'disetujui' ? 'Disetujui' :
                               reqItem.status === 'selesai' ? 'Selesai' : 'Ditolak'}
                            </span>
                          </td>

                          {/* Aksi Admin */}
                          <td className="p-3.5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {reqItem.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setApproveDialog({ 
                                      isOpen: true, 
                                      item: reqItem, 
                                      note: 'Pengajuan telah disetujui & data kartu langsung diperbarui.' 
                                    })}
                                    className="px-3 py-1.5 rounded-[var(--ui-radius-small)] bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] shadow-xs cursor-pointer flex items-center gap-1 transition-all active:scale-98"
                                    title="ACC dan Terapkan Data Siswa"
                                  >
                                    <CheckCircle2 size={13} />
                                    <span>ACC</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRejectDialog({ isOpen: true, item: reqItem, note: '' })}
                                    className="px-2.5 py-1.5 rounded-[var(--ui-radius-small)] bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-black cursor-pointer transition-all"
                                  >
                                    Tolak
                                  </button>
                                </>
                              )}

                              {reqItem.status === 'disetujui' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const studentObj = students.find(s => s.nis === reqItem.nis) || { name: reqItem.nama, nis: reqItem.nis, class_name: reqItem.kelas };
                                    setPreviewStudent(studentObj);
                                    setIsPrinting(true);
                                    
                                    await fetch('/api/student-card-requests', {
                                      method: 'POST',
                                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                                      body: JSON.stringify({ action: 'selesai', id: reqItem.id })
                                    });
                                    
                                    setTimeout(() => {
                                      window.print();
                                      setIsPrinting(false);
                                      setPreviewStudent(null);
                                      showToast('Kartu dicetak & status selesai!');
                                      fetchRequests();
                                    }, 400);
                                  }}
                                  className="px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary-btn,var(--ui-primary))] hover:opacity-90 text-white font-black text-[11px] shadow-xs cursor-pointer"
                                >
                                  Cetak Sekarang
                                </button>
                              )}

                              {(reqItem.status === 'selesai' || reqItem.status === 'ditolak') && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (window.confirm('Hapus log riwayat pengajuan ini?')) {
                                      const response = await fetch('/api/student-card-requests', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                                        body: JSON.stringify({ action: 'delete', id: reqItem.id })
                                      });
                                      if (response.ok) {
                                        showToast('Log pengajuan berhasil dihapus!');
                                        fetchRequests();
                                      }
                                    }
                                  }}
                                  className="p-1.5 rounded-[var(--ui-radius-small)] bg-slate-50 hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200/80 cursor-pointer"
                                  title="Hapus Log"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

          </div>
        );
      })()}

      {/* Modal: Upload Excel / CSV Data Siswa & TTL */}
      {showExcelModal && (
        <Modal
          isOpen={true}
          onClose={() => {
            setShowExcelModal(false);
            setExcelParsedRows([]);
            setExcelFileName('');
          }}
          title="Upload Massal File Excel / CSV Data Siswa & TTL"
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4 font-inherit">
            
            {/* Download Template & Dropzone Header */}
            <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-[var(--ui-radius-control)] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-black text-emerald-900 flex items-center gap-2">
                  <FileSpreadsheet size={16} className="text-emerald-600" />
                  Format Dokumen Excel / CSV
                </h4>
                <p className="text-[11px] text-emerald-800 font-medium mt-0.5">
                  Gunakan template standar agar data NIS, Nama, Kelas, Jurusan &amp; Tanggal Lahir (TTL) terbaca sempurna.
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadExcelTemplate}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3.5 py-2 rounded-[var(--ui-radius-control)] flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
              >
                <Download size={14} />
                <span>Unduh Template Excel</span>
              </button>
            </div>

            {/* Dropzone Input */}
            <div className="border-2 border-dashed border-slate-300 rounded-[var(--ui-radius-control)] p-5 text-center bg-slate-50/50 hover:bg-slate-50 transition-colors">
              <UploadCloud size={32} className="mx-auto mb-2 text-[var(--ui-primary)]" />
              <p className="text-xs font-bold text-slate-700">Pilih File Excel (.xlsx, .xls) atau CSV (.csv)</p>
              <p className="text-[10px] text-slate-400 mt-0.5">Ukuran maksimal file 10MB</p>

              <input 
                type="file" 
                accept=".xlsx, .xls, .csv" 
                onChange={handleExcelFileUpload}
                className="mt-3 block mx-auto text-xs file:mr-3 file:py-1.5 file:px-4 file:rounded-[var(--ui-radius-control)] file:border-0 file:text-xs file:font-bold file:bg-[var(--ui-primary-btn,var(--ui-primary))] file:text-white hover:file:opacity-90 cursor-pointer"
              />

              {excelFileName && (
                <p className="text-xs font-black text-[var(--ui-primary)] mt-2 flex items-center justify-center gap-1">
                  <FileSpreadsheet size={14} /> {excelFileName}
                </p>
              )}
            </div>

            {/* Parsed Rows Preview Table */}
            {excelParsedRows.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-800">
                    Hasil Pembacaan ({excelParsedRows.length} Baris Data Terbaca)
                  </span>
                  <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-[var(--ui-radius-small)] border border-emerald-200">
                    Jurusan Otomatis Diperluas Lengkap
                  </span>
                </div>

                <div className="border border-slate-200 rounded-[var(--ui-radius-control)] max-h-[240px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                      <tr>
                        <th className="p-2.5">NIS</th>
                        <th className="p-2.5">Nama Siswa</th>
                        <th className="p-2.5">Kelas</th>
                        <th className="p-2.5">Jurusan (Lengkap)</th>
                        <th className="p-2.5">TTL (Format Kartu)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px]">
                      {excelParsedRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="p-2.5 font-mono font-bold text-slate-700">{row.nis}</td>
                          <td className="p-2.5 font-bold text-slate-800">{row.name}</td>
                          <td className="p-2.5 text-slate-600">{row.class_name || '-'}</td>
                          <td className="p-2.5">
                            <span className="px-1.5 py-0.5 rounded-[var(--ui-radius-small)] text-[9.5px] font-bold bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] border border-[var(--ui-primary)]/20">
                              {row.major}
                            </span>
                          </td>
                          <td className="p-2.5 font-semibold text-slate-700">{row.ttl || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 font-semibold">
                {excelParsedRows.length > 0 ? `${excelParsedRows.length} data siap diimpor` : 'Silakan upload file Excel/CSV terlebih dahulu'}
              </span>

              <div className="flex items-center gap-2">
                <Button variant="outline" type="button" onClick={() => {
                  setShowExcelModal(false);
                  setExcelParsedRows([]);
                  setExcelFileName('');
                }}>
                  Batal
                </Button>
                <Button 
                  type="button" 
                  onClick={handleSaveExcelImport}
                  disabled={excelParsedRows.length === 0 || isSavingExcel}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-4 py-2 rounded-[var(--ui-radius-control)] flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Save size={14} />
                  <span>{isSavingExcel ? 'Mengimpor…' : `Impor ${excelParsedRows.length} Data Siswa`}</span>
                </Button>
              </div>
            </div>

          </div>
        </Modal>
      )}

      {/* Modal: Mass Update Tanggal Lahir / TTL */}
      {showMassTtlModal && (
        <Modal
          isOpen={true}
          onClose={() => setShowMassTtlModal(false)}
          title={`Mass Update Tanggal Lahir / TTL (${massStudentItems.length} Siswa)`}
          maxWidth="max-w-xl"
        >
          <div className="space-y-4 font-inherit">
            
            {/* Mode Switcher */}
            <div className="flex items-center gap-2">
              <Button
                variant={massTtlMode === 'serentak' ? 'primary' : 'ghost'}
                onClick={() => setMassTtlMode('serentak')}
                className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-bold ${
                  massTtlMode !== 'serentak' ? 'text-slate-500' : ''
                }`}
              >
                <CheckSquare size={14} />
                <span>Format Serentak (Sama)</span>
              </Button>

              <Button
                variant={massTtlMode === 'tabel' ? 'primary' : 'ghost'}
                onClick={() => setMassTtlMode('tabel')}
                className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-bold ${
                  massTtlMode !== 'tabel' ? 'text-slate-500' : ''
                }`}
              >
                <Edit2 size={14} />
                <span>Tabel Editor per Siswa</span>
              </Button>
            </div>

            {massTtlMode === 'serentak' ? (
              <div className="space-y-3.5 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-control)] p-4">
                <p className="text-xs text-slate-600 font-medium">
                  Atur Tempat dan Tanggal Lahir sekaligus untuk <strong className="text-[var(--ui-primary)]">{massStudentItems.length} siswa</strong> yang dipilih:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      Tempat Lahir
                    </label>
                    <input 
                      type="text"
                      value={massPlace} 
                      onChange={e => setMassPlace(e.target.value)} 
                      placeholder="Contoh: Bekasi"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-800 focus:ring-2 focus:ring-[var(--ui-primary)]/20 focus:border-[var(--ui-primary)]" 
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      Tanggal Lahir
                    </label>
                    <input 
                      type="date"
                      value={massDate} 
                      onChange={e => setMassDate(e.target.value)} 
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-800 focus:ring-2 focus:ring-[var(--ui-primary)]/20 focus:border-[var(--ui-primary)]" 
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                    Atau Format Teks Kustom TTL (Opsional)
                  </label>
                  <input 
                    type="text"
                    value={massCustomTTL} 
                    onChange={e => setMassCustomTTL(e.target.value)} 
                    placeholder="Contoh: Bekasi, 12 Agustus 2008"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-800 focus:ring-2 focus:ring-[var(--ui-primary)]/20 focus:border-[var(--ui-primary)]" 
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Hasil Format TTL Kartu: <strong className="text-slate-700 font-bold">{
                      massCustomTTL.trim() || `${massPlace || 'Bekasi'}${massDate ? `, ${formatIndonesianDate(massDate)}` : ''}`
                    }</strong>
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2 font-inherit">
                <p className="text-xs text-slate-500 font-medium">
                  Ketik atau ubah TTL secara individual untuk masing-masing siswa:
                </p>

                <div className="border border-slate-200 rounded-[var(--ui-radius-control)] max-h-[300px] overflow-y-auto divide-y divide-slate-100">
                  {massStudentItems.map((item, idx) => (
                    <div key={item.nis} className="p-2.5 flex items-center justify-between gap-3 hover:bg-slate-50">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-800 truncate">{item.name}</p>
                        <p className="text-[10px] text-slate-400 font-mono">NIS: {item.nis} • {item.class_name}</p>
                      </div>

                      <input 
                        type="text"
                        value={item.ttl}
                        onChange={e => {
                          const val = e.target.value;
                          setMassStudentItems(prev => prev.map((it, i) => i === idx ? { ...it, ttl: val } : it));
                        }}
                        placeholder="Contoh: Bekasi, 12 Agu 2008"
                        className="w-48 px-2.5 py-1.5 bg-white border border-slate-300 rounded-[var(--ui-radius-small)] text-xs font-bold focus:ring-2 focus:ring-[var(--ui-primary)]/20 focus:border-[var(--ui-primary)]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 font-semibold">
                Target: {massStudentItems.length} Siswa
              </span>

              <div className="flex items-center gap-2">
                <Button variant="outline" type="button" onClick={() => setShowMassTtlModal(false)}>
                  Batal
                </Button>
                <Button 
                  type="button" 
                  onClick={handleSaveMassTTL}
                  disabled={isSavingMassTTL}
                  className="bg-[var(--ui-primary-btn,var(--ui-primary))] hover:opacity-90 text-white font-black text-xs px-4 py-2 rounded-[var(--ui-radius-control)] flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Save size={14} />
                  <span>{isSavingMassTTL ? 'Menyimpan…' : 'Simpan Update TTL Massal'}</span>
                </Button>
              </div>
            </div>

          </div>
        </Modal>
      )}

      {/* Modal: Ajukan Cetak Ulang */}
      {showRequestModal && (
        <Modal
          isOpen={true}
          onClose={() => setShowRequestModal(null)}
          title="Ajukan Cetak Ulang Kartu"
          maxWidth="max-w-md"
        >
          <form 
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await fetch('/api/student-card-requests', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                  body: JSON.stringify({
                    action: 'create',
                    nis: showRequestModal.nis,
                    nama: showRequestModal.namaSiswa || showRequestModal.name,
                    kelas: showRequestModal.class_name || 'Umum',
                    alasan: requestReason
                  })
                });
                if (res.ok) {
                  showToast('Permohonan cetak ulang berhasil diajukan!');
                  setShowRequestModal(null);
                  fetchRequests();
                } else {
                  showToast('Gagal mengajukan permohonan', 'error');
                }
              } catch (e) {
                console.error(e);
                showToast('Gagal menghubungi server', 'error');
              }
            }} 
            className="space-y-4 font-inherit"
          >
            <div className="p-3 bg-[var(--ui-primary)]/10 border border-[var(--ui-primary)]/20 rounded-[var(--ui-radius-control)] text-xs space-y-1">
              <p className="text-[var(--ui-primary)] font-bold uppercase tracking-wider text-[10px]">Detail Siswa</p>
              <p className="font-black text-slate-800 text-sm">
                {showRequestModal.namaSiswa || showRequestModal.name} ({showRequestModal.nis})
              </p>
              <p className="text-slate-600 font-semibold">Kelas: {showRequestModal.class_name || '-'}</p>
              <p className="text-[var(--ui-primary)] font-bold pt-1">
                Frekuensi Cetak Sebelumnya: {requestStats[showRequestModal.nis] || 0} kali
              </p>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 mb-1">
                Alasan Penggantian Kartu
              </label>
              <UISelect
                value={requestReason} 
                onChange={e => setRequestReason(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-800"
              >
                <option value="Kartu Hilang">Kartu Hilang</option>
                <option value="Kartu Rusak / Patah">Kartu Rusak / Patah</option>
                <option value="Perbaikan Data Siswa">Perbaikan Data Siswa</option>
                <option value="Siswa Baru (Cetak Pertama)">Siswa Baru (Cetak Pertama)</option>
                <option value="Lainnya">Lainnya</option>
              </UISelect>
            </div>

            {requestReason === 'Lainnya' && (
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 mb-1">
                  Keterangan Tambahan
                </label>
                <textarea 
                  required 
                  placeholder="Masukkan alasan detail…" 
                  onChange={e => setRequestReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control)] text-xs font-semibold focus:outline-none focus:bg-white" 
                />
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setShowRequestModal(null)}>Batal</Button>
              <Button type="submit" className="bg-[var(--ui-primary-btn,var(--ui-primary))] hover:opacity-90 text-white font-black px-4 rounded-[var(--ui-radius-control)]">Kirim Pengajuan</Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal: Edit Manual Data Kartu */}
      {editForm && (
        <Modal
          isOpen={true}
          onClose={() => setEditForm(null)}
          title={editForm.isNew ? 'Buat Data Siswa Manual' : 'Edit Data Kartu Siswa'}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSaveManual} className="space-y-3.5 font-inherit">
            {/* Foto Profil Siswa */}
            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 mb-1">Foto Siswa</label>
              <div className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-control)]">
                <div className="w-14 h-16 rounded-[var(--ui-radius-small)] bg-white border border-slate-300 shadow-2xs overflow-hidden flex items-center justify-center shrink-0">
                  {editForm.data.photo ? (
                    <img src={editForm.data.photo} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <User size={24} className="text-slate-300" />
                  )}
                </div>
                <div className="space-y-1 min-w-0 flex-1">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold rounded-[var(--ui-radius-small)] cursor-pointer shadow-2xs transition-all">
                    <Camera size={13} className="text-[var(--ui-primary)]" />
                    <span>{editForm.data.photo ? 'Ganti Foto' : 'Unggah Foto'}</span>
                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) {
                          compressImage(file, { maxWidth: 400, maxHeight: 500, quality: 0.82 }).then(base64 => {
                            setEditForm(prev => ({ ...prev, data: { ...prev.data, photo: base64 } }));
                          });
                        }
                      }}
                    />
                  </label>
                  {editForm.data.photo && (
                    <button 
                      type="button" 
                      onClick={() => setEditForm(prev => ({ ...prev, data: { ...prev.data, photo: '' } }))}
                      className="text-[10px] font-bold text-rose-600 hover:text-rose-700 block cursor-pointer"
                    >
                      Hapus Foto
                    </button>
                  )}
                  <p className="text-[10px] text-slate-500 font-semibold leading-tight">
                    Rasio pas foto resmi 3:4 (Maks 2MB)
                    <span className="block text-[9px] text-slate-400 font-normal mt-0.5">
                      Standar background: Merah (tahun ganjil) / Biru (tahun genap)
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 mb-1">NIS</label>
              <input 
                required 
                disabled={!editForm.isNew} 
                value={editForm.data.nis || ''} 
                onChange={e => setEditForm({ ...editForm, data: { ...editForm.data, nis: e.target.value } })} 
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control)] text-xs font-bold disabled:bg-slate-100 disabled:text-slate-400" 
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 mb-1">NIK (Nomor Induk Kependudukan - 16 Digit)</label>
              <input 
                maxLength={16}
                placeholder="Contoh: 3275012345670001 (16 digit)" 
                value={editForm.data.nik || ''} 
                onChange={e => setEditForm({ ...editForm, data: { ...editForm.data, nik: e.target.value.replace(/[^0-9]/g, '') } })} 
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-[var(--ui-radius-control)] text-xs font-semibold focus:ring-2 focus:ring-[var(--ui-primary)]/20 focus:border-[var(--ui-primary)]" 
              />
              <span className="text-[9.5px] text-slate-400 font-medium ml-1">Untuk integrasi Dapodik & pelacakan identitas oleh BP/BK.</span>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 mb-1">Nama Lengkap</label>
              <input 
                required 
                value={editForm.data.name || editForm.data.namaSiswa || ''} 
                onChange={e => setEditForm({ ...editForm, data: { ...editForm.data, name: e.target.value, namaSiswa: e.target.value } })} 
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-[var(--ui-radius-control)] text-xs font-bold focus:ring-2 focus:ring-[var(--ui-primary)]/20 focus:border-[var(--ui-primary)]" 
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 mb-1">Tempat, Tanggal Lahir (TTL)</label>
              <input 
                placeholder="Contoh: Bekasi, 12 Agustus 2008" 
                value={editForm.data.ttl || ''} 
                onChange={e => setEditForm({ ...editForm, data: { ...editForm.data, ttl: e.target.value } })} 
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-[var(--ui-radius-control)] text-xs font-semibold focus:ring-2 focus:ring-[var(--ui-primary)]/20 focus:border-[var(--ui-primary)]" 
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 mb-1">Jurusan</label>
              <UISelect 
                required 
                value={editForm.data.major || editForm.data.jurusan || ''} 
                onChange={e => setEditForm({ ...editForm, data: { ...editForm.data, major: e.target.value, jurusan: e.target.value } })} 
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-800"
              >
                <option value="">- Pilih Jurusan -</option>
                {majors.filter(m => m !== 'all').map(m => <option key={m} value={m}>{m}</option>)}
              </UISelect>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 mb-1">Kelas</label>
              <input 
                value={editForm.data.class_name || editForm.data.kelas || ''} 
                onChange={e => setEditForm({ ...editForm, data: { ...editForm.data, class_name: e.target.value, kelas: e.target.value } })} 
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-[var(--ui-radius-control)] text-xs font-bold" 
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setEditForm(null)}>Batal</Button>
              <Button type="submit" className="bg-[var(--ui-primary-btn,var(--ui-primary))] hover:opacity-90 text-white font-black px-4 rounded-[var(--ui-radius-control)]">Simpan Data</Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal ACC / Setujui Pengajuan Siswa */}
      {approveDialog.isOpen && approveDialog.item && (
        <Modal
          isOpen={true}
          onClose={() => setApproveDialog({ isOpen: false, item: null, note: '' })}
          title="Konfirmasi Persetujuan (ACC) Data Siswa"
        >
          <div className="space-y-4 font-inherit">
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-[var(--ui-radius-control)] text-xs text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-black">Otomatis Memperbarui Data Master Siswa</p>
                <p className="text-[11px] text-emerald-700 mt-0.5 font-medium leading-relaxed">
                  Menyetujui pengajuan ini akan langsung menimpa data foto dan/atau TTL pada database master siswa. Siswa dapat langsung mengunduh kartu baru seketika.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-[var(--ui-radius-control)] border border-slate-200/80 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400 font-semibold">Nama Siswa:</span>
                <span className="font-bold text-slate-900">{approveDialog.item.nama}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-semibold">NIS:</span>
                <span className="font-bold font-mono text-slate-800">{approveDialog.item.nis}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-semibold">Kelas:</span>
                <span className="font-bold text-slate-800">{approveDialog.item.kelas}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-semibold">Alasan Siswa:</span>
                <span className="font-medium text-slate-700 text-right max-w-xs">{approveDialog.item.alasan}</span>
              </div>
            </div>

            {/* Preview of proposed changes */}
            {approveDialog.item.proposed_data?.photo && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control)] flex items-center gap-3">
                <img
                  src={approveDialog.item.proposed_data.photo}
                  alt="Usulan Foto"
                  className="w-12 h-15 object-cover rounded-[var(--ui-radius-small)] border border-slate-300 shadow-xs shrink-0"
                />
                <div className="text-xs">
                  <p className="font-black text-slate-800">Pas Foto Baru Terlampir</p>
                  <p className="text-[11px] text-slate-500 font-medium">Foto ini akan disimpan sebagai foto resmi siswa di sistem.</p>
                </div>
              </div>
            )}

            {approveDialog.item.proposed_data?.ttl && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control)] text-xs">
                <p className="text-slate-400 font-semibold text-[10px] uppercase">Tempat, Tanggal Lahir Baru:</p>
                <p className="font-black text-slate-900 text-sm mt-0.5">{approveDialog.item.proposed_data.ttl}</p>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
                Catatan Petugas (Opsional)
              </label>
              <input
                type="text"
                value={approveDialog.note}
                onChange={e => setApproveDialog(prev => ({ ...prev, note: e.target.value }))}
                placeholder="Contoh: Pengajuan telah disetujui TU..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-[var(--ui-radius-control)] text-xs font-semibold focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <Button 
                variant="outline" 
                type="button" 
                onClick={() => setApproveDialog({ isOpen: false, item: null, note: '' })}
                disabled={isProcessingAction}
              >
                Batal
              </Button>
              <Button
                type="button"
                disabled={isProcessingAction}
                onClick={() => handleApproveRequest(approveDialog.item, approveDialog.note)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-black px-4 rounded-[var(--ui-radius-control)] flex items-center gap-1.5"
              >
                <CheckCircle2 size={15} />
                <span>{isProcessingAction ? 'Memproses...' : 'ACC & Terapkan Data'}</span>
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Tolak Pengajuan Siswa */}
      {rejectDialog.isOpen && rejectDialog.item && (
        <Modal
          isOpen={true}
          onClose={() => setRejectDialog({ isOpen: false, item: null, note: '' })}
          title="Tolak Pengajuan Siswa"
        >
          <div className="space-y-4 font-inherit">
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-[var(--ui-radius-control)] text-xs text-rose-900">
              <p className="font-black">Konfirmasi Penolakan Pengajuan</p>
              <p className="text-[11px] text-rose-700 mt-0.5 font-medium leading-relaxed">
                Pengajuan dari <strong>{rejectDialog.item.nama}</strong> (NIS: {rejectDialog.item.nis}) akan ditolak. Berikan alasan agar siswa dapat memperbaikinya.
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
                Alasan Penolakan <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={rejectDialog.note}
                onChange={e => setRejectDialog(prev => ({ ...prev, note: e.target.value }))}
                placeholder="Contoh: Pas foto belum menggunakan seragam OSIS lengkap / Foto buram / Format TTL tidak sesuai akta..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-[var(--ui-radius-control)] text-xs font-semibold focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <Button 
                variant="outline" 
                type="button" 
                onClick={() => setRejectDialog({ isOpen: false, item: null, note: '' })}
                disabled={isProcessingAction}
              >
                Batal
              </Button>
              <Button
                type="button"
                disabled={isProcessingAction}
                onClick={() => handleRejectRequest(rejectDialog.item, rejectDialog.note || 'Pengajuan ditolak oleh TU/Admin.')}
                className="bg-rose-600 hover:bg-rose-700 text-white font-black px-4 rounded-[var(--ui-radius-control)]"
              >
                {isProcessingAction ? 'Memproses...' : 'Tolak Pengajuan'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Zoom Foto Siswa */}
      {imageZoomUrl && (
        <div 
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs cursor-pointer"
          onClick={() => setImageZoomUrl(null)}
        >
          <div className="relative max-w-sm w-full bg-white p-3 rounded-[var(--ui-radius-card)] shadow-2xl space-y-3 cursor-default" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="font-black text-xs text-slate-800 flex items-center gap-1.5">
                <ImageIcon size={14} className="text-emerald-600" /> Pratinjau Foto Usulan Siswa
              </span>
              <button
                type="button"
                onClick={() => setImageZoomUrl(null)}
                className="text-slate-400 hover:text-slate-600 border-none bg-transparent cursor-pointer p-1"
              >
                <X size={18} />
              </button>
            </div>
            <div className="rounded-[var(--ui-radius-control)] overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center min-h-[320px] max-h-[460px]">
              <img src={imageZoomUrl} alt="Foto Zoom" className="w-full h-full object-contain max-h-[460px]" />
            </div>
            <div className="flex justify-end">
              <Button 
                variant="outline" 
                onClick={() => setImageZoomUrl(null)}
                className="text-xs font-bold"
              >
                Tutup Pratinjau
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Global Toast Alert */}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-[var(--ui-radius-control)] shadow-sm font-bold text-xs flex items-center gap-2.5 animate-in slide-in-from-bottom-5 text-white ${
          toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
        } z-[9999]`}>
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />} 
          <span>{toast.message}</span>
        </div>
      )}

      {/* Hidden Render Container (digunakan oleh html2canvas untuk PDF & window.print) */}
      {isPrinting && printingStudentsList && (
        <div
          ref={pdfRenderRef}
          className="print-area"
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-9999px',
            top: '0px',
            width: '1200px',
            zIndex: -9999,
            display: 'flex',
            flexDirection: 'column',
            gap: '24px',
            background: '#ffffff',
            pointerEvents: 'none',
          }}
        >
          {printingStudentsList.map(s => (
            <StudentCard
              key={s.nis || s.name}
              student={{ ...s, photo: tempPhotos[s.nis] || s.photo || null }}
              school={school}
              config={config}
              side={previewSide}
              highRes={true}
            />
          ))}
        </div>
      )}

      {/* Print Media Query CSS */}
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .print-area, .print-area * { visibility: visible !important; opacity: 1 !important; }
          .print-area { position: fixed; top: 0; left: 0; width: 100%; z-index: 999999 !important; background: #ffffff !important; }
        }
      `}</style>
    </div>
  );
}
