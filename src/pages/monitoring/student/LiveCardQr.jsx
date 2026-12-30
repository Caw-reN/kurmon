import { useCallback, useEffect, useRef, useState } from 'react';
import { studentCardUrl } from '../../../utils/studentCardToken.js';
import './live-card-qr.css';

const POLL_MS = 4000;
const AUTO_HIDE_MS = 3 * 60 * 1000;

const formatTime = (value) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * QR sekali pakai untuk ditunjukkan ke orang yang ingin memeriksa status siswa.
 * Begitu dipindai, server menandai kodenya terpakai dan QR di layar langsung berganti.
 */
export default function LiveCardQr() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ token: '', total: 0, scans: [] });
  const [image, setImage] = useState('');
  const [deadline, setDeadline] = useState(0);
  const [left, setLeft] = useState(0);
  const [justScanned, setJustScanned] = useState(false);
  const [error, setError] = useState('');
  const knownTotal = useRef(null);
  const requestInFlight = useRef(false);

  const load = useCallback(async (withQr) => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    try {
      const res = await fetch(`/api/student/card-live${withQr ? '?qr=1' : ''}`);
      const next = await res.json().catch(() => ({}));
      if (!res.ok || !next.ok) throw new Error(next.error || 'QR belum bisa dimuat.');
      setError('');
      if (withQr && knownTotal.current !== null && next.total > knownTotal.current) setJustScanned(true);
      knownTotal.current = next.total;
      setData(next);
      if (withQr) setDeadline(Date.now() + next.expiresIn * 1000);
    } catch (err) {
      setError(navigator.onLine === false ? 'Tidak ada koneksi internet.' : err.message || 'QR belum bisa dimuat.');
    } finally {
      requestInFlight.current = false;
    }
  }, []);

  useEffect(() => { load(false); }, [load]);

  useEffect(() => {
    if (!open) return undefined;
    const refresh = () => { if (!document.hidden) load(true); };
    refresh();
    const poll = window.setInterval(refresh, POLL_MS);
    const hide = window.setTimeout(() => setOpen(false), AUTO_HIDE_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(poll);
      window.clearTimeout(hide);
      document.removeEventListener('visibilitychange', refresh);
      setImage('');
    };
  }, [open, load]);

  useEffect(() => {
    if (!open || !data.token) return undefined;
    let active = true;
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(studentCardUrl(data.token), { margin: 1, width: 520 }))
      .then((url) => { if (active) setImage({ url, token: data.token }); })
      .catch(() => { if (active) setError('QR gagal digambar. Tutup lalu buka lagi.'); });
    return () => { active = false; };
  }, [open, data.token]);

  useEffect(() => {
    if (!open || !deadline) return undefined;
    const tick = () => setLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [open, deadline]);

  useEffect(() => {
    if (!justScanned) return undefined;
    const id = window.setTimeout(() => setJustScanned(false), 3500);
    return () => window.clearTimeout(id);
  }, [justScanned]);

  return (
    <section aria-label="QR kartu digital" className="ui-card lq">
      <div className="lq-top">
        <div>
          <h3>QR kartu digital</h3>
          <p>Tunjukkan ke orang yang mau memeriksa. Sekali di-scan, QR langsung berganti.</p>
        </div>
        <img src={`/maskot/05-Ekspresi/${justScanned ? 'kara-gembira' : open ? 'kara-senyum' : 'kara-kedip'}.svg`} alt="" key={String(justScanned)} className={justScanned ? 'is-hop' : ''} />
      </div>

      {open && (
        <div className={`lq-stage${justScanned ? ' is-scanned' : ''}`}>
          <div className="lq-code">
            {image?.token === data.token && left > 0 && !error ? <img key={data.token} src={image.url} alt="QR kartu pelajar sekali pakai" /> : <span>{error || 'Menyiapkan QR…'}</span>}
          </div>
          <p className="lq-state" role="status">{justScanned ? 'Berhasil di-scan. Ini QR yang baru.' : 'Arahkan ke kamera pemeriksa'}</p>
          <div className="lq-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, (left / 60) * 100)}%` }} /></div>
          <small>Berganti sendiri dalam {left} detik</small>
        </div>
      )}
      {!open && error && <p className="lq-error" role="alert">{error}</p>}

      <button type="button" className="lq-toggle" onClick={() => setOpen((v) => !v)}>{open ? 'Tutup QR' : 'Tunjukkan QR'}</button>

      <details className="lq-log">
        <summary><span>Riwayat scan</span><b>{data.total} kali</b></summary>
        {data.scans.length === 0 ? <p>Kartumu belum pernah di-scan.</p> : (
          <ul>
            {data.scans.map((scan) => (
              <li key={scan.id}><span>{formatTime(scan.at)}</span><span>{scan.kind === 'live' ? 'QR digital' : 'Kartu fisik'}, {scan.device}</span></li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}
