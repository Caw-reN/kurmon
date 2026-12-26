import { useState, useRef, useCallback, useEffect } from 'react';
import { useAppStore, DEFAULT_ROLE_PERMISSIONS } from '../store/useAppStore.js';
import { loadFromServer, saveToServer, saveToServerNow } from '../utils/persistence.js';
import { setDatabaseSnapshot } from '../utils/dataSource.js';
import { normalizeLayoutBlockLabels } from '../utils/state.js';
import { getDatabaseLoadErrorMessage, getDatabaseSaveErrorMessage, reconcileSubjectCatalog, writeSessionUser } from '../utils/adminHelpers.js';
import { DEFAULT_SIDEBAR_GROUPS } from '../utils/constants.js';

/**
 * useAdminDatabaseSync — Mengurus hydration dari server, auto-save, dan applyDatabasePayload.
 *
 * Diekstrak dari AdminApp.jsx untuk mengurangi ukuran file utama.
 * Tidak mengandung JSX sama sekali.
 *
 * @returns {object} { databaseHydrated, databaseHydrationFailedRef, saveDatabaseNow, applyDatabasePayload, ensureDatabaseReadyForWrite }
 */
export function useAdminDatabaseSync({
  // Data state setters dari AdminApp
  setSchedule, setIsGenerated, setDays, setTimeSlots, setTeachingLoads,
  setTeacherAvailability, setClasses, setRooms, setTeachers, setStaffs, setStudents,
  setSubjects, setAdminUser, setAppSettings, setCustomThemePresets, setJpDurationMinutes,
  setMajors, setRememberMe, setLayoutSettings, setRoomLayout, setLayoutDay, setLayoutByDay,
  setLayoutPreset, setLayoutBlockLabels, setDeletedHistory, setAdvancedRules,
  setExpandedGroups, setIsSidebarCollapsed,
  // Auth
  currentUser, setCurrentUser,
  // UI
  setLoginError, setNotification,
  // Build payload deps
  buildDatabasePayload,
  // Auth hydrated flag
  authHydrated,
}) {
  const [databaseHydrated, setDatabaseHydrated] = useState(false);
  const hydratedDatabaseTokenRef = useRef('');
  const databaseHydrationFailedRef = useRef(false);
  const lastPersistedPayloadRef = useRef('');
  const lastSavedServerPayloadRef = useRef('');
  const pendingServerPayloadRef = useRef('');

  /** Terapkan payload yang diterima dari server ke semua state. */
  const applyDatabasePayload = useCallback((payload = {}) => {
    if (!payload || typeof payload !== 'object') return;
    if (Array.isArray(payload.schedule))          setSchedule(payload.schedule);
    if (typeof payload.isGenerated === 'boolean') setIsGenerated(payload.isGenerated);
    if (Array.isArray(payload.days))              setDays(payload.days);
    if (payload.timeSlots && typeof payload.timeSlots === 'object') setTimeSlots(payload.timeSlots);
    if (Array.isArray(payload.teachingLoads))     setTeachingLoads(payload.teachingLoads);
    if (payload.teacherAvailability && typeof payload.teacherAvailability === 'object') setTeacherAvailability(payload.teacherAvailability);
    if (Array.isArray(payload.classes))           setClasses(payload.classes);
    if (Array.isArray(payload.rooms))             setRooms(payload.rooms);
    if (Array.isArray(payload.teachers))          setTeachers(payload.teachers);
    if (Array.isArray(payload.staffs))            setStaffs(payload.staffs);
    if (Array.isArray(payload.students))          setStudents(payload.students);
    if (Array.isArray(payload.subjects)) {
      setSubjects(reconcileSubjectCatalog(payload.subjects, payload.teachingLoads, payload.schedule, payload.syllabuses));
    }
    if (payload.adminUser && typeof payload.adminUser === 'object') setAdminUser(payload.adminUser);
    if (payload.appSettings && typeof payload.appSettings === 'object') setAppSettings(prev => ({ ...prev, ...payload.appSettings }));
    if (Array.isArray(payload.customThemePresets)) setCustomThemePresets(payload.customThemePresets);
    if (Number.isFinite(Number(payload.jpDurationMinutes))) setJpDurationMinutes(Number(payload.jpDurationMinutes));
    if (Array.isArray(payload.majors))            setMajors(payload.majors);
    if (typeof payload.rememberMe === 'boolean')  setRememberMe(payload.rememberMe);
    if (payload.layoutSettings && typeof payload.layoutSettings === 'object') setLayoutSettings(payload.layoutSettings);
    if (Array.isArray(payload.roomLayout))        setRoomLayout(payload.roomLayout);
    if (payload.layoutDay)                        setLayoutDay(payload.layoutDay);
    if (payload.layoutByDay && typeof payload.layoutByDay === 'object') setLayoutByDay(payload.layoutByDay);
    if (payload.layoutPreset)                     setLayoutPreset(payload.layoutPreset);
    if (payload.layoutBlockLabels && typeof payload.layoutBlockLabels === 'object') {
      setLayoutBlockLabels(normalizeLayoutBlockLabels(payload.layoutBlockLabels));
    }
    if (Array.isArray(payload.deletedHistory))    setDeletedHistory(payload.deletedHistory);
    if (payload.advancedRules && typeof payload.advancedRules === 'object') setAdvancedRules(payload.advancedRules);
    if (payload.expandedGroups && typeof payload.expandedGroups === 'object') {
      setExpandedGroups({ ...DEFAULT_SIDEBAR_GROUPS, ...payload.expandedGroups });
    }

    // AppStore fields
    const nextStoreState = {};
    if (Array.isArray(payload.attendanceRecords))   nextStoreState.attendanceRecords = payload.attendanceRecords;
    if (Array.isArray(payload.attendanceCorrections)) nextStoreState.attendanceCorrections = payload.attendanceCorrections;
    if (payload.attendanceSettings && typeof payload.attendanceSettings === 'object') nextStoreState.attendanceSettings = payload.attendanceSettings;
    if (payload.featureSettings && typeof payload.featureSettings === 'object')      nextStoreState.featureSettings = payload.featureSettings;
    const serverSyllabuses = Array.isArray(payload.syllabuses)
      ? payload.syllabuses
      : (Array.isArray(payload.teacher_syllabus)
        ? payload.teacher_syllabus
        : (Array.isArray(payload.modul_ajar) ? payload.modul_ajar : null));
    if (serverSyllabuses) nextStoreState.syllabuses = serverSyllabuses;
    const serverSyllabusCategories = Array.isArray(payload.syllabusCategories)
      ? payload.syllabusCategories
      : (Array.isArray(payload.teacher_syllabus_categories) ? payload.teacher_syllabus_categories : null);
    if (serverSyllabusCategories) nextStoreState.syllabusCategories = serverSyllabusCategories;
    if (Array.isArray(payload.activityLogs))         nextStoreState.activityLogs = payload.activityLogs;
    if (Array.isArray(payload.dashboardMessages))    nextStoreState.dashboardMessages = payload.dashboardMessages;
    if (Array.isArray(payload.academicCalendar))     nextStoreState.academicCalendar = payload.academicCalendar;
    if (Array.isArray(payload.calendarCategories))   nextStoreState.calendarCategories = payload.calendarCategories;
    if (payload.rolePermissions && typeof payload.rolePermissions === 'object') {
      const sanitized = { ...payload.rolePermissions };
      const nonBkRoles = [
        "guru", "walikelas", "karyawan", "tu", "sekretaris_tu", "bendahara",
        "waka_kurikulum", "waka_sarpras", "waka_hubin",
        "pembina_osis", "sekretaris_osis",
        "sekretaris_kurikulum", "anggota_kurikulum",
        "sekretaris_hubin", "anggota_hubin",
        "sekretaris_sarpras", "anggota_sarpras",
        "tata_usaha", "kurikulum", "sarpras", "hubin"
      ];
      for (const rk of nonBkRoles) {
        if (sanitized[rk] && typeof sanitized[rk] === "object") {
          if (sanitized[rk].kedisiplinan_bpbk === "edit" || sanitized[rk].kedisiplinan_bpbk === "otomatis") {
            sanitized[rk] = { ...sanitized[rk], kedisiplinan_bpbk: "nonaktif", kedisiplinan_hub: "nonaktif" };
          }
        }
      }
      const mergedPermissions = { ...DEFAULT_ROLE_PERMISSIONS };
      for (const [rk, val] of Object.entries(sanitized)) {
        mergedPermissions[rk] = {
          ...(DEFAULT_ROLE_PERMISSIONS[rk] || {}),
          ...(val || {})
        };
      }
      nextStoreState.rolePermissions = mergedPermissions;
    }
    if (payload.kedisiplinanSettings && typeof payload.kedisiplinanSettings === 'object') {
      nextStoreState.kedisiplinanSettings = payload.kedisiplinanSettings;
    }
    if (Object.keys(nextStoreState).length > 0) useAppStore.setState(nextStoreState);
  }, [
    setSchedule, setIsGenerated, setDays, setTimeSlots, setTeachingLoads,
    setTeacherAvailability, setClasses, setRooms, setTeachers, setStaffs, setStudents,
    setSubjects, setAdminUser, setAppSettings, setCustomThemePresets, setJpDurationMinutes,
    setMajors, setRememberMe, setLayoutSettings, setRoomLayout, setLayoutDay, setLayoutByDay,
    setLayoutPreset, setLayoutBlockLabels, setDeletedHistory, setAdvancedRules,
    setExpandedGroups, setIsSidebarCollapsed,
  ]);

  /** Simpan sekarang (sinkron, tidak debounced). */
  const saveDatabaseNow = useCallback(async (overrides = {}, actionLabel = 'menyimpan data') => {
    const fullPayload = buildDatabasePayload(overrides);
    if (!currentUser?.sessionId) {
      setDatabaseSnapshot(fullPayload);
      return fullPayload;
    }
    if (!databaseHydrated || databaseHydrationFailedRef.current) {
      throw new Error(`Tunggu database selesai sinkron sebelum ${actionLabel}.`);
    }
    const roleStr = String(currentUser?.role || '').toLowerCase().trim();
    const subroleStr = String(currentUser?.subrole || '').toLowerCase().trim();
    const isAllowedToSaveData = [
      'admin', 'superadmin', 'tu', 'tata_usaha',
      'waka', 'waka_kurikulum', 'waka_kesiswaan', 'waka_hubin', 'waka_sarpras', 'kepsek'
    ].includes(roleStr) || 
      roleStr.startsWith('waka') || 
      roleStr.startsWith('custom_') || 
      subroleStr.startsWith('custom_');

    if (isAllowedToSaveData) {
      await saveToServerNow(fullPayload, currentUser.sessionId);
    }
    setDatabaseSnapshot(fullPayload);
    return fullPayload;
  }, [buildDatabasePayload, currentUser, databaseHydrated]);

  /** Guard: pastikan database siap sebelum aksi tulis. */
  const ensureDatabaseReadyForWrite = useCallback((actionLabel = 'mengubah data') => {
    if (currentUser?.sessionId && (!databaseHydrated || databaseHydrationFailedRef.current)) {
      setNotification(`Tunggu database selesai sinkron sebelum ${actionLabel}. Ini mencegah data tertimpa/reset.`);
      setTimeout(() => setNotification(''), 3500);
      return false;
    }
    return true;
  }, [currentUser, databaseHydrated, setNotification]);

  // ─── Hydrate dari server saat sessionId berubah ───────────────────────────
  useEffect(() => {
    const sessionId = currentUser?.sessionId || '';
    if (!sessionId) {
      hydratedDatabaseTokenRef.current = '';
      setDatabaseHydrated(false);
      return undefined;
    }
    if (hydratedDatabaseTokenRef.current === sessionId) return undefined;

    let cancelled = false;
    setDatabaseHydrated(false);

    const hydrateFullDatabase = async (retries = 4) => {
      databaseHydrationFailedRef.current = false;
      try {
        const payload = await loadFromServer(sessionId, { dashboard: true });
        if (cancelled) return;
        if (payload) {
          const fullPayload = { ...payload, currentUser: null };
          applyDatabasePayload(fullPayload);
          setDatabaseSnapshot(fullPayload);
          const serializedPayload = JSON.stringify(fullPayload);
          lastPersistedPayloadRef.current = serializedPayload;
          lastSavedServerPayloadRef.current = serializedPayload;
        }
        hydratedDatabaseTokenRef.current = sessionId;
        setDatabaseHydrated(true);
      } catch (error) {
        console.warn('Gagal memuat snapshot database lengkap', error);
        if (cancelled) return;

        // Auto retry up to 4 times with progressive backoff for transient network glitch / server locks
        if (retries > 0 && error?.status !== 403 && error?.status !== 401) {
          const backoffDelay = (5 - retries) * 1000;
          console.log(`Mencoba ulang memuat database dari server dalam ${backoffDelay}ms (${retries} percobaan tersisa)...`);
          await new Promise(resolve => setTimeout(resolve, backoffDelay));
          return hydrateFullDatabase(retries - 1);
        }

        const errMsg = String(error?.serverMessage || error?.message || '').toLowerCase();
        const isSessionExpired = error?.status === 401 || (error?.status === 403 && (errMsg.includes("sesi") || errMsg.includes("login diperlukan")));
        if (isSessionExpired) {
          const message = getDatabaseLoadErrorMessage(error);
          writeSessionUser(null);
          setCurrentUser(null);
          setDatabaseHydrated(false);
          setLoginError(message);
          setNotification(message);
          setTimeout(() => setNotification(''), 3500);
        } else {
          console.warn('Database gagal dimuat, lanjutkan dengan snapshot lokal:', error?.message);
          databaseHydrationFailedRef.current = true;
          hydratedDatabaseTokenRef.current = sessionId;
          setDatabaseHydrated(true);
          // Jangan tampilkan toast mengganggu jika pengguna sedang navigasi normal
        }
      }
    };

    void hydrateFullDatabase();
    return () => { cancelled = true; };
  }, [applyDatabasePayload, currentUser?.sessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Auto-save: debounced 1000ms agar CPU/browser bebas lag saat mengetik & navigasi ───
  useEffect(() => {
    if (!authHydrated) return;

    // CEK HAK AKSES: Hanya admin, superadmin, TU, waka, atau kepsek yang berhak auto-save ke master /api/data/save.
    // Guru, siswa, dan staf biasa tidak mengelola data master sekolah secara global.
    // Tanpa filter ini, browser guru akan mencoba auto-save ke /api/data/save, mendapat HTTP 403 Forbidden,
    // lalu salah dideteksi sebagai sesi kedaluwarsa dan di-logout otomatis!
    const roleStr = String(currentUser?.role || '').toLowerCase().trim();
    const subroleStr = String(currentUser?.subrole || '').toLowerCase().trim();
    const isAllowedToSaveData = [
      'admin', 'superadmin', 'tu', 'tata_usaha',
      'waka', 'waka_kurikulum', 'waka_kesiswaan', 'waka_hubin', 'waka_sarpras', 'kepsek'
    ].includes(roleStr) ||
      roleStr.startsWith('waka') ||
      roleStr.startsWith('custom_') ||
      subroleStr.startsWith('custom_');

    const timer = setTimeout(() => {
      try {
        const fullPayload = buildDatabasePayload();
        const serializedPayload = JSON.stringify(fullPayload);

        if (serializedPayload !== lastPersistedPayloadRef.current) {
          lastPersistedPayloadRef.current = serializedPayload;
          setDatabaseSnapshot(fullPayload);
        }

        // Jika bukan peran pengelola data master, cukup simpan snapshot lokal dan jangan tembak ke /api/data/save
        if (!isAllowedToSaveData) return;

        if (currentUser?.sessionId && (!databaseHydrated || databaseHydrationFailedRef.current)) return;

        if (
          currentUser?.sessionId &&
          serializedPayload !== lastSavedServerPayloadRef.current &&
          serializedPayload !== pendingServerPayloadRef.current
        ) {
          pendingServerPayloadRef.current = serializedPayload;
          saveToServer(fullPayload, currentUser.sessionId, {
            onSuccess: () => {
              if (pendingServerPayloadRef.current === serializedPayload) {
                lastSavedServerPayloadRef.current = serializedPayload;
                pendingServerPayloadRef.current = '';
              }
            },
            onError: error => {
              if (pendingServerPayloadRef.current === serializedPayload) {
                pendingServerPayloadRef.current = '';
              }
              const message = getDatabaseSaveErrorMessage(error);
              const errMsg = String(error?.serverMessage || error?.message || '').toLowerCase();
              const isSessionExpired = error?.status === 401 || (error?.status === 403 && (errMsg.includes("sesi") || errMsg.includes("login diperlukan")));
              if (isSessionExpired && !errMsg.includes("hanya admin") && !errMsg.includes("hanya tata usaha")) {
                writeSessionUser(null);
                setCurrentUser(null);
                setLoginError(message);
              }
              setNotification(message);
              setTimeout(() => setNotification(''), 3500);
            },
          });
        }
      } catch (e) {
        console.error('Gagal menyiapkan payload database', e);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [authHydrated, buildDatabasePayload, currentUser, databaseHydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    databaseHydrated,
    databaseHydrationFailedRef,
    lastPersistedPayloadRef,
    pendingServerPayloadRef,
    saveDatabaseNow,
    applyDatabasePayload,
    ensureDatabaseReadyForWrite,
  };
}
