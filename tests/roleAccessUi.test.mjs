import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import React, { act } from 'react';

test('jabatan kustom dapat dibuat, diubah namanya, dan dihapus lewat tombol UI', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost' });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    MouseEvent: dom.window.MouseEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  let root;
  try {
    const { createRoot } = await import('react-dom/client');
    const { default: TabHakAkses } = await server.ssrLoadModule('/src/pages/admin/tabs/TabHakAkses.jsx');
    root = createRoot(document.getElementById('root'));
    const saved = [];
    const props = {
      hideHeader: true,
      embedded: true,
      currentUser: { role: 'admin', authToken: 'test' },
      isSuperAdminRole: () => true,
      rolePermissions: { guru: {} },
      ensureDatabaseReadyForWrite: () => true,
      saveDatabaseNow: async payload => { saved.push(payload); },
      updateRolePermissions: next => { props.rolePermissions = { ...props.rolePermissions, ...next }; },
      showNotification: () => {},
      teachers: [],
      staffs: [],
    };
    const render = async () => act(async () => root.render(React.createElement(TabHakAkses, { ...props })));
    const click = async element => {
      assert.ok(element, 'tombol harus ada');
      await act(async () => element.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    };
    const button = label => [...document.querySelectorAll('button')].find(el => el.textContent.trim() === label);
    const enterName = async value => {
      const input = document.querySelector('input[placeholder^="Contoh: Kepala Lab"]');
      assert.ok(input, 'input nama jabatan harus ada');
      await act(async () => {
        Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(input, value);
        input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      });
    };

    await render();
    await click(button('Buat jabatan kustom'));
    assert.match(document.body.textContent, /Nama Jabatan Baru/);
    await enterName('Kepala Lab Komputer');
    await click(button('Buat Jabatan'));
    assert.ok(saved[0].rolePermissions.custom_kepala_lab_komputer);

    await render();
    await click(document.querySelector('button[aria-label="Ubah nama jabatan Kepala Lab Komputer"]'));
    await enterName('Koordinator Lab Komputer');
    await click(button('Simpan Nama'));
    assert.equal(saved[1].rolePermissions.custom_kepala_lab_komputer.__label, 'Koordinator Lab Komputer');

    props.staffs = [{ code: 'K1', name: 'Staf Uji', role: 'tu', subrole: 'custom_kepala_lab_komputer', division: 'tu' }];
    await render();
    await click(document.querySelector('button[aria-label="Hapus jenis jabatan Koordinator Lab Komputer"]'));
    assert.match(document.body.textContent, /Hapus Jabatan Ini/);
    await click(button('Ya, Hapus Jabatan'));
    assert.equal(saved[2].rolePermissions.custom_kepala_lab_komputer, undefined);
    assert.deepEqual(
      [saved[2].staffs[0].role, saved[2].staffs[0].subrole, saved[2].staffs[0].division],
      ['karyawan', '', '']
    );
    props.rolePermissions = saved[2].rolePermissions;
    await render();
    assert.equal(document.querySelector('button[aria-label="Hapus jenis jabatan Koordinator Lab Komputer"]'), null);

    props.ensureDatabaseReadyForWrite = () => false;
    await render();
    await click(button('Buat jabatan kustom'));
    await enterName('Jabatan Tertunda');
    await click(button('Buat Jabatan'));
    assert.match(document.querySelector('[role="alert"]')?.textContent || '', /database belum siap/i);
    assert.match(document.body.textContent, /Nama Jabatan Baru/, 'dialog tetap terbuka agar masalah terlihat');
    assert.equal(saved.length, 3);
  } finally {
    if (root) await act(async () => root.unmount());
    await server.close();
    dom.window.close();
  }
});

test('tombol Lepas menampilkan alasan kegagalan dan mengembalikan staf ke jabatan dasar', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost' });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    MouseEvent: dom.window.MouseEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  let root;
  try {
    const { createRoot } = await import('react-dom/client');
    const { default: ManajemenRole } = await server.ssrLoadModule('/src/pages/admin/tabs/ManajemenRole.jsx');
    root = createRoot(document.getElementById('root'));
    const saved = [];
    const props = {
      hideHeader: true,
      embeddedView: 'assignment',
      currentUser: { role: 'admin', authToken: 'test' },
      isSuperAdminRole: () => true,
      rolePermissions: { admin: {} },
      ensureDatabaseReadyForWrite: () => false,
      saveDatabaseNow: async payload => { saved.push(payload); },
      showNotification: () => {},
      syncAuthSnapshotNow: async () => true,
      teachers: [],
      staffs: [{ code: 'K4', name: 'Staf Uji', role: 'tu', subrole: 'bendahara', division: 'tu' }],
      classes: [],
      setStaffs: next => { props.staffs = next; },
    };
    const render = async () => act(async () => root.render(React.createElement(ManajemenRole, { ...props })));
    const click = async element => {
      assert.ok(element);
      await act(async () => element.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    };
    const button = label => [...document.querySelectorAll('button')].find(el => el.textContent.trim() === label);

    await render();
    await click(button('Lepas'));
    await click(button('Ya, Lepas Jabatan'));
    assert.match(document.querySelector('[role="alert"]')?.textContent || '', /database belum siap/i);
    assert.equal(saved.length, 0);

    props.ensureDatabaseReadyForWrite = () => true;
    await render();
    await click(button('Ya, Lepas Jabatan'));
    assert.deepEqual(
      [saved[0].staffs[0].role, saved[0].staffs[0].subrole, saved[0].staffs[0].division],
      ['karyawan', '', '']
    );
  } finally {
    if (root) await act(async () => root.unmount());
    await server.close();
    dom.window.close();
  }
});

test('unit bawaan kosong dapat disembunyikan dan ditampilkan kembali tanpa menghapus jabatannya', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost' });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    MouseEvent: dom.window.MouseEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  let root;
  try {
    const { createRoot } = await import('react-dom/client');
    const { default: ManajemenRole } = await server.ssrLoadModule('/src/pages/admin/tabs/ManajemenRole.jsx');
    root = createRoot(document.getElementById('root'));
    const saved = [];
    const props = {
      hideHeader: true,
      embeddedView: 'structure',
      currentUser: { role: 'admin', authToken: 'test' },
      isSuperAdminRole: () => true,
      rolePermissions: { admin: {} },
      ensureDatabaseReadyForWrite: () => true,
      saveDatabaseNow: async payload => { saved.push(payload); },
      showNotification: () => {},
      teachers: [], staffs: [], classes: [],
      appSettings: {},
      setAppSettings: next => { props.appSettings = next; },
    };
    const render = async () => act(async () => root.render(React.createElement(ManajemenRole, { ...props })));
    const click = async element => {
      assert.ok(element);
      await act(async () => element.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    };

    await render();
    await click(document.querySelector('button[aria-label="Sembunyikan unit Waka Hubungan Masyarakat (Humas)"]'));
    assert.deepEqual(saved[0].appSettings.hiddenStructureUnits, ['waka_humas']);
    await render();
    assert.equal(document.querySelector('button[aria-label="Sembunyikan unit Waka Hubungan Masyarakat (Humas)"]'), null);
    assert.match(document.body.textContent, /Unit disembunyikan \(1\)/);
    await click([...document.querySelectorAll('button')].find(el => el.textContent.includes('Tampilkan Waka Hubungan Masyarakat')));
    assert.deepEqual(saved[1].appSettings.hiddenStructureUnits, []);
  } finally {
    if (root) await act(async () => root.unmount());
    await server.close();
    dom.window.close();
  }
});
