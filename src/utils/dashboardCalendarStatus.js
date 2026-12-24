import { getHolidayInfoForDate } from './adminHelpers.js';
import {
  calendarEventAppliesToClass,
  classifyAcademicEvent,
  getAcademicDayStatus,
  getVisibleAcademicEvents,
  isAcademicWeekend,
} from './academicCalendar.js';

const WEEKDAY_ID_FMT = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  timeZone: 'Asia/Jakarta',
});

export function getRecentPastSchoolDates(todayStr, lookbackDays = 14) {
  const clean = String(todayStr || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return [];
  const baseMs = Date.parse(`${clean}T12:00:00Z`);
  if (Number.isNaN(baseMs)) return [];
  const dates = [];
  for (let offset = 1; offset <= lookbackDays; offset += 1) {
    const d = new Date(baseMs - offset * 86_400_000).toISOString().slice(0, 10);
    if (!isAcademicWeekend(d)) dates.push(d);
  }
  return dates;
}

export function computeTeacherMissedJournals({
  teacherCode = '',
  teacherAliases = [],
  schedule = [],
  journals = [],
  academicCalendar = [],
  calendarCategories = [],
  dates = [],
} = {}) {
  const norm = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const aliasSet = new Set([teacherCode, ...(Array.isArray(teacherAliases) ? teacherAliases : [])].map(norm).filter(Boolean));
  if (aliasSet.size === 0 || !Array.isArray(schedule) || schedule.length === 0 || !Array.isArray(dates) || dates.length === 0) {
    return [];
  }

  const submittedKeys = new Set();
  for (const j of Array.isArray(journals) ? journals : []) {
    const jDate = String(j?.tanggal || j?.date || '').slice(0, 10);
    const jTeacher = norm(j?.teacher_code || j?.teacherCode || j?.guru_code);
    const jClass = norm(j?.kelas || j?.className || j?.class_name);
    const jSubject = norm(j?.mapel || j?.subject || j?.subjectName);
    if (!jDate || !jClass) continue;
    if (jTeacher && !aliasSet.has(jTeacher)) continue;
    submittedKeys.add(`${jDate}|${jClass}|${jSubject}`);
    submittedKeys.add(`${jDate}|${jClass}|*`);
  }

  const missed = [];
  for (const dateStr of dates) {
    const dayName = WEEKDAY_ID_FMT.format(new Date(`${dateStr}T12:00:00+07:00`));
    const dayNorm = norm(dayName);
    const dayItems = schedule.filter((item) => {
      if (norm(item?.day || item?.hari) !== dayNorm) return false;
      const codes = String(item?.teacherCode || item?.teacher_code || '')
        .split(',')
        .map(norm)
        .filter(Boolean);
      return codes.some((c) => aliasSet.has(c));
    });
    if (dayItems.length === 0) continue;

    const sessionMap = new Map();
    for (const item of dayItems) {
      const className = String(item?.className || item?.kelas || item?.targetGrade || '').trim();
      const subject = String(item?.subject || item?.subjectName || item?.mapel || 'Mata Pelajaran').trim();
      if (!className) continue;
      if (getHolidayInfoForDate(academicCalendar, calendarCategories, dateStr, className)) continue;
      if (getAcademicDayStatus(dateStr, academicCalendar, calendarCategories, className)?.exemptJournal) continue;
      const sessionKey = `${norm(className)}|${norm(subject)}`;
      const existing = sessionMap.get(sessionKey);
      if (existing) {
        existing.totalJp += 1;
      } else {
        sessionMap.set(sessionKey, { date: dateStr, dayName, className, subject, totalJp: 1 });
      }
    }

    for (const session of sessionMap.values()) {
      const exactKey = `${session.date}|${norm(session.className)}|${norm(session.subject)}`;
      if (!submittedKeys.has(exactKey)) {
        missed.push(session);
      }
    }
  }

  return missed;
}

/**
 * Resolves today's dashboard status & copy strictly from the Academic Calendar
 * (honoring date ranges, categories, and per-class dailyClassSchedule rotations).
 *
 * @returns {null | {
 *   kind: 'holiday' | 'weekend' | 'exam' | 'event',
 *   isHoliday: boolean,
 *   isExam: boolean,
 *   exemptJournal: boolean,
 *   exemptAttendance: boolean,
 *   title: string,
 *   badgeLabel: string,
 *   note: string,
 * }}
 */
export function resolveDashboardCalendarNote({
  dateStr,
  academicCalendar = [],
  calendarCategories = [],
  targetClassOrRole = '',
} = {}) {
  const cleanDate = String(dateStr || '').slice(0, 10);
  if (!cleanDate) return null;

  const events = Array.isArray(academicCalendar) ? academicCalendar : [];
  const categories = Array.isArray(calendarCategories) ? calendarCategories : [];

  // 1. Evaluasi libur resmi melalui helper kanonik getHolidayInfoForDate
  //    (memeriksa tanggal, kategori, dan pengecualian rotasi kelas dailyClassSchedule)
  const holidayInfo = getHolidayInfoForDate(events, categories, cleanDate, targetClassOrRole);
  if (holidayInfo) {
    const title = String(holidayInfo.title || 'Hari Libur').trim();
    const matchedHolidayEvent = events.find((evt) => {
      const start = String(evt?.dateStart || evt?.date || '').slice(0, 10);
      const end = String(evt?.dateEnd || start).slice(0, 10);
      return start && cleanDate >= start && cleanDate <= end && String(evt?.title || '').trim() === title;
    });
    const rawDesc = String(holidayInfo.description || matchedHolidayEvent?.description || '').trim();
    const note = rawDesc || `${holidayInfo.reason || `Libur: ${title}`}. Tidak ada kewajiban presensi hari ini.`;
    return {
      kind: 'holiday',
      isHoliday: true,
      isExam: false,
      exemptJournal: true,
      exemptAttendance: true,
      title,
      badgeLabel: 'Libur',
      note,
    };
  }

  // 2. Cek agenda kalender akademik lain (ujian / kegiatan khusus) pada tanggal ini
  const visibleEvents = getVisibleAcademicEvents(cleanDate, events, categories);
  const matchingEvent = visibleEvents.find((rawEvent) => {
    const evt = { ...rawEvent, _matchDate: cleanDate };
    if (!targetClassOrRole) {
      const mode = String(evt.applicableClasses || (Array.isArray(evt.targetClasses) ? evt.targetClasses.join(',') : evt.targetClasses) || 'Semua').trim().toLowerCase();
      return mode === '' || mode === 'semua' || mode === 'all';
    }
    return calendarEventAppliesToClass(evt, targetClassOrRole);
  });

  if (matchingEvent) {
    const classified = classifyAcademicEvent(matchingEvent, categories);
    const cat = categories.find((c) => String(c.id) === String(matchingEvent.categoryId));
    const title = String(matchingEvent.title || classified.label || 'Agenda Akademik').trim();
    const rawDesc = String(matchingEvent.description || '').trim();
    const defaultNote = classified.isExam
      ? `Agenda ujian berlangsung: ${title}. Ikuti jadwal sesuai kalender akademik.`
      : classified.exemptAttendance
        ? `Agenda kalender akademik: ${title}. Presensi reguler disesuaikan.`
        : `Agenda kalender akademik hari ini: ${title}.`;
    return {
      kind: classified.isExam ? 'exam' : 'event',
      isHoliday: false,
      isExam: Boolean(classified.isExam),
      exemptJournal: Boolean(classified.exemptJournal),
      exemptAttendance: Boolean(classified.exemptAttendance),
      title,
      badgeLabel: classified.isExam ? 'Jadwal Ujian' : (cat?.name || 'Kalender Akademik'),
      note: rawDesc || defaultNote,
    };
  }

  // 3. Akhir pekan (Sabtu / Minggu)
  if (isAcademicWeekend(cleanDate)) {
    const dow = new Date(`${cleanDate}T12:00:00+07:00`).getDay();
    const title = dow === 0 ? 'Libur Hari Minggu' : 'Libur Akhir Pekan';
    return {
      kind: 'weekend',
      isHoliday: true,
      isExam: false,
      exemptJournal: true,
      exemptAttendance: true,
      title,
      badgeLabel: 'Akhir Pekan',
      note: 'Hari libur akhir pekan. Tidak ada kewajiban presensi sekolah hari ini.',
    };
  }

  return null;
}
