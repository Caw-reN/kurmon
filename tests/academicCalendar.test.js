import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyAcademicEvent, getAcademicDayStatus, getVisibleAcademicEvents, isAcademicWeekend, isSchoolWideAcademicHoliday } from '../src/utils/academicCalendar.js';

test('red days distinguish weekend and school-wide holidays from class-only closures and exams', () => {
  const exam = { dateStart: '2026-12-03', dateEnd: '2026-12-09', eventType: 'exam' };
  const schoolHoliday = { dateStart: '2026-12-07', eventType: 'holiday', targetClasses: ['all'] };
  const classHoliday = { dateStart: '2026-12-08', eventType: 'holiday', applicableClasses: 'XII' };
  const events = [exam, schoolHoliday, classHoliday];
  assert.equal(isAcademicWeekend('2026-12-05'), true);
  assert.equal(isAcademicWeekend('2026-12-06'), true);
  assert.equal(isAcademicWeekend('2026-12-09'), false);
  assert.equal(isSchoolWideAcademicHoliday(schoolHoliday), true);
  assert.equal(isSchoolWideAcademicHoliday(classHoliday), false);
  assert.deepEqual(getVisibleAcademicEvents('2026-12-05', events, []), []);
  assert.deepEqual(getVisibleAcademicEvents('2026-12-07', events, []), [schoolHoliday]);
  assert.deepEqual(getVisibleAcademicEvents('2026-12-08', events, []), [exam, classHoliday]);
  assert.equal(getAcademicDayStatus('2026-12-07', events, [], 'XI TKJ 2').exemptAttendance, true);
  assert.equal(getAcademicDayStatus('2026-12-08', events, [], 'XI TKJ 2').exemptAttendance, false);
});

test('holiday and exam dates are exempt from teacher journals', () => {
  const categories = [{ id: 'holiday', name: 'Libur Nasional' }, { id: 'curriculum', name: 'Kurikulum' }];
  const events = [
    { id: 'h1', title: 'Hari Kemerdekaan', categoryId: 'holiday', dateStart: '2026-08-17', dateEnd: '2026-08-17', isHoliday: true },
    { id: 'e1', title: 'Asesmen Sumatif Akhir Semester', categoryId: 'curriculum', dateStart: '2026-12-01', dateEnd: '2026-12-05', eventType: 'exam', applicableClasses: 'XII' },
  ];

  assert.equal(getAcademicDayStatus('2026-08-17', events, categories, 'XI TKJ 1').exemptJournal, true);
  assert.equal(getAcademicDayStatus('2026-08-17', events, categories, 'XI TKJ 1').exemptAttendance, true);
  assert.equal(getAcademicDayStatus('2026-12-03', events, categories, 'XII TKJ 3').type, 'exam');
  assert.equal(getAcademicDayStatus('2026-12-03', events, categories, 'XI TKJ 1'), null);
});

test('legacy exam titles are recognized without changing attendance rules', () => {
  const status = classifyAcademicEvent({ title: 'Ujian Tengah Semester', isHoliday: false });
  assert.equal(status.isExam, true);
  assert.equal(status.exemptJournal, true);
  assert.equal(status.exemptAttendance, false);
});

test('journal-only exemption preserves attendance and respects class and date', () => {
  const events = [{ title: 'Kegiatan sekolah', dateStart: '2026-12-03', dateEnd: '2026-12-03', exemptJournal: true, applicableClasses: 'X TKJ 3' }];
  const status = getAcademicDayStatus('2026-12-03', events, [], 'X TKJ 3');
  assert.equal(status.exemptJournal, true);
  assert.equal(status.exemptAttendance, false);
  assert.equal(getAcademicDayStatus('2026-12-03', events, [], 'X TKJ 2'), null);
  assert.equal(getAcademicDayStatus('2026-12-04', events, [], 'X TKJ 3'), null);
});

test('daily class rotation only exempts selected classes', () => {
  const events = [{
    title: 'Ujian Praktik',
    dateStart: '2026-11-10',
    dateEnd: '2026-11-11',
    eventType: 'exam',
    applicableClasses: 'daily_rotation',
    dailyClassSchedule: { '2026-11-10': ['XII TKJ 1'], '2026-11-11': ['XII TKJ 2'] }
  }];
  assert.ok(getAcademicDayStatus('2026-11-10', events, [], 'XII TKJ 1'));
  assert.equal(getAcademicDayStatus('2026-11-10', events, [], 'XII TKJ 2'), null);
});

