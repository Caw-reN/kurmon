import { useState, useMemo, useEffect } from 'react';
import { Button, Modal, UISelect } from '../../../components/ui.jsx';
import { PaginationControls } from '../../../components/ui/PaginationControls.jsx';
import { useAppStore } from '../../../store/useAppStore.js';
import { useDataStore } from '../../../store/useDataStore.js';
import { 
  Users, ShieldCheck, Key, History, Shield, Edit2, Search, Activity, Trash2, CheckCircle2, Building2, 
  BookOpen, Briefcase, GraduationCap, Copy, Check, KeyRound, AlertTriangle, LayoutDashboard,
  ArrowUp, ArrowDown, ArrowUpDown, Lock
} from '../../../components/ui/publicIconComponents.js';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import { hashPassword } from '../../../utils/auth.js';
import { resetUserPasswordViaServer } from '../../../utils/authApi.js';
import { getRoleKeyLabel, normalizeUserRole } from '../../../utils/constants.js';

export default function TabPengaturanUser(props) {
  const normalizeText = (value) => String(value ?? "").trim().replace(/\s+/g, "").toLowerCase();
  const sameText = (a, b) => normalizeText(a) === normalizeText(b);
  const matchesAccount = (record, user) => Boolean(normalizeText(user.code)) && sameText(record.code || record.staff_code || record.id, user.code);

  const { 
    teachers = [], 
    staffs = [], 
    setTeachers, 
    setStaffs, 
    adminUser, 
    openModal, 
    appSettings, 
    currentUser, 
    handleDelete, 
    saveDatabaseNow, 
    showNotification, 
    syncAuthSnapshotNow, 
    activeTab, 
    setActiveTab, 
    students = [], 
    setStudents 
  } = props;

  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('semua');
  const [filterSource, setFilterSource] = useState('semua'); // 'semua' | 'guru' | 'karyawan'
  const [filterPasswordStatus, setFilterPasswordStatus] = useState('semua'); // 'semua' | 'changed' | 'default'
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [sortBy, setSortBy] = useState('code');
  const [sortDirection, setSortDirection] = useState('asc');
  const [updatingAccountIds, setUpdatingAccountIds] = useState(new Set());

  const storeRolePermissions = useAppStore((state) => state.rolePermissions);
  const rolePermissions = useMemo(() => props.rolePermissions || storeRolePermissions || {}, [props.rolePermissions, storeRolePermissions]);
  const customRoleKeys = useMemo(() => Object.keys(rolePermissions || {}).filter(k => k.startsWith('custom_')), [rolePermissions]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterRole, filterSource, filterPasswordStatus, sortBy, sortDirection]);

  const toggleSort = (key) => {
    if (sortBy === key) setSortDirection(direction => direction === 'asc' ? 'desc' : 'asc');
    else { setSortBy(key); setSortDirection('asc'); }
  };

  const sortableHeader = (key, label, align = 'left') => {
    const Icon = sortBy === key ? (sortDirection === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
    return <button type="button" onClick={() => toggleSort(key)} aria-label={`Urutkan ${label} ${sortBy === key && sortDirection === 'asc' ? 'menurun' : 'menaik'}`} className={`inline-flex w-full items-center gap-1.5 rounded-[var(--ui-radius-small)] py-1 hover:text-[var(--ui-primary)] focus-visible:outline-2 focus-visible:outline-[var(--ui-primary)] ${align === 'center' ? 'justify-center' : 'justify-start'}`}>
      <span>{label}</span><Icon size={12} aria-hidden="true" />
    </button>;
  };

  // Admin Direct Reset Password Modal
  const [resetModalUser, setResetModalUser] = useState(null);
  const [manualPassword, setManualPassword] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [copiedPass, setCopiedPass] = useState(false);

  // Merge all users into normalized format
  const allUsers = useMemo(() => {
    const teacherRows = (teachers || []).map(t => {
      const role = normalizeUserRole(t.role || 'guru');
      return {
        ...t,
        _source: 'teachers',
        sourceLabel: 'Guru',
        code: String(t.code || t.id || '').trim(),
        name: t.name || t.nama || 'Tanpa Nama',
        role: role,
        division: t.division || '',
        subrole: t.subrole || '',
        mapel: t.subject || t.mapel || t.type || '-',
        hasChangedPassword: Boolean(t.hasChangedPassword),
        passwordChangedAt: t.passwordChangedAt || null
      };
    });

    const staffRows = (staffs || []).map(s => {
      let role = String(s.role || '').toLowerCase().trim();
      const div = String(s.division || s.divisi || '').toLowerCase();
      if (!role || role === 'guru') {
        if (div.includes('tata usaha') || div.includes('tu') || div.includes('bendahara') || div.includes('administrasi')) {
          role = 'tu';
        } else {
          role = 'karyawan';
        }
      }
      return {
        ...s,
        _source: 'staffs',
        sourceLabel: 'Karyawan',
        code: String(s.code || s.staff_code || s.id || '').trim(),
        name: s.name || s.nama || 'Tanpa Nama',
        role: role,
        division: s.division || s.divisi || '',
        subrole: s.subrole || '',
        mapel: s.division || s.divisi || 'Staf Umum',
        hasChangedPassword: Boolean(s.hasChangedPassword),
        passwordChangedAt: s.passwordChangedAt || null
      };
    });

    return [...teacherRows, ...staffRows];
  }, [teachers, staffs]);

  // Filtered users
  const filteredUsers = useMemo(() => {
    const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' });
    const sortValue = user => {
      if (sortBy === 'name') return user.name;
      if (sortBy === 'source') return user.sourceLabel;
      if (sortBy === 'role') {
        const roleKey = user.subrole || (user.role === 'waka' && user.division ? `waka_${user.division}` : user.role);
        return rolePermissions?.[roleKey]?.__label || getRoleKeyLabel(roleKey).label || roleKey;
      }
      if (sortBy === 'password') return user.hasChangedPassword ? 'Sudah Ganti' : 'Perlu Ganti';
      if (sortBy === 'account') return user.isActive !== false ? 'Aktif' : 'Nonaktif';
      return user.code;
    };
    return allUsers.filter(user => {
      // Search match
      const query = normalizeText(search);
      const matchSearch = !query || 
        normalizeText(user.code).includes(query) ||
        normalizeText(user.name).includes(query) ||
        normalizeText(user.role).includes(query) ||
        normalizeText(user.division).includes(query) ||
        normalizeText(user.subrole).includes(query) ||
        normalizeText(user.mapel).includes(query);

      // Role filter
      let matchRole = true;
      if (filterRole !== 'semua') {
        if (filterRole === 'waka') matchRole = user.role === 'waka' || user.role.startsWith('waka_');
        else if (filterRole === 'kepsek') matchRole = user.role === 'kepsek';
        else if (filterRole === 'tu') matchRole = user.role === 'tu' || user.subrole?.includes('tu') || user.subrole === 'bendahara';
        else if (filterRole === 'bpbk') matchRole = user.subrole === 'bpbk' || user.role === 'bpbk';
        else if (filterRole === 'pembina_osis') matchRole = user.subrole === 'pembina_osis';
        else if (filterRole === 'guru') matchRole = user.role === 'guru' && !user.subrole;
        else if (filterRole === 'karyawan') matchRole = user.role === 'karyawan' && !user.subrole;
        else if (filterRole.startsWith('custom_')) matchRole = user.role === filterRole || user.subrole === filterRole;
      }

      // Source filter
      let matchSource = true;
      if (filterSource === 'guru') matchSource = user._source === 'teachers';
      if (filterSource === 'karyawan') matchSource = user._source === 'staffs';

      // Password status filter
      let matchPass = true;
      if (filterPasswordStatus === 'changed') matchPass = Boolean(user.hasChangedPassword);
      if (filterPasswordStatus === 'default') matchPass = !user.hasChangedPassword;

      return matchSearch && matchRole && matchSource && matchPass;
    }).sort((a, b) => {
      const primary = collator.compare(String(sortValue(a) || ''), String(sortValue(b) || ''));
      if (primary) return sortDirection === 'asc' ? primary : -primary;
      return collator.compare(String(a.code || ''), String(b.code || '')) || collator.compare(a._source, b._source);
    });
  }, [allUsers, search, filterRole, filterSource, filterPasswordStatus, sortBy, sortDirection, rolePermissions]);

  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredUsers.slice(start, start + itemsPerPage);
  }, [filteredUsers, currentPage, itemsPerPage]);

  // Statistics counts
  const stats = useMemo(() => {
    let admin = 1;
    let kepsek = 0;
    let waka = 0;
    let guru = 0;
    let tu = 0;
    let karyawan = 0;
    let defaultPasswordCount = 0;
    let defaultGuruCount = 0;
    let defaultStaffCount = 0;
    let changedPasswordCount = 0;

    allUsers.forEach(u => {
      if (u.role === 'kepsek') kepsek++;
      else if (u.role === 'waka') waka++;
      else if (u.role === 'tu' || u.subrole?.includes('tu') || u.subrole === 'bendahara') tu++;
      else if (u._source === 'staffs' || u.role === 'karyawan') karyawan++;
      else guru++;

      if (u.hasChangedPassword) {
        changedPasswordCount++;
      } else {
        defaultPasswordCount++;
        if (u._source === 'staffs') defaultStaffCount++;
        else defaultGuruCount++;
      }
    });

    const totalManaged = allUsers.length;
    const safePercent = totalManaged > 0 ? Math.round((changedPasswordCount / totalManaged) * 100) : 100;

    return {
      admin,
      kepsek,
      waka,
      guru,
      tu,
      karyawan,
      total: allUsers.length + 1,
      defaultPasswordCount,
      defaultGuruCount,
      defaultStaffCount,
      changedPasswordCount,
      safePercent,
    };
  }, [allUsers]);

  const [copiedDefaultList, setCopiedDefaultList] = useState(false);
  const [togglingForcePolicy, setTogglingForcePolicy] = useState(false);
  const forceChangeDefaultPassword = Boolean(appSettings?.forceChangeDefaultPassword);

  const handleToggleForceDefaultPassword = async () => {
    if (togglingForcePolicy) return;
    const nextValue = !forceChangeDefaultPassword;
    setTogglingForcePolicy(true);
    try {
      const nextAppSettings = { ...(appSettings || {}), forceChangeDefaultPassword: nextValue };
      await saveDatabaseNow?.(
        { appSettings: nextAppSettings },
        nextValue ? 'Mengaktifkan wajib ganti sandi default saat login' : 'Menonaktifkan wajib ganti sandi default saat login'
      );
      useDataStore.getState().setAppSettings?.(nextAppSettings);
      useAppStore.getState().setAppSettings?.(nextAppSettings);
      showNotification?.(
        nextValue
          ? 'Kebijakan aktif: akun sandi default wajib mengganti sandi saat login berikutnya.'
          : 'Kebijakan wajib ganti sandi default dinonaktifkan (pengguna bisa memilih Nanti Saja).',
        'success'
      );
    } catch {
      showNotification?.('Gagal memperbarui kebijakan ganti sandi default.', 'error');
    } finally {
      setTogglingForcePolicy(false);
    }
  };

  const handleCopyDefaultPasswordUsers = async () => {
    const list = allUsers.filter((u) => !u.hasChangedPassword);
    if (list.length === 0) {
      showNotification('Semua akun sudah mengganti sandi default.', 'success');
      return;
    }
    const header = `Daftar Akun Belum Ganti Password Default (${list.length} akun):`;
    const lines = list.map((u, idx) => `${idx + 1}. [${u.code}] ${u.name} (${u._source === 'staffs' ? 'Staf' : 'Guru'})`);
    const text = [header, ...lines].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDefaultList(true);
      showNotification(`Daftar ${list.length} akun sandi default disalin ke clipboard.`, 'success');
      window.setTimeout(() => setCopiedDefaultList(false), 2500);
    } catch {
      showNotification('Gagal menyalin daftar ke clipboard.', 'error');
    }
  };

  // Handle Toggle Status (Disable/Enable Account)
  const handleToggleStatus = async (user) => {
    if (user.id === 'admin' || user._source === 'admin') {
      showNotification("Status Admin Utama tidak dapat dinonaktifkan.", "error");
      return;
    }
    const currentStatus = user.isActive !== false;
    const newStatus = !currentStatus;
    const isTeacher = user._source === 'teachers';
    const isStaff = user._source === 'staffs';
    const matches = (isTeacher ? teachers : isStaff ? staffs : []).filter(record => matchesAccount(record, user));
    if (matches.length !== 1) {
      showNotification(`Identitas akun ${user.name} tidak unik atau tidak ditemukan. Periksa kode pengguna.`, 'error');
      return;
    }
    const accountId = `${user._source}:${user.code}`;
    if (updatingAccountIds.has(accountId)) return;
    setUpdatingAccountIds(previous => new Set(previous).add(accountId));

    try {
      if (isTeacher) {
        const updated = teachers.map(t => matchesAccount(t, user) ? { ...t, isActive: newStatus } : t);
        await saveDatabaseNow({ teachers: updated }, `Mengubah status guru ${user.name}`);
        setTeachers(updated);
        const synced = await syncAuthSnapshotNow?.(adminUser, updated, staffs, 'sinkronisasi status guru');
        showNotification(synced === false ? `Status ${user.name} tersimpan, tetapi sinkronisasi akun login gagal.` : `Akun ${user.name} berhasil ${newStatus ? 'diaktifkan' : 'dinonaktifkan'}.`, synced === false ? 'warning' : 'success');
      } else if (isStaff) {
        const updated = staffs.map(t => matchesAccount(t, user) ? { ...t, isActive: newStatus } : t);
        await saveDatabaseNow({ staffs: updated }, `Mengubah status staf ${user.name}`);
        setStaffs(updated);
        const synced = await syncAuthSnapshotNow?.(adminUser, teachers, updated, 'sinkronisasi status staf');
        showNotification(synced === false ? `Status ${user.name} tersimpan, tetapi sinkronisasi akun login gagal.` : `Akun ${user.name} berhasil ${newStatus ? 'diaktifkan' : 'dinonaktifkan'}.`, synced === false ? 'warning' : 'success');
      }
    } catch (error) {
      console.error('Gagal mengubah status akun:', error);
      showNotification(`Gagal mengubah status akun ${user.name}.`, 'error');
    } finally {
      setUpdatingAccountIds(previous => {
        const next = new Set(previous);
        next.delete(accountId);
        return next;
      });
    }
  };

  // Direct Admin Password Reset
  const handleDirectPasswordReset = async () => {
    if (!resetModalUser) return;
    const cleanPass = String(manualPassword || '').trim();
    if (!cleanPass) {
      showNotification('Kata sandi tidak boleh kosong.', 'warning');
      return;
    }

    setIsResetting(true);
    try {
      const nextHash = await hashPassword(cleanPass);
      const isTeacher = resetModalUser._source === 'teachers';
      const matches = (isTeacher ? teachers : staffs).filter(record => matchesAccount(record, resetModalUser));
      if (matches.length !== 1) throw new Error('Identitas akun tidak unik atau tidak ditemukan');
      await resetUserPasswordViaServer({ userId: resetModalUser.code, category: isTeacher ? 'guru' : 'karyawan', newPassword: cleanPass, sessionId: currentUser?.sessionId });

      if (isTeacher) {
        const nextTeachers = (teachers || []).map(t => 
          matchesAccount(t, resetModalUser) ? { ...t, password: nextHash, hasChangedPassword: false, passwordChangedAt: new Date().toISOString() } : t
        );
        if (setTeachers) setTeachers(nextTeachers);
      } else {
        const nextStaffs = (staffs || []).map(s => 
          matchesAccount(s, resetModalUser) ? { ...s, password: nextHash, hasChangedPassword: false, passwordChangedAt: new Date().toISOString() } : s
        );
        if (setStaffs) setStaffs(nextStaffs);
      }

      showNotification(`Password untuk ${resetModalUser.name} berhasil diubah.`, 'success');
      setResetModalUser(null);
      setManualPassword('');
    } catch (err) {
      showNotification('Gagal mengubah password.', 'error');
    } finally {
      setIsResetting(false);
    }
  };

  const generateRandomPassword = () => {
    const chars = "abcdefghjkmnpqrstuvwxyz23456789";
    let gen = "";
    for (let i = 0; i < 6; i++) {
      gen += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setManualPassword(gen);
  };

  return (
    <div className="space-y-5 w-full animate-in fade-in duration-200 relative pb-16">
      
      {/* Page Header */}
      {!props.hideHeader ? (
        <PageHeader
          title="Pengaturan Akun Pengguna"
          description="Kelola akun login SuperAdmin, Pendidik (Guru), dan Tenaga Kependidikan (Staf TU/Karyawan)."
          icon={Users}
          tabs={[
            { id: "konfigurasi_sistem", label: "Ringkasan", icon: LayoutDashboard },
            { id: "hak_akses", label: "Hak Akses & Role", icon: ShieldCheck },
            { id: "manajemen_role", label: "Struktur & Jabatan", icon: Shield },
            { id: "pengaturanuser", label: "Akun Pengguna", icon: Key },
            { id: "status_password", label: "Log Ganti Password", icon: KeyRound },
            { id: "audit_log", label: "Audit Log & Aktivitas", icon: History }
          ]}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          customButtons={
            <div className="flex items-center gap-2">
              <Button
                type="button"
                onClick={() => openModal("guru", "add")}
                className="text-xs font-bold gap-1.5 shadow-xs"
              >
                + Tambah Guru
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => openModal("karyawan", "add")}
                className="text-xs font-bold gap-1.5 bg-white shadow-xs"
              >
                + Tambah Staf
              </Button>
            </div>
          }
        />
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-2">
          <div>
            <h3 className="text-sm font-black text-slate-800 tracking-tight">Manajemen Akun Guru & Staf</h3>
            <p className="text-xs text-slate-500 font-medium">Kelola akun login SuperAdmin, Pendidik (Guru), dan Tenaga Kependidikan (Staf TU/Karyawan).</p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button
              type="button"
              onClick={() => openModal("guru", "add")}
              className="text-xs font-bold gap-1.5 shadow-xs cursor-pointer"
            >
              + Tambah Guru
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => openModal("karyawan", "add")}
              className="text-xs font-bold gap-1.5 bg-white shadow-xs cursor-pointer"
            >
              + Tambah Staf
            </Button>
          </div>
        </div>
      )}

      {/* TOP SECTION: SUPERADMIN PROFILE & KPI SUMMARY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* SuperAdmin Card */}
        <div className="lg:col-span-4 bg-slate-900 rounded-[var(--ui-radius-card)] p-4 text-white shadow-sm flex items-center justify-between border border-slate-800 relative overflow-hidden">
          <div className="flex items-center gap-3.5 relative z-10 min-w-0">
            <div className="w-12 h-12 rounded-[var(--ui-radius-small)] bg-white/10 border border-white/20 flex items-center justify-center shrink-0 shadow-xs">
              <Shield size={22} className="text-white" />
            </div>
            <div className="min-w-0">
              <span className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                SuperAdmin
              </span>
              <h3 className="text-sm font-black text-white truncate mt-1 leading-tight">
                {adminUser?.name || "Administrator"}
              </h3>
              <p className="text-[11px] text-white/70 font-mono">
                Username: @{adminUser?.username || "admin"}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => openModal("admin", "edit", adminUser)}
            className="text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20 shrink-0 gap-1"
          >
            Ubah
          </Button>
        </div>

        {/* KPI Roles Summary Grid */}
        <div className="lg:col-span-8 grid grid-cols-3 sm:grid-cols-6 gap-2.5">
          
          {/* Admin */}
          <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-3 shadow-xs flex flex-col justify-between">
            <div className="w-7 h-7 rounded-[var(--ui-radius-small)] bg-purple-50 text-purple-700 flex items-center justify-center mb-1">
              <Shield size={14} />
            </div>
            <div>
              <p className="text-lg font-black text-slate-800 leading-none">{stats.admin}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">Admin</p>
            </div>
          </div>

          {/* Kepsek */}
          <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-3 shadow-xs flex flex-col justify-between">
            <div className="w-7 h-7 rounded-[var(--ui-radius-small)] bg-indigo-50 text-indigo-700 flex items-center justify-center mb-1">
              <Building2 size={14} />
            </div>
            <div>
              <p className="text-lg font-black text-slate-800 leading-none">{stats.kepsek}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">Kepsek</p>
            </div>
          </div>

          {/* Waka */}
          <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-3 shadow-xs flex flex-col justify-between">
            <div className="w-7 h-7 rounded-[var(--ui-radius-small)] bg-amber-50 text-amber-700 flex items-center justify-center mb-1">
              </div>
            <div>
              <p className="text-lg font-black text-slate-800 leading-none">{stats.waka}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">Waka</p>
            </div>
          </div>

          {/* Guru */}
          <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-3 shadow-xs flex flex-col justify-between">
            <div className="w-7 h-7 rounded-[var(--ui-radius-small)] bg-emerald-50 text-emerald-700 flex items-center justify-center mb-1">
              <BookOpen size={14} />
            </div>
            <div>
              <p className="text-lg font-black text-slate-800 leading-none">{stats.guru}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">Guru</p>
            </div>
          </div>

          {/* TU */}
          <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-3 shadow-xs flex flex-col justify-between">
            <div className="w-7 h-7 rounded-[var(--ui-radius-small)] bg-cyan-50 text-cyan-700 flex items-center justify-center mb-1">
              <GraduationCap size={14} />
            </div>
            <div>
              <p className="text-lg font-black text-slate-800 leading-none">{stats.tu}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">TU</p>
            </div>
          </div>

          {/* Karyawan */}
          <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-3 shadow-xs flex flex-col justify-between">
            <div className="w-7 h-7 rounded-[var(--ui-radius-small)] bg-slate-100 text-slate-700 flex items-center justify-center mb-1">
              <Briefcase size={14} />
            </div>
            <div>
              <p className="text-lg font-black text-slate-800 leading-none">{stats.karyawan}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">Staf</p>
            </div>
          </div>

        </div>
      </div>

      {/* SECURITY MONITOR: AKUN DENGAN PASSWORD DEFAULT */}
      <div
        className={`rounded-[var(--ui-radius-card)] border p-3.5 sm:p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
          stats.defaultPasswordCount > 0
            ? 'bg-amber-50/75 border-amber-200/80'
            : 'bg-emerald-50/75 border-emerald-200/80'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-[var(--ui-radius-small)] flex items-center justify-center shrink-0 ${
              stats.defaultPasswordCount > 0
                ? 'bg-amber-100 text-amber-700'
                : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            {stats.defaultPasswordCount > 0 ? <KeyRound size={17} /> : <CheckCircle2 size={17} />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs sm:text-sm font-black text-slate-900 leading-tight">
                {stats.defaultPasswordCount > 0
                  ? `${stats.defaultPasswordCount} Akun Masih Menggunakan Sandi Default`
                  : 'Seluruh Akun Guru & Staf Sudah Mengganti Sandi'}
              </p>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-[var(--ui-radius-small)] text-[10px] font-black border ${
                  stats.defaultPasswordCount > 0
                    ? 'bg-amber-100/80 text-amber-800 border-amber-300/70'
                    : 'bg-emerald-100/80 text-emerald-800 border-emerald-300/70'
                }`}
              >
                {stats.safePercent}% Aman
              </span>
            </div>
            <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
              {stats.defaultPasswordCount > 0
                ? `${stats.defaultGuruCount} Guru dan ${stats.defaultStaffCount} Staf belum mengganti sandi bawaan. Ingatkan pengguna untuk memperbarui sandi demi keamanan akun.`
                : `${stats.changedPasswordCount} akun aktif terverifikasi menggunakan sandi pribadi.`}
            </p>
          </div>
        </div>

        {stats.defaultPasswordCount > 0 && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant={filterPasswordStatus === 'default' ? 'primary' : 'outline'}
              onClick={() => setFilterPasswordStatus((prev) => (prev === 'default' ? 'semua' : 'default'))}
              className="text-xs font-bold gap-1.5"
            >
              <KeyRound size={13} />
              <span>{filterPasswordStatus === 'default' ? 'Tampilkan Semua' : 'Filter Sandi Default'}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={forceChangeDefaultPassword ? 'primary' : 'outline'}
              disabled={togglingForcePolicy}
              onClick={handleToggleForceDefaultPassword}
              className="text-xs font-bold gap-1.5"
              title="Wajibkan semua akun bersandi default untuk mengganti sandi saat login"
            >
              <Lock size={13} />
              <span>{forceChangeDefaultPassword ? 'Wajib Ganti: Aktif' : 'Wajibkan Ganti Sandi'}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleCopyDefaultPasswordUsers}
              className="text-xs font-bold gap-1.5 bg-white"
            >
              {copiedDefaultList ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedDefaultList ? 'Tersalin' : 'Salin Daftar'}</span>
            </Button>
          </div>
        )}
      </div>

      {/* USER LIST DATATABLE */}
      <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-4 sm:p-5 shadow-xs space-y-4">
        
        {/* Toolbar: Search + Filters */}
        <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
          <div className="relative flex-1 w-full">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama, kode user, role, atau mapel..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-small)] text-xs font-semibold focus:outline-none focus:bg-white focus:ring-2 focus:ring-[var(--ui-primary)]/20 transition-all"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            {/* Filter Category */}
            <UISelect
              value={filterSource}
              onChange={e => setFilterSource(e.target.value)}
              className="text-xs w-36"
            >
              <option value="semua">Semua Akun</option>
              <option value="guru">Hanya Guru</option>
              <option value="karyawan">Hanya Karyawan</option>
            </UISelect>

            {/* Filter Role */}
            <UISelect
              value={filterRole}
              onChange={e => setFilterRole(e.target.value)}
              className="text-xs w-40"
            >
              <option value="semua">Semua Role</option>
              <option value="kepsek">Kepala Sekolah</option>
              <option value="waka">Waka (Semua)</option>
              <option value="tu">Tata Usaha (TU)</option>
              <option value="bpbk">Guru BP/BK</option>
              <option value="pembina_osis">Pembina OSIS</option>
              <option value="guru">Guru Pengajar</option>
              <option value="karyawan">Staf / Karyawan</option>
              {customRoleKeys.map(ck => (
                <option key={ck} value={ck}>
                  {rolePermissions?.[ck]?.__label || ck.replace('custom_', '')} (Kustom)
                </option>
              ))}
            </UISelect>

            {/* Filter Password Status */}
            <UISelect
              value={filterPasswordStatus}
              onChange={e => setFilterPasswordStatus(e.target.value)}
              className="text-xs w-40"
            >
              <option value="semua">Semua Status Sandi</option>
              <option value="changed">Sudah Ganti Sandi</option>
              <option value="default">Perlu Ganti Sandi</option>
            </UISelect>
          </div>
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <UISelect value={sortBy} onChange={event => { setSortBy(event.target.value); setSortDirection('asc'); }} className="min-w-0 flex-1 text-xs" aria-label="Urutkan pengguna berdasarkan">
            <option value="code">Urutkan: Kode</option>
            <option value="name">Urutkan: Nama</option>
            <option value="source">Urutkan: Kategori</option>
            <option value="role">Urutkan: Role</option>
            <option value="password">Urutkan: Status Sandi</option>
            <option value="account">Urutkan: Status Akun</option>
          </UISelect>
          <Button type="button" size="sm" variant="outline" onClick={() => setSortDirection(direction => direction === 'asc' ? 'desc' : 'asc')} aria-label={sortDirection === 'asc' ? 'Urutan menaik, ubah ke menurun' : 'Urutan menurun, ubah ke menaik'}>
            {sortDirection === 'asc' ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
          </Button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-[var(--ui-radius-small)] border border-slate-200/80">
          <div className="space-y-2 p-3 md:hidden">
            {paginatedUsers.length === 0 ? <p className="py-6 text-center text-xs text-slate-500">Tidak ada pengguna yang cocok.</p> : paginatedUsers.map(user => {
              const isStaff = user._source === 'staffs';
              const roleKey = user.subrole || (user.role === 'waka' && user.division ? `waka_${user.division}` : user.role);
              const roleLabel = rolePermissions?.[roleKey]?.__label || getRoleKeyLabel(roleKey).label;
              const isCurrentSession = currentUser?.code && sameText(currentUser.code, user.code);
              return <div key={`${user._source}_${user.code}`} className="rounded-[var(--ui-radius-control)] border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-bold text-slate-800">{user.name}</p><p className="text-[11px] text-slate-500">{user.code} · {isStaff ? 'Staf' : 'Guru'} · {roleLabel}</p></div><span className={`rounded-[var(--ui-radius-small)] px-2 py-1 text-[10px] font-bold ${user.isActive !== false ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{user.isActive !== false ? 'Aktif' : 'Nonaktif'}</span></div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => openModal(isStaff ? 'karyawan' : 'guru', 'edit', user)}>Edit</Button>
                  <Button size="sm" variant="outline" onClick={() => props.onResetPasswordUser?.(user)}>Reset sandi</Button>
                  {!isCurrentSession && <Button size="sm" variant="outline" disabled={updatingAccountIds.has(`${user._source}:${user.code}`)} onClick={() => handleToggleStatus(user)}>{user.isActive !== false ? 'Nonaktifkan' : 'Aktifkan'}</Button>}
                </div>
              </div>;
            })}
          </div>
          <table className="hidden w-full text-left border-collapse text-xs md:table">
            <thead className="bg-slate-50/90 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200/80">
              <tr>
                <th className="px-3 py-2.5 text-center w-12">No</th>
                <th className="px-3 py-2.5 w-16 text-center" aria-sort={sortBy === 'code' ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'}>{sortableHeader('code', 'Kode', 'center')}</th>
                <th className="px-4 py-2.5" aria-sort={sortBy === 'name' ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'}>{sortableHeader('name', 'Nama Pengguna')}</th>
                <th className="px-3 py-2.5 text-center" aria-sort={sortBy === 'source' ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'}>{sortableHeader('source', 'Kategori', 'center')}</th>
                <th className="px-4 py-2.5" aria-sort={sortBy === 'role' ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'}>{sortableHeader('role', 'Role / Hak Akses')}</th>
                <th className="px-3 py-2.5 text-center" aria-sort={sortBy === 'password' ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'}>{sortableHeader('password', 'Status Sandi', 'center')}</th>
                <th className="px-3 py-2.5 text-center" aria-sort={sortBy === 'account' ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'}>{sortableHeader('account', 'Status Akun', 'center')}</th>
                <th className="px-4 py-2.5 text-right w-36">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {paginatedUsers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 bg-slate-50/30">
                    <Search size={32} className="mx-auto mb-2 opacity-30" />
                    <p className="font-bold">Tidak ada pengguna yang cocok</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Coba sesuaikan kata kunci pencarian atau filter.</p>
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((user, idx) => {
                  const rowNumber = (currentPage - 1) * itemsPerPage + idx + 1;
                  const isCurrentSession = currentUser?.code && sameText(currentUser.code, user.code);
                  const isStaff = user._source === 'staffs';
                  const roleKeyForLabel = user.subrole || (user.role === 'waka' && user.division ? `waka_${user.division}` : user.role);
                  const customRoleDisplayLabel = roleKeyForLabel?.startsWith('custom_') ? rolePermissions?.[roleKeyForLabel]?.__label : null;
                  const roleLabel = customRoleDisplayLabel ? { label: customRoleDisplayLabel } : getRoleKeyLabel(roleKeyForLabel);

                  return (
                    <tr key={`${user._source}_${user.code}`} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-3 py-2.5 text-center text-slate-400 font-bold">{rowNumber}</td>
                      
                      {/* Code */}
                      <td className="px-3 py-2.5 text-center font-mono font-black text-slate-700">
                        <span className="px-2 py-0.5 bg-slate-100 rounded text-[11px]">{user.code}</span>
                      </td>

                      {/* Name & Mapel / Divisi */}
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                            isStaff ? 'bg-cyan-100 text-cyan-800' : 'bg-indigo-100 text-indigo-800'
                          }`}>
                            {(user.name || '?')[0].toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-extrabold text-slate-800 truncate">{user.name}</p>
                            <p className="text-[10px] text-slate-400 font-medium truncate">
                              {user.mapel && user.mapel !== '-' ? user.mapel : (isStaff ? 'Tenaga Kependidikan' : 'Guru Pengajar')}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Source Badge */}
                      <td className="px-3 py-2.5 text-center">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          isStaff ? 'bg-cyan-50 text-cyan-700 border border-cyan-200' : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        }`}>
                          {user.sourceLabel}
                        </span>
                      </td>

                      {/* Role Badge */}
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                          user.role === 'kepsek' ? 'bg-indigo-50 text-indigo-800 border-indigo-200' :
                          user.role === 'waka' ? 'bg-amber-50 text-amber-800 border-amber-200' :
                          user.role === 'tu' ? 'bg-cyan-50 text-cyan-800 border-cyan-200' :
                          isStaff ? 'bg-slate-100 text-slate-700 border-slate-200' :
                          'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}>
                          <Shield size={10} />
                          <span>{roleLabel.label || user.role}</span>
                        </span>
                      </td>

                      {/* Status Sandi Badge */}
                      <td className="px-3 py-2.5 text-center">
                        {user.hasChangedPassword ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60 shadow-2xs">
                            <CheckCircle2 size={11} className="text-emerald-500" /> Sudah Ganti
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200/60 shadow-2xs">
                            <AlertTriangle size={11} className="text-amber-500" /> Perlu Ganti
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-3 py-2.5 text-center">
                        {isCurrentSession ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black bg-amber-50 text-amber-700 border border-amber-200 uppercase">
                            <Activity size={10} /> Sesi Anda
                          </span>
                        ) : user.id === 'admin' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">
                            Aktif
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(user)}
                            disabled={updatingAccountIds.has(`${user._source}:${user.code}`)}
                            aria-label={`${user.isActive !== false ? 'Nonaktifkan' : 'Aktifkan'} akun ${user.name}`}
                            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none ${user.isActive !== false ? 'bg-emerald-500' : 'bg-slate-300'}`}
                            title={user.isActive !== false ? "Nonaktifkan Akun" : "Aktifkan Akun"}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${user.isActive !== false ? 'translate-x-4' : 'translate-x-1'}`}
                            />
                          </button>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Edit User */}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openModal(isStaff ? 'karyawan' : 'guru', "edit", user)}
                            className="h-7 px-2 text-xs font-bold text-slate-600 hover:text-indigo-600"
                            title="Edit Data User"
                          >
                            <Edit2 size={12} />
                          </Button>

                          {/* Direct Password Reset */}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              if (props.onResetPasswordUser) {
                                props.onResetPasswordUser(user);
                                return;
                              }
                              setResetModalUser(user);
                              setManualPassword('');
                              setCopiedPass(false);
                            }}
                            className="h-7 px-2 text-xs font-bold text-slate-600 hover:text-amber-600"
                            title="Ganti / Reset Password User"
                          >
                            <Key size={12} />
                          </Button>

                          {/* Delete User */}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDelete(isStaff ? 'Karyawan' : 'guru', user.code)}
                            disabled={!!isCurrentSession}
                            className={`h-7 px-2 text-xs font-bold ${
                              isCurrentSession 
                                ? 'text-slate-300 cursor-not-allowed' 
                                : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                            }`}
                            title={isCurrentSession ? "Tidak dapat menghapus sesi sendiri" : "Hapus Akun"}
                          >
                            <Trash2 size={12} />
                          </Button>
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
          totalItems={filteredUsers.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={setItemsPerPage}
          pageSizeOptions={[10, 20]}
        />

      </div>

      {/* MODAL: DIRECT PASSWORD RESET BY ADMIN */}
      {resetModalUser && (
        <Modal
          isOpen={true}
          onClose={() => setResetModalUser(null)}
          title={`Ganti Password: ${resetModalUser.name}`}
        >
          <div className="p-5 space-y-4 max-w-md w-full">
            
            {/* User Info Banner */}
            <div className="p-3 rounded-[var(--ui-radius-small)] bg-slate-50 border border-slate-200 flex items-center gap-3">
              <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-indigo-100 text-indigo-800 font-black flex items-center justify-center shrink-0 text-sm">
                {(resetModalUser.name || '?')[0].toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-800 truncate">{resetModalUser.name}</p>
                <p className="text-[10px] text-slate-500 font-mono">
                  Kode: {resetModalUser.code} ({resetModalUser.sourceLabel})
                </p>
              </div>
            </div>

            {/* Password Input & Generator */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-black text-slate-700 uppercase tracking-wider">
                  Kata Sandi Baru
                </label>
                <button
                  type="button"
                  onClick={generateRandomPassword}
                  className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                >
                  Acak Sandi
                </button>
              </div>
              
              <div className="relative">
                <input
                  type="text"
                  placeholder="Masukkan kata sandi baru..."
                  value={manualPassword}
                  onChange={e => setManualPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] text-xs font-mono font-bold focus:outline-none focus:bg-white focus:ring-2 focus:ring-[var(--ui-primary)]/20 pr-10"
                />
                {manualPassword && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(manualPassword);
                      setCopiedPass(true);
                      setTimeout(() => setCopiedPass(false), 2000);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 p-1 cursor-pointer"
                    title="Salin password"
                  >
                    {copiedPass ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                  </button>
                )}
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Password akan di-hash secara aman dan langsung dapat digunakan oleh user untuk login.
              </p>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setResetModalUser(null)}
                disabled={isResetting}
                className="text-xs"
              >
                Batal
              </Button>
              <Button
                type="button"
                onClick={handleDirectPasswordReset}
                disabled={isResetting || !manualPassword}
                className="text-xs font-black gap-1.5"
              >
                {isResetting ? "Menyimpan..." : "Simpan Password Baru"}
              </Button>
            </div>

          </div>
        </Modal>
      )}

    </div>
  );
}
