import assert from 'node:assert/strict';
import test from 'node:test';

import { getMascotAsset, getMascotMood } from '../src/utils/mascot.js';

test('menerjemahkan sumber maskot dashboard menjadi suasana yang konsisten', () => {
  assert.equal(getMascotMood('/maskot/11-Pose-sosial/kara-pengumuman.svg'), 'announcement');
  assert.equal(getMascotMood('/maskot/05-Ekspresi/kara-gembira.svg'), 'success');
  assert.equal(getMascotMood('/maskot/05-Ekspresi/gana-terkejut.svg'), 'surprised');
});

test('menghasilkan aset Kara dan Gana untuk reaksi yang sama', () => {
  assert.equal(getMascotAsset('kara', 'tertawa'), '/maskot/05-Ekspresi/kara-tertawa.svg');
  assert.equal(getMascotAsset('gana', 'tertawa'), '/maskot/05-Ekspresi/gana-tertawa.svg');
  assert.equal(getMascotAsset('kara', 'announcement'), '/maskot/05-Ekspresi/kara-antusias.svg');
  assert.equal(getMascotAsset('gana', 'announcement'), '/maskot/05-Ekspresi/gana-antusias.svg');
});

test('memakai ekspresi keberhasilan khas masing-masing maskot', () => {
  assert.equal(getMascotAsset('kara', 'appreciation'), '/maskot/05-Ekspresi/kara-gembira.svg');
  assert.equal(getMascotAsset('gana', 'appreciation'), '/maskot/05-Ekspresi/gana-puas.svg');
  assert.equal(getMascotAsset('kara', 'success'), '/maskot/05-Ekspresi/kara-gembira.svg');
  assert.equal(getMascotAsset('gana', 'success'), '/maskot/05-Ekspresi/gana-puas.svg');
});
