import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SCHOOL_NAME, getSchoolName, normalizeSchoolBranding, resolveSchoolName } from '../src/utils/schoolIdentity.js';

test('school identity rejects legacy placeholder names', () => {
  assert.equal(resolveSchoolName('SMK Negeri 1'), DEFAULT_SCHOOL_NAME);
  assert.equal(resolveSchoolName('SMK NEGERI INTEGRATED SCHOOL'), DEFAULT_SCHOOL_NAME);
  assert.equal(resolveSchoolName('SMK / SMA Kurmon'), DEFAULT_SCHOOL_NAME);
});

test('profil resmi menjadi sumber identitas dan pengaturan lama dinormalisasi tanpa mengubah maintenance', () => {
  const original = {
    schoolName: 'SMK Negeri 1',
    instansiName: 'SMKN 1',
    siteTitle: 'Portal SMK Negeri 1',
    schoolProfile: { nama_sekolah: DEFAULT_SCHOOL_NAME, alamat: 'Bekasi' },
    kopSuratBaris3: 'SMK Negeri 1',
    maintenance: { isActive: true, title: 'Pemeliharaan' },
  };
  const normalized = normalizeSchoolBranding(original);
  assert.equal(normalized.schoolName, DEFAULT_SCHOOL_NAME);
  assert.equal(normalized.instansiName, DEFAULT_SCHOOL_NAME);
  assert.equal(normalized.siteTitle, `Portal ${DEFAULT_SCHOOL_NAME}`);
  assert.equal(normalized.kopSuratBaris3, DEFAULT_SCHOOL_NAME);
  assert.deepEqual(normalized.schoolProfile, original.schoolProfile);
  assert.equal(normalized.maintenance, original.maintenance);
  assert.equal(original.schoolName, 'SMK Negeri 1');
  assert.equal(getSchoolName({ schoolName: 'Nama lama', schoolProfile: original.schoolProfile }), DEFAULT_SCHOOL_NAME);
  assert.equal(resolveSchoolName('SMK Negeri 10'), 'SMK Negeri 10');
});

test('school identity preserves a valid admin setting', () => {
  assert.equal(resolveSchoolName('SMK Karya Guna 2 Bekasi'), 'SMK Karya Guna 2 Bekasi');
  assert.equal(resolveSchoolName('Integrated School', 'SMK Karya Guna 2 Bekasi'), 'SMK Karya Guna 2 Bekasi');
});
