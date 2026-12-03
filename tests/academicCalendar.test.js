import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyAcademicEvent, getAcademicDayStatus } from '../src/utils/academicCalendar.js';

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

