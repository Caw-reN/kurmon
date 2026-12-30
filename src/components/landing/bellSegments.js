/** "07.00 - 08.10" -> [420, 490]; label tidak valid -> null. */
export function parseSlotRange(label) {
  const m = String(label || '').match(/(\d{1,2})[.:](\d{2})\s*[-–]\s*(\d{1,2})[.:](\d{2})/);
  if (!m) return null;
  const start = Number(m[1]) * 60 + Number(m[2]);
  const end = Number(m[3]) * 60 + Number(m[4]);
  return end > start ? [start, end] : null;
}

/** Ubah timeSlots satu hari jadi segmen berurutan dengan nama "Jam ke-N" (berdasar jumlah JP). */
export function buildBellSegments(daySlots) {
  if (!Array.isArray(daySlots)) return [];
  let jp = 0;
  return daySlots
    .map((slot) => ({ slot, range: parseSlotRange(slot?.label) }))
    .filter((item) => item.range)
    .sort((a, b) => a.range[0] - b.range[0])
    .map(({ slot, range }) => {
      const [start, end] = range;
      if (slot.isBreak) return { start, end, rest: true, name: String(slot.labelBreak || '').trim() || 'Istirahat' };
      const count = Math.max(1, Number(slot.jpCount) || 1);
      const first = jp + 1;
      jp += count;
      return { start, end, rest: false, name: count > 1 ? `Jam ke-${first}–${jp}` : `Jam ke-${first}` };
    });
}

/** "Mulai 1 jam 5 menit lagi" / "Selesai 20 menit lalu" untuk jam yang sedang ditunjuk. */
export function describeSegment(segment, minutes) {
  const span = (value) => {
    const total = Math.max(1, Math.ceil(value));
    const hours = Math.floor(total / 60);
    const rest = total % 60;
    return [hours && `${hours} jam`, rest && `${rest} menit`].filter(Boolean).join(' ');
  };
  if (minutes < segment.start) return `mulai ${span(segment.start - minutes)} lagi`;
  if (minutes >= segment.end) return 'sudah selesai';
  return `sisa ${span(segment.end - minutes)}`;
}
