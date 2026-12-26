import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  Database,
  DatabaseBackup,
  Fingerprint,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  FileCheck,
  Lock,
  Clock,
  LogOut,
  Users,
  X,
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

const ACTION_LABELS = {
  SECURITY_SQLI_DETECTED: 'SQL Injection',
  SECURITY_PROBE_DETECTED: 'Scanner / Traversal',
  SECURITY_FILE_INJECTION: 'Sisipan Upload',
  SECURITY_FILE_TAMPER: 'Modifikasi File Server',
  SECURITY_INTRUSION: 'Akses Ilegal / IDOR',
  SECURITY_IP_AUTOBAN: 'Auto-Ban IP',
  SECURITY_MASS_DELETE: 'Hapus Massal',
  SECURITY_ROLE_ESCALATION: 'Eskalasi Role Admin',
  ADMIN_NEW_IP_LOGIN: 'Login Admin IP Baru',
  NEW_SERVER_BUG: 'Bug Backend (5xx)',
  FRONTEND_RUNTIME_BUG: 'Crash Frontend',
  ACCOUNT_LOCKED: 'Akun Terkunci',
  IP_BANNED: 'IP Diblokir Login',
};

export default function SuperadminSystemHealthStrip({ onNavigate }) {
  const [health, setHealth] = useState(null);
  const [latestBackup, setLatestBackup] = useState(null);
  const [securitySummary, setSecuritySummary] = useState(null);
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [scanningFim, setScanningFim] = useState(false);
  const [unbanningIp, setUnbanningIp] = useState('');
  const [kickingTarget, setKickingTarget] = useState('');
  const [scanFeedback, setScanFeedback] = useState('');
  const [loading, setLoading] = useState(true);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    const sessionId = getSessionId();
    const headers = sessionId ? { 'X-Session-Id': sessionId } : {};
    try {
      const [healthRes, backupRes, secRes] = await Promise.all([
        fetch('/api/health', { headers })
          .then(async (r) => ({ httpStatus: r.status, ...(await r.json().catch(() => ({}))) }))
          .catch(() => ({ ok: false, status: 'offline' })),
        fetch('/api/backup/list?lite=1', { headers })
          .then((r) => r.json().catch(() => ({ ok: false, data: [] })))
          .catch(() => ({ ok: false, data: [] })),
        fetch('/api/security/alerts-summary', { headers })
          .then((r) => (r.ok ? r.json().catch(() => null) : null))
          .catch(() => null),
      ]);

      setHealth(healthRes);
      const files = Array.isArray(backupRes?.data)
        ? backupRes.data
        : (Array.isArray(backupRes?.files) ? backupRes.files : []);
      setLatestBackup(files.length > 0 ? files[0] : null);
      if (secRes?.ok) setSecuritySummary(secRes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleScanFimNow = async () => {
    setScanningFim(true);
    setScanFeedback('');
    const sessionId = getSessionId();
    const headers = sessionId ? { 'X-Session-Id': sessionId } : {};
    try {
      const res = await fetch('/api/security/alerts-summary?scan=1', { headers });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setSecuritySummary(data);
        const added = data.fim?.added?.length || 0;
        const modified = data.fim?.modified?.length || 0;
        const deleted = data.fim?.deleted?.length || 0;
        setScanFeedback(
          added + modified + deleted === 0
            ? `Integritas bersih (${data.fim?.totalFiles || 0} berkas diperiksa).`
            : `Anomali terdeteksi: ${added} baru, ${modified} diubah, ${deleted} dihapus.`
        );
      } else {
        setScanFeedback('Gagal memindai integritas file.');
      }
    } catch {
      setScanFeedback('Koneksi ke server gagal saat memindai.');
    } finally {
      setScanningFim(false);
    }
  };

  const handleUnbanIp = async (ip) => {
    setUnbanningIp(ip);
    const sessionId = getSessionId();
    const headers = {
      'Content-Type': 'application/json',
      ...(sessionId ? { 'X-Session-Id': sessionId } : {}),
    };
    try {
      const res = await fetch('/api/security/unban-ip', {
        method: 'POST',
        headers,
        body: JSON.stringify({ ip }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setSecuritySummary((prev) => (prev ? { ...prev, bannedIps: data.bannedIps || [] } : prev));
      }
    } finally {
      setUnbanningIp('');
    }
  };

  const handleRevokeSession = async (payload, keyLabel) => {
    setKickingTarget(keyLabel);
    const sessionId = getSessionId();
    const headers = {
      'Content-Type': 'application/json',
      ...(sessionId ? { 'X-Session-Id': sessionId } : {}),
    };
    try {
      const res = await fetch('/api/security/revoke-sessions', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setSecuritySummary((prev) => (prev ? { ...prev, activeSessions: data.activeSessions || [] } : prev));
        setScanFeedback(
          data.revokedCount > 0
            ? `Berhasil memutus paksa ${data.revokedCount} sesi aktif.`
            : 'Tidak ada sesi lain yang perlu diputus.'
        );
      }
    } finally {
      setKickingTarget('');
    }
  };

  const dbOk = health?.checks?.database === 'ok' || Boolean(health?.ok);
  const relayStatus = health?.relay?.status || health?.checks?.relay || 'unknown';
  const relayDevices = Number(health?.relay?.devices || 0);
  const relayStale = Number(health?.relay?.staleDevices || 0);

  const fimTotalFiles = securitySummary?.fim?.totalFiles || 0;
  const bannedIps = Array.isArray(securitySummary?.bannedIps) ? securitySummary.bannedIps : [];
  const activeSessions = Array.isArray(securitySummary?.activeSessions) ? securitySummary.activeSessions : [];
  const currentSessionId = getSessionId();
  const incidentCount24h = Number(securitySummary?.incidentCount24h || 0);
  const auditEvents = Array.isArray(securitySummary?.auditEvents) ? securitySummary.auditEvents : [];
  const hasSecurityAlert = bannedIps.length > 0 || incidentCount24h > 0;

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

  const securityTone = loading && !securitySummary
    ? 'bg-slate-50 text-slate-500 border-slate-200/80'
    : bannedIps.length > 0
      ? 'bg-rose-50 text-rose-700 border-rose-200/80'
      : incidentCount24h > 0
        ? 'bg-amber-50 text-amber-700 border-amber-200/80'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200/80';

  return (
    <>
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
              Kesehatan Sistem, Keamanan &amp; Backup
            </span>
            <span className="text-[10px] font-medium text-slate-400 block truncate">
              Status langsung API, integritas file (FIM), relay presensi, dan cadangan database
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

          {/* Security & FIM Pill */}
          <button
            type="button"
            onClick={() => setShowSecurityModal(true)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] border text-[10.5px] font-bold shadow-2xs cursor-pointer transition-opacity hover:opacity-85 ${securityTone}`}
            title="Buka Pusat Keamanan, FIM, dan Daftar IP Terblokir"
          >
            {hasSecurityAlert ? <ShieldAlert size={12} /> : <ShieldCheck size={12} />}
            <span>
              {loading && !securitySummary
                ? 'Keamanan: ...'
                : bannedIps.length > 0
                  ? `Keamanan: ${bannedIps.length} IP Blokir · ${incidentCount24h} Insiden`
                  : incidentCount24h > 0
                    ? `Keamanan: ${incidentCount24h} Insiden (24j)`
                    : `Keamanan: Aman (${fimTotalFiles} file)`}
            </span>
          </button>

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

      {/* Modal Pusat Keamanan & Integritas File (FIM) */}
      {showSecurityModal && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setShowSecurityModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Pusat Keamanan dan Integritas File"
        >
          <div
            className="bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 shadow-xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/80 bg-slate-50/80 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${hasSecurityAlert ? 'bg-rose-50 text-rose-600 border-rose-200/80' : 'bg-emerald-50 text-emerald-600 border-emerald-200/80'}`}>
                  {hasSecurityAlert ? <ShieldAlert size={16} /> : <ShieldCheck size={16} />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-slate-800 truncate">Pusat Keamanan &amp; Integritas File</h3>
                  <p className="text-[11px] font-medium text-slate-500 truncate">
                    Pemantauan SQLi, sisipan file server, auto-ban IP, dan bug baru
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSecurityModal(false)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 border border-slate-200/80 text-slate-500 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={15} />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
              {/* FIM Status Card */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 flex items-center justify-center shrink-0 mt-0.5">
                    <FileCheck size={15} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-800">
                      File Integrity Monitor (FIM) — {fimTotalFiles} Berkas Dipantau
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 mt-0.5">
                      Scan terakhir: {securitySummary?.fim?.lastScanAt ? formatBackupDate(securitySummary.fim.lastScanAt) : 'Saat server aktif'}
                    </div>
                    {scanFeedback && (
                      <div className="text-[11px] font-bold text-emerald-700 mt-1">{scanFeedback}</div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleScanFimNow}
                  disabled={scanningFim}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[var(--ui-radius-small)] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors disabled:opacity-50 shrink-0"
                >
                  <RefreshCw size={13} className={scanningFim ? 'animate-spin' : ''} />
                  <span>{scanningFim ? 'Memindai...' : 'Scan Integritas Sekarang'}</span>
                </button>
              </div>

              {/* Auto-Banned IPs Section */}
              <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                    <Lock size={14} className="text-rose-600" />
                    <span>IP Penyerang Diblokir Otomatis ({bannedIps.length})</span>
                  </div>
                </div>
                {bannedIps.length === 0 ? (
                  <p className="text-xs font-medium text-slate-500">
                    Tidak ada alamat IP yang sedang diblokir otomatis saat ini.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {bannedIps.map((b) => (
                      <div
                        key={b.ip}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-rose-50/70 border border-rose-200/80"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-black text-rose-900 font-mono">{b.ip}</div>
                          <div className="text-[11px] font-medium text-rose-700 truncate">
                            {b.reason} · {b.strikes}x percobaan · sisa {b.remainingMinutes} menit
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUnbanIp(b.ip)}
                          disabled={unbanningIp === b.ip}
                          className="px-3 py-1.5 rounded-[var(--ui-radius-small)] bg-white hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          {unbanningIp === b.ip ? 'Membuka...' : 'Buka Blokir'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Sessions & Force Logout */}
              <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                    <Users size={14} className="text-sky-600" />
                    <span>Sesi Aktif ({activeSessions.length})</span>
                  </div>
                  {activeSessions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRevokeSession({ allOthers: true }, '__all__')}
                      disabled={kickingTarget === '__all__'}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      <LogOut size={12} />
                      <span>{kickingTarget === '__all__' ? 'Memutus...' : 'Logout Semua Sesi Lain'}</span>
                    </button>
                  )}
                </div>
                {activeSessions.length === 0 ? (
                  <p className="text-xs font-medium text-slate-500">Belum ada data sesi aktif.</p>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                    {activeSessions.slice(0, 15).map((s, idx) => {
                      const isSelf = currentSessionId && s.sessionId === currentSessionId;
                      const keyId = s.sessionId || `${s.username}-${idx}`;
                      return (
                        <div key={keyId} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-slate-800 truncate">{s.name || s.username}</span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase">
                                {s.role}
                              </span>
                              {isSelf && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-bold">
                                  Sesi Anda
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] font-medium text-slate-400">
                              ID: {s.username} · Masuk {formatBackupDate(s.createdAt)}
                            </div>
                          </div>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => handleRevokeSession(
                                s.sessionId ? { sessionId: s.sessionId } : { username: s.username },
                                keyId
                              )}
                              disabled={kickingTarget === keyId}
                              className="px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-white hover:bg-rose-50 text-rose-700 border border-rose-200/80 text-[10.5px] font-bold cursor-pointer shrink-0 disabled:opacity-50"
                            >
                              {kickingTarget === keyId ? '...' : 'Kick'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Security & Bug Incidents */}
              <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                    <Clock size={14} className="text-slate-600" />
                    <span>Riwayat Insiden Keamanan &amp; Bug Terbaru ({auditEvents.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSecurityModal(false);
                      onNavigate?.('gdrive_backup');
                    }}
                    className="text-[11px] font-bold text-sky-700 hover:underline cursor-pointer bg-transparent border-none"
                  >
                    Atur Toggle Telegram
                  </button>
                </div>
                {auditEvents.length === 0 ? (
                  <p className="text-xs font-medium text-emerald-700 bg-emerald-50/70 border border-emerald-200/80 rounded-lg p-3">
                    Belum ada insiden keamanan atau bug kritis yang tercatat.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {auditEvents.slice(0, 15).map((ev, idx) => (
                      <div key={`${ev.created_at || idx}-${idx}`} className="py-2 flex flex-col gap-0.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--ui-radius-small)] text-[10px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200/80">
                            {ACTION_LABELS[ev.action] || ev.action}
                          </span>
                          <span className="text-[10px] font-medium text-slate-400">
                            {ev.created_at ? formatBackupDate(ev.created_at) : '-'}
                          </span>
                        </div>
                        <p className="text-[11px] font-medium text-slate-600 break-words leading-relaxed">
                          {ev.detail || ev.user_name || '-'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
