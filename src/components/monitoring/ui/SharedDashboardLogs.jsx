import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Loader2, ExternalLink, MessageCircle, Shield, Users, Clock, GraduationCap, AlertTriangle, Trophy, Search, Tv, CheckCircle2 } from 'lucide-react';
import { cn } from '../../../lib/utils.js';
import useFiturStore from '../../../store/monitoring/fiturStore.js';
import useAuthStore from '../../../store/monitoring/authStore.js';
import { useAppStore } from '../../../store/useAppStore.js';
import { useDataStore } from '../../../store/useDataStore.js';
import { getDatabaseSnapshot } from '../../../utils/dataSource.js';
import { CustomSelect } from '../../CustomSelect.jsx';
import SuperAdminAttendanceOverrideModal from '../../admin/SuperAdminAttendanceOverrideModal.jsx';

export const getClassBadge = (className) => {
  if (!className || className === '-') return 'bg-slate-100 text-slate-600 border-slate-200';
  const upper = String(className).toUpperCase().trim();

  if (upper.includes('TKJ') || upper.includes('TJKT')) {
    return 'bg-indigo-100/90 text-indigo-800 border-indigo-300 font-extrabold';
  }
  if (upper.includes('TKR') || upper.includes('TKRO') || upper.includes('OTOMOTIF')) {
    return 'bg-orange-100/90 text-orange-800 border-orange-300 font-extrabold';
  }
  if (upper.includes('MP') || upper.includes('MPLB') || upper.includes('OTKP') || upper.includes('PERKANTORAN')) {
    return 'bg-emerald-100/90 text-emerald-800 border-emerald-300 font-extrabold';
  }
  if (upper.includes('AK') || upper.includes('AKL') || upper.includes('AKUNTANSI')) {
    return 'bg-pink-100/90 text-pink-800 border-pink-300 font-extrabold';
  }
  if (upper.includes('RPL') || upper.includes('PPLG')) {
    return 'bg-cyan-100/90 text-cyan-800 border-cyan-300 font-extrabold';
  }
  if (upper.includes('DKV') || upper.includes('MM') || upper.includes('MULTIMEDIA')) {
    return 'bg-purple-100/90 text-purple-800 border-purple-300 font-extrabold';
  }
  if (upper.includes('PM') || upper.includes('BDP') || upper.includes('PEMASARAN')) {
    return 'bg-amber-100/90 text-amber-800 border-amber-300 font-extrabold';
  }
  if (upper.includes('TB') || upper.includes('BOGA')) {
    return 'bg-rose-100/90 text-rose-800 border-rose-300 font-extrabold';
  }
  if (upper.includes('BS') || upper.includes('BUSANA')) {
    return 'bg-fuchsia-100/90 text-fuchsia-800 border-fuchsia-300 font-extrabold';
  }

  return 'bg-indigo-100/90 text-indigo-800 border-indigo-300 font-extrabold';
};

export const SharedDashboardLogs = ({ onLogsFetched }) => {
  const { isFiturAktif } = useFiturStore();
  const { user } = useAuthStore();
  const isSiswa = user?.role === 'siswa';

  const [activeLogTab, setActiveLogTab] = useState(isSiswa ? 'kehadiran_siswa' : 'siswa_terlambat');
  const [dashLogs, setDashLogs] = useState(() => {
    try {
      const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
      const raw = localStorage.getItem('kurmon_shared_dash_logs') || sessionStorage.getItem('kurmon_shared_dash_logs');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed._cachedDate === todayStr && parsed.data) {
          return parsed.data;
        }
      }
    } catch {}
    return null;
  });
  const [logsLoading, setLogsLoading] = useState(() => {
    try {
      const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
      const raw = localStorage.getItem('kurmon_shared_dash_logs') || sessionStorage.getItem('kurmon_shared_dash_logs');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed._cachedDate === todayStr && parsed.data) {
          return false;
        }
      }
    } catch {}
    return true;
  });
  const [searchQuery, setSearchQuery] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [isMobileView, setIsMobileView] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const handleChange = (e) => {
      setIsMobileView(e.matches);
      setCurrentPage(1);
    };
    setIsMobileView(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const itemsPerPage = isMobileView ? 4 : 10;

  const [subFilter, setSubFilter] = useState('all');
  const [showSuperAdminModal, setShowSuperAdminModal] = useState(false);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeLogTab, searchQuery, subFilter]);

  useEffect(() => {
    setSubFilter('all');
  }, [activeLogTab]);

  useEffect(() => {
    if (dashLogs && onLogsFetched) {
      onLogsFetched(dashLogs);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Store fallbacks
  const storeAttendanceRecords = useAppStore(state => state.attendanceRecords) || [];
  const dataStoreTeachers = useDataStore(state => state.teachers);
  const appStoreTeachers = useAppStore(state => state.teachers);
  const snapshotTeachers = getDatabaseSnapshot()?.teachers || [];
  const storeTeachers = (dataStoreTeachers && dataStoreTeachers.length > 0) ? dataStoreTeachers : ((appStoreTeachers && appStoreTeachers.length > 0) ? appStoreTeachers : snapshotTeachers);

  const dataStoreStaffs = useDataStore(state => state.staffs) || [];
  const appStoreStaffs = useAppStore(state => state.staffs) || [];
  const snapshotStaffs = getDatabaseSnapshot()?.staffs || [];
  const storeStaffs = dataStoreStaffs.length > 0 ? dataStoreStaffs : (appStoreStaffs.length > 0 ? appStoreStaffs : snapshotStaffs);

  const dataStoreStudents = useDataStore(state => state.students) || [];
  const storeStudents = useAppStore(state => state.students) || [];
  const snapshotStudents = getDatabaseSnapshot()?.students || [];
  const allStudents = dataStoreStudents.length > 0 ? dataStoreStudents : (storeStudents.length > 0 ? storeStudents : snapshotStudents);

  const studentLookupMap = useMemo(() => {
    const nisMap = new Map();
    const nameMap = new Map();
    (allStudents || []).forEach(s => {
      const nis = String(s.nis || s.code || s.id || '').trim().toLowerCase();
      const name = String(s.name || s.nama || '').trim().toLowerCase();
      if (nis) {
        nisMap.set(nis, s);
        if (nis.length > 6) {
          nisMap.set(nis.slice(-8), s);
        }
      }
      if (name) nameMap.set(name, s);
    });

    // Perkaya lookup dari data log siswa yang sudah divalidasi backend
    (dashLogs?.hikvisionStudentToday || []).forEach(s => {
      const nis = String(s.canonical_nis || s.employee_id || s.nis || '').trim().toLowerCase();
      const name = String(s.student_name || s.name || '').trim().toLowerCase();
      const sObj = {
        nis: s.canonical_nis || s.employee_id || s.nis,
        name: s.student_name || s.name,
        kelas: s.class_name,
        class_name: s.class_name
      };
      if (nis && !nisMap.has(nis)) {
        nisMap.set(nis, sObj);
        if (nis.length > 6) {
          nisMap.set(nis.slice(-8), sObj);
        }
      }
      if (name && !nameMap.has(name)) {
        nameMap.set(name, sObj);
      }
    });

    return { nisMap, nameMap };
  }, [allStudents, dashLogs]);

  // Toggle check specifically for Student Dashboard
  const isVisibleForStudent = isFiturAktif('show_dashboard_logs_siswa') ?? true;

  const fetchLogs = useCallback(() => {
    const token = user?.authToken
      || JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken
      || JSON.parse(localStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;

    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    fetch('/api/dashboard/logs', { headers })
      .then(r => r.json())
      .then(res => {
        if (res && res.ok && res.data) {
          const payload = res.data;
          setDashLogs(payload);
          if (onLogsFetched) onLogsFetched(payload);
          try {
            const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
            const cacheVal = JSON.stringify({ _cachedDate: todayStr, data: payload });
            sessionStorage.setItem('kurmon_shared_dash_logs', cacheVal);
            localStorage.setItem('kurmon_shared_dash_logs', cacheVal);
          } catch {}
        }
      })
      .catch(() => { })
      .finally(() => setLogsLoading(false));
  }, [user?.authToken, onLogsFetched]);

  useEffect(() => {
    // Timeout batas maksimal 4 detik agar user tidak tertahan di loading screen
    const timer = setTimeout(() => {
      setLogsLoading(false);
    }, 4000);

    fetchLogs();
    const interval = setInterval(fetchLogs, 60000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [fetchLogs]);

  const fmtTime = (ts) => {
    // A5 FIX: Selalu gunakan timezone WIB agar jam tidak bergeser di browser luar WIB
    try {
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
        timeZone: 'Asia/Jakarta'
      }).format(new Date(ts));
    } catch { return '-'; }
  };

  const fmtDateOnly = (ts) => {
    try {
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit', month: 'short', year: 'numeric',
        timeZone: 'Asia/Jakarta'
      }).format(new Date(ts));
    } catch { return '-'; }
  };

  const todayStr = useMemo(() => {
    // Gunakan sv-SE locale dengan timezone Asia/Jakarta untuk format YYYY-MM-DD yang benar
    return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
  }, []);


  const dedupeFront = (arr) => {
    const seenId = new Set();
    // Dedup berdasarkan ID unik (employee_id/nis/username) atau nama yang dinormalisasi dengan resolusi canonical student
    const result = [];
    const sorted = [...arr].sort((a, b) => new Date(a.timestamp || a.created_at || a.date || 0) - new Date(b.timestamp || b.created_at || b.date || 0));

    for (const item of sorted) {
      const canonicalNis = String(item.canonical_nis || item.siswa_nis || '').trim().toLowerCase();
      const rawId = String(item.employee_id || item.nis || item.username || '').trim().toLowerCase();
      const normName = String(item.name || item.student_name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

      let idKey = canonicalNis;
      if (!idKey && rawId && studentLookupMap?.nisMap) {
        const stu = studentLookupMap.nisMap.get(rawId);
        if (stu?.nis) idKey = String(stu.nis).trim().toLowerCase();
      }
      if (!idKey && normName && studentLookupMap?.nameMap) {
        const stu = studentLookupMap.nameMap.get(normName);
        if (stu?.nis) idKey = String(stu.nis).trim().toLowerCase();
      }
      if (!idKey) {
        idKey = rawId || normName;
      }

      if (idKey) {
        if (seenId.has(idKey)) continue;
        seenId.add(idKey);
      }
      result.push(item);
    }
    return result;
  };



  const uniqueSiswaOptions = useMemo(() => {
    const defaultOption = { label: 'Semua Jurusan', value: 'all' };
    const majorSet = new Set();

    (allStudents || []).forEach(s => {
      let cls = String(s.class_name || s.kelas || '').trim().toUpperCase();
      if (cls && cls !== '-' && cls !== 'UNDEFINED' && cls !== 'NULL') {
        let major = cls.replace(/^(X|XI|XII|XIII)\s+/i, '').replace(/\s+\d+$/i, '').trim();
        if (major) majorSet.add(major);
      }
    });

    // Kumpulkan juga dari data log siswa yang sudah ditarik dari server
    const studentLogs = dashLogs?.hikvisionStudentToday || dashLogs?.recentLogs || [];
    studentLogs.forEach(s => {
      let cls = String(s.class_name || s.kelas || '').trim().toUpperCase();
      if (cls && cls !== '-' && cls !== 'UNDEFINED' && cls !== 'NULL' && cls !== 'SISWA') {
        let major = cls.replace(/^(X|XI|XII|XIII)\s+/i, '').replace(/\s+\d+$/i, '').trim();
        if (major) majorSet.add(major);
      }
    });

    const majorOptions = Array.from(majorSet).sort().map(m => ({ label: m, value: m }));
    return [defaultOption, ...majorOptions];
  }, [allStudents, dashLogs]);

  const guruKaryawanLogs = useMemo(() => {
    let logs = [];
    if ((dashLogs?.teacherLogs && dashLogs.teacherLogs.length > 0) || (dashLogs?.staffLogs && dashLogs.staffLogs.length > 0)) {
      logs = [...(dashLogs.teacherLogs || []), ...(dashLogs.staffLogs || [])].filter(item => {
        if (item.name?.toLowerCase().includes('rosyidah')) console.log("ROSYIDAH FOUND IN teacherLogs:", item);
        const logDate = item.timestamp || item.created_at || item.date || '';
        if (!logDate) return true;
        return new Date(logDate).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }) === todayStr;
      });
    } else {
      const recentGuruKaryawan = (dashLogs?.recentLogs || []).filter(item => {
        const type = String(item.true_person_type || item.role_type || item.person_type || '').toLowerCase();
        const empId = String(item.employee_id || item.username || item.nis || '');
        return type.includes('guru') || type.includes('karyawan') || empId.toUpperCase().startsWith('K');
      });
      if (recentGuruKaryawan.length > 0) {
        logs = recentGuruKaryawan.map(r => ({
          name: r.student_name || r.name || r.employee_id,
          username: r.employee_id,
          role_type: String(r.true_person_type || r.role_type || (String(r.employee_id).toUpperCase().startsWith('K') ? 'KARYAWAN' : 'GURU')).toUpperCase(),
          status: r.status || 'hadir',
          date: r.timestamp || r.created_at,
          created_at: r.timestamp || r.created_at
        }));
      }
    }

    // Selalu gabungkan dengan data manual (Piket/Aplikasi)
    const manualLogs = storeAttendanceRecords
      .filter(r => {
        const d = r.date ? String(r.date).slice(0, 10) : '';
        return d === todayStr;
      })
      .map(r => {
        const teacher = storeTeachers.find(t => t.code === r.teacherCode || t.username === r.teacherCode);
        return {
          name: teacher?.name || r.teacherCode || 'Guru / Karyawan',
          username: r.teacherCode,
          role_type: 'GURU',
          status: r.status || 'Hadir',
          date: r.date,
          created_at: r.date
        };
      });

    logs = [...logs, ...manualLogs];

    // Standarisasi role_type: jika terdaftar di storeTeachers (termasuk KS/Kepsek/Waka), wajib 'GURU'
    logs = logs.map(item => {
      const empId = String(item.employee_id || item.username || item.nis || '').trim().toLowerCase();
      const normName = String(item.name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const isTeacher = (storeTeachers || []).some(t => {
        const c = String(t.code || t.nip || t.id || t.username || '').trim().toLowerCase();
        const tn = String(t.name || t.nama || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        return (c && c === empId) || (normName && normName === tn);
      });
      if (isTeacher) {
        return { ...item, role_type: 'GURU', true_person_type: 'guru' };
      }
      return item;
    });

    // Validasi ketat: HANYA izinkan data yang valid.
    // Jika data berasal dari server yang sudah tervalidasi sebagai guru/karyawan, izinkan tampil.
    logs = logs.filter(item => {
      const empId = String(item.employee_id || item.username || item.nis || '').trim().toLowerCase();
      const normName = String(item.name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const type = String(item.true_person_type || item.role_type || '').toLowerCase();

      if (type.includes('guru') || type.includes('karyawan') || empId.toUpperCase().startsWith('K')) {
        return true;
      }

      const isTeacher = (storeTeachers || []).some(t => {
        const c = String(t.code || t.nip || t.id || t.username || '').trim().toLowerCase();
        const tn = String(t.name || t.nama || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        return (c && c === empId) || (normName && normName === tn);
      });
      const isStaff = (storeStaffs || []).some(s => {
        const c = String(s.code || s.nip || s.id || s.username || s.staff_code || '').trim().toLowerCase();
        const sn = String(s.name || s.nama || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        return (c && c === empId) || (normName && normName === sn);
      });
      return isTeacher || isStaff;
    });

    logs = dedupeFront(logs);

    // Diurutkan dari jam absen tercepat (ASC)
    logs.sort((a, b) => new Date(a.date || a.timestamp || a.created_at || 0) - new Date(b.date || b.timestamp || b.created_at || 0));

    if (subFilter !== 'all') {
      logs = logs.filter(item => String(item.role_type || '').toLowerCase().includes(subFilter));
    }

    if (!searchQuery.trim()) return logs;
    const q = searchQuery.toLowerCase();
    return logs.filter(item => (item.name || item.username || '').toLowerCase().includes(q));
  }, [dashLogs, storeAttendanceRecords, storeTeachers, storeStaffs, todayStr, searchQuery, subFilter]);

  const terlambatGuruLogs = useMemo(() => {
    let logs = guruKaryawanLogs.filter(item =>
      String(item.status || '').toLowerCase().includes('terlambat') ||
      String(item.status || '').toLowerCase().includes('late')
    );
    // Diurutkan dari jam absen terakhir (DESC)
    logs.sort((a, b) => new Date(b.date || b.timestamp || b.created_at || 0) - new Date(a.date || a.timestamp || a.created_at || 0));
    return logs;
  }, [guruKaryawanLogs]);

  const kehadiranSiswaLogs = useMemo(() => {
    // Prioritas: gunakan hikvisionStudentToday jika ada, fallback ke recentLogs HANYA siswa hari ini
    let logs = [];
    const isFromHikvisionToday = Boolean(dashLogs?.hikvisionStudentToday && dashLogs.hikvisionStudentToday.length > 0);
    if (isFromHikvisionToday) {
      logs = [...dashLogs.hikvisionStudentToday];
    } else {
      logs = (dashLogs?.recentLogs || []).filter(item => {
        const type = String(item.true_person_type || item.person_type || 'siswa').toLowerCase();
        const empId = String(item.employee_id || item.nis || item.username || '');
        if (empId.toUpperCase().startsWith('K')) return false;
        if (type.includes('guru') || type.includes('karyawan')) return false;
        // Pastikan log adalah hari ini (WIB)
        const logDate = item.timestamp || item.created_at || item.date || '';
        if (!logDate) return false;
        const logDateStr = (typeof logDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(logDate))
          ? logDate.slice(0, 10)
          : new Date(logDate).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
        return logDateStr === todayStr;
      });
    }

    // Filter ketat: Hanya izinkan siswa yang valid
    logs = logs.filter(item => {
      const empId = String(item.employee_id || item.nis || item.username || '').trim().toLowerCase();
      const empName = String(item.student_name || item.name || '').trim().toLowerCase();
      if (!empId && !empName) return false;
      if (empId.toUpperCase().startsWith('K')) return false;
      const type = String(item.true_person_type || item.role_type || '').toLowerCase();
      if (type === 'guru' || type === 'karyawan') return false;

      // Jika data berasal dari server yang sudah divalidasi dengan mst_students (true_name != null)
      if (isFromHikvisionToday && (item.student_name || item.name)) {
        return true;
      }

      // Validasi terhadap master siswa jika allStudents tersedia di client
      if (allStudents && allStudents.length > 0) {
        let matched = studentLookupMap.nisMap.get(empId) || studentLookupMap.nameMap.get(empName);
        if (!matched && empId.length >= 5) {
          for (const [sNis, sObj] of studentLookupMap.nisMap.entries()) {
            if (sNis.length >= 5 && (sNis.endsWith(empId) || empId.endsWith(sNis))) {
              matched = sObj;
              break;
            }
          }
        }
        return Boolean(matched);
      }

      // Fallback jika allStudents belum dimuat di client: selama bukan role guru/staf dan punya nama/id, izinkan tampil
      return true;
    });

    logs = dedupeFront(logs);

    // Merge manual attendances/absences (strictly today only)
    if (dashLogs?.studentAbsenceLogs) {
      const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
      dashLogs.studentAbsenceLogs.forEach(a => {
        const itemDate = a.date || a.tanggal || a.created_at || '';
        const itemDateStr = itemDate ? new Date(itemDate).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }) : '';
        if (itemDateStr && itemDateStr !== todayStr) return;
        const k = String(a.siswa_nis || a.nis || '').trim().toLowerCase();
        if (k) {
          const existing = logs.find(l => {
            const lId = String(l.canonical_nis || l.employee_id || l.nis || '').trim().toLowerCase();
            return lId === k || (lId.length >= 6 && (k.endsWith(lId) || lId.endsWith(k)));
          });
          if (!existing) {
            logs.push({
              employee_id: k,
              canonical_nis: k,
              status: a.status,
              timestamp: a.tanggal || a.date,
              true_person_type: 'siswa',
              is_manual: true
            });
          }
        }
      });
      logs = dedupeFront(logs);
    }

    // Diurutkan dari jam absen tercepat (ASC)
    logs.sort((a, b) => new Date(a.timestamp || a.created_at || a.date || 0) - new Date(b.timestamp || b.created_at || b.date || 0));

    if (subFilter !== 'all') {
      logs = logs.filter(item => {
        const student = studentLookupMap.nisMap.get(item.nis || item.username || item.employee_id) || studentLookupMap.nameMap.get(item.name?.toLowerCase() || item.student_name?.toLowerCase());
        const className = String(student?.class_name || student?.kelas || item.class_name || item.kelas || '').toUpperCase();
        return className.includes(subFilter.toUpperCase());
      });
    }

    if (!searchQuery.trim()) return logs;
    const q = searchQuery.toLowerCase();
    return logs.filter(item => (item.student_name || item.name || item.employee_id || item.nis || '').toLowerCase().includes(q));
  }, [dashLogs, todayStr, searchQuery, subFilter, studentLookupMap]);


  const terlambatSiswaLogs = useMemo(() => {
    let logs = kehadiranSiswaLogs.filter(item => {
      const s = String(item.status || '').toLowerCase();
      return s === 'terlambat' || s === 'late';
    });
    // Diurutkan dari jam absen terakhir (DESC)
    logs.sort((a, b) => new Date(b.timestamp || b.created_at || b.date || 0) - new Date(a.timestamp || a.created_at || a.date || 0));
    if (!searchQuery.trim()) return logs;
    const q = searchQuery.toLowerCase();
    return logs.filter(item => (item.name || item.nis || item.student_name || '').toLowerCase().includes(q));
  }, [kehadiranSiswaLogs, searchQuery]);

  const bermasalahLogs = useMemo(() => {
    let logs = [...(dashLogs?.problematicStudentLogs || [])];
    // Update Terkini (DESC)
    logs.sort((a, b) => new Date(b.last_seen || b.created_at || 0) - new Date(a.last_seen || a.created_at || 0));

    if (subFilter !== 'all') {
      logs = logs.filter(item => {
        const student = studentLookupMap.nisMap.get(item.nis || item.username || item.employee_id) || studentLookupMap.nameMap.get(item.name?.toLowerCase() || item.student_name?.toLowerCase());
        const className = String(student?.class_name || student?.kelas || item.class_name || item.kelas || '').toUpperCase();
        return className.includes(subFilter.toUpperCase());
      });
    }

    if (!searchQuery.trim()) return logs;
    const q = searchQuery.toLowerCase();
    return logs.filter(item => (item.name || item.nis || '').toLowerCase().includes(q));
  }, [dashLogs, searchQuery, subFilter, studentLookupMap]);

  const siswaPrestasiLogs = useMemo(() => {
    let logs = [...(dashLogs?.achievingStudentLogs || [])];
    // Update Terkini (DESC)
    logs.sort((a, b) => new Date(b.created_at || b.tanggal_prestasi || 0) - new Date(a.created_at || a.tanggal_prestasi || 0));

    if (subFilter !== 'all') {
      logs = logs.filter(item => {
        const student = studentLookupMap.nisMap.get(item.nis || item.username || item.employee_id) || studentLookupMap.nameMap.get(item.name?.toLowerCase() || item.student_name?.toLowerCase());
        const className = String(student?.class_name || student?.kelas || item.class_name || item.kelas || '').toUpperCase();
        return className.includes(subFilter.toUpperCase());
      });
    }

    if (!searchQuery.trim()) return logs;
    const q = searchQuery.toLowerCase();
    return logs.filter(item => (item.name || item.nis || item.nama_prestasi || '').toLowerCase().includes(q));
  }, [dashLogs, searchQuery, subFilter, studentLookupMap]);

  const siswaRankingLogs = useMemo(() => {
    let logs = [...(dashLogs?.studentAttendanceRankings || [])].filter(r => r.total_absen > 0);
    if (subFilter !== 'all') {
      logs = logs.filter(item => {
        const className = String(item.class_name || '').toUpperCase();
        return className.includes(subFilter.toUpperCase());
      });
    }
    if (!searchQuery.trim()) return logs;
    const q = searchQuery.toLowerCase();
    return logs.filter(item => (item.name || item.nis || '').toLowerCase().includes(q));
  }, [dashLogs, searchQuery, subFilter]);

  const guruRankingLogs = useMemo(() => {
    let logs = [...(dashLogs?.teacherAttendanceRankings || [])].filter(r => r.total_absen > 0);
    if (!searchQuery.trim()) return logs;
    const q = searchQuery.toLowerCase();
    return logs.filter(item => (item.name || item.code || '').toLowerCase().includes(q));
  }, [dashLogs, searchQuery]);

  const tabsConfig = useMemo(() => {
    const all = [
      {
        id: 'guru_karyawan',
        label: 'Guru/Karyawan',
        labelShort: 'Guru/Staf',
        count: guruKaryawanLogs.length,
        icon: '/icons/045-account.svg',
        badgeBg: 'bg-indigo-100/90 text-indigo-800'
      },
      {
        id: 'guru_terlambat',
        label: 'Guru/Karyawan Terlambat',
        labelShort: 'Guru Telat',
        count: terlambatGuruLogs.length,
        icon: '/icons/099-alert.svg',
        badgeBg: 'bg-orange-100/90 text-orange-800'
      },
      {
        id: 'kehadiran_siswa',
        label: 'Kehadiran Siswa',
        labelShort: 'Siswa Hadir',
        count: kehadiranSiswaLogs.length,
        icon: '/icons/066-education.svg',
        badgeBg: 'bg-purple-100/90 text-purple-800'
      },
      {
        id: 'siswa_terlambat',
        label: 'Siswa Terlambat',
        labelShort: 'Siswa Telat',
        count: terlambatSiswaLogs.length,
        icon: '/icons/039-time.svg',
        badgeBg: 'bg-amber-100/90 text-amber-800'
      },
      {
        id: 'siswa_bermasalah',
        label: 'Siswa Bermasalah',
        labelShort: 'Bermasalah',
        count: bermasalahLogs.length,
        icon: '/icons/099-alert.svg',
        badgeBg: 'bg-rose-100/90 text-rose-800'
      },
      {
        id: 'siswa_prestasi',
        label: 'Siswa Berprestasi',
        labelShort: 'Prestasi',
        count: siswaPrestasiLogs.length,
        icon: '/icons/063-follow.svg',
        badgeBg: 'bg-emerald-100/90 text-emerald-800'
      }
    ];

    if (isSiswa) {
      return all.filter(t => ['kehadiran_siswa', 'siswa_terlambat', 'siswa_prestasi'].includes(t.id));
    }

    // Filter siswa bermasalah: hanya kesiswaan, kepsek, admin, dan guru (wali kelas) yang bisa melihat
    const isKesiswaanOrAdmin = ['admin', 'superadmin', 'kepsek'].includes(user?.role) ||
      (user?.role === 'waka' && (user?.division || "").toLowerCase() === 'kesiswaan') ||
      (user?.role || "").includes('kesiswaan');
    const isGuru = user?.role === 'guru';

    if (!isKesiswaanOrAdmin && !isGuru) {
      return all.filter(t => t.id !== 'siswa_bermasalah');
    }

    return all;
  }, [isSiswa, user, guruKaryawanLogs.length, terlambatGuruLogs.length, kehadiranSiswaLogs.length, terlambatSiswaLogs.length, bermasalahLogs.length, siswaPrestasiLogs.length, siswaRankingLogs.length]);

  const renderListItem = (item, type, index) => {
    const absoluteIndex = (currentPage - 1) * itemsPerPage + index + 1;

    let resolvedStudent = null;
    if (type !== 'guru_karyawan' && type !== 'guru_terlambat') {
      const empId = String(item.employee_id || item.nis || item.username || '').trim().toLowerCase();
      const empName = String(item.student_name || item.name || '').trim().toLowerCase();

      if (empId) {
        resolvedStudent = studentLookupMap.nisMap.get(empId);
        if (!resolvedStudent) {
          for (const [sNis, sObj] of studentLookupMap.nisMap.entries()) {
            if (sNis.length >= 5 && empId.length >= 5 && (sNis.endsWith(empId) || empId.endsWith(sNis))) {
              resolvedStudent = sObj;
              break;
            }
          }
        }
      }
      if (!resolvedStudent && empName) {
        resolvedStudent = studentLookupMap.nameMap.get(empName);
      }
    }

    let name = resolvedStudent?.name || resolvedStudent?.nama || item.student_name || item.name || item.username || item.employee_id || item.nis || '-';
    let className = item.class_name && item.class_name !== '-' && item.class_name !== 'siswa'
      ? item.class_name
      : (resolvedStudent?.kelas || resolvedStudent?.class_name || '');

    let subtitleBadge = null;
    let subtitleText = '';
    let rightBadgeBg = '';
    let rightBadgeText = '';
    let avatarChar = String(name).charAt(0).toUpperCase();
    let avatarBg = '';

    let rawTs = item.tanggal_prestasi || item.tanggal_juara || item.tanggal || item.timestamp || item.created_at || item.last_seen || item.date;
    let ts = rawTs ? new Date(rawTs) : null;
    let timeText = ts ? (type === 'siswa_prestasi' ? fmtDateOnly(ts) : fmtTime(ts).replace(':', '.')) : '--.--';

    if (type === 'guru_karyawan' || type === 'guru_terlambat') {
      const isKaryawan = String(item.role_type || item.true_person_type || '').toUpperCase().includes('KARYAWAN');
      const badgeRole = isKaryawan ? 'KARYAWAN' : 'GURU';
      avatarBg = isKaryawan ? 'bg-teal-50 text-teal-700 border-teal-200/80' : 'bg-indigo-50 text-indigo-700 border-indigo-200/80';
      subtitleBadge = (
        <span className={`font-bold uppercase px-1.5 py-0.2 rounded-md text-[8.5px] whitespace-nowrap shrink-0 border ${
          isKaryawan ? 'bg-teal-50 text-teal-700 border-teal-200/80' : 'bg-indigo-50 text-indigo-700 border-indigo-200/80'
        }`}>
          {badgeRole}
        </span>
      );
      subtitleText = item.division && item.division !== '-' ? item.division : '';

      let s = String(item.status || 'HADIR').toLowerCase();
      // FIX: If they actually scanned today (has raw timestamp) but are marked ALPA, override to TERLAMBAT
      if ((s.includes('absen') || s.includes('alpa')) && rawTs) {
        s = 'terlambat';
      }

      if (type === 'guru_terlambat' || s.includes('terlambat') || s.includes('late')) {
        rightBadgeBg = 'bg-amber-50 text-amber-700 border-amber-200/80';
        rightBadgeText = 'TERLAMBAT';
      } else if (s.includes('absen') || s.includes('alpa')) {
        rightBadgeBg = 'bg-rose-500 text-white border-rose-600/80';
        rightBadgeText = 'ALPA';
      } else {
        rightBadgeBg = 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
        rightBadgeText = 'HADIR';
      }
    } else {
      subtitleBadge = className && className !== '-' ? (
        <span className={`font-bold uppercase px-1.5 py-0.2 rounded-md text-[8.5px] tracking-wide whitespace-nowrap shrink-0 border ${getClassBadge(className)}`}>
          {className}
        </span>
      ) : null;

      subtitleText = `NIS / ID: ${item.employee_id || item.nis || resolvedStudent?.nis || '-'}`;

      if (type === 'siswa_terlambat') {
        avatarBg = 'bg-amber-50 text-amber-800 border-amber-200/60';
        rightBadgeBg = 'bg-amber-50 text-amber-700 border-amber-200/80';
        rightBadgeText = 'TERLAMBAT';
      } else if (type === 'siswa_bermasalah') {
        avatarBg = 'bg-rose-50 text-rose-800 border-rose-200/60';
        rightBadgeBg = 'bg-rose-50 text-rose-700 border-rose-200/80';
        rightBadgeText = item.total_alpha || item.poin || 'PEMBINAAN';
      } else if (type === 'siswa_prestasi') {
        avatarBg = 'bg-emerald-50 text-emerald-800 border-emerald-200/60';
        rightBadgeBg = 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
        rightBadgeText = item.peringkat || item.tingkat || 'PRESTASI';
        subtitleText = item.nama_prestasi ? `${item.nama_prestasi} (${item.penyelenggara || '-'})` : `NIS: ${item.nis}`;
      } else {
        avatarBg = 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
        let s = String(item.status || item.true_person_type || 'HADIR').toLowerCase();
        // FIX: Override ALPA to TERLAMBAT if they actually have a valid timestamp today
        if ((s.includes('alpa') || s.includes('absen')) && rawTs) {
          s = 'terlambat';
        }

        rightBadgeText = s.toUpperCase();
        if (s.includes('terlambat') || s.includes('late')) {
          rightBadgeBg = 'bg-amber-50 text-amber-700 border-amber-200/80';
          rightBadgeText = 'TERLAMBAT';
        } else if (s.includes('alpa') || s.includes('absen')) {
          rightBadgeBg = 'bg-rose-500 text-white border-rose-600/80';
          rightBadgeText = 'ALPA';
        } else {
          rightBadgeBg = 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
          rightBadgeText = 'HADIR';
        }
      }
    }

    return (
      <div key={index} className="flex justify-between items-center py-2 sm:py-1.5 px-2.5 rounded-[var(--ui-radius-control,8px)] border border-slate-200/70 bg-slate-50/50 hover:bg-slate-100/70 transition-colors group">
        <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
          <div className="hidden sm:block text-[10px] font-black text-slate-400 w-3.5 text-right shrink-0">{absoluteIndex}.</div>
          <div className={`w-7 h-7 rounded-full font-black text-[11px] flex items-center justify-center shrink-0 border ${avatarBg}`}>
            {avatarChar}
          </div>
          <div className="min-w-0 flex flex-col justify-center flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="text-[11.5px] font-bold text-slate-800 truncate tracking-tight">{name}</p>
              {subtitleBadge}
            </div>
            <p className="text-[9.5px] text-slate-400 font-medium mt-0.5 truncate">
              {subtitleText}
            </p>
          </div>
        </div>
        <div className="text-right shrink-0 flex flex-col items-end gap-0.5">
          <span className={`text-[8.5px] font-bold px-1.5 py-0.2 rounded-md border uppercase tracking-wider ${rightBadgeBg}`}>
            {rightBadgeText}
          </span>
          <span className="text-[9.5px] text-slate-400 font-medium tracking-tight">
            {timeText}
          </span>
        </div>
      </div>
    );
  };

  const renderPagination = (totalItems) => {
    if (totalItems <= itemsPerPage) return null;
    const totalPages = Math.ceil(totalItems / itemsPerPage);


    return (
      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[9.5px] mt-auto">
        <span className="text-[9.5px] font-medium text-slate-400">
          Data {(currentPage - 1) * itemsPerPage + 1} - {Math.min(currentPage * itemsPerPage, totalItems)} dari {totalItems}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
            className="px-1.5 py-0.5 text-[9px] font-bold rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            Prev
          </button>
          <span className="text-[9px] font-bold text-slate-500 px-1">{currentPage} / {totalPages}</span>
          <button
            type="button"
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
            className="px-1.5 py-0.5 text-[9px] font-bold rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            Next
          </button>
        </div>
      </div>
    );
  };

  const renderTwoColumnVerticalList = (logs, type) => {
    const pageItems = logs.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const leftItems = pageItems.slice(0, 5);
    const rightItems = pageItems.slice(5, 10);
    return (
      <div className="flex flex-col h-full">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 flex-1 content-start mb-2">
          <div className="flex flex-col gap-1.5">
            {leftItems.map((item, i) => renderListItem(item, type, i))}
          </div>
          {rightItems.length > 0 && (
            <div className="flex flex-col gap-1.5">
              {rightItems.map((item, i) => renderListItem(item, type, i + 5))}
            </div>
          )}
        </div>
        {renderPagination(logs.length)}
      </div>
    );
  };

  if (logsLoading && !dashLogs) {
    return (
      <div className="ui-card bg-white rounded-[var(--ui-radius-card,12px)] p-4 sm:p-5 flex flex-col gap-3 min-h-[220px] border-none animate-pulse">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center">
              <Loader2 className="animate-spin text-emerald-600" size={16} strokeWidth={2.4} />
            </div>
            <div>
              <div className="h-3.5 w-32 bg-slate-200 rounded-md mb-1" />
              <div className="h-2.5 w-44 bg-slate-100 rounded-md" />
            </div>
          </div>
          <div className="h-6 w-20 bg-slate-100 rounded-lg" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-7 bg-slate-50 border border-slate-100 rounded-lg" />
          ))}
        </div>
        <div className="flex flex-col gap-2 pt-2">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-10 bg-slate-50/70 border border-slate-100 rounded-lg flex items-center px-3 gap-3">
              <div className="w-6 h-6 rounded-full bg-slate-200" />
              <div className="flex-1">
                <div className="h-3 w-36 bg-slate-200 rounded mb-1" />
                <div className="h-2 w-24 bg-slate-100 rounded" />
              </div>
              <div className="h-5 w-14 bg-slate-200 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="ui-card bg-[var(--ui-card-bg,white)] rounded-[var(--ui-radius-card,12px)] border-none flex flex-col overflow-hidden h-full justify-between transition-all duration-200">

      {/* Dynamic Header */}
      <div className="px-3 sm:px-4 py-2.5 sm:py-3 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0">
              <img src="/icons/031-monitor.svg" alt="Monitor" className="w-3.5 h-3.5 sm:w-4 sm:h-4 object-contain" />
            </div>
            <h2 className="text-xs sm:text-base font-bold text-slate-800 tracking-tight truncate">Monitor & Aktivitas</h2>
          </div>

          {/* Mobile Super Admin Button */}
          {((['admin', 'superadmin', 'super_admin'].includes(String(user?.role || '').toLowerCase()) || String(user?.username || '').toLowerCase() === 'admin' || Boolean(user?.isSuperAdmin))) && (
            <button
              type="button"
              onClick={() => setShowSuperAdminModal(true)}
              className="sm:hidden h-[30px] px-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[10.5px] font-bold flex items-center gap-1 transition-all cursor-pointer shrink-0 border border-slate-700"
              title="Koreksi Jam Absensi (Khusus Super Admin)"
            >
              <Shield size={12} className="text-amber-400 shrink-0" />
              <span>Koreksi</span>
            </button>
          )}
        </div>

        {/* Search & Filter Input Bar */}
        <div className="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
          {activeLogTab.includes('guru') && (
            <div className="w-[42%] sm:w-36 shrink-0 relative z-50">
              <CustomSelect
                value={subFilter}
                onChange={setSubFilter}
                options={[
                  { label: 'Semua Tipe', value: 'all' },
                  { label: 'Guru', value: 'guru' },
                  { label: 'Karyawan', value: 'karyawan' }
                ]}
                searchable={false}
                className="[&>[data-slot=select-trigger]]:h-[32px] sm:[&>[data-slot=select-trigger]]:h-[34px] [&>[data-slot=select-trigger]]:min-h-[32px] sm:[&>[data-slot=select-trigger]]:min-h-[34px] [&>[data-slot=select-trigger]]:py-1 [&>[data-slot=select-trigger]]:text-[11px] sm:[&>[data-slot=select-trigger]]:text-xs"
              />
            </div>
          )}
          {(activeLogTab.includes('siswa') || activeLogTab === 'analisa_absensi') && (
            <div className="w-[42%] sm:w-40 shrink-0 relative z-50">
              <CustomSelect
                value={subFilter}
                onChange={setSubFilter}
                options={uniqueSiswaOptions}
                searchable={true}
                className="[&>[data-slot=select-trigger]]:h-[32px] sm:[&>[data-slot=select-trigger]]:h-[34px] [&>[data-slot=select-trigger]]:min-h-[32px] sm:[&>[data-slot=select-trigger]]:min-h-[34px] [&>[data-slot=select-trigger]]:py-1 [&>[data-slot=select-trigger]]:text-[11px] sm:[&>[data-slot=select-trigger]]:text-xs"
              />
            </div>
          )}
          <div className="relative flex-1 min-w-0 sm:w-56">
            <img src="/icons/042-search.svg" alt="Search" className="w-3.5 h-3.5 absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 opacity-40 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama / NIS..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full h-[32px] sm:h-[34px] pl-7 sm:pl-8 pr-7 bg-white border border-slate-200/90 rounded-lg text-[11px] sm:text-xs font-medium text-slate-700 focus:outline-none focus:border-primary placeholder:text-slate-400 transition-all"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 font-bold border-none bg-transparent cursor-pointer transition-colors p-1">×</button>
            )}
          </div>

          {/* Desktop Super Admin Secret Override Button */}
          {((['admin', 'superadmin', 'super_admin'].includes(String(user?.role || '').toLowerCase()) || String(user?.username || '').toLowerCase() === 'admin' || Boolean(user?.isSuperAdmin))) && (
            <button
              type="button"
              onClick={() => setShowSuperAdminModal(true)}
              className="hidden sm:flex h-[34px] px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold items-center gap-1.5 transition-all cursor-pointer shrink-0 border border-slate-700"
              title="Koreksi Jam Absensi (Khusus Super Admin)"
            >
              <Shield size={13} className="text-amber-400 shrink-0" />
              <span className="hidden xl:inline font-bold">Koreksi Jam</span>
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs Bar - Compact 3x2 Grid on Mobile (All Visible), Segmented Grid on Desktop */}
      <div className="grid grid-cols-3 lg:grid-cols-6 gap-1.5 sm:gap-2 px-3 py-2 sm:p-2.5 bg-slate-50/50 border-b border-slate-100 select-none">
        {tabsConfig.map(tab => {
          const isActive = activeLogTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveLogTab(tab.id)}
              className={cn(
                "py-1.5 px-1.5 sm:py-2 sm:px-2 rounded-[var(--ui-radius-small,8px)] sm:rounded-xl border flex flex-col items-center justify-center gap-0.5 sm:gap-1 transition-all duration-150 cursor-pointer text-center w-full min-h-[42px] sm:min-h-[50px] relative touch-manipulation active:scale-95",
                isActive
                  ? "bg-primary text-white border-primary font-bold"
                  : "bg-white border-slate-200/80 text-slate-700 hover:border-slate-300 hover:bg-slate-50/80 font-semibold"
              )}
            >
              <div className="flex items-center justify-center gap-1 sm:relative">
                <img
                  src={tab.icon}
                  alt={tab.label}
                  className={cn(
                    "w-3.5 h-3.5 sm:w-4.5 sm:h-4.5 object-contain transition-transform duration-200 shrink-0",
                    isActive ? "scale-105" : "opacity-85"
                  )}
                  style={isActive ? { filter: 'brightness(0) invert(1)' } : {}}
                />
                <span className={cn(
                  "sm:absolute sm:-top-1 sm:-right-3.5 px-1.5 min-w-[16px] h-[16px] flex items-center justify-center rounded-full text-[8.5px] font-black leading-none border",
                  isActive ? "bg-white/25 sm:bg-white text-white sm:text-slate-900 border-white/30 sm:border-white" : "bg-slate-100 text-slate-700 border-slate-200"
                )}>
                  {tab.count}
                </span>
              </div>
              <span
                className={cn(
                  "text-[9.5px] sm:text-[10.5px] leading-tight text-center max-w-full truncate font-bold tracking-tight",
                  isActive ? "text-white" : "text-slate-600"
                )}
                title={tab.label}
              >
                {tab.labelShort || tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab Contents */}
      <div className="p-3 bg-white flex-1 flex flex-col justify-between">

        {/* TAB 1: Kehadiran Guru & Karyawan */}
        {activeLogTab === 'guru_karyawan' && (
          <div className="animate-in fade-in duration-200">
            {guruKaryawanLogs.length === 0 ? (
              <div className="p-8 rounded-xl bg-[var(--ui-surface-muted)] border border-dashed border-[var(--ui-border-soft)] text-center">
                <img src="/maskot/11-Pose-sosial/kara-dokumentasi.svg" alt="Kara Guru Hadir" className="w-16 h-16 mx-auto mb-2 select-none drop-shadow-xs" onError={(e) => { e.currentTarget.src = "/maskot/07-Adaptasi/kara-avatar.svg"; }} />
                <p className="text-xs font-bold text-slate-600">Belum Ada Kehadiran</p>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">Belum ada guru atau karyawan yang scan absen hari ini</p>
              </div>
            ) : (
              renderTwoColumnVerticalList(guruKaryawanLogs, 'guru_karyawan')
            )}
          </div>
        )}

        {/* TAB 2: Kehadiran Siswa */}
        {activeLogTab === 'kehadiran_siswa' && (
          <div className="animate-in fade-in duration-200">
            {kehadiranSiswaLogs.length === 0 ? (
              <div className="p-8 rounded-xl bg-[var(--ui-surface-muted)] border border-dashed border-[var(--ui-border-soft)] text-center">
                <img src="/maskot/03-Gerak/kara-berlari.svg" alt="Kara Siswa Hadir" className="w-16 h-16 mx-auto mb-2 select-none drop-shadow-xs" onError={(e) => { e.currentTarget.src = "/maskot/07-Adaptasi/kara-avatar.svg"; }} />
                <p className="text-xs font-bold text-slate-600">Belum Ada Data Kehadiran Siswa</p>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">Scan absensi siswa untuk menampilkan log live</p>
              </div>
            ) : (
              renderTwoColumnVerticalList(kehadiranSiswaLogs, 'kehadiran_siswa')
            )}
          </div>
        )}

        {/* TAB 3: Siswa Terlambat */}
        {activeLogTab === 'siswa_terlambat' && (
          <div className="animate-in fade-in duration-200">
            {terlambatSiswaLogs.length === 0 ? (
              <div className="p-8 rounded-xl bg-[var(--ui-surface-muted)] border border-dashed border-[var(--ui-border-soft)] text-center">
                <img src="/maskot/03-Gerak/gana-jempol.svg" alt="Gana Tepat Waktu" className="w-16 h-16 mx-auto mb-2 select-none drop-shadow-xs" onError={(e) => { e.currentTarget.src = "/maskot/07-Adaptasi/gana-avatar.svg"; }} />
                <p className="text-xs font-bold text-slate-600">Tidak Ada Keterlambatan Siswa</p>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">Seluruh siswa tercatat tepat waktu hari ini</p>
              </div>
            ) : (
              renderTwoColumnVerticalList(terlambatSiswaLogs, 'siswa_terlambat')
            )}
          </div>
        )}

        {/* TAB 4: Guru Terlambat */}
        {activeLogTab === 'guru_terlambat' && (
          <div className="animate-in fade-in duration-200">
            {terlambatGuruLogs.length === 0 ? (
              <div className="p-8 rounded-xl bg-[var(--ui-surface-muted)] border border-dashed border-[var(--ui-border-soft)] text-center">
                <img src="/maskot/03-Gerak/gana-jempol.svg" alt="Gana Tepat Waktu" className="w-16 h-16 mx-auto mb-2 select-none drop-shadow-xs" onError={(e) => { e.currentTarget.src = "/maskot/07-Adaptasi/gana-avatar.svg"; }} />
                <p className="text-xs font-bold text-slate-600">Tidak Ada Keterlambatan Guru & Karyawan</p>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">Seluruh guru dan karyawan tercatat hadir tepat waktu hari ini</p>
              </div>
            ) : (
              renderTwoColumnVerticalList(terlambatGuruLogs, 'guru_terlambat')
            )}
          </div>
        )}

        {/* TAB 5: Siswa Bermasalah */}
        {activeLogTab === 'siswa_bermasalah' && (
          <div className="animate-in fade-in duration-200">
            {bermasalahLogs.length === 0 ? (
              <div className="p-8 rounded-xl bg-[var(--ui-surface-muted)] border border-dashed border-[var(--ui-border-soft)] text-center">
                <img src="/icons/079-checklist.svg" alt="Aman" className="w-9 h-9 mx-auto opacity-35 mb-2" />
                <p className="text-xs font-bold text-slate-600">Tidak Ada Catatan Siswa Bermasalah</p>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">Kedisiplinan siswa dalam kondisi kondusif</p>
              </div>
            ) : (
              renderTwoColumnVerticalList(bermasalahLogs, 'siswa_bermasalah')
            )}
          </div>
        )}

        {/* TAB 6: Siswa Berprestasi */}
        {activeLogTab === 'siswa_prestasi' && (
          <div className="animate-in fade-in duration-200">
            {siswaPrestasiLogs.length === 0 ? (
              <div className="p-8 rounded-xl bg-[var(--ui-surface-muted)] border border-dashed border-[var(--ui-border-soft)] text-center">
                <img src="/icons/063-follow.svg" alt="Prestasi" className="w-9 h-9 mx-auto opacity-35 mb-2" />
                <p className="text-xs font-bold text-slate-600">Belum Ada Data Siswa Berprestasi</p>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">Catatan pencapaian dan prestasi siswa akan muncul di sini</p>
              </div>
            ) : (
              renderTwoColumnVerticalList(siswaPrestasiLogs, 'siswa_prestasi')
            )}
          </div>
        )}


      </div>
      {/* Super Admin Exclusive Attendance Override Modal */}
      {showSuperAdminModal && (
        <SuperAdminAttendanceOverrideModal
          isOpen={showSuperAdminModal}
          onClose={() => setShowSuperAdminModal(false)}
          onSuccess={() => {
            // Trigger background reload
            window.location.reload();
          }}
          currentUser={user}
        />
      )}
    </div>
  );
};

export default SharedDashboardLogs;
