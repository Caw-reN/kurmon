import { getAcademicDayStatus } from './academicCalendar.js';
import { getHolidayInfoForDate } from './adminHelpers.js';

export function getKbmPeriodDates(start, end) {
  if (![start, end].every(date => /^\d{4}-\d{2}-\d{2}$/.test(date))) return [];
  const first = Date.parse(`${start}T00:00:00Z`);
  const last = Date.parse(`${end}T00:00:00Z`);
  const count = (last - first) / 86400000 + 1;
  if (!Number.isInteger(count) || count < 1 || count > 31) return [];
  if (new Date(first).toISOString().slice(0, 10) !== start || new Date(last).toISOString().slice(0, 10) !== end) return [];
  return Array.from({ length: count }, (_, i) => new Date(first + i * 86400000).toISOString().slice(0, 10));
}

const weekdayFormatter = new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'Asia/Jakarta' });
export const getKbmWeekday = date => weekdayFormatter.format(new Date(`${date}T12:00:00+07:00`));

export function selectKbmScheduleVersion(versions, date) {
  return versions.reduce((selected, version) => version.effectiveDate <= date &&
    (!selected || version.effectiveDate > selected.effectiveDate) ? version : selected, null);
}

export async function requestKbm(path, authToken, { signal, body } = {}) {
  const response = await fetch(`/api/jurnal/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${authToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    signal,
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json();
  if (!response.ok || !payload.ok) throw new Error(payload.error || 'Permintaan gagal.');
  return payload.data;
}

export async function fetchKbmJournals({ start, end, authToken, signal }) {
  const params = new URLSearchParams(start === end ? { tanggal: start } : { start_date: start, end_date: end });
  params.set('limit', '500');
  const rows = [];
  for (let offset = 0; offset <= 50000; offset += 500) {
    params.set('offset', String(offset));
    const response = await fetch(`/api/jurnal/harian?${params}`, {
      headers: { Authorization: `Bearer ${authToken}` },
      signal,
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok || !Array.isArray(payload.data)) throw new Error('Data jurnal gagal dimuat.');
    rows.push(...payload.data);
    if (payload.data.length < 500) return rows;
  }
  throw new Error('Rentang memuat terlalu banyak jurnal.');
}

export function getKbmSlots(dailySlots) {
  return (dailySlots || []).filter(slot => !slot.isBreak).map((slot, index) => ({
    id: slot.id, num: index + 1, label: `Jam Ke-${index + 1}`, time: slot.label || '',
  }));
}

export function buildKbmTeacherSchedule({
  teachers, schedule, slots: JAM_SLOTS, journals = [], kbmDate, academicCalendar, calendarCategories,
  currentActiveJam = 0, elapsedJams = JAM_SLOTS.length,
}) {
  const kbmDay = getKbmWeekday(kbmDate);
  const teacherMap = new Map();
  const normalize = value => String(value ?? '').trim().toLowerCase();
  const teacherLookup = new Map(teachers.flatMap(teacher =>
    [teacher.code, teacher.id, teacher.username].filter(Boolean).map(value => [normalize(value), teacher])
  ));
  const slotNumbers = new Map(JAM_SLOTS.map(slot => [String(slot.id), slot.num]));
  const journalKey = (code, className, subject) => JSON.stringify([normalize(code), normalize(className), normalize(subject)]);
  const submittedPeriods = new Map();
  for (const journal of journals) {
    const key = journalKey(journal.teacher_code, journal.kelas, journal.mapel);
    if (!submittedPeriods.has(key)) submittedPeriods.set(key, new Map());
    const periods = submittedPeriods.get(key);
    const period = Number(journal.jam_ke);
    const previous = periods.get(period);
    if (!previous || (journal.submitted_at || '') > (previous.submitted_at || '')) periods.set(period, journal);
  }

  for (const item of schedule) {
    if (normalize(item.day || item.hari) !== normalize(kbmDay)) continue;
    const className = item.className || item.kelas;
    if (getHolidayInfoForDate(academicCalendar, calendarCategories, kbmDate, className) || getAcademicDayStatus(kbmDate, academicCalendar, calendarCategories, className)?.exemptJournal) continue;
    const slotId = item.slotId ?? item.slot_id;
    const slotNumber = slotNumbers.get(String(slotId)) ?? (slotId == null ? Number(item.jamKe ?? item.jam_ke) : null);
    if (!Number.isInteger(slotNumber) || slotNumber < 1) continue;
    const subject = item.subject || item.subjectName || item.mapel;
    const codes = String(item.teacherCode || item.teacher_code || '').split(',').map(code => code.trim()).filter(Boolean);

    for (const code of codes) {
      const teacher = teacherLookup.get(normalize(code));
      const teacherCode = teacher?.code || code;
      const key = normalize(teacherCode);
      const existing = teacherMap.get(key) || {
        id: teacher?.id || teacherCode,
        code: teacherCode,
        name: teacher?.name || teacher?.nama || item.teacherName || teacherCode,
        nip: teacher?.nip || '-',
        subjects: new Set(), classes: new Set(), rooms: new Set(),
        assignedJams: [], lessons: [], journalGroups: new Map(),
      };
      existing.assignedJams.push(slotNumber);
      if (subject) existing.subjects.add(subject);
      if (className) existing.classes.add(className);
      if (item.roomId || item.room) existing.rooms.add(item.roomId || item.room);
      const groupKey = journalKey(teacherCode, className, subject);
      const journal = [teacherCode, code, teacher?.id, teacher?.username].filter(Boolean)
        .map(identifier => submittedPeriods.get(journalKey(identifier, className, subject))?.get(slotNumber))
        .find(Boolean);
      const group = existing.journalGroups.get(groupKey) || {
        className, subject, periods: new Set(), journal: null,
      };
      group.periods.add(slotNumber);
      if (journal && (!group.journal || (journal.submitted_at || '') > (group.journal.submitted_at || ''))) {
        group.journal = journal;
      }
      existing.journalGroups.set(groupKey, group);
      existing.lessons.push({ slotNumber, groupKey, className, subject, room: item.roomId || item.room });
      teacherMap.set(key, existing);
    }
  }

  return Array.from(teacherMap.values()).map(item => {
    const assignedJams = [...new Set(item.assignedJams)].sort((a, b) => a - b);
    const isCurrentlyTeaching = assignedJams.includes(currentActiveJam);
    const isFinished = assignedJams.length > 0 && assignedJams.every(jam => jam <= elapsedJams);
    const jamStartObj = JAM_SLOTS.find(slot => slot.num === assignedJams[0]);
    const jamEndObj = JAM_SLOTS.find(slot => slot.num === assignedJams[assignedJams.length - 1]);
    return {
      ...item,
      subject: [...item.subjects].join(', ') || '-',
      className: [...item.classes].join(', ') || '-',
      room: [...item.rooms].join(', ') || '-',
      assignedJams,
      jamLabelText: `Jam ${assignedJams.join(', ')}`,
      timeRangeText: jamStartObj && jamEndObj ? `${jamStartObj.time.split(' - ')[0]} - ${jamEndObj.time.split(' - ')[1]}` : '-',
      totalJP: assignedJams.length,
      statusKBM: isCurrentlyTeaching ? 'Sedang Mengajar' : isFinished ? 'Selesai Mengajar' : 'Akan Mengajar',
      isCurrentlyTeaching,
      isJurnalFilled: [...item.journalGroups.values()].every(group => group.journal),
    };
  });
}
