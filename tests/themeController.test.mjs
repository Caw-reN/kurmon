import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_STORAGE_KEY,
  computeNextThemeState,
  getStoredTheme,
  getSystemPrefersDark,
  resolveIsDark,
} from '../src/utils/themeController.mjs';

test('resolveIsDark defaults to Light Mode unless dark is explicitly stored', () => {
  const mkStorage = (val) => ({
    getItem: (key) => (key === THEME_STORAGE_KEY ? val : null),
  });

  assert.equal(resolveIsDark(mkStorage(null)), false);
  assert.equal(resolveIsDark(mkStorage('light')), false);
  assert.equal(resolveIsDark(mkStorage('dark')), true);
});

test('computeNextThemeState toggles cleanly between light and dark with explicit storage', () => {
  const toDark = computeNextThemeState(false);
  assert.deepEqual(toDark, {
    nextDark: true,
    nextScheme: 'dark',
    storedValue: 'dark',
    metaContent: 'dark',
  });

  const toLight = computeNextThemeState(true);
  assert.deepEqual(toLight, {
    nextDark: false,
    nextScheme: 'light',
    storedValue: 'light',
    metaContent: 'light',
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
