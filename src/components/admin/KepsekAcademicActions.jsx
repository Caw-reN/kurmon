import { useEffect, useState } from 'react';
import { Modal } from '../ui.jsx';
import { requestKbm } from '../../utils/principalKbmJournals.js';

const field = 'w-full rounded-[var(--ui-radius-control)] border border-slate-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900';
const action = 'rounded-[var(--ui-radius-control)] bg-teal-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50';

export function KepsekQuickJournal({ row, authToken, onClose, onSaved }) {
  const [materi, setMateri] = useState('');
  const [kegiatan, setKegiatan] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    try {
      await requestKbm('isi-cepat', authToken, {
        body: { tanggal: row.date, kode: row.code, kelas: row.className, mapel: row.subject, materi, kegiatan },
      });
      onSaved();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal isOpen title="Isi Cepat Jurnal Terlewat" onClose={() => { if (!pending) onClose(); }}>
      <form className="space-y-3" onSubmit={save}>
        <p className="text-sm">{row.date} · {row.teacher} · {row.className} · {row.subject}</p>
        <p className="text-xs text-slate-500">Jurnal dicatat untuk guru yang terjadwal. Riwayat mencatat akun pengelola yang mengisi.</p>
        <label className="block text-sm">Materi pokok
          <input className={field} required value={materi} maxLength={4000} onChange={event => setMateri(event.target.value)} />
        </label>
        <label className="block text-sm">Kegiatan pembelajaran
          <textarea className={field} required rows={4} maxLength={8000} value={kegiatan} onChange={event => setKegiatan(event.target.value)} />
        </label>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <button type="submit" className={action} disabled={pending || !materi.trim() || !kegiatan.trim()}>Simpan Jurnal Susulan</button>
      </form>
    </Modal>
  );
}

export function KepsekFollowUp({ initial, authToken, today, onClose }) {
  const [form, setForm] = useState({ title: initial.title, owner: initial.owner, due: today });
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    requestKbm('tindak-lanjut', authToken, { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setTasks(rows); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [authToken, reload]);

  async function save(task) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const saved = await requestKbm('tindak-lanjut', authToken, { body: task });
      setTasks(previous => [saved, ...(previous || []).filter(item => item.id !== saved.id)]);
      if (!task.id) setForm({ title: '', owner: '', due: today });
    } catch (cause) {
      setError(cause.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal isOpen title="Tindak Lanjut Akademik" maxWidth="max-w-2xl" onClose={() => { if (!pending) onClose(); }}>
      <form className="space-y-2" onSubmit={event => { event.preventDefault(); save(form); }}>
        {[
          ['title', 'Judul tindak lanjut', 'text', 240],
          ['owner', 'Penanggung jawab', 'text', 120],
          ['due', 'Tenggat', 'date'],
        ].map(([key, label, type, maxLength]) => (
          <label key={key} className="block text-sm">{label}
            <input className={field} required type={type} maxLength={maxLength} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} />
          </label>
        ))}
        <button type="submit" className={action} disabled={pending || !tasks}>Tambah Tindak Lanjut</button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-rose-700">{error} <button type="button" className="underline" onClick={() => { setError(''); setReload(reload + 1); }}>Muat ulang</button></p>}
      <ul className="mt-3 space-y-2">
        {tasks?.map(task => (
          <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-2 text-sm dark:border-zinc-700">
            <div><strong>{task.title}</strong><p>{task.owner} · {task.due} · {task.done ? 'Selesai' : task.due < today ? 'Lewat tenggat' : 'Terbuka'}</p></div>
            <button type="button" className={action} disabled={pending} onClick={() => save({ ...task, done: !task.done })}>{task.done ? 'Buka kembali' : 'Tandai Selesai'}</button>
          </li>
        ))}
      </ul>
      {!tasks && !error && <p role="status">Memuat tindak lanjut…</p>}
      {tasks?.length === 0 && <p>Belum ada tindak lanjut.</p>}
    </Modal>
  );
}
