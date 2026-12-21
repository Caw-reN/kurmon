import { create } from 'zustand';

/**
 * absensiStore.js
 * Zustand store untuk menyimpan pengaturan metode absensi PKL.
 * State ini di-set oleh Admin dan dibaca oleh Panel Siswa.
 * Semua data disimpan ke PostgreSQL melalui pengaturan PKL terpusat.
 * Store ini bersifat in-memory saja (tanpa persist ke localStorage).
 */


const useAbsensiStore = create((set, get) => ({
  // ==========================================
  // STATE: Metode absensi yang aktif
  // ==========================================
  metode: {
    gps: true,       // Absensi berbasis GPS radius
    selfie: false,   // Absensi dengan foto selfie (selaras dengan default server)
    qrCode: false,   // Absensi dengan scan QR Code
    manual: false,   // Absensi manual (teks alasan)
  },

  // ==========================================
  // STATE: Konfigurasi GPS
  // ==========================================
  gpsConfig: {
    radiusMeters: 150, // Jarak max dari lokasi perusahaan (meter)
  },

  // ==========================================
  // ACTIONS
  // ==========================================

  /**
   * Toggle satu metode absensi on/off
   * @param {string} key - 'gps' | 'selfie' | 'qrCode' | 'manual'
   */
  toggleMetode: async (key) => {
    set((state) => {
      const nextMetode = { ...state.metode, [key]: !state.metode[key] };
      return { metode: nextMetode };
    });
    await get().saveAbsensiConfigToServer();
  },

  /**
   * Set radius GPS (dalam meter)
   * @param {number} radius
   */
  setGpsRadius: async (radius) => {
    set((state) => {
      const nextGpsConfig = { ...state.gpsConfig, radiusMeters: radius };
      return { gpsConfig: nextGpsConfig };
    });
    await get().saveAbsensiConfigToServer();
  },

  /**
   * Reset semua metode ke default
   */
  resetMetode: async () => {
    set({
      metode: { gps: true, selfie: false, qrCode: false, manual: false },
      gpsConfig: { radiusMeters: 150 },
    });
    await get().saveAbsensiConfigToServer();
  },

  /**
   * Hydrate state dari data server (aman terhadap field opsional/undefined)
   */
  hydrateFromServer: (settings) =>
    set((state) => {
      const rawRadius = settings?.gpsConfig?.radiusMeters ?? settings?.radiusMeters;
      const parsedRadius = Number(rawRadius);
      const nextRadius = Number.isFinite(parsedRadius) && parsedRadius > 0
        ? parsedRadius
        : state.gpsConfig.radiusMeters;
      return {
        metode: settings?.metode && typeof settings.metode === 'object'
          ? { ...state.metode, ...settings.metode }
          : state.metode,
        gpsConfig: {
          ...state.gpsConfig,
          ...(settings?.gpsConfig && typeof settings.gpsConfig === 'object' ? settings.gpsConfig : {}),
          radiusMeters: nextRadius,
        },
      };
    }),

  /**
   * Simpan konfigurasi absensi ke server
   */
  saveAbsensiConfigToServer: async () => {
    try {
      const raw = sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1');
      const token = raw ? JSON.parse(raw)?.authToken : null;
      if (!token) return;
      const state = get();
      const response = await fetch('/api/settings/pkl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          metode: state.metode,
          radiusMeters: state.gpsConfig.radiusMeters,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || 'Pengaturan absensi gagal disimpan.');
    } catch (e) {
      console.error('Failed to save absensi config to server', e);
    }
  },
}));

export default useAbsensiStore;
