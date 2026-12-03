const normalizeDate = (value) => String(value || '').slice(0, 10);
const normalizeText = (value) => String(value || '').trim().toLowerCase();

const EXAM_PATTERN = /\b(ujian|asesmen|assessment|pts|pas|pat|uts|uas|tka|anbk|sumatif)\b/i;
const HOLIDAY_PATTERN = /\b(libur|cuti bersama|hari raya)\b/i;

export function calendarEventAppliesToClass(event, className = '') {
  const target = normalizeText(className);
  const legacyTargets = Array.isArray(event?.targetClasses) ? event.targetClasses.join(',') : event?.targetClasses;
  const mode = String(event?.applicableClasses || legacyTargets || 'Semua').trim();
  if (!target || ['', 'semua', 'all'].includes(normalizeText(mode))) return true;

  if (mode === 'daily_rotation') {
    const date = normalizeDate(event?._matchDate);
    const selected = event?.dailyClassSchedule?.[date] || [];
    const list = Array.isArray(selected) ? selected : String(selected).split(',');
    return list.some((item) => normalizeText(item) === target);
  }

  const targets = mode.split(',').map(normalizeText).filter(Boolean);
  return targets.some((item) => {
    if (item === target) return true;
    if (item === 'x') return /^(x|10)\b/i.test(target);
    if (item === 'xi') return /^(xi|11)\b/i.test(target);
    if (item === 'xii') return /^(xii|12)\b/i.test(target);
    return target.startsWith(`${item} `);
  });
}

export function classifyAcademicEvent(event, categories = []) {
  const category = categories.find((item) => String(item.id) === String(event?.categoryId));
  const searchable = `${event?.title || ''} ${event?.description || ''} ${category?.name || ''}`;
  const explicitType = normalizeText(event?.eventType);
  const isHoliday = event?.isHoliday === true || event?.isHoliday === 'true' || explicitType === 'holiday' || HOLIDAY_PATTERN.test(searchable);
  const isExam = !isHoliday && (event?.isExam === true || event?.isExam === 'true' || explicitType === 'exam' || EXAM_PATTERN.test(searchable));
  const exemptJournal = isHoliday || isExam || event?.exemptJournal === true || event?.exemptJournal === 'true';
  const exemptAttendance = isHoliday || event?.exemptAbsensi === true || event?.exemptAbsensi === 'true';

  return {
    type: isHoliday ? 'holiday' : isExam ? 'exam' : 'activity',
    isHoliday,
    isExam,
    exemptJournal,
    exemptAttendance,
    label: event?.exemptLabel || event?.title || (isExam ? 'Jadwal Ujian' : isHoliday ? 'Libur' : 'Kegiatan Akademik')
  };
}

export function getAcademicDayStatus(date, events = [], categories = [], className = '') {
  const targetDate = normalizeDate(date);
  if (!targetDate) return null;

  let exemption = null;
  for (const rawEvent of events || []) {
    const start = normalizeDate(rawEvent?.dateStart || rawEvent?.date || rawEvent?.startDate);
    const end = normalizeDate(rawEvent?.dateEnd || rawEvent?.endDate || start);
    if (!start || targetDate < start || targetDate > end) continue;
    const event = { ...rawEvent, _matchDate: targetDate };
    if (!calendarEventAppliesToClass(event, className)) continue;
    const classification = classifyAcademicEvent(event, categories);
    if (classification.isExam && isAcademicWeekend(targetDate)) continue;
    if (classification.exemptJournal || classification.exemptAttendance) {
      const status = { ...classification, event: rawEvent, date: targetDate };
      if (classification.isHoliday) return status;
      exemption ??= status;
    }
  }
  return exemption;
}

export function isAcademicWeekend(date) {
  const day = new Date(`${normalizeDate(date)}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

export function isSchoolWideAcademicHoliday(event, categories = []) {
  const targets = normalizeText(event.applicableClasses || event.targetClasses);
  return ['', 'semua', 'all'].includes(targets) && classifyAcademicEvent(event, categories).isHoliday;
}

export function getVisibleAcademicEvents(date, events, categories) {
  const matches = events.filter((event) => {
    const start = normalizeDate(event.dateStart);
    const end = normalizeDate(event.dateEnd || start);
    return start && start <= date && date <= end;
  });
  const schoolHoliday = matches.some((event) => isSchoolWideAcademicHoliday(event, categories));
  if (!schoolHoliday && !isAcademicWeekend(date)) return matches;
  return matches.filter((event) => !classifyAcademicEvent(event, categories).isExam);
}

