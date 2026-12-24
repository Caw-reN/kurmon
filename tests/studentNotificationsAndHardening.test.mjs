import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  filterStudentAnnouncements,
  getUpcomingStudentEvents,
  buildStudentNotifications,
} from '../src/utils/studentNotifications.js';

test('filterStudentAnnouncements includes student/all messages and excludes teacher-only messages', () => {
  const list = [
    { id: 1, title: 'Info Umum', target: 'all', content: 'Untuk semua warga sekolah' },
    { id: 2, title: 'Info Siswa', target: 'siswa', content: 'Khusus peserta didik' },
    { id: 3, title: 'Rapat Guru', target: 'guru', content: 'Khusus dewan guru' },
    { id: 4, title: 'Rapat Walas', target: 'walas', content: 'Khusus wali kelas' },
    { id: 5, title: 'Tanpa Target', content: 'Default umum' },
  ];
  const res = filterStudentAnnouncements(list);
  assert.deepEqual(res.map((m) => m.id), [1, 2, 5]);
});

test('getUpcomingStudentEvents returns sorted future academic events matching student class', () => {
  const calendar = [
    { id: 'past', title: 'Acara Lalu', dateStart: '2026-12-20', dateEnd: '2026-12-20', applicableClasses: 'Semua' },
    { id: 'today', title: 'Hari Ini', dateStart: '2026-12-24', dateEnd: '2026-12-24', applicableClasses: 'Semua' },
    { id: 'future-xii', title: 'Ujian Praktik XII', dateStart: '2027-01-12', dateEnd: '2027-01-15', isExam: true, applicableClasses: 'XII' },
    { id: 'future-x', title: 'LDKS Kelas X', dateStart: '2027-01-06', dateEnd: '2027-01-07', applicableClasses: 'X' },
    { id: 'future-all', title: 'Hari Pertama Semester Genap', dateStart: '2027-01-04', dateEnd: '2027-01-04', applicableClasses: 'Semua' },
  ];
  const upcoming = getUpcomingStudentEvents({
    todayStr: '2026-12-24',
    academicCalendar: calendar,
    calendarCategories: [],
    studentClass: 'XII TKJ 1',
    limit: 5,
  });
  assert.deepEqual(upcoming.map((e) => e.id), ['future-all', 'future-xii']);
  assert.equal(upcoming[1].isExam, true);
});

test('buildStudentNotifications aggregates revision logbooks, surat/mutasi status, announcements, and calendar note', () => {
  const items = buildStudentNotifications({
    dashboardMessages: [{ id: 'm1', title: 'Pengumuman Libur', target: 'siswa', content: 'Masuk kembali 4 Jan' }],
    logbooks: [{ id: 10, status: 'revision' }, { id: 11, status: 'approved' }],
    suratList: [{ id: 20, status: 'stempel_selesai', nama_perusahaan: 'PT Telkom', nomor_surat: '005/PKL/2026' }],
    mutasiList: [{ id: 30, final_status: 'acc', new_pt_name: 'PT Komatsu' }],
    calendarNote: { title: 'Libur Semester Ganjil', badgeLabel: 'Libur', isHoliday: true, note: 'Selamat berlibur' },
  });
  assert.equal(items.length, 5);
  assert.equal(items[0].category, 'logbook');
  assert.equal(items[0].to, '/student/logbook');
  assert.equal(items[1].category, 'administrasi');
  assert.match(items[1].title, /Sah & Siap Cetak/);
  assert.equal(items[2].category, 'administrasi');
  assert.match(items[2].title, /Mutasi PKL Disetujui/);
  assert.equal(items[3].category, 'announcement');
  assert.equal(items[4].category, 'calendar');
});

test('StudentLayout notification center is live, auto-backup strips sensitive columns, BK has limits/indexes, and missed journal handoff is wired', () => {
  const studentLayout = readFileSync(new URL('../src/components/monitoring/layout/StudentLayout.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(studentLayout, /Pusat notifikasi siswa belum tersedia/);
  assert.match(studentLayout, /buildStudentNotifications/);

  const studentDash = readFileSync(new URL('../src/pages/monitoring/student/Dashboard.jsx', import.meta.url), 'utf8');
  assert.match(studentDash, /Pengumuman Sekolah/);
  assert.match(studentDash, /Agenda Terdekat/);

  const backupSrc = readFileSync(new URL('../server/auto-backup.mjs', import.meta.url), 'utf8');
  for (const col of ['encrypted_password', 'iv_vector', 'api_key', 'token', 'session_id', 'auth', 'p256dh']) {
    assert.match(backupSrc, new RegExp(`"${col}"`));
  }

  const bkSrc = readFileSync(new URL('../server/routes/bk.mjs', import.meta.url), 'utf8');
  assert.match(bkSrc, /idx_bk_sessions_student_nis/);
  assert.match(bkSrc, /idx_bk_home_visits_student_nis/);
  assert.match(bkSrc, /idx_bk_letters_student_nis/);
  assert.match(bkSrc, /ORDER BY b\.session_date DESC, b\.id DESC\s+LIMIT 1000/);
  assert.match(bkSrc, /ORDER BY h\.visit_date DESC, h\.id DESC\s+LIMIT 1000/);
  assert.match(bkSrc, /ORDER BY l\.issue_date DESC, l\.id DESC LIMIT 1000/);

  const dashSrc = readFileSync(new URL('../src/pages/DashboardPage.jsx', import.meta.url), 'utf8');
  assert.match(dashSrc, /kurmon_jurnal_target_v1/);
  const jurnalSrc = readFileSync(new URL('../src/pages/kedisiplinan/JurnalHarianGuru.jsx', import.meta.url), 'utf8');
  assert.match(jurnalSrc, /kurmon_jurnal_target_v1/);
});
