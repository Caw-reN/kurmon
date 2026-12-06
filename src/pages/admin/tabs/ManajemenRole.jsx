import { useState, useMemo, useEffect } from 'react';
import { 
  Shield, Users, UserCog, Search, ChevronDown, ChevronRight, Edit2, 
  Building2, AlertCircle, Sparkles, UserPlus, 
  RotateCcw, Info, BookOpen, GraduationCap, 
  HeartHandshake, Landmark, ShieldCheck, Key, KeyRound, History, LayoutDashboard, Globe, Eye, EyeOff
} from 'lucide-react';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import { PaginationControls } from '../../../components/ui/PaginationControls.jsx';
import { Button, UISelect, Modal } from '../../../components/ui.jsx';
import { normalizeUserRole } from '../../../utils/constants.js';

// ─── DEFINISI ORGANOGRAM STRUKTUR SEKOLAH ──────────────────────────────────────
const ORGANOGRAM = [
  {
    key: 'kepsek',
    title: 'Kepala Sekolah',
    icon: Landmark,
    gradient: 'from-slate-900 via-indigo-950 to-slate-900',
    badgeTone: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    avatarTone: 'bg-indigo-600 text-white',
    description: 'Pimpinan sekolah & monitoring seluruh data dan kebijakan akademik.',
    defaultAssignValue: 'kepsek',
    children: []
  },
  {
    key: 'tu',
    title: 'Tata Usaha (TU) & Keuangan',
    icon: Building2,
    gradient: 'from-teal-900 via-emerald-950 to-slate-900',
    badgeTone: 'bg-teal-50 text-teal-700 border-teal-200',
    avatarTone: 'bg-teal-700 text-white',
    description: 'Administrasi kepegawaian, surat-menyurat, cetak kartu, dan keuangan.',
    defaultAssignValue: 'tu',
    children: [
      { key: 'sekretaris_tu', title: 'Sekretaris TU', badge: 'TU', assignValue: 'sekretaris_tu' },
      { key: 'bendahara', title: 'Bendahara Sekolah', badge: 'Keuangan', assignValue: 'bendahara' },
    ]
  },
  {
    key: 'waka_kurikulum',
    title: 'Waka Kurikulum',
    icon: BookOpen,
    gradient: 'from-blue-900 via-sky-950 to-slate-900',
    badgeTone: 'bg-sky-50 text-sky-700 border-sky-200',
    avatarTone: 'bg-sky-700 text-white',
    description: 'Jadwal Mengajar (KBM), Mata Pelajaran, Beban Jam (JP), & Silabus.',
    defaultAssignValue: 'waka_kurikulum',
    children: [
      { key: 'sekretaris_kurikulum', title: 'Sekretaris Kurikulum', badge: 'Kurikulum', assignValue: 'sekretaris_kurikulum' },
      { key: 'anggota_kurikulum', title: 'Anggota Tim Kurikulum', badge: 'Kurikulum', assignValue: 'anggota_kurikulum' },
    ]
  },
  {
    key: 'waka_kesiswaan',
    title: 'Waka Kesiswaan & Kedisiplinan',
    icon: ShieldCheck,
    gradient: 'from-rose-900 via-red-950 to-slate-900',
    badgeTone: 'bg-rose-50 text-rose-700 border-rose-200',
    avatarTone: 'bg-rose-700 text-white',
    description: 'Presensi siswa, tatib & skor pelanggaran, BP/BK, dan Pembina OSIS.',
    defaultAssignValue: 'waka_kesiswaan',
    children: [
      { key: 'sekretaris_kesiswaan', title: 'Sekretaris Kesiswaan', badge: 'Kesiswaan', assignValue: 'sekretaris_kesiswaan' },
      { key: 'bpbk', title: 'Guru BP / BK', badge: 'BK', assignValue: 'bpbk' },
      { key: 'pembina_osis', title: 'Pembina OSIS', badge: 'OSIS', assignValue: 'pembina_osis' },
      { key: 'sekretaris_osis', title: 'Sekretaris OSIS', badge: 'OSIS', assignValue: 'sekretaris_osis' },
      { key: 'anggota_kesiswaan', title: 'Anggota Kesiswaan', badge: 'Kesiswaan', assignValue: 'anggota_kesiswaan' },
    ]
  },
  {
    key: 'waka_hubin',
    title: 'Waka Hubungan Industri (Hubin / PKL)',
    icon: HeartHandshake,
    gradient: 'from-amber-900 via-orange-950 to-slate-900',
    badgeTone: 'bg-amber-50 text-amber-700 border-amber-200',
    avatarTone: 'bg-amber-700 text-white',
    description: 'Praktek Kerja Lapangan (PKL/Prakerin), Mitra Industri DUDI, & Jurnal PKL.',
    defaultAssignValue: 'waka_hubin',
    children: [
      { key: 'sekretaris_hubin', title: 'Sekretaris Hubin', badge: 'Hubin', assignValue: 'sekretaris_hubin' },
      { key: 'anggota_hubin', title: 'Anggota Tim PKL', badge: 'Hubin', assignValue: 'anggota_hubin' },
    ]
  },
  {
    key: 'waka_sarpras',
    title: 'Waka Sarana & Prasarana',
    icon: GraduationCap,
    gradient: 'from-purple-900 via-violet-950 to-slate-900',
    badgeTone: 'bg-purple-50 text-purple-700 border-purple-200',
    avatarTone: 'bg-purple-700 text-white',
    description: 'Pengelolaan inventaris ruang teori, laboratorium praktik, dan denah sekolah.',
    defaultAssignValue: 'waka_sarpras',
    children: [
      { key: 'sekretaris_sarpras', title: 'Sekretaris Sarpras', badge: 'Sarpras', assignValue: 'sekretaris_sarpras' },
      { key: 'anggota_sarpras', title: 'Anggota Tim Sarpras', badge: 'Sarpras', assignValue: 'anggota_sarpras' },
    ]
  },
  {
    key: 'waka_humas',
    title: 'Waka Hubungan Masyarakat (Humas)',
    icon: Globe,
    gradient: 'from-cyan-900 via-teal-950 to-slate-900',
    badgeTone: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    avatarTone: 'bg-cyan-700 text-white',
    description: 'Publikasi informasi sekolah, tampilan landing page, dan kemitraan masyarakat.',
    defaultAssignValue: 'waka_humas',
    children: []
  },
];

// Helper Functions
const getPersonId = (p) => {
  if (!p) return '';
  return String(p.code || p.staff_code || p.id || p.name || '').trim();
};

const getCompositePersonKey = (p) => {
  if (!p) return '';
  const src = p._source === 'staff' ? 'staff' : 'teacher';
  return `${src}:${getPersonId(p)}`;
};

function resolvePersonRoleKey(person, classes = []) {
  if (!person) return 'guru';
  const role = String(person.role || '').toLowerCase().trim();
  const subrole = String(person.subrole || '').toLowerCase().trim();
  const division = String(person.division || '').toLowerCase().trim();

  if (role === 'kepsek') return 'kepsek';
  if (role === 'tu' || role === 'tata_usaha' || role === 'admin_tu') {
    return subrole || 'tu';
  }
  if (role === 'waka') return `waka_${division || 'kurikulum'}`;
  if (role.startsWith('waka_')) return role;
  if (role.startsWith('custom_')) return role;
  if (subrole && subrole.startsWith('custom_')) return subrole;
  if (subrole) return subrole;

  // Auto-detect Wali Kelas hanya untuk guru (bukan staf/karyawan)
  if (person._source !== 'staff' && role !== 'karyawan') {
    const code = String(person.code || person.id || '').trim();
    const name = String(person.name || person.nama || '').trim();
    if (code || name) {
      const isWali = (classes || []).some(c => {
        const hr = String(c.homeroom || '').trim();
        return hr && (hr === code || (name && hr.toLowerCase() === name.toLowerCase()));
      });
      if (isWali && role !== 'waka' && role !== 'kepsek') return 'walikelas';
    }
  }

  if (division.includes('bendahara')) return 'bendahara';
  if (division.includes('sekretaris') && (division.includes('tu') || division.includes('tata usaha'))) return 'sekretaris_tu';
  if (division.includes('tata usaha') || division.includes('tu') || division.includes('administrasi')) return 'tu';

  if (role === 'karyawan' || person._source === 'staff') return subrole || 'karyawan';
  if (role === 'guru') {
    if (division === 'kesiswaan') return 'anggota_kesiswaan';
    if (division === 'bk' || division === 'bpbk') return 'bpbk';
    if (division === 'kurikulum') return 'anggota_kurikulum';
    if (division === 'hubin') return 'anggota_hubin';
    if (division === 'sarpras') return 'anggota_sarpras';
    return 'guru';
  }

  return 'guru';
}

const getRoleCategory = resolvePersonRoleKey;
const getCurrentPositionValue = resolvePersonRoleKey;

function getStaffForRoleKey(teachers, staffs, roleKey, classes = []) {
  const t = (teachers || []).map(p => ({ ...p, _source: 'teacher' }));
  const s = (staffs || []).map(p => ({ ...p, _source: 'staff' }));
  const all = [...t, ...s];
  return all.filter(p => getRoleCategory(p, classes) === roleKey);
}

// ─── CARD BAGAN ORGANOGRAM ───────────────────────────────────────────────────
function OrgCard({ node, teachers, staffs, classes = [], onQuickAssign, onEditPerson, onResetPerson, onHideUnit, expandForSearch = false }) {
  const [expanded, setExpanded] = useState(Boolean(node.hideHead));
  useEffect(() => { if (expandForSearch) setExpanded(true); }, [expandForSearch]);
  const IconComponent = node.icon || Building2;
  const headStaff = node.hideHead ? [] : getStaffForRoleKey(teachers, staffs, node.key, classes);
  
  const subRolesStaff = node.children.map(child => ({
    ...child,
    staffList: getStaffForRoleKey(teachers, staffs, child.key, classes)
  }));
  
  const totalSubStaff = subRolesStaff.reduce((acc, c) => acc + c.staffList.length, 0);
  const totalAll = headStaff.length + totalSubStaff;

  return (
    <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] shadow-xs overflow-hidden flex flex-col w-full">
      <div className={`p-4 border-b flex items-start justify-between gap-3 ${node.badgeTone}`}>
        <div className="min-w-0 flex-1 pr-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[var(--ui-radius-small)] bg-white/80 flex items-center justify-center shrink-0 border border-white">
              <IconComponent size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="font-bold text-sm leading-tight text-slate-800">{node.title}</h4>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-snug line-clamp-2">{node.description}</p>
            </div>
          </div>
          <p className="mt-2.5 text-[11px] font-semibold">{totalAll} personel · {totalSubStaff} anggota tim</p>
        </div>

        <div className="flex shrink-0 flex-col gap-1.5">
          <button type="button" onClick={() => onQuickAssign(node.defaultAssignValue)} className="inline-flex items-center justify-center gap-1.5 rounded-[var(--ui-radius-small)] border border-white bg-white/85 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-white" title={`Tugaskan Staf di ${node.title}`}><UserPlus size={12} /> Tugaskan</button>
          {totalAll === 0 && onHideUnit && <button type="button" onClick={() => onHideUnit(node.key)} className="inline-flex items-center justify-center gap-1 rounded-[var(--ui-radius-small)] px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-white/80" aria-label={`Sembunyikan unit ${node.title}`}><EyeOff size={12} /> Sembunyikan</button>}
        </div>
      </div>

      {/* Main Role Personnel List */}
      <div className="p-4 space-y-3 bg-white flex-1">
        {!node.hideHead && (
          <>
            <div className="flex items-center justify-between pb-1 border-b border-slate-100">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--ui-primary)] inline-block"></span>
                Pejabat Utama ({headStaff.length})
              </span>
              {node.children.length > 0 && (
                <button
                  type="button"
                  onClick={() => setExpanded(!expanded)}
                  className="text-[11px] font-bold text-[var(--ui-primary)] hover:opacity-80 flex items-center gap-1 cursor-pointer bg-slate-100 px-2.5 py-0.5 rounded-[var(--ui-radius-small)] transition-all"
                >
                  {expanded ? 'Tutup Tim' : `Buka Tim (${totalSubStaff})`}
                  {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </button>
              )}
            </div>

            {headStaff.length === 0 ? (
              <div className="p-3.5 rounded-[var(--ui-radius-small)] border border-dashed border-slate-200 text-center bg-slate-50/50">
                <p className="text-xs text-slate-400 font-semibold italic">Belum ada pejabat yang ditugaskan</p>
                <button
                  type="button"
                  onClick={() => onQuickAssign(node.defaultAssignValue)}
                  className="mt-1 text-[11px] text-[var(--ui-primary)] font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus size={12} /> Klik untuk Menugaskan
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                {headStaff.map(person => (
                  <div
                    key={getPersonId(person)}
                    className="flex items-center justify-between p-2.5 rounded-[var(--ui-radius-small)] border border-slate-100 bg-slate-50/70 hover:bg-slate-100/80 hover:border-slate-300/80 transition-all group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 pr-2">
                      <div className={`w-7 h-7 rounded-[var(--ui-radius-small)] ${node.avatarTone} font-black text-xs flex items-center justify-center shrink-0 shadow-2xs`}>
                        {(person.name || person.nama || '?')[0].toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-800 truncate">{person.name || person.nama}</p>
                        <p className="text-[10px] text-slate-500 font-mono font-semibold flex items-center gap-1">
                          <span>Kode:</span>
                          <span className="bg-white px-1.5 py-0.2 rounded border border-slate-200/80 text-slate-700 font-bold">{getPersonId(person)}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditPerson(person)}
                        className="p-1.5 text-slate-500 hover:text-[var(--ui-primary)] hover:bg-white rounded-[var(--ui-radius-small)] transition-all cursor-pointer border border-transparent hover:border-slate-200 hover:shadow-2xs"
                        title="Ubah Jabatan"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onResetPerson(person)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-[var(--ui-radius-small)] transition-all cursor-pointer border border-transparent hover:border-rose-200"
                        title="Lepas penugasan jabatan"
                        aria-label={`Lepas jabatan ${person.name || person.nama}`}
                      >
                        <RotateCcw size={13} /><span className="text-[10px] font-semibold">Lepas</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Sub-Roles / Team Members (Expandable) */}
        {expanded && node.children.length > 0 && (
          <div className={node.hideHead ? "space-y-2.5" : "pt-2 border-t border-slate-100 space-y-2.5 mt-2"}>
            <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-400 block">Tim & Anggota Divisi</span>
            
            <div className="space-y-2">
              {subRolesStaff.map(sub => (
                <div key={sub.key} className="bg-slate-50/70 p-2.5 rounded-[var(--ui-radius-small)] border border-slate-200/70 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-extrabold text-slate-700 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--ui-primary)]"></span>
                      {sub.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => onQuickAssign(sub.assignValue)}
                      className="text-[10.5px] font-bold text-[var(--ui-primary)] hover:opacity-80 cursor-pointer bg-white px-2 py-0.5 rounded-[var(--ui-radius-small)] border border-slate-200/80 shadow-2xs hover:bg-slate-50 transition-all"
                    >
                      + Tambah
                    </button>
                  </div>

                  {sub.staffList.length === 0 ? (
                    <p className="text-[10.5px] text-slate-400 italic pl-3">Belum ada anggota</p>
                  ) : (
                    <div className="space-y-1 pl-2">
                      {sub.staffList.map(person => (
                        <div key={getPersonId(person)} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-none">
                          <span className="font-bold text-slate-800 truncate pr-2 text-[11.5px]">{person.name || person.nama}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onEditPerson(person)}
                              className="text-slate-400 hover:text-[var(--ui-primary)] p-1 rounded hover:bg-white transition-colors cursor-pointer"
                              title="Ubah Jabatan"
                            >
                              <Edit2 size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onResetPerson(person)}
                              className="text-slate-400 hover:text-rose-600 p-1 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Lepas penugasan jabatan"
                              aria-label={`Lepas jabatan ${person.name || person.nama}`}
                            >
                              <RotateCcw size={12} /><span className="text-[10px] font-semibold">Lepas</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

    </div>
  );
}

// ─── MAIN COMPONENT ────────────────────────────────────────────────────────────
export default function ManajemenRole(props) {
  const {
    teachers = [],
    staffs = [],
    classes = [],
    setTeachers,
    setStaffs,
    saveDatabaseNow,
    showNotification,
    isSuperAdminRole,
    currentUser,
    adminUser,
    syncAuthSnapshotNow,
    rolePermissions,
    ensureDatabaseReadyForWrite,
    appSettings,
    setAppSettings,
    activeTab,
    setActiveTab
  } = props;

  const [activeView, setActiveView] = useState('assignment'); // 'organogram' | 'assignment'
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('semua');
  const [structureSearch, setStructureSearch] = useState('');
  const [structureFilter, setStructureFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [isSaving, setIsSaving] = useState(false);
  const [assignmentError, setAssignmentError] = useState('');
  const [structureError, setStructureError] = useState('');
  const [isSavingUnit, setIsSavingUnit] = useState(false);

  // Modal State for edit assignment
  const [editingPerson, setEditingPerson] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPersonId, setSelectedPersonId] = useState('');
  const [selectedPosition, setSelectedPosition] = useState('guru');
  const [resetConfirmPerson, setResetConfirmPerson] = useState(null);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterRole]);

  // Structured Position Hierarchy
  const positionGroups = useMemo(() => {
    const groups = [
      {
        groupLabel: 'Pimpinan & Manajemen Utama',
        options: [
          { value: 'kepsek', label: 'Kepala Sekolah', role: 'kepsek', division: '', subrole: '', desc: 'Akses monitoring penuh semua modul' },
          { value: 'tu', label: 'Kepala Tata Usaha (Admin TU)', role: 'tu', division: 'tu', subrole: '', desc: 'Administrasi data, surat, dan karyawan' },
          { value: 'sekretaris_tu', label: 'Sekretaris TU', role: 'tu', division: 'tu', subrole: 'sekretaris_tu', desc: 'Surat menyurat & arsip' },
          { value: 'bendahara', label: 'Bendahara Sekolah', role: 'tu', division: 'tu', subrole: 'bendahara', desc: 'Keuangan & administrasi' },
        ]
      },
      {
        groupLabel: 'Waka & Tim Kurikulum',
        options: [
          { value: 'waka_kurikulum', label: 'Waka Kurikulum', role: 'waka', division: 'kurikulum', subrole: '', desc: 'Kelola Jadwal KBM, Mapel, Silabus, & JP' },
          { value: 'sekretaris_kurikulum', label: 'Sekretaris Kurikulum', role: 'guru', division: 'kurikulum', subrole: 'sekretaris_kurikulum', desc: 'Arsip kurikulum & modul ajar' },
          { value: 'anggota_kurikulum', label: 'Anggota Tim Kurikulum', role: 'guru', division: 'kurikulum', subrole: 'anggota_kurikulum', desc: 'Bantuan teknis KBM & Silabus' },
        ]
      },
      {
        groupLabel: 'Waka & Tim Kesiswaan',
        options: [
          { value: 'waka_kesiswaan', label: 'Waka Kesiswaan', role: 'waka', division: 'kesiswaan', subrole: '', desc: 'Presensi siswa, tatib/skor, & kedisiplinan' },
          { value: 'bpbk', label: 'Guru BP / BK', role: 'guru', division: 'kesiswaan', subrole: 'bpbk', desc: 'Bimbingan Konseling & catatan khusus siswa' },
          { value: 'pembina_osis', label: 'Pembina OSIS', role: 'guru', division: 'kesiswaan', subrole: 'pembina_osis', desc: 'Kegiatan kesiswaan & ekstrakurikuler' },
          { value: 'sekretaris_osis', label: 'Sekretaris OSIS', role: 'guru', division: 'kesiswaan', subrole: 'sekretaris_osis', desc: 'Administrasi OSIS' },
          { value: 'sekretaris_kesiswaan', label: 'Sekretaris Kesiswaan', role: 'guru', division: 'kesiswaan', subrole: 'sekretaris_kesiswaan', desc: 'Rekap tatib & pelanggaran' },
          { value: 'anggota_kesiswaan', label: 'Anggota Kesiswaan', role: 'guru', division: 'kesiswaan', subrole: 'anggota_kesiswaan', desc: 'Pendukung aktivitas kesiswaan' },
        ]
      },
      {
        groupLabel: 'Waka & Tim Hubin (PKL / Prakerin)',
        options: [
          { value: 'waka_hubin', label: 'Waka Hubin', role: 'waka', division: 'hubin', subrole: '', desc: 'Kelola Mitra Industri, Penugasan PKL, & Jurnal' },
          { value: 'sekretaris_hubin', label: 'Sekretaris Hubin', role: 'guru', division: 'hubin', subrole: 'sekretaris_hubin', desc: 'Administrasi dokumen & surat jalan PKL' },
          { value: 'anggota_hubin', label: 'Anggota Tim PKL', role: 'guru', division: 'hubin', subrole: 'anggota_hubin', desc: 'Monitoring & pembimbing PKL' },
        ]
      },
      {
        groupLabel: 'Waka & Tim Sarana Prasarana',
        options: [
          { value: 'waka_sarpras', label: 'Waka Sarpras', role: 'waka', division: 'sarpras', subrole: '', desc: 'Kelola Ruang Kelas, Lab, & Denah Sekolah' },
          { value: 'sekretaris_sarpras', label: 'Sekretaris Sarpras', role: 'guru', division: 'sarpras', subrole: 'sekretaris_sarpras', desc: 'Inventarisasi sarana sekolah' },
          { value: 'anggota_sarpras', label: 'Anggota Tim Sarpras', role: 'guru', division: 'sarpras', subrole: 'anggota_sarpras', desc: 'Pemeliharaan fasilitas' },
        ]
      },
      {
        groupLabel: 'Waka Hubungan Masyarakat',
        options: [
          { value: 'waka_humas', label: 'Waka Humas', role: 'waka', division: 'humas', subrole: '', desc: 'Publikasi, tampilan web, & kemitraan masyarakat' },
        ]
      },
      {
        groupLabel: 'Pengajar & Wali Kelas',
        options: [
          { value: 'walikelas', label: 'Wali Kelas', role: 'guru', division: '', subrole: 'walikelas', desc: 'Laporan kelas binaan & catatan siswa' },
          { value: 'guru', label: 'Guru Biasa (Pengajar)', role: 'guru', division: '', subrole: '', desc: 'Jurnal harian, silabus pribadi, absensi KBM' },
        ]
      },
      {
        groupLabel: 'Staf Karyawan / Umum',
        options: [
          { value: 'karyawan', label: 'Karyawan / Staf Umum', role: 'karyawan', division: '', subrole: '', desc: 'Toolman, Satpam, Kebersihan' },
        ]
      }
    ];

    // Add custom roles if any
    const customKeys = Object.keys(rolePermissions || {}).filter(k => k.startsWith('custom_'));
    if (customKeys.length > 0) {
      const customOpts = customKeys.map(k => ({
        value: k,
        label: rolePermissions[k]?.__label || k.replace('custom_', ''),
        role: k,
        division: '',
        subrole: k,
        desc: 'Role kustom buatan administrator'
      }));
      groups.push({
        groupLabel: 'Role Kustom',
        options: customOpts
      });
    }

    return groups;
  }, [rolePermissions]);

  const flatPositionOptions = useMemo(() => {
    return positionGroups.flatMap(g => g.options);
  }, [positionGroups]);

  const customRoleKeys = useMemo(() => {
    return Object.keys(rolePermissions || {}).filter(k => k.startsWith('custom_'));
  }, [rolePermissions]);

  const allPeople = useMemo(() => {
    const t = (teachers || []).map(p => ({ ...p, _source: 'teacher' }));
    const s = (staffs || []).map(p => ({ ...p, _source: 'staff' }));
    return [...t, ...s];
  }, [teachers, staffs]);

  const visibleView = props.embeddedView === 'structure' ? 'organogram' : props.embeddedView === 'assignment' ? 'assignment' : activeView;
  const structurePeople = useMemo(() => allPeople.filter(person => {
    const query = structureSearch.trim().toLowerCase();
    const position = getCurrentPositionValue(person, classes);
    const positionLabel = flatPositionOptions.find(option => option.value === position)?.label || position;
    const unit = ORGANOGRAM.find(node => node.key === position || node.children.some(child => child.key === position));
    return !query || String(person.name || person.nama || '').toLowerCase().includes(query) || getPersonId(person).toLowerCase().includes(query) || positionLabel.toLowerCase().includes(query) || Boolean(unit?.title.toLowerCase().includes(query));
  }), [allPeople, structureSearch, flatPositionOptions, classes]);
  const structureTeachers = structurePeople.filter(person => person._source === 'teacher');
  const structureStaffs = structurePeople.filter(person => person._source === 'staff');
  const hiddenStructureUnits = Array.isArray(appSettings?.hiddenStructureUnits)
    ? appSettings.hiddenStructureUnits.filter(key => ORGANOGRAM.some(node => node.key === key))
    : [];
  const hiddenNodes = ORGANOGRAM.filter(node => hiddenStructureUnits.includes(node.key));
  const visibleNodes = ORGANOGRAM.filter(node => {
    if (hiddenStructureUnits.includes(node.key)) return false;
    const roleKeys = [node.key, ...node.children.map(child => child.key)];
    const count = roleKeys.reduce((sum, roleKey) => sum + getStaffForRoleKey(structureTeachers, structureStaffs, roleKey, classes).length, 0);
    if (structureFilter === 'filled' && count === 0) return false;
    if (structureFilter === 'vacant' && count > 0) return false;
    const query = structureSearch.trim().toLowerCase();
    return !query || count > 0 || node.title.toLowerCase().includes(query) || node.children.some(child => child.title.toLowerCase().includes(query));
  });
  const visibleCustomRoleKeys = customRoleKeys.filter(key => {
    const memberCount = getStaffForRoleKey(structureTeachers, structureStaffs, key, classes).length;
    if (structureFilter === 'filled' && memberCount === 0) return false;
    if (structureFilter === 'vacant' && memberCount > 0) return false;
    if (!structureSearch.trim()) return true;
    const label = String(rolePermissions[key]?.__label || key.replace('custom_', '')).toLowerCase();
    return label.includes(structureSearch.trim().toLowerCase()) || memberCount > 0;
  });

  const saveHiddenStructureUnits = async (nextKeys, actionLabel) => {
    setStructureError('');
    if (!isSuperAdminRole?.(currentUser?.role) || !currentUser?.authToken || typeof saveDatabaseNow !== 'function' || typeof setAppSettings !== 'function' || (typeof ensureDatabaseReadyForWrite === 'function' && !ensureDatabaseReadyForWrite(actionLabel))) {
      setStructureError('Sesi atau database belum siap. Masuk ulang atau muat ulang halaman, lalu coba lagi.');
      return;
    }
    setIsSavingUnit(true);
    try {
      const nextSettings = { ...(appSettings || {}), hiddenStructureUnits: nextKeys };
      await saveDatabaseNow({ appSettings: nextSettings }, actionLabel);
      setAppSettings(nextSettings);
      if (actionLabel === 'menampilkan unit struktur') { setStructureFilter('all'); setStructureSearch(''); }
      showNotification?.(actionLabel === 'menyembunyikan unit struktur' ? 'Unit disembunyikan dari Struktur. Jabatan dan hak aksesnya tetap tersedia.' : 'Unit kembali tampil di Struktur.', 'success');
    } catch (error) {
      setStructureError(error.message || 'Gagal menyimpan tampilan Struktur.');
    } finally {
      setIsSavingUnit(false);
    }
  };

  const handleHideStructureUnit = key => {
    if (isSavingUnit) return;
    const node = ORGANOGRAM.find(item => item.key === key);
    if (!node) return;
    const roleKeys = [node.key, ...node.children.map(child => child.key)];
    if (allPeople.some(person => roleKeys.includes(getRoleCategory(person, classes)))) {
      setStructureError('Unit masih memiliki personel. Lepas penugasan mereka sebelum menyembunyikan unit.');
      return;
    }
    saveHiddenStructureUnits([...hiddenStructureUnits, key], 'menyembunyikan unit struktur');
  };

  const assignedCount = useMemo(() => allPeople.filter(person => {
    const position = getCurrentPositionValue(person, classes);
    return position !== 'guru' && position !== 'karyawan';
  }).length, [allPeople, classes]);

  const filteredPeople = useMemo(() => {
    return allPeople.filter(p => {
      const matchSearch = !search ||
        (p.name || p.nama || '').toLowerCase().includes(search.toLowerCase()) ||
        getPersonId(p).toLowerCase().includes(search.toLowerCase());
      const cat = getRoleCategory(p, classes);
      const matchRole = filterRole === 'semua' || cat === filterRole;
      return matchSearch && matchRole;
    });
  }, [allPeople, search, filterRole, classes]);

  const paginatedPeople = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredPeople.slice(start, start + itemsPerPage);
  }, [filteredPeople, currentPage, itemsPerPage]);

  // Open modal for direct editing of a person
  const handleOpenEditRole = (person) => {
    setAssignmentError('');
    setEditingPerson(person);
    setSelectedPersonId(getCompositePersonKey(person));
    setSelectedPosition(getCurrentPositionValue(person, classes));
    setModalOpen(true);
  };

  // Open modal from "+ Tugaskan" button
  const handleQuickAssignFromOrg = (defaultPositionValue) => {
    setAssignmentError('');
    setSelectedPosition(defaultPositionValue || 'guru');
    setEditingPerson(null);
    setSelectedPersonId('');
    setModalOpen(true);
  };

  // Save Role / Position assignment
  const handleSaveRole = async () => {
    setAssignmentError('');
    const editorRole = normalizeUserRole(currentUser?.role);
    const editorPermission = rolePermissions?.[editorRole]?.manajemen_role;
    if (!['admin', 'superadmin'].includes(editorRole) && editorPermission !== 'edit') {
      setAssignmentError('Akun ini hanya dapat melihat jabatan. Minta hak edit kepada administrator.');
      showNotification('Akun ini hanya dapat melihat jabatan. Minta hak edit kepada administrator.', 'warning');
      return;
    }
    const targetPerson = editingPerson || allPeople.find(p => getCompositePersonKey(p) === selectedPersonId);
    if (!targetPerson) {
      setAssignmentError('Pilih guru atau staf terlebih dahulu.');
      showNotification('Silakan pilih personel staf/guru terlebih dahulu.', 'warning');
      return;
    }

    const selectedOpt = flatPositionOptions.find(opt => opt.value === selectedPosition);
    if (!selectedOpt) {
      setAssignmentError('Pilih jabatan yang tersedia.');
      showNotification('Silakan pilih jabatan yang valid.', 'warning');
      return;
    }

    if (!currentUser?.authToken || typeof saveDatabaseNow !== 'function' || (typeof ensureDatabaseReadyForWrite === 'function' && !ensureDatabaseReadyForWrite('menetapkan jabatan'))) {
      setAssignmentError('Sesi atau database belum siap. Masuk ulang atau muat ulang halaman, lalu coba lagi.');
      return;
    }
    setIsSaving(true);

    let changes = {
      role: selectedOpt.role,
      division: selectedOpt.division,
      subrole: selectedOpt.subrole
    };

    if (selectedPosition.startsWith('custom_')) {
      changes = {
        role: selectedPosition,
        division: '',
        subrole: selectedPosition
      };
    }

    try {
      const targetKey = getPersonId(targetPerson);
      const isTargetStaff = targetPerson._source === 'staff';
      const matchingPeople = (isTargetStaff ? staffs : teachers).filter(person => getPersonId(person) === targetKey);
      if (!targetKey || matchingPeople.length !== 1) throw new Error('Identitas personel tidak unik atau tidak ditemukan. Muat ulang data sebelum mengubah jabatan.');

      let nextTeachers = teachers || [];
      let nextStaffs = staffs || [];

      if (!isTargetStaff) {
        nextTeachers = (teachers || []).map(t =>
          getPersonId(t) === targetKey ? { ...t, ...changes } : t
        );
        await saveDatabaseNow({ teachers: nextTeachers }, 'memperbarui jabatan guru');
        setTeachers?.(nextTeachers);
      } else {
        nextStaffs = (staffs || []).map(s =>
          getPersonId(s) === targetKey ? { ...s, ...changes } : s
        );
        await saveDatabaseNow({ staffs: nextStaffs }, 'memperbarui jabatan staf');
        setStaffs?.(nextStaffs);
      }

      // Sync auth snapshot sekali saja dengan data terbaru
      const authSynced = syncAuthSnapshotNow ? await syncAuthSnapshotNow(adminUser, nextTeachers, nextStaffs, 'sync role assignment') : false;
      showNotification(authSynced === false
        ? `Jabatan ${targetPerson.name || targetPerson.nama} tersimpan, tetapi sinkronisasi akun login gagal. Ulangi sinkronisasi akun.`
        : `Jabatan ${targetPerson.name || targetPerson.nama} berhasil diperbarui menjadi ${selectedOpt.label}.`, authSynced === false ? 'warning' : 'success');
      setModalOpen(false);
      setEditingPerson(null);
    } catch (err) {
      console.error('Error saving role:', err);
      setAssignmentError(err.message || 'Gagal menyimpan perubahan jabatan.');
      showNotification(`Gagal menyimpan perubahan jabatan: ${err.message}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Reset Person back to default (Guru Biasa / Karyawan Umum)
  const handleExecuteResetPosition = async () => {
    if (!resetConfirmPerson) return;
    setAssignmentError('');
    const editorRole = normalizeUserRole(currentUser?.role);
    const editorPermission = rolePermissions?.[editorRole]?.manajemen_role;
    if (!['admin', 'superadmin'].includes(editorRole) && editorPermission !== 'edit') {
      setAssignmentError('Akun ini hanya dapat melihat jabatan. Minta hak edit kepada administrator.');
      showNotification('Akun ini hanya dapat melihat jabatan. Minta hak edit kepada administrator.', 'warning');
      return;
    }
    if (getCurrentPositionValue(resetConfirmPerson, classes) === 'walikelas' && resetConfirmPerson.subrole !== 'walikelas') {
      setAssignmentError('Wali Kelas ditetapkan melalui Data Kelas. Ubah wali kelas di sana.');
      showNotification('Jabatan Wali Kelas berasal dari penetapan wali pada Data Kelas. Ubah wali kelas di sana untuk melepas jabatan ini.', 'warning');
      return;
    }
    if (!currentUser?.authToken || typeof saveDatabaseNow !== 'function' || (typeof ensureDatabaseReadyForWrite === 'function' && !ensureDatabaseReadyForWrite('melepas jabatan'))) {
      setAssignmentError('Sesi atau database belum siap. Masuk ulang atau muat ulang halaman, lalu coba lagi.');
      return;
    }
    setIsSaving(true);

    const isTargetStaff = resetConfirmPerson._source === 'staff';
    const targetKey = getPersonId(resetConfirmPerson);

    const defaultChanges = isTargetStaff
      ? { role: 'karyawan', division: '', subrole: '' }
      : { role: 'guru', division: '', subrole: '' };

    try {
      const matchingPeople = (isTargetStaff ? staffs : teachers).filter(person => getPersonId(person) === targetKey);
      if (!targetKey || matchingPeople.length !== 1) throw new Error('Identitas personel tidak unik atau tidak ditemukan. Muat ulang data sebelum melepas jabatan.');
      let nextTeachers = teachers || [];
      let nextStaffs = staffs || [];

      if (!isTargetStaff) {
        nextTeachers = (teachers || []).map(t =>
          getPersonId(t) === targetKey ? { ...t, ...defaultChanges } : t
        );
        await saveDatabaseNow({ teachers: nextTeachers }, 'reset jabatan guru');
        setTeachers?.(nextTeachers);
      } else {
        nextStaffs = (staffs || []).map(s =>
          getPersonId(s) === targetKey ? { ...s, ...defaultChanges } : s
        );
        await saveDatabaseNow({ staffs: nextStaffs }, 'reset jabatan staf');
        setStaffs?.(nextStaffs);
      }

      // Sync auth snapshot sekali saja
      const authSynced = syncAuthSnapshotNow ? await syncAuthSnapshotNow(adminUser, nextTeachers, nextStaffs, 'sync role reset') : false;
      showNotification(authSynced === false
        ? `Jabatan ${resetConfirmPerson.name || resetConfirmPerson.nama} dilepas, tetapi sinkronisasi akun login gagal. Ulangi sinkronisasi akun.`
        : `Jabatan khusus ${resetConfirmPerson.name || resetConfirmPerson.nama} dilepas. Akun tetap ada di Personel sebagai guru/staf biasa.`, authSynced === false ? 'warning' : 'success');
      setResetConfirmPerson(null);
    } catch (err) {
      setAssignmentError(err.message || 'Gagal melepas jabatan.');
      showNotification(`Gagal melepas jabatan: ${err.message}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const activeRole = normalizeUserRole(currentUser?.role);
  const isSuper = (typeof isSuperAdminRole === 'function' ? isSuperAdminRole(activeRole) : activeRole === 'admin') || activeRole === 'admin' || activeRole === 'superadmin';
  const rolePerm = rolePermissions?.[activeRole]?.manajemen_role;
  const isAllowed = isSuper || (rolePerm && rolePerm !== 'none' && rolePerm !== 'nonaktif');

  if (!isAllowed) {
    return (
      <div className="bg-white border border-slate-200 rounded-[var(--ui-radius-card)] p-10 text-center max-w-md mx-auto mt-10 shadow-sm">
        <AlertCircle size={40} className="mx-auto text-slate-300 mb-3" />
        <h3 className="text-base font-black text-slate-700">Akses Terbatas</h3>
        <p className="text-sm text-slate-400 mt-1">Halaman Struktur & Jabatan hanya dapat diakses oleh Administrator atau akun yang diberikan izin.</p>
      </div>
    );
  }

  const selectedOptPreview = flatPositionOptions.find(opt => opt.value === selectedPosition) || { label: 'Guru Biasa', desc: 'Pengajar reguler' };

  return (
    <div className="space-y-5 w-full animate-in fade-in duration-200">
      
      {/* Header with Navigation Tabs */}
      {!props.hideHeader ? (
        <PageHeader
          title="Jabatan Pengguna"
          description="Tetapkan jabatan untuk guru dan staf, lalu kelola jabatan kustom dari Hak Akses."
          icon={Shield}
          tabs={setActiveTab ? [
            { id: "konfigurasi_sistem", label: "Ringkasan", icon: LayoutDashboard },
            { id: "hak_akses", label: "Hak Akses Jabatan", icon: ShieldCheck },
            { id: "manajemen_role", label: "Jabatan Pengguna", icon: Shield },
            { id: "pengaturanuser", label: "Akun Pengguna", icon: Key },
            { id: "status_password", label: "Log Ganti Password", icon: KeyRound },
            { id: "audit_log", label: "Audit Log & Aktivitas", icon: History }
          ] : [
            { id: 'organogram', label: 'Bagan Struktur Sekolah', icon: Building2 },
            { id: 'assignment', label: 'Daftar Penugasan Jabatan', icon: UserCog },
          ]}
          activeTab={setActiveTab ? (activeTab || "manajemen_role") : activeView}
          onTabChange={setActiveTab || setActiveView}
          customButtons={
            <Button
              type="button"
              onClick={() => handleQuickAssignFromOrg('waka_kurikulum')}
              className="text-xs font-bold gap-1.5 shadow-xs cursor-pointer"
            >
              <UserPlus size={14} /> Tetapkan Jabatan
            </Button>
          }
        />
      ) : !props.embeddedView ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-1">
          <div>
            <h3 className="text-sm font-black text-slate-800 tracking-tight">Jabatan Pengguna</h3>
            <p className="text-xs text-slate-500 font-medium">Tetapkan jabatan untuk guru dan staf.</p>
          </div>
          <Button
            type="button"
            onClick={() => handleQuickAssignFromOrg('waka_kurikulum')}
            className="text-xs font-bold gap-1.5 shadow-xs cursor-pointer self-start sm:self-auto"
          >
            <UserPlus size={14} /> Tetapkan Jabatan
          </Button>
        </div>
      ) : null}

      {!props.embeddedView && <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-600">Ingin menambah atau menghapus <strong>jenis jabatan</strong>? Kelola jabatan kustom di Hak Akses. Tombol Tetapkan Jabatan hanya memilih pengguna untuk jabatan yang sudah ada.</p>
        {(props.onManageCustomPosition || (!props.hideHeader && setActiveTab)) && (
          <Button type="button" size="sm" variant="outline" onClick={() => props.onManageCustomPosition ? props.onManageCustomPosition() : setActiveTab('hak_akses')} className="shrink-0 text-xs font-bold">
            Kelola Jabatan Kustom
          </Button>
        )}
      </div>}

      {/* Sub-view Switcher Toggle */}
      {!props.embeddedView && <div className="bg-white p-1.5 rounded-xl border border-slate-200/80 shadow-xs flex items-center justify-between gap-3 flex-wrap">
        <div className="flex w-full p-1 bg-slate-100/90 rounded-[var(--ui-radius-control)] border border-slate-200/70 shadow-2xs sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveView('organogram')}
            className={`flex min-w-0 flex-1 items-center justify-center gap-2 px-2.5 py-2 rounded-[var(--ui-radius-small)] text-[11px] font-bold transition-all cursor-pointer sm:flex-none sm:px-3.5 sm:text-xs ${
              activeView === 'organogram'
                ? 'bg-white text-slate-800 shadow-xs border border-slate-200/70'
                : 'text-slate-500 hover:text-slate-800 hover:bg-white/60'
            }`}
          >
            <Building2 size={14} />
            <span className="truncate">Struktur Sekolah</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('assignment')}
            className={`flex min-w-0 flex-1 items-center justify-center gap-2 px-2.5 py-2 rounded-[var(--ui-radius-small)] text-[11px] font-bold transition-all cursor-pointer sm:flex-none sm:px-3.5 sm:text-xs ${
              activeView === 'assignment'
                ? 'bg-white text-slate-800 shadow-xs border border-slate-200/70'
                : 'text-slate-500 hover:text-slate-800 hover:bg-white/60'
            }`}
          >
            <UserCog size={14} />
            <span className="truncate">Daftar Personel</span>
          </button>
        </div>
      </div>}

      {!props.embeddedView && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-[var(--ui-radius-card)] border border-sky-200 bg-sky-50 p-3.5">
          <Users size={19} className="shrink-0 text-sky-700" />
          <div><p className="text-[11px] text-sky-800">Guru & staf</p><p className="text-lg font-bold text-slate-800">{allPeople.length}</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-[var(--ui-radius-card)] border border-violet-200 bg-violet-50 p-3.5">
          <ShieldCheck size={19} className="shrink-0 text-violet-700" />
          <div><p className="text-[11px] text-violet-800">Memegang jabatan</p><p className="text-lg font-bold text-slate-800">{assignedCount}</p></div>
        </div>
        <div className="col-span-2 flex items-center gap-3 rounded-[var(--ui-radius-card)] border border-amber-200 bg-amber-50 p-3.5 sm:col-span-1">
          <Building2 size={19} className="shrink-0 text-amber-700" />
          <div><p className="text-[11px] text-amber-800">Unit organisasi</p><p className="text-lg font-bold text-slate-800">{ORGANOGRAM.length + (customRoleKeys.length ? 1 : 0)}</p></div>
        </div>
      </div>}
      {!props.embeddedView && <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-600"><Info size={15} className="mt-0.5 shrink-0 text-sky-700" />Penugasan jabatan dapat membuka akses modul sesuai izin role yang berlaku.</p>}

      {/* VIEW 1: ORGANOGRAM BAGAN */}
      {visibleView === 'organogram' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-white p-3 sm:flex-row">
            <div className="relative flex-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={structureSearch} onChange={event => setStructureSearch(event.target.value)} placeholder="Cari unit, jabatan, nama, atau kode..." aria-label="Cari struktur jabatan" className="h-10 w-full rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs focus:border-[var(--ui-primary)] focus:outline-none" /></div>
            <UISelect value={structureFilter} onChange={event => setStructureFilter(event.target.value)} className="w-full text-xs sm:w-44"><option value="all">Semua unit</option><option value="filled">Ada anggota</option><option value="vacant">Belum ada anggota</option></UISelect>
          </div>
          {structureError && <p role="alert" className="rounded-[var(--ui-radius-control)] border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{structureError}</p>}
          {hiddenNodes.length > 0 && <details className="rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-white p-3 text-xs"><summary className="cursor-pointer font-semibold text-slate-700">Unit disembunyikan ({hiddenNodes.length})</summary><div className="mt-3 flex flex-wrap gap-2">{hiddenNodes.map(node => <Button key={node.key} type="button" size="sm" variant="outline" disabled={isSavingUnit} onClick={() => saveHiddenStructureUnits(hiddenStructureUnits.filter(key => key !== node.key), 'menampilkan unit struktur')}><Eye size={13} /> Tampilkan {node.title}</Button>)}</div></details>}
          <p className="text-xs text-slate-500">{visibleNodes.length + (visibleCustomRoleKeys.length > 0 ? 1 : 0)} unit tampil. Unit bawaan yang kosong dapat disembunyikan dari Struktur; jabatan dan hak aksesnya tetap ada.</p>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleNodes.map(node => (
            <OrgCard
              key={node.key}
              node={node}
              teachers={structureTeachers}
              staffs={structureStaffs}
              classes={classes}
              onQuickAssign={handleQuickAssignFromOrg}
              onEditPerson={handleOpenEditRole}
              onResetPerson={setResetConfirmPerson}
              onHideUnit={isSuperAdminRole?.(currentUser?.role) ? handleHideStructureUnit : undefined}
              expandForSearch={Boolean(structureSearch.trim())}
            />
          ))}
          {visibleCustomRoleKeys.length > 0 && (
            <OrgCard
              key="custom_roles_group"
              node={{
                key: '__custom_roles__',
                hideHead: true,
                title: 'Role Kustom',
                icon: Sparkles,
                gradient: 'from-indigo-900 via-slate-900 to-slate-900',
                badgeTone: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                avatarTone: 'bg-indigo-600 text-white',
                description: 'Daftar personel pada jabatan kustom buatan administrator.',
                defaultAssignValue: customRoleKeys[0],
                children: visibleCustomRoleKeys.map(ck => ({
                  key: ck,
                  title: rolePermissions[ck]?.__label || ck.replace('custom_', ''),
                  badge: 'Kustom',
                  assignValue: ck
                }))
              }}
              teachers={structureTeachers}
              staffs={structureStaffs}
              classes={classes}
              onQuickAssign={handleQuickAssignFromOrg}
              onEditPerson={handleOpenEditRole}
              onResetPerson={setResetConfirmPerson}
              expandForSearch={Boolean(structureSearch.trim())}
            />
          )}
          </div>
          {visibleNodes.length === 0 && visibleCustomRoleKeys.length === 0 && <p className="rounded-[var(--ui-radius-card)] border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">Tidak ada unit yang sesuai. Ubah pencarian atau filter.</p>}
        </div>
      )}

      {/* VIEW 2: DAFTAR TABEL PENUGASAN */}
      {visibleView === 'assignment' && (
        <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div><h3 className="text-sm font-bold text-slate-800">Penugasan personel</h3><p className="mt-0.5 text-xs text-slate-500">{allPeople.length} guru dan staf · {assignedCount} memegang jabatan khusus</p></div>
            <div className="flex flex-wrap gap-2">
              {props.onManageCustomPosition && <Button type="button" variant="outline" onClick={props.onManageCustomPosition} className="text-xs font-semibold"><ShieldCheck size={14} /> Buat jenis jabatan</Button>}
              <Button type="button" onClick={() => handleQuickAssignFromOrg('guru')} className="text-xs font-semibold"><UserPlus size={14} /> Tetapkan jabatan</Button>
            </div>
          </div>
          
          {/* Toolbar Search & Filter */}
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative flex-1 w-full">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama atau kode guru/staf..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-small)] text-xs font-semibold focus:outline-none focus:bg-white focus:ring-2 focus:ring-[var(--ui-primary)]/20 transition-all text-slate-800"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <UISelect
                value={filterRole}
                onChange={e => setFilterRole(e.target.value)}
                className="w-full sm:w-56 text-xs"
                placeholder="Filter Jabatan..."
              >
                <option value="semua">Semua Jabatan</option>
                {flatPositionOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </UISelect>

            </div>
          </div>

          {/* Table of Personnel */}
          <div className="space-y-2 md:hidden">
            {paginatedPeople.length === 0 ? (
              <p className="rounded-[var(--ui-radius-small)] border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">Tidak ada personel yang sesuai dengan pencarian.</p>
            ) : paginatedPeople.map(person => {
              const position = getCurrentPositionValue(person, classes);
              const positionLabel = flatPositionOptions.find(option => option.value === position)?.label || position;
              const hasSpecialPosition = position !== 'guru' && position !== 'karyawan';
              return (
                <div key={getCompositePersonKey(person)} className="rounded-[var(--ui-radius-small)] border border-slate-200 bg-white p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-800">{person.name || person.nama}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{person._source === 'staff' ? 'Staf' : 'Guru'} · {getPersonId(person)}</p>
                    </div>
                    <span className="max-w-[45%] truncate rounded-[var(--ui-radius-pill)] bg-violet-50 px-2 py-1 text-[10px] font-semibold text-violet-800">{positionLabel}</span>
                  </div>
                  <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                    <Button size="sm" variant="outline" onClick={() => handleOpenEditRole(person)} className="flex-1 justify-center text-xs"><Edit2 size={13} /> Ubah</Button>
                    {hasSpecialPosition && <Button size="sm" variant="ghost" onClick={() => setResetConfirmPerson(person)} className="flex-1 justify-center text-xs text-rose-700"><RotateCcw size={13} /> Lepas</Button>}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="hidden overflow-x-auto rounded-[var(--ui-radius-small)] border border-slate-200/80 md:block">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50/90 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200/80">
                <tr>
                  <th className="px-3 py-2.5 text-center w-12">No</th>
                  <th className="px-3 py-2.5 w-16 text-center">Kode</th>
                  <th className="px-4 py-2.5">Nama Guru / Staf</th>
                  <th className="px-3 py-2.5 text-center">Kategori</th>
                  <th className="px-4 py-2.5">Jabatan Struktural Saat Ini</th>
                  <th className="px-4 py-2.5 text-right w-36">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {paginatedPeople.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 bg-slate-50/30">
                      <Users size={32} className="mx-auto mb-2 opacity-30" />
                      <p className="font-bold">Tidak ada staf ditemukan</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Coba ubah kata kunci pencarian atau filter jabatan.</p>
                    </td>
                  </tr>
                ) : (
                  paginatedPeople.map((person, idx) => {
                    const rowNumber = (currentPage - 1) * itemsPerPage + idx + 1;
                    const currentPosVal = getCurrentPositionValue(person, classes);
                    const currentOpt = flatPositionOptions.find(opt => opt.value === currentPosVal) || { label: 'Guru Biasa' };
                    const isStaff = person._source === 'staff';
                    const hasSpecialPosition = currentPosVal !== 'guru' && currentPosVal !== 'karyawan';

                    return (
                      <tr key={getCompositePersonKey(person)} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-3 py-2.5 text-center text-slate-400 font-bold">{rowNumber}</td>
                        <td className="px-3 py-2.5 text-center font-mono font-black text-slate-700">
                          <span className="px-2 py-0.5 bg-slate-100 rounded text-[11px] border border-slate-200/60">{getPersonId(person)}</span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <div className={`w-7 h-7 rounded-[var(--ui-radius-small)] flex items-center justify-center font-black text-xs shrink-0 ${
                              isStaff ? 'bg-teal-100 text-teal-800' : 'bg-slate-100 text-slate-800'
                            }`}>
                              {(person.name || person.nama || '?')[0].toUpperCase()}
                            </div>
                            <span className="font-extrabold text-slate-800">{person.name || person.nama}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className={`px-2 py-0.5 rounded-[var(--ui-radius-pill)] text-[10px] font-bold ${
                            isStaff ? 'bg-teal-50 text-teal-700 border border-teal-200' : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}>
                            {isStaff ? 'Karyawan' : 'Guru'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-pill)] text-[11px] font-black border ${
                            hasSpecialPosition 
                              ? 'bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] border-[var(--ui-primary)]/30' 
                              : 'bg-slate-100 text-slate-600 border-slate-200/60'
                          }`}>
                            {hasSpecialPosition && <Sparkles size={11} className="text-[var(--ui-primary)] shrink-0" />}
                            <span>{currentOpt.label}</span>
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenEditRole(person)}
                              className="h-7 px-2 text-xs font-bold gap-1 cursor-pointer"
                              title="Ubah Jabatan"
                            >
                              <Edit2 size={12} /> Ubah
                            </Button>
                            {hasSpecialPosition && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setResetConfirmPerson(person)}
                                className="h-7 px-2 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Lepas Jabatan (Kembali ke Biasa)"
                              >
                                <RotateCcw size={12} /> Lepas
                              </Button>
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

          <PaginationControls
            currentPage={currentPage}
            totalItems={filteredPeople.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={setItemsPerPage}
            pageSizeOptions={[10, 20]}
          />

        </div>
      )}

      {/* MODAL: TUGASKAN / UBAH JABATAN */}
      {modalOpen && (
        <Modal
          isOpen={true}
          onClose={() => { setModalOpen(false); setEditingPerson(null); }}
          title={editingPerson ? `Ubah Jabatan: ${editingPerson.name || editingPerson.nama}` : "Tugaskan Staf ke Jabatan"}
        >
          <div className="p-5 space-y-4 max-w-md w-full">
            
            {/* Person Picker */}
            <div>
              <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                1. Pilih Guru / Karyawan
              </label>
              {editingPerson ? (
                <div className="p-3 rounded-[var(--ui-radius-small)] bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-black text-slate-800">{editingPerson.name || editingPerson.nama}</p>
                    <p className="text-[10px] text-slate-500 font-mono mt-0.5">Kode/ID: {getPersonId(editingPerson)} ({editingPerson._source === 'staff' ? 'Karyawan' : 'Guru'})</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setEditingPerson(null); setSelectedPersonId(''); setAssignmentError(''); }}
                    className="text-[11px] font-bold text-[var(--ui-primary)] hover:underline cursor-pointer"
                  >
                    Ganti Orang
                  </button>
                </div>
              ) : (
                <UISelect
                  value={selectedPersonId}
                  onChange={e => setSelectedPersonId(e.target.value)}
                  className="w-full text-xs font-bold"
                  placeholder="-- Pilih Guru atau Karyawan --"
                >
                  <optgroup label="Daftar Guru Pengajar">
                    {teachers.map(t => (
                      <option key={`teacher_${t.code || t.id}`} value={`teacher:${getPersonId(t)}`}>
                        [Guru {t.code}] {t.name || t.nama}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Daftar Staf Karyawan">
                    {staffs.map(s => (
                      <option key={`staff_${s.code || s.staff_code || s.id}`} value={`staff:${getPersonId(s)}`}>
                        [Staf {s.code || s.staff_code}] {s.name || s.nama}
                      </option>
                    ))}
                  </optgroup>
                </UISelect>
              )}
            </div>

            {/* Position Picker */}
            <div>
              <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                2. Pilih Jabatan Baru
              </label>
              <UISelect
                value={selectedPosition}
                onChange={e => setSelectedPosition(e.target.value)}
                className="w-full text-xs font-bold"
              >
                {positionGroups.map(grp => (
                  <optgroup key={grp.groupLabel} label={grp.groupLabel}>
                    {grp.options.map(opt => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </UISelect>
            </div>

            {/* Position Preview Card */}
            <div className="p-3.5 rounded-[var(--ui-radius-small)] bg-slate-50 border border-slate-200 text-slate-800 space-y-1">
              <p className="text-[11px] font-bold text-[var(--ui-primary)] uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles size={13} className="text-[var(--ui-primary)]" />
                <span>Jabatan Terpilih: <b>{selectedOptPreview.label}</b></span>
              </p>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                {selectedOptPreview.desc || "Personel akan mendapatkan akses menu sesuai dengan jabatan ini."}
              </p>
            </div>

            {/* Action Buttons */}
            {assignmentError && <p role="alert" className="rounded-[var(--ui-radius-control)] border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{assignmentError}</p>}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="ghost"
                onClick={() => { setModalOpen(false); setEditingPerson(null); }}
                disabled={isSaving}
                className="text-xs cursor-pointer"
              >
                Batal
              </Button>
              <Button
                type="button"
                onClick={handleSaveRole}
                disabled={isSaving}
                className="text-xs font-black gap-1.5 cursor-pointer"
              >
                {isSaving ? "Menyimpan..." : "Simpan Penugasan"}
              </Button>
            </div>

          </div>
        </Modal>
      )}

      {/* MODAL KONFIRMASI LEPAS JABATAN */}
      {resetConfirmPerson && (
        <Modal
          isOpen={true}
          onClose={() => setResetConfirmPerson(null)}
          title="Konfirmasi Lepas Jabatan"
        >
          <div className="p-5 space-y-4 max-w-sm w-full text-center">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto shadow-2xs">
              <RotateCcw size={22} />
            </div>
            
            <div>
              <h4 className="text-sm font-black text-slate-800">Lepas dari Jabatan Khusus?</h4>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Jabatan khusus <strong>{resetConfirmPerson.name || resetConfirmPerson.nama}</strong> akan dilepas. Akunnya tetap aktif sebagai <strong>{resetConfirmPerson._source === 'staff' ? 'staf biasa' : 'guru biasa'}</strong>.
              </p>
            </div>

            {assignmentError && <p role="alert" className="rounded-[var(--ui-radius-control)] border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{assignmentError}</p>}
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setResetConfirmPerson(null)}
                disabled={isSaving}
                className="text-xs cursor-pointer"
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleExecuteResetPosition}
                disabled={isSaving}
                className="text-xs font-bold text-rose-600 border-rose-300 hover:bg-rose-50 cursor-pointer"
              >
                {isSaving ? "Memproses..." : "Ya, Lepas Jabatan"}
              </Button>
            </div>
          </div>
        </Modal>
      )}

    </div>
  );
}
