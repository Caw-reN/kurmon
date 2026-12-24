import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  Database,
  DatabaseBackup,
  Fingerprint,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
} from '../ui/publicIconComponents.js';

const getSessionId = () => {
  try {
    const raw =
      sessionStorage.getItem('school_schedule_session_v1') ||
      localStorage.getItem('school_schedule_session_v1');
    return raw ? JSON.parse(raw)?.sessionId || null : null;
  } catch {
    return null;
  }
};

const formatBackupDate = (raw) => {
  if (!raw) return 'Belum ada';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function SuperadminSystemHealthStrip({ onNavigate }) {
  const [health, setHealth] = useState(null);
  const [latestBackup, setLatestBackup] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    const sessionId = getSessionId();
    const headers = sessionId ? { 'X-Session-Id': sessionId } : {};
    try {
      const [healthRes, backupRes] = await Promise.all([
        fetch('/api/health', { headers })
          .then(async (r) => ({ httpStatus: r.status, ...(await r.json().catch(() => ({}))) }))
          .catch(() => ({ ok: false, status: 'offline' })),
        fetch('/api/backup/list?lite=1', { headers })
          .then((r) => r.json().catch(() => ({ ok: false, data: [] })))
          .catch(() => ({ ok: false, data: [] })),
      ]);

      setHealth(healthRes);
      const files = Array.isArray(backupRes?.data)
        ? backupRes.data
        : (Array.isArray(backupRes?.files) ? backupRes.files : []);
      setLatestBackup(files.length > 0 ? files[0] : null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const dbOk = health?.checks?.database === 'ok' || Boolean(health?.ok);
  const relayStatus = health?.relay?.status || health?.checks?.relay || 'unknown';
  const relayDevices = Number(health?.relay?.devices || 0);
  const relayStale = Number(health?.relay?.staleDevices || 0);

  const relayLabel =
    relayStatus === 'ok'
      ? `Online (${relayDevices} mesin)`
      : relayStatus === 'stale'
        ? `Perlu Cek (${relayStale || relayDevices} mesin)`
        : relayStatus === 'no_devices'
          ? 'Mode Lokal'
          : 'Memeriksa...';

  const relayTone =
    relayStatus === 'ok'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
      : relayStatus === 'stale'
        ? 'bg-amber-50 text-amber-700 border-amber-200/80'
        : 'bg-slate-50 text-slate-600 border-slate-200/80';

  return (
    <div
      data-testid="superadmin-health-strip"
      className="bg-white rounded-xl border border-slate-200/80 shadow-2xs px-3 py-2 sm:px-4 sm:py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
    >
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 border border-slate-200/80 flex items-center justify-center shrink-0">
          <Activity size={14} />
        </div>
        <div className="min-w-0">
          <span className="text-[11px] font-black text-slate-800 block leading-tight">
            Kesehatan Sistem &amp; Backup
          </span>
          <span className="text-[10px] font-medium text-slate-400 block truncate">
            Status langsung API, relay presensi, dan cadangan database
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {/* DB & API Pill */}
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] border text-[10.5px] font-bold shadow-2xs ${
            loading
              ? 'bg-slate-50 text-slate-500 border-slate-200/80'
              : dbOk
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                : 'bg-rose-50 text-rose-700 border-rose-200/80'
          }`}
        >
          {dbOk ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
          <Database size={12} />
          <span>{loading ? 'Memeriksa DB...' : dbOk ? 'Server & DB Sehat' : 'DB Gangguan'}</span>
        </span>

        {/* Hikvision Relay Pill */}
        <button
          type="button"
          onClick={() => onNavigate && onNavigate('hikvision')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] border text-[10.5px] font-bold shadow-2xs cursor-pointer transition-opacity hover:opacity-85 ${relayTone}`}
          title="Buka Pengaturan Mesin & Relay Absensi"
        >
          <Fingerprint size={12} />
          <span>Relay: {relayLabel}</span>
        </button>

        {/* Latest Backup Pill */}
        <button
          type="button"
          onClick={() => onNavigate && onNavigate('gdrive_backup')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] border text-[10.5px] font-bold shadow-2xs cursor-pointer transition-opacity hover:opacity-85 ${
            latestBackup
              ? 'bg-sky-50 text-sky-700 border-sky-200/80'
              : 'bg-amber-50 text-amber-700 border-amber-200/80'
          }`}
          title={
            latestBackup
              ? `Backup terbaru: ${latestBackup.filename || latestBackup.name || ''}${latestBackup.size ? ` (${latestBackup.size})` : ''}`
              : 'Buka halaman Backup Database'
          }
        >
          <DatabaseBackup size={12} />
          <span>
            Backup: {loading ? '...' : latestBackup ? formatBackupDate(latestBackup.createdAt || latestBackup.created) : 'Belum ada'}
          </span>
        </button>

        <button
          type="button"
          onClick={loadStatus}
          disabled={loading}
          title="Segarkan status sistem"
          aria-label="Segarkan status sistem"
          className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>
    </div>
  );
}
