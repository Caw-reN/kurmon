const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const clockTime = value => /^\d{1,2}:\d{2}(?::\d{2})?$/.test(String(value || '').trim()) ? String(value).trim().slice(0, 5) : '';

export function monthlyAttendanceCell(record) {
  if (!record) return '<td>-</td>';
  const status = String(record.status || '').trim();
  const stLow = status.toLowerCase();
  const incoming = clockTime(record.in);
  const outgoing = clockTime(record.out);
  const hasScan = Boolean(incoming || outgoing || (Array.isArray(record.taps) && record.taps.length));
  if ((record.isHoliday || stLow === 'libur') && !hasScan) return '<td class="day-holiday">LIBUR</td>';
  if (stLow === 'sakit') return '<td class="bg-sakit">S</td>';
  if (['izin', 'dinas luar', 'dispensasi', 'cuti'].includes(stLow)) return '<td class="bg-izin">I</td>';
  if (stLow === 'alpa' || stLow === 'alpa (tanpa keterangan)' || stLow === 'belum scan') return '<td class="bg-alpa">A</td>';
  if (stLow.startsWith('pkl') || ['prapkl', 'pra-pkl', 'pra pkl'].includes(stLow)) return `<td class="day-pkl">${escapeHtml(status)}</td>`;
  if (record.isManual && status && !['hadir', 'terlambat', 'mutasi'].includes(stLow)) return '<td class="bg-izin">I</td>';
  if (incoming || outgoing) return `<td class="${record.isLate || stLow === 'terlambat' ? 'bg-terlambat' : 'bg-hadir'}"><span class="day-time">${escapeHtml(incoming || '—')}</span><br><span class="day-time">${escapeHtml(outgoing || '—')}</span></td>`;
  if (record.isLate || stLow === 'terlambat') return '<td class="bg-terlambat">T</td>';
  if (stLow === 'hadir' || hasScan) return '<td class="bg-hadir">H</td>';
  return '<td>-</td>';
}

export function monthlyAttendanceTotals(people, days) {
  const totals = { hadir: {}, terlambat: {}, izin: {}, sakit: {}, alpa: {} };
  for (const day of days) {
    for (const field of Object.keys(totals)) totals[field][day] = 0;
    for (const person of people) {
      const record = person.days?.[day];
      if (!record) continue;
      const status = String(record.status || '').trim();
      const stLow = status.toLowerCase();
      const hasScan = Boolean(clockTime(record.in) || clockTime(record.out) || (Array.isArray(record.taps) && record.taps.length));
      if ((record.isHoliday || stLow === 'libur') && !hasScan) continue;
      if (stLow === 'mutasi' || record.isMutasi) continue;
      if (stLow === 'sakit') totals.sakit[day]++;
      else if (['izin', 'dinas luar', 'dispensasi', 'cuti'].includes(stLow)) totals.izin[day]++;
      else if (['alpa', 'alpa (tanpa keterangan)', 'belum scan'].includes(stLow)) totals.alpa[day]++;
      else if (record.isLate || stLow === 'terlambat') {
        totals.hadir[day]++;
        totals.terlambat[day]++;
      } else if (hasScan || stLow === 'hadir' || stLow.startsWith('pkl') || ['prapkl', 'pra-pkl', 'pra pkl'].includes(stLow)) totals.hadir[day]++;
      else if (record.isManual && status) totals.izin[day]++;
    }
  }
  return totals;
}
