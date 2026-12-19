import assert from 'node:assert/strict';
import test from 'node:test';
import { buildKbmTeacherSchedule, getKbmPeriodDates, getKbmSlots } from '../src/utils/principalKbmJournals.js';

test('rekap jurnal membedakan guru dan rombel, serta menggabungkan slot mapel blok', () => {
  const date = '2026-11-30';
  const slots = getKbmSlots([{ id: 1 }, { id: 2, isBreak: true }, { id: 3 }]);
  const lesson = { day: 'Senin', subject: 'MTK', teacherCode: '1, 11' };
  const [first, second] = buildKbmTeacherSchedule({
    teachers: [{ code: '1', name: 'Guru A' }, { code: '11', name: 'Guru B' }],
    schedule: [
      { ...lesson, className: 'X TKJ 1', slotId: 1 },
      { ...lesson, className: 'X TKJ 1', slotId: 3 },
      { ...lesson, className: 'X TKJ 2', slotId: 1 },
      { ...lesson, className: 'X TKJ 3', slotId: 1 },
    ],
    slots,
    kbmDate: date,
    academicCalendar: [{ dateStart: date, isHoliday: true, applicableClasses: 'daily_rotation', dailyClassSchedule: { [date]: ['X TKJ 3'] } }],
    calendarCategories: [],
    journals: [{ teacher_code: '1', kelas: 'X TKJ 1', mapel: 'MTK', jam_ke: 2, submitted_at: '2026-11-30T10:00:00' }],
  });
  const [filled, missing] = first.journalGroups.values();
  assert.deepEqual([...filled.periods], [1, 2]);
  assert.equal(filled.journal.submitted_at, '2026-11-30T10:00:00');
  assert.equal(missing.journal, null);
  assert.equal(first.journalGroups.size, 2);
  assert.equal(first.isJurnalFilled, false);
  assert.ok([...second.journalGroups.values()].every(group => !group.journal));
});

test('rentang tanggal jurnal inklusif, lintas bulan, dan dibatasi 31 hari', () => {
  assert.deepEqual(getKbmPeriodDates('2026-11-30', '2026-12-01'), ['2026-11-30', '2026-12-01']);
  assert.deepEqual(getKbmPeriodDates('2026-12-01', '2026-11-30'), []);
  assert.deepEqual(getKbmPeriodDates('2026-10-01', '2026-11-01'), []);
});
