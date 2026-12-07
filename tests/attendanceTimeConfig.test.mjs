import test from 'node:test';
import assert from 'node:assert/strict';
import { getRoleTimeConfig, groupStudentBiometricLogs, isSecurityStaff } from '../server/utils/attendanceTimeConfig.mjs';

test('only staff in security divisions are exempt from the ordinary late rule', () => {
  for (const division of ['Satpam', 'Petugas Keamanan', 'Security', 'satpam - malam']) {
    assert.equal(isSecurityStaff({ division }), true, division);
  }
  for (const division of ['Tata Usaha', 'Kebersihan', 'Toolman', '', 'Keuangan']) {
    assert.equal(isSecurityStaff({ division }), false, division);
  }
  assert.equal(isSecurityStaff(null), false);
});

test('student lateness and Friday departure cutoff use the same campus schedule as the matrix', () => {
  const friday = '2026-12-04';
  const kampusA = getRoleTimeConfig({}, 'siswa', friday, 'Kampus A');
  const kampusB = getRoleTimeConfig({}, 'siswa', friday, 'Kampus B');
  assert.equal(kampusA.masuk_late, '07:01');
  assert.equal(kampusA.pulang_open, '11:20');
  assert.equal(kampusB.pulang_open, '15:30');

  const custom = getRoleTimeConfig({
    schedules: { kampus_a: { siswa: { jumat: { masuk_late: '06:45', pulang_open: '10:30' } } } },
  }, 'siswa', friday, 'Kampus A');
  assert.equal(custom.masuk_late, '06:45');
  assert.equal(custom.pulang_open, '10:30');
});

test('student portal groups Friday taps using the same campus cutoff and keeps scan seconds for late status', () => {
  const kampusA = groupStudentBiometricLogs([
    { time_str: '2026-12-04 07:01:30', device_location: 'Kampus A' },
    { time_str: '2026-12-04 11:20:00', device_location: 'Kampus A' },
  ], {}, 'XI MP 3')['2026-12-04'];
  assert.equal(kampusA.time_in, '07:01:30');
  assert.equal(kampusA.time_out, '11:20:00');
  assert.equal(kampusA.time_in > `${kampusA.masuk_late}:00`, true);

  const kampusB = groupStudentBiometricLogs([
    { time_str: '2026-12-04 11:20:00', device_location: 'Kampus B' },
    { time_str: '2026-12-04 15:30:00', device_location: 'Kampus B' },
  ], {}, 'XI MP 3')['2026-12-04'];
  assert.equal(kampusB.time_in, '11:20:00');
  assert.equal(kampusB.time_out, '15:30:00');
});
