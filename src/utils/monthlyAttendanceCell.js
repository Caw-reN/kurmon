const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const clockTime = value => /^\d{1,2}:\d{2}(?::\d{2})?$/.test(String(value || '').trim()) ? String(value).trim().slice(0, 5) : '';

export function monthlyAttendanceCell(record) {
  if (!record) return '<td>-</td>';
  const status = String(record.status || '');
  const incoming = clockTime(record.in);
  const outgoing = clockTime(record.out);
  const hasScan = Boolean(incoming || outgoing || (Array.isArray(record.taps) && record.taps.length));
  if ((record.isHoliday || status === 'Libur') && !hasScan) return '<td class="day-holiday">LIBUR</td>';
  if (status === 'Sakit') return '<td class="bg-sakit">S</td>';
  if (['Izin', 'Dinas Luar', 'Dispensasi', 'Cuti'].includes(status)) return '<td class="bg-izin">I</td>';
  if (status === 'Alpa' || status === 'Alpa (Tanpa Keterangan)' || status === 'Belum Scan') return '<td class="bg-alpa">A</td>';
  if (status.startsWith('PKL') || ['PraPKL', 'Pra-PKL', 'Pra PKL'].includes(status)) return `<td class="day-pkl">${escapeHtml(status)}</td>`;
  if (incoming || outgoing) return `<td class="${record.isLate || status === 'Terlambat' ? 'bg-terlambat' : 'bg-hadir'}"><span class="day-time">${escapeHtml(incoming || '—')}</span><br><span class="day-time">${escapeHtml(outgoing || '—')}</span></td>`;
  if (record.isLate || status === 'Terlambat') return '<td class="bg-terlambat">T</td>';
  if (status === 'Hadir' || hasScan) return '<td class="bg-hadir">H</td>';
  return '<td>-</td>';
}

export function monthlyAttendanceTotals(people, days) {
  const totals = { hadir: {}, terlambat: {}, izin: {}, sakit: {}, alpa: {} };
  for (const day of days) {
    for (const field of Object.keys(totals)) totals[field][day] = 0;
    for (const person of people) {
      const record = person.days?.[day];
      if (!record) continue;
      const status = String(record.status || '');
      const hasScan = Boolean(clockTime(record.in) || clockTime(record.out) || (Array.isArray(record.taps) && record.taps.length));
      if ((record.isHoliday || status === 'Libur') && !hasScan) continue;
      if (status === 'Sakit') totals.sakit[day]++;
      else if (['Izin', 'Dinas Luar', 'Dispensasi', 'Cuti'].includes(status)) totals.izin[day]++;
      else if (['Alpa', 'Alpa (Tanpa Keterangan)', 'Belum Scan'].includes(status)) totals.alpa[day]++;
      else if (record.isLate || status === 'Terlambat') {
        totals.hadir[day]++;
        totals.terlambat[day]++;
      } else if (hasScan || status === 'Hadir' || status.startsWith('PKL') || ['PraPKL', 'Pra-PKL', 'Pra PKL'].includes(status)) totals.hadir[day]++;
    }
  }
  return totals;
}
