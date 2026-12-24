import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  resolveDashboardCalendarNote,
  computeTeacherMissedJournals,
} from '../src/utils/dashboardCalendarStatus.js';
import { getStudentDashboardAttendance } from '../src/pages/monitoring/student/dashboardAttendance.mjs';

const ROOT = process.cwd();
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('resolveDashboardCalendarNote returns exact holiday title & note for school-wide holidays', () => {
  const calendar = [
    {
      id: 'ev1',
      title: 'Libur Semester Ganjil',
      description: 'Libur akhir semester ganjil untuk seluruh warga sekolah.',
      dateStart: '2026-12-21',
      dateEnd: '2026-12-31',
      isHoliday: true,
      applicableClasses: 'Semua',
    },
  ];
  const note = resolveDashboardCalendarNote({
    dateStr: '2026-12-24',
    academicCalendar: calendar,
    calendarCategories: [],
  });
  assert.ok(note);
  assert.equal(note.isHoliday, true);
  assert.equal(note.title, 'Libur Semester Ganjil');
  assert.match(note.note, /Libur akhir semester ganjil/);
});

test('resolveDashboardCalendarNote honors dailyClassSchedule class rotation without holidaying other classes', () => {
  const calendar = [
    {
      id: 'ev-rot',
      title: 'Libur Bergilir TKA',
      dateStart: '2026-10-26',
      dateEnd: '2026-10-30',
      isHoliday: true,
      applicableClasses: 'daily_rotation',
      dailyClassSchedule: {
        '2026-10-29': ['XI TKJ 1'],
      },
    },
  ];
  const offClass = resolveDashboardCalendarNote({
    dateStr: '2026-10-29',
    academicCalendar: calendar,
    calendarCategories: [],
    targetClassOrRole: 'XI TKJ 1',
  });
  assert.ok(offClass?.isHoliday);
  assert.equal(offClass.title, 'Libur Bergilir TKA');

  const normalClass = resolveDashboardCalendarNote({
    dateStr: '2026-10-29',
    academicCalendar: calendar,
    calendarCategories: [],
    targetClassOrRole: 'XI TKJ 2',
  });
  assert.equal(normalClass, null);

  const wholeSchool = resolveDashboardCalendarNote({
    dateStr: '2026-10-29',
    academicCalendar: calendar,
    calendarCategories: [],
    targetClassOrRole: '',
  });
  assert.equal(wholeSchool, null);
});

test('resolveDashboardCalendarNote returns exam & event notes on active academic days', () => {
  const calendar = [
    {
      id: 'ev-exam',
      title: 'Penilaian Akhir Semester (PAS)',
      description: 'Siswa hadir 15 menit sebelum sesi ujian dimulai.',
      dateStart: '2026-12-07',
      dateEnd: '2026-12-11',
      isExam: true,
      applicableClasses: 'Semua',
    },
  ];
  const examNote = resolveDashboardCalendarNote({
    dateStr: '2026-12-08',
    academicCalendar: calendar,
    calendarCategories: [],
  });
  assert.ok(examNote);
  assert.equal(examNote.isHoliday, false);
  assert.equal(examNote.isExam, true);
  assert.equal(examNote.title, 'Penilaian Akhir Semester (PAS)');
  assert.match(examNote.note, /15 menit sebelum sesi ujian/);
});

test('student dashboard attendance respects holiday calendar note instead of prompting attendance', () => {
  const holidayPresentation = getStudentDashboardAttendance(null, {
    calendarNote: {
      isHoliday: true,
      title: 'Libur Semester Ganjil',
      badgeLabel: 'Libur',
      note: 'Selamat berlibur, tidak perlu absen hari ini.',
    },
  });
  assert.equal(holidayPresentation.headline, 'Libur Semester Ganjil');
  assert.equal(holidayPresentation.label, 'Libur');
  assert.match(holidayPresentation.detail, /tidak perlu absen/i);
  assert.doesNotMatch(holidayPresentation.headline, /Jangan Lupa Absen/i);

  const normalPresentation = getStudentDashboardAttendance(null, { calendarNote: null });
  assert.equal(normalPresentation.headline, 'Jangan Lupa Absen');
});

test('official Mosque prayer SVG icon exists and prayer trigger displays nearest upcoming prayer time', () => {
  const svgPath = path.join(ROOT, 'public', 'icons', 'outline', 'mosque.svg');
  assert.equal(fs.existsSync(svgPath), true);
  assert.match(fs.readFileSync(svgPath, 'utf8'), /<svg[^>]*viewBox="0 0 24 24"/);

  const triggerSrc = readSrc('src/components/common/DashboardPrayerSchedule.jsx');
  assert.match(triggerSrc, /Mosque/);
  assert.match(triggerSrc, /upcomingPrayer/);
  assert.doesNotMatch(triggerSrc, /hidden md:inline/);

  const scheduleSrc = readSrc('src/components/common/SchoolPrayerSchedule.jsx');
  assert.match(scheduleSrc, /Mosque/);
  assert.match(scheduleSrc, /upcomingPrayer/);
});

test('computeTeacherMissedJournals detects unfilled active KBM sessions and skips holiday/submitted days', () => {
  const schedule = [
    { day: 'Rabu', teacherCode: 'G01', className: 'X TKJ 3', subject: 'PRAKTIK TKJ' },
    { day: 'Rabu', teacherCode: 'G01', className: 'X TKJ 3', subject: 'PRAKTIK TKJ' },
    { day: 'Selasa', teacherCode: 'G01', className: 'XI TKJ 2', subject: 'PKK 1' },
    { day: 'Senin', teacherCode: 'G01', className: 'XI TKJ 2', subject: 'PKK 1' },
  ];
  const academicCalendar = [
    {
      id: 'h1',
      title: 'Libur Semester',
      dateStart: '2026-12-23',
      dateEnd: '2026-12-23',
      isHoliday: true,
      applicableClasses: 'Semua',
    },
  ];
  const journals = [
    { tanggal: '2026-12-21', teacher_code: 'G01', kelas: 'XI TKJ 2', mapel: 'PKK 1' },
  ];

  const missed = computeTeacherMissedJournals({
    teacherCode: 'G01',
    schedule,
    journals,
    academicCalendar,
    calendarCategories: [],
    dates: ['2026-12-23', '2026-12-22', '2026-12-21'],
  });

  // 2026-12-23 (Rabu) is holiday -> skipped; 2026-12-21 (Senin) is submitted -> skipped; 2026-12-22 (Selasa) is missed!
  assert.equal(missed.length, 1);
  assert.equal(missed[0].date, '2026-12-22');
  assert.equal(missed[0].className, 'XI TKJ 2');
  assert.equal(missed[0].subject, 'PKK 1');
});

test('mobile headers show full user names without truncation and holiday card offers missed journal action', () => {
  const dashboardSrc = readSrc('src/pages/DashboardPage.jsx');
  assert.match(dashboardSrc, /Isi Jurnal Terlewat/);
  assert.match(dashboardSrc, /leading-snug break-words/);

  const studentDash = readSrc('src/pages/monitoring/student/Dashboard.jsx');
  assert.match(studentDash, /leading-snug break-words sm:hidden/);

  const studentLayout = readSrc('src/components/monitoring/layout/StudentLayout.jsx');
  assert.equal((studentLayout.match(/<DashboardPrayerSchedule\b/g) || []).length, 1);

  const kepsekDash = readSrc('src/components/admin/KepsekExecutiveDashboard.jsx');
  assert.match(kepsekDash, /DashboardPrayerSchedule/);
  assert.match(kepsekDash, /pb-24 sm:pb-10/);

  const authSrv = readSrc('server/auth-server.mjs');
  assert.match(authSrv, /pruneOldSessions\(\);\r?\n\}, 60 \* 60 \* 1000\)\.unref\(\);/);
  const rateLim = readSrc('server/middlewares/rateLimiter.mjs');
  assert.match(rateLim, /\}, RATE_LIMIT_WINDOW_MS\)\.unref\(\);/);
});
