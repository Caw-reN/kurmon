import test from 'node:test';
import assert from 'node:assert/strict';
import { letterhead, printLetterhead, printPageStyle, waitForPrintImages } from '../src/utils/letterhead.js';

test('letterhead reads the saved school profile and layout settings', () => {
  const result = letterhead({
    schoolProfile: {
      nama_sekolah: 'SMK Contoh',
      alamat: 'Jalan Sekolah 1',
      telepon: '021123',
      website: 'sekolah.test',
      email: 'info@sekolah.test',
    },
    kopMarginTop: 18,
    kopMarginSide: 16,
    kopMarginBottom: 12,
    kopAlign: 'left',
    kopDivider: 'single',
  });

  assert.deepEqual(result.lines, [
    undefined,
    undefined,
    'SMK Contoh',
    'Jalan Sekolah 1',
    'Telp: 021123 | sekolah.test | info@sekolah.test',
  ]);
  assert.equal(result.top, 18);
  assert.equal(result.side, 16);
  assert.equal(result.bottom, 12);
  assert.equal(result.align, 'left');
  assert.equal(result.divider, 'single');
});

test('print letterhead escapes school data and honors banner dimensions', () => {
  const html = printLetterhead({
    useKopSuratGambar: true,
    kopSuratGambar: 'data:image/png;base64,abc',
    kopBannerHeight: 144,
    kopSuratBaris3: '<Sekolah & Aman>',
  });

  assert.match(html, /data:image\/png;base64,abc/);
  assert.match(html, /data-print-kop="banner"/);
  assert.match(html, /object-fit:contain/);
  assert.match(html, /width:100%;height:auto;max-height:55mm/);
  assert.doesNotMatch(html, /<Sekolah & Aman>/);
});

test('print page style follows A4/F4 and saved margins', () => {
  assert.match(printPageStyle({ defaultPaperSize: 'A4', kopMarginTop: 12, kopMarginSide: 10, kopMarginBottom: 14 }), /A4 landscape/);
  assert.match(printPageStyle({ defaultPaperSize: 'F4' }), /330mm 215mm/);
  assert.match(printPageStyle({ defaultPaperSize: 'A4' }, 'portrait'), /A4 portrait/);
  assert.match(printPageStyle({ defaultPaperSize: 'F4' }, 'portrait'), /215mm 330mm/);
  assert.match(printPageStyle({ defaultPaperSize: 'A4' }, 'landscape', 'F4'), /330mm 215mm/);
});

test('print waits until an unfinished image has loaded', async () => {
  let finish;
  const image = {
    complete: false,
    addEventListener(event, callback) {
      if (event === 'load') finish = callback;
    },
  };
  let settled = false;
  const pending = waitForPrintImages({ images: [image] }).then(() => { settled = true; });
  await Promise.resolve();
  assert.equal(settled, false);
  finish();
  await pending;
  assert.equal(settled, true);
});
