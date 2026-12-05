const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export function parseEsuratIssueDate(rawDate, now = new Date()) {
  const value = rawDate || new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(now);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  return year >= 2020 && year <= 2100 ? { year, month } : null;
}

export function formatEsuratNumber(sequenceNumber, month, year) {
  if (!Number.isSafeInteger(sequenceNumber) || sequenceNumber < 1 || !Number.isSafeInteger(month) || month < 1 || month > 12 || !Number.isSafeInteger(year)) {
    throw new RangeError('Nomor, bulan, atau tahun surat tidak valid.');
  }
  return `B. ${String(sequenceNumber).padStart(3, '0')}/${ROMAN_MONTHS[month - 1]}/KG2/${year}`;
}
