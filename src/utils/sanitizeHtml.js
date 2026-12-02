import DOMPurify from 'dompurify';

/**
 * Sanitasi HTML dengan parser DOMPurify dan allowlist formatting/link dasar.
 *
 * FE-SEC-B FIX: Digunakan untuk membersihkan nilai yang di-render via
 * dangerouslySetInnerHTML (footerDescription, footerText) agar tidak bisa
 * mengandung skrip berbahaya meskipun akun admin dicompromise.
 *
 * Pendekatan: Allowlist tag + hapus atribut berbahaya.
 */

// Tag HTML yang diizinkan (hanya formatting & link dasar)
const ALLOWED_TAGS = new Set([
  'b', 'strong', 'i', 'em', 'u', 's', 'del', 'ins',
  'br', 'p', 'span', 'small', 'sup', 'sub',
  'ul', 'ol', 'li',
  'a', 'abbr',
]);

/**
 * Sanitize string HTML — hapus tag berbahaya dan event handler attributes.
 * @param {string} html - Raw HTML string dari DB/user input
 * @returns {string} - HTML bersih yang aman untuk di-render
 */
export function sanitizeHtml(html) {
  if (!html || typeof html !== 'string') return '';

  if (!DOMPurify.isSupported) return '';
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [...ALLOWED_TAGS],
    ALLOWED_ATTR: ['href', 'title', 'class'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
}

/**
 * Helper shorthand untuk dangerouslySetInnerHTML yang sudah di-sanitize:
 *   <span {...safeHtml(value)} />
 */
export function safeHtml(html) {
  return { dangerouslySetInnerHTML: { __html: sanitizeHtml(html) } };
}
