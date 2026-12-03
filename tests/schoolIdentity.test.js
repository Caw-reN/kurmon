import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SCHOOL_NAME, resolveSchoolName } from '../src/utils/schoolIdentity.js';

test('school identity rejects legacy placeholder names', () => {
  assert.equal(resolveSchoolName('SMK Negeri 1'), DEFAULT_SCHOOL_NAME);
  assert.equal(resolveSchoolName('SMK NEGERI INTEGRATED SCHOOL'), DEFAULT_SCHOOL_NAME);
  assert.equal(resolveSchoolName('SMK / SMA Kurmon'), DEFAULT_SCHOOL_NAME);
});

test('school identity preserves a valid admin setting', () => {
  assert.equal(resolveSchoolName('SMK Karya Guna 2 Bekasi'), 'SMK Karya Guna 2 Bekasi');
  assert.equal(resolveSchoolName('Integrated School', 'SMK Karya Guna 2 Bekasi'), 'SMK Karya Guna 2 Bekasi');
});
