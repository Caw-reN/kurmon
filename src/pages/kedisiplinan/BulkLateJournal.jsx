import { useEffect, useState } from 'react';
import { Button, Modal } from '../../components/ui.jsx';
import { CustomSelect } from '../../components/CustomSelect.jsx';
import { requestKbm } from '../../utils/principalKbmJournals.js';
import { getSchoolDate } from '../../utils/schoolDate.js';

const field = 'w-full rounded-[var(--ui-radius-control)] border border-slate-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900';
const empty = { materi: '', kegiatan: '' };
const sessionKey = row => JSON.stringify([row.tanggal, row.kelas, row.mapel]);
const labels = { saved: 'Berhasil disimpan', duplicate: 'Sudah terisi', invalid: 'Perlu diperbaiki', error: 'Gagal disimpan' };
const isComplete = row => row.result?.status === 'saved' || row.result?.status === 'duplicate';

export default function BulkLateJournal({ sessionId, teacherCode, days, onClose, onSaved }) {
  const key = `kurmon-jurnal-templat:${teacherCode}`;
  const [template, setTemplate] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      return typeof saved?.materi === 'string' && typeof saved?.kegiatan === 'string'
        ? { materi: saved.materi.slice(0, 4000), kegiatan: saved.kegiatan.slice(0, 8000) } : empty;
    } catch {
      return empty;
    }
  });
  const [data, setData] = useState(null);
  const [subject, setSubject] = useState('');
  const [selected, setSelected] = useState([]);
  const [review, setReview] = useState(null);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const today = getSchoolDate();

  useEffect(() => {
    const controller = new AbortController();
    const midnight = Date.parse(`${today}T00:00:00Z`);
    const past = offset => new Date(midnight - offset * 86400000).toISOString().slice(0, 10);
    const params = new URLSearchParams({ start: past(days), end: past(1) });
    requestKbm(`isi-massal?${params}`, sessionId, { signal: controller.signal })
      .then(result => {
        if (controller.signal.aborted) return;
        setData(result);
        setSubject(previous => result.candidates.some(row => row.mapel === previous) ? previous : result.candidates[0]?.mapel || '');
      })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [sessionId, days, today, revision]);

  const choices = (data?.candidates || []).filter(row => row.mapel === subject);
  const retryable = (review || []).filter(row => !isComplete(row));

  async function save(event) {
    event.preventDefault();
    if (pending || !retryable.length) return;
    setPending(true);
    setError('');
    setFeedback('');
    try {
      const results = await requestKbm('isi-massal', sessionId, {
        body: { entries: retryable.map(({ tanggal, kelas, mapel, materi, kegiatan }) => ({ tanggal, kelas, mapel, materi, kegiatan })) },
      });
      const byKey = new Map(retryable.map((row, index) => [sessionKey(row), results[index]]));
      setReview(previous => previous.map(row => byKey.has(sessionKey(row)) ? { ...row, result: byKey.get(sessionKey(row)) } : row));
      const saved = results.filter(row => row.status === 'saved').length;
      const duplicates = results.filter(row => row.status === 'duplicate').length;
      setFeedback(`${saved} disimpan · ${duplicates} sudah terisi · ${results.length - saved - duplicates} perlu diperiksa.`);
      setRevision(value => value + 1);
      onSaved();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setPending(false);
    }
  }

  function saveTemplate() {
    try {
      localStorage.setItem(key, JSON.stringify(template));
      setFeedback('Templat tersimpan di browser ini.');
    } catch {
      setError('Templat tidak dapat disimpan di browser ini.');
    }
  }

  return (
    <Modal isOpen title="Isi Massal Jurnal Terlewat" maxWidth="max-w-3xl" onClose={() => { if (!pending) onClose(); }}>
      <div className="space-y-4 text-sm">
        {error && <p className="text-rose-700" role="alert">{error}</p>}
        {feedback && <p role="status">{feedback}</p>}
        {!data && !error && <p role="status">Memuat sesi terjadwal…</p>}
        {data && !review && (
          <>
            <p>Pilih hingga 20 sesi lampau untuk satu mata pelajaran. Rentang daftar mengikuti filter {days} hari.</p>
            {choices.length ? (
              <>
                <CustomSelect
                  ariaLabel="Mata pelajaran isi massal"
                  value={subject}
                  options={[...new Set(data.candidates.map(row => row.mapel))].map(value => ({ value, label: value }))}
                  onChange={value => { setSubject(value); setSelected([]); }}
                />
                <div className="max-h-48 space-y-1 overflow-y-auto">
                  {choices.map(row => {
                    const id = sessionKey(row);
                    const checked = selected.includes(id);
                    return (
                      <label key={id} className="flex items-center gap-2 rounded-xl border border-slate-200 p-2 dark:border-zinc-700">
                        <input type="checkbox" checked={checked} disabled={!checked && selected.length >= 20}
                          onChange={() => setSelected(previous => checked ? previous.filter(item => item !== id) : [...previous, id])} />
                        {row.tanggal} · {row.kelas} · Jam {row.jam.join(', ')}
                      </label>
                    );
                  })}
                </div>
                <label className="block">Templat materi pokok
                  <textarea className={field} maxLength={4000} rows={2} value={template.materi} onChange={event => setTemplate({ ...template, materi: event.target.value })} />
                </label>
                <label className="block">Templat kegiatan pembelajaran
                  <textarea className={field} maxLength={8000} rows={2} value={template.kegiatan} onChange={event => setTemplate({ ...template, kegiatan: event.target.value })} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={saveTemplate} disabled={!template.materi.trim() || !template.kegiatan.trim()}>Simpan Templat</Button>
                  <Button onClick={() => { setFeedback(''); setReview(choices.filter(row => selected.includes(sessionKey(row))).map(row => ({ ...row, ...template }))); }}
                    disabled={!selected.length}>Tinjau {selected.length} Sesi</Button>
                </div>
              </>
            ) : <p>Tidak ada sesi lampau yang perlu dilengkapi.</p>}
          </>
        )}
        {review && (
          <form className="space-y-3" onSubmit={save}>
            <p>Periksa materi dan kegiatan setiap sesi sebelum menyimpan. Presensi siswa tetap terpisah.</p>
            {review.map((row, index) => (
              <fieldset key={sessionKey(row)} disabled={pending || isComplete(row)} className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-zinc-700">
                <legend className="px-1 font-semibold">{row.tanggal} · {row.kelas} · {row.mapel} · Jam {row.jam.join(', ')}</legend>
                {row.result && <p><strong>{labels[row.result.status]}</strong>{row.result.message && ` · ${row.result.message}`}</p>}
                <label className="block">Materi pokok
                  <textarea className={field} required rows={2} maxLength={4000} value={row.materi}
                    onChange={event => setReview(previous => previous.map((item, i) => i === index ? { ...item, materi: event.target.value } : item))} />
                </label>
                <label className="block">Kegiatan pembelajaran
                  <textarea className={field} required rows={2} maxLength={8000} value={row.kegiatan}
                    onChange={event => setReview(previous => previous.map((item, i) => i === index ? { ...item, kegiatan: event.target.value } : item))} />
                </label>
              </fieldset>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={pending} onClick={() => { setReview(null); setSelected([]); setFeedback(''); setError(''); }}>Kembali ke Pilihan</Button>
              <Button type="submit" disabled={pending || !retryable.length || retryable.some(row => !row.materi.trim() || !row.kegiatan.trim())}>
                {pending ? 'Menyimpan…' : `Simpan ${retryable.length} Jurnal Susulan`}
              </Button>
            </div>
          </form>
        )}
        {data && (
          <details className="rounded-xl border border-slate-200 p-3 dark:border-zinc-700">
            <summary className="cursor-pointer font-semibold">Rekap Jurnal Susulan Saya ({data.late.length})</summary>
            {data.late.length ? (
              <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto">
                {data.late.map(row => <li key={row.id}>{row.tanggal} · {row.kelas} · {row.mapel} · Jam {row.jam_ke} · diisi {row.submitted_at.replace('T', ' ')} WIB</li>)}
              </ul>
            ) : <p className="mt-2">Belum ada jurnal susulan pada rentang ini.</p>}
          </details>
        )}
      </div>
    </Modal>
  );
}
