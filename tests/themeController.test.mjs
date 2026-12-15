import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_STORAGE_KEY,
  computeNextThemeState,
  getStoredTheme,
  getSystemPrefersDark,
} from '../src/utils/themeController.mjs';

test('computeNextThemeState stores literal override when diverging from OS preference', () => {
  // OS light, currently light -> toggle to dark => store 'dark'
  const toDark = computeNextThemeState(false, false);
  assert.deepEqual(toDark, {
    nextDark: true,
    nextScheme: 'dark',
    storedValue: 'dark',
    metaContent: 'dark',
  });

  // OS dark, currently dark -> toggle to light => store 'light'
  const toLight = computeNextThemeState(true, true);
  assert.deepEqual(toLight, {
    nextDark: false,
    nextScheme: 'light',
    storedValue: 'light',
    metaContent: 'light',
  });
});

test('computeNextThemeState clears stored override when returning to OS preference', () => {
  // OS light, currently dark -> toggle to light => clear storage (follow OS)
  const backToSystemLight = computeNextThemeState(true, false);
  assert.deepEqual(backToSystemLight, {
    nextDark: false,
    nextScheme: 'light',
    storedValue: null,
    metaContent: 'light dark',
  });

  // OS dark, currently light -> toggle to dark => clear storage (follow OS)
  const backToSystemDark = computeNextThemeState(false, true);
  assert.deepEqual(backToSystemDark, {
    nextDark: true,
    nextScheme: 'dark',
    storedValue: null,
    metaContent: 'light dark',
  });
});

test('getStoredTheme accepts only literal dark/light values', () => {
  const mkStorage = (val) => ({
    getItem: (key) => (key === THEME_STORAGE_KEY ? val : null),
  });

  assert.equal(getStoredTheme(mkStorage('dark')), 'dark');
  assert.equal(getStoredTheme(mkStorage('light')), 'light');
  assert.equal(getStoredTheme(mkStorage('system')), null);
  assert.equal(getStoredTheme(mkStorage('')), null);
  assert.equal(getStoredTheme(mkStorage(null)), null);
  assert.equal(getStoredTheme(null), null);
});

test('getSystemPrefersDark handles matchMedia safely', () => {
  assert.equal(getSystemPrefersDark(() => ({ matches: true })), true);
  assert.equal(getSystemPrefersDark(() => ({ matches: false })), false);
  assert.equal(getSystemPrefersDark(null), false);
});
