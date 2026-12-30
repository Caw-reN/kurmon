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

test('Mobile native-feel enhancements (bottom-sheet drag, swipe-to-dismiss, pull-to-refresh, skeleton, FAB) are wired safely', () => {
  const modalSrc = fs.readFileSync('src/components/ui.jsx', 'utf8');
  assert.match(modalSrc, /useBottomSheetDrag/);
  assert.match(modalSrc, /touch-none/);

  const toastSrc = fs.readFileSync('src/components/admin/layout/GlobalAdminUI.jsx', 'utf8');
  assert.match(toastSrc, /useSwipeToDismiss/);

  const broadcastSrc = fs.readFileSync('src/components/notifications/GlobalBroadcastAlert.jsx', 'utf8');
  assert.match(broadcastSrc, /useSwipeToDismiss/);

  const pwaSrc = fs.readFileSync('src/components/PwaInstallPrompt.jsx', 'utf8');
  assert.match(pwaSrc, /useSwipeToDismiss/);

  const adminAppSrc = fs.readFileSync('src/AdminApp.jsx', 'utf8');
  assert.match(adminAppSrc, /PullToRefreshIndicator/);
  assert.match(adminAppSrc, /RouteContentSkeleton/);

  const studentLayoutSrc = fs.readFileSync('src/components/monitoring/layout/StudentLayout.jsx', 'utf8');
  assert.match(studentLayoutSrc, /PullToRefreshIndicator/);
  assert.match(studentLayoutSrc, /RouteContentSkeleton/);

  for (const fabFile of [
    'src/pages/admin/tabs/MyAttendancePage.jsx',
    'src/pages/kedisiplinan/JurnalHarianGuru.jsx',
    'src/pages/monitoring/student/Logbook.jsx',
  ]) {
    const src = fs.readFileSync(fabFile, 'utf8');
    assert.match(src, /bottom-\[calc\(4\.85rem\+env\(safe-area-inset-bottom,0px\)\)\]/, `${fabFile} FAB must clear mobile bottom nav`);
  }
});

test('Landing dark mode, compact weather notice, offline banner, and default-password monitor are properly wired', () => {
  const landingSrc = fs.readFileSync('src/pages/LandingPage.jsx', 'utf8');
  assert.match(landingSrc, /useSwipeToDismiss/);
  assert.match(landingSrc, /landing-mobile-curve/);
  assert.match(landingSrc, /landing-mobile-shell/);
  assert.match(landingSrc, /ThemeToggleButton/);
  assert.match(landingSrc, /variant="hero"/);
  assert.match(landingSrc, /variant="surface"/);

  const weatherCss = fs.readFileSync('src/components/landing/weather-modal.css', 'utf8');
  assert.match(weatherCss, /html\.dark \.weather-overview\s*\{/);

  const indexCss = fs.readFileSync('src/index.css', 'utf8');
  assert.match(indexCss, /html\.dark \.landing-mobile-curve/);
  assert.match(indexCss, /html\.dark \.landing-mobile-shell/);
  assert.match(indexCss, /html\.dark footer\.landing-footer/);

  const appSrc = fs.readFileSync('src/App.jsx', 'utf8');
  assert.match(appSrc, /<OfflineStatusBanner\s*\/>/);

  const offlineSrc = fs.readFileSync('src/components/mobile/OfflineStatusBanner.jsx', 'utf8');
  assert.match(offlineSrc, /useSwipeToDismiss/);
  assert.match(offlineSrc, /addEventListener\('offline'/);
  assert.match(offlineSrc, /addEventListener\('online'/);

  const userTabSrc = fs.readFileSync('src/pages/admin/tabs/TabPengaturanUser.jsx', 'utf8');
  assert.match(userTabSrc, /Akun Masih Menggunakan Sandi Default/);
  assert.match(userTabSrc, /Filter Sandi Default/);
  assert.match(userTabSrc, /forceChangeDefaultPassword/);

  const pwaToastSrc = fs.readFileSync('src/components/mobile/PwaUpdateToast.jsx', 'utf8');
  assert.match(pwaToastSrc, /kurmon:pwa-update-available/);
  assert.match(pwaToastSrc, /useSwipeToDismiss/);
  assert.match(appSrc, /<PwaUpdateToast\s*\/>/);

  const loginSrc = fs.readFileSync('src/pages/Login.jsx', 'utf8');
  assert.match(loginSrc, /ThemeToggleButton/);
  assert.match(loginSrc, /dark:bg-\[#09090B\]/);

  const cmdSrc = fs.readFileSync('src/components/admin/CommandPaletteModal.jsx', 'utf8');
  assert.match(cmdSrc, /MENU_REGISTRY/);
  assert.match(cmdSrc, /role="dialog"/);

  const validasiSrc = fs.readFileSync('src/pages/ValidasiSiswa.jsx', 'utf8');
  assert.match(validasiSrc, /verifyPklLetter\(/);
  const letterVerification = fs.readFileSync('src/utils/pklLetterVerification.js', 'utf8');
  assert.match(letterVerification, /\/api\/pkl\/surat-pengantar\/verify/);
  assert.match(validasiSrc, /dark:bg-\[#09090B\]/);

  const kepsekSrc = fs.readFileSync('src/components/admin/KepsekExecutiveDashboard.jsx', 'utf8');
  assert.match(kepsekSrc, /DeferredViewportMount/);
});
