import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { AlertCircle, RefreshCw, Search, ShieldCheck, User } from '../components/ui/publicIconComponents.js';
import KaraPeek from '../components/landing/KaraPeek.jsx';
import { DEFAULT_SCHOOL_NAME } from '../utils/schoolIdentity.js';
import { verifyPklLetter } from '../utils/pklLetterVerification.js';
import '../components/landing/lanyardCard.css';
import '../components/landing/accessCard.css';
import './validasiSiswa.css';

const PATH = '/validasi-siswa';

/** Kartu baru memakai #k=…; ?v= dan ?token= dipertahankan untuk kartu yang sudah tercetak. */
function readTokenFromUrl() {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return hash.get('k') || query.get('v') || query.get('token') || '';
}

const FAILURES = {
  SCAN_REQUIRED: { head: 'Scan kartu dulu', title: 'Halaman ini dibuka lewat QR kartu', kara: 'kara-penasaran' },
  OWNER_ONLY: { head: 'Kartu digital', title: 'Hanya untuk pemilik kartu', kara: 'kara-berpikir' },
  USED: { head: 'QR sudah berganti', title: 'Scan QR yang terbaru', kara: 'kara-penasaran' },
  INVALID: { head: 'Bukan kartu asli', title: 'Kartu ini tidak dikenali', kara: 'kara-kaget' },
  EXPIRED: { head: 'Kode ditolak', title: 'Kode kartu kedaluwarsa', kara: 'kara-sedih' },
  INACTIVE: { head: 'Tidak aktif', title: 'Kartu sudah tidak berlaku', kara: 'kara-sedih' },
  NETWORK: { head: 'Belum tersambung', title: 'Kartu belum bisa diperiksa', kara: 'kara-sedih' },
};

const clock = () => new Date().toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour12: false });

/** Jam berjalan: tangkapan layar halaman ini langsung ketahuan karena jamnya diam. */
function LiveCheck({ label }) {
  const [time, setTime] = useState(clock);
  useEffect(() => {
    const id = window.setInterval(() => setTime(clock()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return <div className="vs-live"><i aria-hidden="true" /><span>{label}</span><b>{time}</b></div>;
}

function TiltCard({ children }) {
  const ref = useRef(null);
  const onMove = (event) => {
    const box = ref.current.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    ref.current.classList.add('is-moving');
    ref.current.style.setProperty('--ry', `${(x - 0.5) * 12}deg`);
    ref.current.style.setProperty('--rx', `${(0.5 - y) * 9}deg`);
    ref.current.style.setProperty('--hx', `${100 - x * 100}%`);
  };
  const onLeave = () => {
    ref.current.classList.remove('is-moving');
    ['--rx', '--ry'].forEach((name) => ref.current.style.setProperty(name, '0deg'));
  };
  return (
    <div ref={ref} className="vs-tilt" onPointerMove={onMove} onPointerLeave={onLeave} onPointerUp={(e) => e.pointerType !== 'mouse' && onLeave()} onPointerCancel={onLeave}>
      <div className="ka-card">
        <span className="ka-slot" aria-hidden="true" />
        <span className="vs-holo" aria-hidden="true" />
        {children}
        <div className="ka-foot"><span>{DEFAULT_SCHOOL_NAME}</span><span className="ka-barcode" aria-hidden="true" /></div>
      </div>
    </div>
  );
}

const Head = ({ kind, title }) => (
  <div className="ka-head"><div className="ka-kind">{kind}</div><div className="ka-title">{title}</div></div>
);

function StudentView({ student, access, scanCount }) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const owner = access === 'owner';
  const rows = [['Kelas', student.kelas], ['Jurusan', student.jurusan], ['NIS', student.nis], ['Tempat, tanggal lahir', student.ttl], ['Total scan', scanCount ? `${scanCount} kali` : '']].filter(([, value]) => value);
  return (
    <>
      <Head kind="KARTU PELAJAR" title={owner ? 'Kartu digitalmu' : 'Validasi kartu'} />
      <div className="vs-verified"><ShieldCheck size={16} aria-hidden="true" /> Siswa aktif</div>
      <div className="vs-id">
        <div className="vs-photo">
          {student.photo && !photoFailed
            ? <img src={student.photo} alt={`Foto ${student.name}`} onError={() => setPhotoFailed(true)} />
            : <User aria-label="Foto belum ada" />}
        </div>
        <div className="vs-who">
          <h1>{student.name || 'Nama belum tersedia'}</h1>
          <p>{DEFAULT_SCHOOL_NAME}</p>
        </div>
      </div>
      <dl className="vs-rows">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <LiveCheck label={owner ? 'Waktu sekolah · WIB' : 'Cocokkan foto dengan pemegang kartu'} />
    </>
  );
}

function FailureView({ failure, onRetry, onLogin }) {
  const view = FAILURES[failure.code] || FAILURES.NETWORK;
  const canLogin = failure.code === 'OWNER_ONLY' || failure.code === 'SCAN_REQUIRED';
  return (
    <>
      <Head kind="KARTU PELAJAR" title={view.head} />
      <div className="ka-photo"><KaraPeek mood={view.kara} /></div>
      <div className="ka-body" role="alert">
        <h1 className="vs-title">{view.title}</h1>
        <p className="vs-text">{failure.message}</p>
        {view === FAILURES.NETWORK && (
          <button type="button" className="ka-go" onClick={onRetry}><span>Coba lagi</span><span className="ka-arr"><RefreshCw size={18} aria-hidden="true" /></span></button>
        )}
        {canLogin && (
          <button type="button" className="ka-go" onClick={onLogin}><span>Login siswa</span><span className="ka-arr"><User size={18} aria-hidden="true" /></span></button>
        )}
        <Link to="/" className="ka-ghost ka-ghost-link">Ke beranda</Link>
      </div>
    </>
  );
}

function LetterView({ initialNumber, initialCode }) {
  const [number, setNumber] = useState(initialNumber);
  const [busy, setBusy] = useState(false);
  const [letter, setLetter] = useState(null);
  const [error, setError] = useState('');
  const [fromQr, setFromQr] = useState(false);

  const check = useCallback(async (value, code = '') => {
    const clean = String(value || '').trim();
    setLetter(null);
    if (!code && (clean.length < 3 || clean.length > 100)) { setError('Isi nomor surat lengkap seperti yang tercetak.'); return; }
    setError('');
    setBusy(true);
    try {
      const surat = await verifyPklLetter({ code, number: clean });
      setLetter(surat);
      setNumber(surat.nomor_surat);
      setFromQr(Boolean(code));
    } catch (err) {
      setError(err instanceof TypeError ? 'Tidak bisa terhubung ke server. Coba lagi.' : err.message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { if (initialCode || initialNumber) check(initialNumber, initialCode); }, [initialCode, initialNumber, check]);

  const rows = letter ? [
    ['Nomor', letter.nomor_surat], ['Tempat PKL', letter.nama_perusahaan], ['Alamat', letter.alamat_perusahaan],
    ['Peserta', letter.jumlah_siswa ? `${letter.jumlah_siswa} siswa` : ''], ['Kelas', Array.isArray(letter.kelas_list) ? letter.kelas_list.join(', ') : ''],
  ].filter(([, value]) => value) : [];

  return (
    <>
      <Head kind="SURAT PKL" title={letter ? (fromQr ? 'QR surat cocok dengan arsip' : 'Surat tercatat') : 'Cek surat PKL'} />
      <div className="ka-photo"><KaraPeek mood={letter ? 'kara-gembira' : error ? 'kara-kaget' : 'kara-penasaran'} /></div>
      <form className="ka-body" onSubmit={(e) => { e.preventDefault(); check(number); }}>
        <p className="ka-hello">Ketik nomor di surat pengantar PKL.</p>
        <label className="ka-field">
          <span className="ka-label">Nomor surat</span>
          <span className="ka-input plain"><input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="012/PKL/SMK-KG2/XII/2026" maxLength={120} /></span>
        </label>
        {error && <div className="ka-err" role="alert"><AlertCircle size={15} className="mt-0.5 shrink-0" /><span>{error}</span></div>}
        <button type="submit" className="ka-go" disabled={busy}><span>{busy ? 'Memeriksa…' : 'Cek surat'}</span><span className="ka-arr">{busy ? <span className="ka-spin" /> : <Search size={18} aria-hidden="true" />}</span></button>
      </form>
      {letter && (
        <div role="status">
          <dl className="vs-rows">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <LiveCheck label={letter.status_label || 'Tercatat di sekolah'} />
          <p className="ka-hello">Pencarian ini memeriksa nomor dan status di arsip sekolah.</p>
          <a className="ka-ghost ka-ghost-link" href="https://tte.komdigi.go.id/" target="_blank" rel="noopener noreferrer">Cek TTE pada PDF di Komdigi</a>
        </div>
      )}
    </>
  );
}

export default function ValidasiSiswa() {
  const { setIsLoginModalOpen } = useOutletContext() || {};
  const [letterNumber] = useState(() => new URLSearchParams(window.location.search).get('surat') || '');
  const [letterCode] = useState(() => new URLSearchParams(window.location.search).get('kodeSurat') || '');
  const [token, setToken] = useState(readTokenFromUrl);
  const [mode, setMode] = useState(() => ((letterCode || letterNumber) && !token ? 'surat' : 'kartu'));
  const [attempt, setAttempt] = useState(0);
  const visits = useRef({}); // satu id per kode, supaya "Coba lagi" tidak dihitung sebagai scan baru
  const [result, setResult] = useState(null);

  // Token langsung dibuang dari alamat: link yang disalin setelah scan tidak bisa dibuka orang lain.
  useEffect(() => {
    const takeToken = () => {
      const next = readTokenFromUrl();
      if (!next) return;
      window.history.replaceState(window.history.state, '', PATH);
      setToken(next);
      setMode('kartu');
    };
    takeToken();
    window.addEventListener('hashchange', takeToken);
    return () => window.removeEventListener('hashchange', takeToken);
  }, []);

  useEffect(() => {
    if (mode !== 'kartu') return undefined;
    let active = true;
    const visit = (visits.current[token] ||= Math.random().toString(36).slice(2) + Date.now().toString(36));
    setResult(null);
    fetch('/api/student/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, visit }) })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        setResult(data.ok && data.student ? data : { code: data.code || 'NETWORK', message: data.message || 'Server sedang bermasalah. Coba beberapa saat lagi.' });
      })
      .catch(() => { if (active) setResult({ code: 'NETWORK', message: 'Periksa koneksi internet, lalu coba lagi.' }); });
    return () => { active = false; };
  }, [mode, token, attempt]);

  return (
    <div className="ka-scope vs-wrap dark:bg-[#09090B]">
      <div key={mode} className="ka-lanyard ka-hang motion-keep">
        <div className="ka-strap" aria-hidden="true" />
        <div className="ka-clip" aria-hidden="true" />
        <TiltCard>
          {mode === 'surat' ? <LetterView initialNumber={letterNumber} initialCode={letterCode} />
            : !result ? (
              <>
                <Head kind="KARTU PELAJAR" title="Memeriksa…" />
                <div className="ka-photo"><KaraPeek mood="kara-penasaran" /></div>
                <div className="ka-body" role="status"><h1 className="vs-title">Mencocokkan kartu dengan data sekolah</h1></div>
              </>
            )
              : result.student ? <StudentView student={result.student} access={result.access} scanCount={result.scanCount} />
                : <FailureView failure={result} onRetry={() => setAttempt((n) => n + 1)} onLogin={() => setIsLoginModalOpen?.(true)} />}
        </TiltCard>
      </div>
      <button type="button" className="vs-switch" onClick={() => setMode((m) => (m === 'surat' ? 'kartu' : 'surat'))}>
        {mode === 'surat' ? 'Kembali ke kartu pelajar' : 'Cek surat PKL'}
      </button>
    </div>
  );
}
