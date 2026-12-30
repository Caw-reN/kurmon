import { useState } from 'react';
import { Button, Modal } from '../../../components/ui.jsx';
import { Camera, QrCode } from '../../../components/ui/publicIconComponents.js';
import { pklLetterUrl, readPklLetterQr, verifyPklLetter } from '../../../utils/pklLetterVerification.js';

async function decodeQr(file) {
  if (file.size > 12 * 1024 * 1024) throw new Error('Ukuran foto maksimal 12 MB.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Foto belum bisa dibuka. Gunakan gambar JPG atau PNG.');
  });
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
    const { default: jsQR } = await import('jsqr');
    const qr = jsQR(data, width, height);
    if (!qr) throw new Error('QR belum terbaca. Foto lebih dekat dengan pencahayaan yang cukup.');
    return qr.data;
  } finally {
    bitmap.close();
  }
}

export default function CekQrSurat({ onClose }) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function check(readValue) {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const value = await readValue();
      const code = readPklLetterQr(value, window.location.origin);
      if (!code) throw new Error('Gunakan QR surat PKL dari web sekolah ini.');
      setLink(value);
      const surat = await verifyPklLetter({ code });
      setResult({ surat, code });
    } catch (err) {
      setError(err instanceof TypeError ? 'Pemeriksaan gagal. Coba lagi.' : err.message);
    } finally {
      setBusy(false);
    }
  }

  function scanFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) check(() => decodeQr(file));
  }

  return (
    <Modal isOpen onClose={onClose} title="Cek QR Surat PKL" maxWidth="max-w-lg">
      <div className="space-y-4 text-sm text-slate-700">
        <div className="flex flex-wrap gap-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 focus-within:ring-2">
            <Camera size={16} /> Ambil foto QR
            <input className="sr-only" type="file" accept="image/*" capture="environment" disabled={busy} onChange={scanFile} />
          </label>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 focus-within:ring-2">
            <QrCode size={16} /> Pilih gambar QR
            <input className="sr-only" type="file" accept="image/*" disabled={busy} onChange={scanFile} />
          </label>
        </div>
        <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); check(() => link); }}>
          <label className="block font-semibold" htmlFor="pkl-qr-link">Tautan dari QR</label>
          <div className="flex flex-wrap items-center gap-2">
            <input id="pkl-qr-link" className="min-w-0 flex-1 rounded-lg border px-3 py-2" type="url" maxLength={2048} required value={link} onChange={(event) => setLink(event.target.value)} />
            <Button type="submit" size="sm" disabled={busy}>Cek tautan</Button>
          </div>
        </form>
        {busy && <p role="status">Memeriksa QR surat…</p>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        {result && (
          <div role="status" className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
            <p className="font-bold">QR surat cocok dengan arsip</p>
            <p className="break-words">{result.surat.nomor_surat} · {result.surat.status_label}</p>
            <p>{result.surat.nama_perusahaan}</p>
            <a className="inline-block font-semibold underline" href={pklLetterUrl(result.code, window.location.origin)} target="_blank" rel="noopener noreferrer">Buka hasil verifikasi publik</a>
          </div>
        )}
      </div>
    </Modal>
  );
}
