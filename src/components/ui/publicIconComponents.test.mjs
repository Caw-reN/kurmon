import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { publicIcons } from '../monitoring/ui/publicIcons.js';
import * as iconComponents from './publicIconComponents.js';
import { getAttendanceStatusTone } from '../../utils/adminHelpers.js';

function walkSrc(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSrc(p, out);
    else if (/\.(js|jsx|ts|tsx|mjs)$/.test(entry.name) && !entry.name.endsWith('.test.mjs')) out.push(p);
  }
  return out;
}

test('semua path di publicIcons merujuk ke berkas SVG yang benar-benar ada di public/icons', () => {
  for (const [key, iconPath] of Object.entries(publicIcons)) {
    assert.match(iconPath, /^\/icons\/.+\.svg$/, `Path tidak valid untuk ${key}: ${iconPath}`);
    const filePath = path.resolve(process.cwd(), 'public', iconPath.slice(1));
    assert.equal(fs.existsSync(filePath), true, `Berkas SVG tidak ditemukan untuk ${key}: ${filePath}`);
  }
});

test('semua komponen ikon publik memiliki outlineSrc dan iconSrc SVG yang valid di disk', () => {
  const entries = Object.entries(iconComponents);
  assert.ok(entries.length >= 200, 'Daftar komponen ikon publik harus lengkap');
  for (const [name, Component] of entries) {
    assert.ok(Component && typeof Component === 'object', `Komponen ${name} harus berupa forwardRef component`);
    for (const field of ['outlineSrc', 'iconSrc']) {
      const svgPath = Component[field] || '';
      assert.match(svgPath, /^\/icons\/.+\.svg$/, `${field} tidak valid untuk ${name}: ${svgPath}`);
      const filePath = path.resolve(process.cwd(), 'public', svgPath.slice(1));
      assert.equal(fs.existsSync(filePath), true, `Berkas SVG (${field}) tidak ditemukan untuk ${name}: ${filePath}`);
    }
  }
});

test('tidak ada lagi berkas di src yang mengimpor lucide-react atau memakai <select> native', () => {
  const files = walkSrc(path.resolve(process.cwd(), 'src'));
  const lucideFiles = [];
  const nativeSelectFiles = [];
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    if (/from\s+['"]lucide-react['"]/.test(content)) {
      lucideFiles.push(path.relative(process.cwd(), f));
    }
    if (/<select\b/.test(content)) {
      nativeSelectFiles.push(path.relative(process.cwd(), f));
    }
  }
  assert.deepEqual(lucideFiles, [], 'Tidak boleh ada lagi impor lucide-react di src');
  assert.deepEqual(nativeSelectFiles, [], 'Tidak boleh ada lagi <select> native di src');
});

test('getAttendanceStatusTone memakai satu pemetaan warna status bersama', () => {
  assert.match(getAttendanceStatusTone('Hadir'), /bg-emerald-50/);
  assert.match(getAttendanceStatusTone('Terlambat'), /bg-amber-50/);
  assert.match(getAttendanceStatusTone('Izin'), /bg-sky-50/);
  assert.match(getAttendanceStatusTone('Sakit'), /bg-violet-50/);
  assert.match(getAttendanceStatusTone('Alpa'), /bg-rose-50/);
});

test('tidak ada lagi ikon dekoratif Sparkles atau Wand2 yang dipakai di UI src', () => {
  const files = walkSrc(path.resolve(process.cwd(), 'src'));
  const offenders = [];
  for (const f of files) {
    if (f.includes('publicIconComponents')) continue;
    const content = fs.readFileSync(f, 'utf8');
    if (/<(?:Sparkles|Wand2)\b|\bicon:\s*(?:Sparkles|Wand2)\b/.test(content)) {
      offenders.push(path.relative(process.cwd(), f));
    }
  }
  assert.deepEqual(offenders, [], 'Ikon dekoratif Sparkles/Wand2 tidak boleh dipakai lagi di UI');
});
