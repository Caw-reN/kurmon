import test from 'node:test';
import assert from 'node:assert/strict';
import { createNisResolver } from '../server/utils/studentNis.mjs';
import { autoLinkHikvisionStudents } from '../server/routes/hikvision.mjs';

test('ambiguous suffix stays unmatched across classes and input order', async () => {
  for (const ids of [['123456789','223456789'], ['223456789','123456789']]) {
    const resolve = createNisResolver(ids);
    assert.equal(resolve('23456789'), null);
    assert.equal(resolve.isAmbiguous('23456789'), true);
    assert.equal(resolve('223456789'), '223456789');
    const queries = [];
    await autoLinkHikvisionStudents({ query: async sql => {
      queries.push(sql);
      if (sql.includes('FROM mst_students')) return { rows: ids.map((nis,i) => ({ payload: { nis, kelas: 'X-'+i } })) };
      return { rows: [{ nis: '23456789', class_name: 'siswa' }] };
    } });
    assert.equal(queries.length, 2);
  }
});

test('unique suffix, exact eight-digit ID and mixed-case staff code are preserved', () => {
  assert.equal(createNisResolver(['123456789'])('23456789'), '123456789');
  assert.equal(createNisResolver(['123456789','23456789'])('23456789'), '23456789');
  assert.equal(createNisResolver(['G001'])('g001'), 'G001');
});
