import test from 'node:test';
import assert from 'node:assert/strict';
import { getUiRadiusTokens } from './uiRadius.mjs';

test('pilihan radius memiliki satu pemetaan untuk admin, publik, dan branding', () => {
  assert.deepEqual(getUiRadiusTokens(), {
    '--ui-radius-card': '8px',
    '--ui-radius-control': '8px',
    '--ui-radius-small': '8px',
    '--ui-radius-badge': '8px',
    '--ui-radius-pill': '8px',
    '--radius': '0.5rem',
  });
  assert.deepEqual(getUiRadiusTokens('md'), {
    '--ui-radius-card': '24px',
    '--ui-radius-control': '12px',
    '--ui-radius-small': '12px',
    '--ui-radius-badge': '12px',
    '--ui-radius-pill': '12px',
    '--radius': '0.75rem',
  });
  assert.equal(getUiRadiusTokens('sm')['--ui-radius-card'], '16px');
  assert.equal(getUiRadiusTokens('full')['--ui-radius-control'], '9999px');
  assert.deepEqual(getUiRadiusTokens('nilai-lama'), getUiRadiusTokens('compact'));
});
