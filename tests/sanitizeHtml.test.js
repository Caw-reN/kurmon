import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('');
globalThis.window = dom.window;
const { sanitizeHtml, safeHtml } = await import('../src/utils/sanitizeHtml.js');
delete globalThis.window;

test('HTML sanitizer retains formatting and safe links', () => {
  const clean = sanitizeHtml('<p class="footer"><strong>Sekolah</strong> <a href="https://example.com" title="Profil">Profil</a></p>');
  assert.equal(clean, '<p class="footer"><strong>Sekolah</strong> <a href="https://example.com" title="Profil">Profil</a></p>');
  assert.equal(safeHtml('<b>Halo</b>').dangerouslySetInnerHTML.__html, '<b>Halo</b>');
});

test('HTML sanitizer removes unquoted handlers, encoded script URLs and active content', () => {
  const attacks = [
    '<a onmouseover=alert(1)>Link</a>',
    '<a href="java&#x73;cript:alert(1)">Link</a>',
    '<a href="java&#10;script:alert(1)">Link</a>',
    '<p onclick="alert(1)" style="position:fixed;inset:0">Text</p>',
    '<svg onload=alert(1)><a href="javascript:alert(1)">Link</a></svg>',
    '<script>alert(1)</script><iframe srcdoc="bad"></iframe><b>OK</b>',
  ];
  for (const input of attacks) {
    const container = dom.window.document.createElement('div');
    container.innerHTML = sanitizeHtml(input);
    assert.equal(container.querySelector('script, iframe, svg, style'), null);
    for (const node of container.querySelectorAll('*')) {
      for (const attr of node.attributes) {
        assert.ok(['href', 'title', 'class'].includes(attr.name), attr.name);
        if (attr.name === 'href') assert.doesNotMatch(attr.value.replace(/\s/g, ''), /^(javascript|data|vbscript):/i);
      }
    }
  }
});

test('HTML sanitizer handles empty or non-string input', () => {
  for (const value of [null, undefined, '', 42, {}]) assert.equal(sanitizeHtml(value), '');
});
