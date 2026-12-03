import { useMemo, useState } from 'react';
import { buildClassIssues, studentIssueClass, studentIssueNis } from '../../utils/classIssues.mjs';

const types = [
  ['all', 'Semua temuan', 'bg-slate-50 text-slate-800'],
  ['late', 'Terlambat berulang', 'bg-amber-50 text-amber-900'],
  ['absent', 'Alpa tercatat', 'bg-rose-50 text-rose-900'],
  ['pending', 'Pengajuan menunggu', 'bg-sky-50 text-sky-900'],
  ['identity', 'Identitas belum lengkap', 'bg-purple-50 text-purple-900'],
];
const name = student => student.namaSiswa || student.name || student.nama || student.nama_siswa || student.nama_lengkap || studentIssueNis(student);

export default function ClassIssuesSummary({ students, attendance, attendanceState, onRetry, onReview, onFollowUp, canAdd, lockedClass, allowAll }) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selectedClass, setSelectedClass] = useState('all');
  const [type, setType] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const className = lockedClass || (allowAll ? selectedClass : '');
  const scopedStudents = useMemo(() => students.filter(student => className && (className === 'all' || studentIssueClass(student) === className)), [students, className]);
  const rows = useMemo(() => buildClassIssues(scopedStudents, attendanceState === 'ready' ? attendance : [], { month, today }), [scopedStudents, attendance, attendanceState, month, today]);
  const filtered = rows.filter(row => (type === 'all' || row.issues.some(issue => issue.type === type)) && `${name(row.student)} ${studentIssueNis(row.student)}`.toLowerCase().includes(query.toLowerCase()));
  const pages = Math.max(1, Math.ceil(filtered.length / 8));
  const currentPage = Math.min(page, pages);
  const classes = [...new Set(students.map(studentIssueClass).filter(Boolean))].sort();
  const change = setter => event => { setter(event.target.value); setPage(1); };
  return (
    <section className="ui-card space-y-4 p-4 sm:p-5" aria-labelledby="class-issues-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="class-issues-title" className="text-base font-bold text-slate-900">Ringkasan masalah kelas</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">Terlambat minimal 3 hari dalam bulan terpilih. Alpa hanya dari catatan yang disetujui. Identitas memakai data siswa saat ini.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {lockedClass ? <span className="self-end rounded-[var(--ui-radius-small)] bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-950">{lockedClass}</span> : allowAll && (
            <label className="grid gap-1 text-xs font-semibold">Kelas<select value={selectedClass} onChange={change(setSelectedClass)} className="rounded-[var(--ui-radius-control)] border border-slate-200 bg-white p-2 text-sm"><option value="all">Semua kelas</option>{classes.map(value => <option key={value}>{value}</option>)}</select></label>
          )}
          <label className="grid gap-1 text-xs font-semibold">Bulan<input type="month" value={month} max={today.slice(0, 7)} onChange={event => { if (event.target.value) change(setMonth)(event); }} className="rounded-[var(--ui-radius-control)] border border-slate-200 bg-white p-2 text-sm" /></label>
        </div>
      </div>
      {!className ? <p className="text-sm text-amber-900">Kelas perwalian belum ditetapkan. Hubungi admin untuk menghubungkan akun dengan kelas.</p> : <>
        {attendanceState !== 'ready' && <div className="flex flex-wrap items-center gap-3 rounded-[var(--ui-radius-small)] bg-amber-50 p-3 text-sm text-amber-950" role="status">
          {attendanceState === 'loading' ? 'Memuat data kehadiran…' : 'Data kehadiran belum tersedia. Ringkasan belum lengkap.'}
          {attendanceState !== 'loading' && <button type="button" onClick={onRetry} className="font-semibold underline">Muat ulang</button>}
        </div>}
        {attendanceState === 'ready' && attendance.length >= 50000 && <p className="text-sm text-amber-900">Batas pengambilan data tercapai. Temuan hanya mencakup catatan yang berhasil dimuat.</p>}
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5" aria-label="Filter jenis masalah">
          {types.map(([key, label, tone]) => <button key={key} type="button" aria-pressed={type === key} onClick={() => { setType(key); setPage(1); }} className={`rounded-[var(--ui-radius-small)] border p-3 text-left ${tone} ${type === key ? 'border-[var(--ui-primary)] ring-1 ring-[var(--ui-primary)]' : 'border-transparent'}`}>
            <span className="block text-xs font-semibold">{label}</span>
            <span className="mt-1 block text-xl font-bold">{attendanceState !== 'ready' && key !== 'identity' ? '—' : rows.filter(row => key === 'all' || row.issues.some(issue => issue.type === key)).length}</span>
            <span className="text-xs">siswa</span>
          </button>)}
        </div>
        <label className="block text-xs font-semibold">Cari siswa<input value={query} onChange={change(setQuery)} placeholder="Nama atau NIS" className="mt-1 block w-full rounded-[var(--ui-radius-control)] border border-slate-200 bg-white px-3 py-2 text-sm sm:max-w-sm" /></label>
        <p className="text-xs text-slate-600">{scopedStudents.length} siswa dalam cakupan. Satu siswa dapat memiliki beberapa jenis temuan. Pengajuan tetap diproses petugas berwenang.</p>
        <ul className="divide-y divide-slate-100">
          {filtered.slice((currentPage - 1) * 8, currentPage * 8).map(({ student, issues }) => <li key={studentIssueNis(student)} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-sm font-semibold text-slate-900">{name(student)}</p>
              <p className="mt-1 text-xs text-slate-600">{studentIssueClass(student)} · NIS {studentIssueNis(student)}</p>
              <div className="mt-2 flex flex-wrap gap-2">{issues.map(issue => <span key={issue.type} title={issue.dates.join(', ')} className={`rounded-[var(--ui-radius-badge)] px-2 py-1 text-xs ${types.find(item => item[0] === issue.type)[2]}`}>{issue.label}</span>)}</div>
              {issues.some(issue => issue.dates.length) && <details className="mt-2 text-xs text-slate-600"><summary className="cursor-pointer">Tanggal temuan</summary>{issues.filter(issue => issue.dates.length).map(issue => <p key={issue.type} className="mt-1">{issue.label}: {issue.dates.join(', ')}</p>)}</details>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => onReview(student)} className="rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-2 text-xs font-semibold">Lihat riwayat</button>
              {canAdd && <button type="button" onClick={() => onFollowUp(student, issues)} className="rounded-[var(--ui-radius-control)] bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-950">Catat tindak lanjut</button>}
            </div>
          </li>)}
        </ul>
        {!filtered.length && <p className="py-3 text-sm text-slate-600">{attendanceState === 'ready' ? 'Tidak ada temuan yang sesuai filter pada data yang dimuat.' : 'Belum ada temuan identitas. Data kehadiran masih belum lengkap.'}</p>}
        {pages > 1 && <nav aria-label="Halaman ringkasan masalah" className="flex items-center justify-end gap-3 text-xs"><button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="p-2 disabled:opacity-40">Sebelumnya</button><span>{currentPage} / {pages}</span><button type="button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} className="p-2 disabled:opacity-40">Berikutnya</button></nav>}
      </>}
    </section>
  );
}
