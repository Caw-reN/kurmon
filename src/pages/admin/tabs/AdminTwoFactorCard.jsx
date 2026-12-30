import { useEffect, useState } from 'react';
import { ShieldCheck } from '../../../components/ui/publicIconComponents.js';
import { Button } from '../../../components/ui.jsx';

const inputClass = 'h-10 w-full rounded-[var(--ui-radius-control)] border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-[var(--ui-primary)]';

const request = async (path, body) => {
  const response = await fetch(`/api/auth/2fa/${path}`, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : undefined);
  const data = await response.json();
  if (!data.ok) throw new Error(data.error || 'Permintaan gagal.');
  return data;
};

export default function AdminTwoFactorCard({ showNotification }) {
  const [status, setStatus] = useState(null);
  const [step, setStep] = useState('idle'); // idle | password | scan | codes | disable
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState(null);
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    request('status').then(({ data }) => { if (active) setStatus(data); }).catch(() => {});
    return () => { active = false; };
  }, []);

  if (!status?.supported) return null;

  const go = (next) => { setStep(next); setPassword(''); setCode(''); setError(''); };
  const run = async (event, action) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try { await action(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const startSetup = (event) => run(event, async () => {
    const { secret, uri } = await request('setup', { password });
    const { default: QRCode } = await import('qrcode');
    setSetup({ secret, qr: await QRCode.toDataURL(uri, { margin: 1, width: 200 }) });
    go('scan');
  });
  const confirmSetup = (event) => run(event, async () => {
    const data = await request('enable', { code });
    setRecoveryCodes(data.recoveryCodes);
    setSetup(null);
    setStatus({ ...status, is_enabled: true });
    go('codes');
  });
  const disable = (event) => run(event, async () => {
    await request('disable', { password, code });
    setStatus({ ...status, is_enabled: false });
    go('idle');
    showNotification?.('Verifikasi dua langkah dimatikan.', 'success');
  });
  const revokeDevices = (event) => run(event, async () => {
    await request('revoke-devices', { password, code });
    go('idle');
    showNotification?.('Kepercayaan semua perangkat dicabut.', 'success');
  });

  const passwordField = (
    <label className="block text-xs font-bold text-slate-700">Kata sandi admin saat ini
      <input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} className={`mt-1 ${inputClass}`} />
    </label>
  );
  const codeField = (label) => (
    <label className="block text-xs font-bold text-slate-700">{label}
      <input inputMode="text" autoComplete="one-time-code" required maxLength={12} value={code} onChange={e => setCode(e.target.value)} placeholder="000000" className={`mt-1 font-mono tracking-widest ${inputClass}`} />
    </label>
  );
  const actions = (label) => (
    <div className="flex gap-2">
      <Button size="sm" type="submit" disabled={busy}>{busy ? 'Memproses...' : label}</Button>
      <Button size="sm" type="button" variant="outline" onClick={() => { setSetup(null); go('idle'); }}>Batal</Button>
    </div>
  );

  return (
    <section className="rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <ShieldCheck size={18} className="text-emerald-700" /> Verifikasi dua langkah admin
            <span className={`rounded-[var(--ui-radius-small)] border px-1.5 py-0.5 text-[10px] ${status.is_enabled ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>{status.is_enabled ? 'Aktif' : 'Belum aktif'}</span>
          </h3>
          <p className="mt-1 text-xs text-slate-500">Login admin meminta kode 6 digit dari aplikasi autentikator di HP, jadi sandi yang bocor saja tidak cukup.</p>
        </div>
        {step === 'idle' && (status.is_enabled
          ? <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => go('revoke')}>Cabut perangkat tepercaya</Button>
            <Button size="sm" variant="outline" onClick={() => go('disable')}>Matikan</Button>
          </div>
          : <Button size="sm" onClick={() => go('password')}>Aktifkan</Button>)}
      </div>

      {error && <p role="alert" className="mt-3 text-xs font-semibold text-rose-700">{error}</p>}

      {step === 'password' && <form onSubmit={startSetup} className="mt-4 max-w-sm space-y-3">{passwordField}{actions('Lanjut')}</form>}

      {step === 'scan' && setup && (
        <form onSubmit={confirmSetup} className="mt-4 flex flex-col gap-4 sm:flex-row">
          <img src={setup.qr} alt="Kode QR untuk aplikasi autentikator" width="200" height="200" className="rounded-[var(--ui-radius-control)] border border-slate-200 bg-white" />
          <div className="max-w-sm space-y-3">
            <p className="text-xs leading-relaxed text-slate-600">Pindai dengan Google Authenticator, Microsoft Authenticator, atau sejenisnya. Tidak bisa memindai? Ketik kunci ini:</p>
            <p className="break-all font-mono text-xs font-bold text-slate-800">{setup.secret}</p>
            {codeField('Kode 6 digit dari aplikasi')}
            {actions('Aktifkan')}
          </div>
        </form>
      )}

      {step === 'codes' && (
        <div className="mt-4 rounded-[var(--ui-radius-control)] border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs font-bold text-amber-900">Simpan kode pemulihan ini sekarang. Kode hanya tampil sekali dan dipakai bila HP Anda hilang.</p>
          <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-sm text-slate-900 sm:max-w-xs">{recoveryCodes.map(item => <span key={item}>{item}</span>)}</div>
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(recoveryCodes.join('\n'))}>Salin</Button>
            <Button size="sm" onClick={() => { setRecoveryCodes([]); go('idle'); }}>Sudah saya simpan</Button>
          </div>
        </div>
      )}

      {step === 'disable' && <form onSubmit={disable} className="mt-4 max-w-sm space-y-3">{passwordField}{codeField('Kode autentikator atau kode pemulihan')}{actions('Matikan')}</form>}
      {step === 'revoke' && <form onSubmit={revokeDevices} className="mt-4 max-w-sm space-y-3">
        <p className="text-xs text-slate-600">Login berikutnya di semua browser akan meminta kode lagi.</p>
        {passwordField}{codeField('Kode autentikator atau kode pemulihan')}{actions('Cabut semua')}
      </form>}
    </section>
  );
}
