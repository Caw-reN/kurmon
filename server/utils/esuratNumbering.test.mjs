import test from 'node:test';
import assert from 'node:assert/strict';
import { formatEsuratNumber, parseEsuratIssueDate } from './esuratNumbering.mjs';

test('nomor surat memakai urutan tahunan dan bulan Romawi dari tanggal surat', () => {
  assert.deepEqual(parseEsuratIssueDate('2026-11-30'), { year: 2026, month: 11 });
  assert.equal(formatEsuratNumber(95, 11, 2026), 'B. 095/XI/KG2/2026');
  assert.equal(formatEsuratNumber(1, 1, 2027), 'B. 001/I/KG2/2027');
  assert.deepEqual(parseEsuratIssueDate(undefined, new Date('2026-12-31T17:30:00Z')), { year: 2027, month: 1 });
});

test('tanggal surat yang tidak nyata ditolak', () => {
  assert.equal(parseEsuratIssueDate('2026-02-30'), null);
  assert.equal(parseEsuratIssueDate('2026-13-01'), null);
  assert.equal(parseEsuratIssueDate('30-11-2026'), null);
  assert.throws(() => formatEsuratNumber(0, 12, 2026), RangeError);
});
