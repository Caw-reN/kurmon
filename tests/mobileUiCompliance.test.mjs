import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('index.css does not force !important padding over icon inputs or crush checkbox labels inside modals', () => {
  const css = fs.readFileSync('src/index.css', 'utf8');
  assert.doesNotMatch(css, /padding:\s*0\.75rem 0\.875rem !important;/);
  assert.doesNotMatch(css, /\[data-slot="dialog-content"\] label\s*\{/);
  assert.match(css, /@media \(max-width: 767px\) and \(pointer: coarse\)/);
});

test('Shared Button allows wrapping on narrow mobile viewports without clipping', () => {
  const src = fs.readFileSync('src/components/monitoring/ui/Button.jsx', 'utf8');
  assert.match(src, /whitespace-normal sm:whitespace-nowrap/);
  assert.match(src, /min-h-9/);
});

test('Critical mobile modals render above AdminMobileNav and support viewport-safe scrolling', () => {
  const files = [
    ['src/components/PermissionPromptModal.jsx', /z-\[9999\]/, /max-h-\[90dvh\]/],
    ['src/components/ui/dialog.jsx', /z-\[9999\]/, /max-h-\[90dvh\]/],
    ['src/components/ui/PrintOptionsModal.jsx', /z-\[9999\]/, /max-h-\[90dvh\]/],
    ['src/components/admin/DashboardPanduanModal.jsx', /z-\[9999\]/, /max-h-\[90dvh\]/],
    ['src/components/admin/hikvision/MonthlyPdfPrintDialog.jsx', /z-\[9999\]/, /max-h-\[92dvh\]/],
    ['src/components/monitoring/ui/ImportModal.jsx', /z-\[150\]/, /max-h-\[90dvh\]/],
    ['src/pages/monitoring/teacher/ValidasiJurnal.jsx', /z-\[150\]/, /max-h-\[90dvh\]/],
    ['src/pages/kedisiplinan/PanelPiket.jsx', /z-\[150\]/, /z-\[110\]/],
  ];
  for (const [file, zRe, scrollRe] of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.match(src, zRe, `${file} should render above mobile navigation`);
    assert.match(src, scrollRe, `${file} should constrain height/position on mobile`);
  }
});

test('PublicLayout reserves bottom clearance above fixed mobile action bar for help banner', () => {
  const src = fs.readFileSync('src/components/layout/PublicLayout.jsx', 'utf8');
  assert.match(src, /mb-28 md:mb-8/);
});
