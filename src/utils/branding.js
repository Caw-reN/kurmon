import { normalizeSchoolBranding } from './schoolIdentity.js';
const DEFAULT_TITLE = "KG2 School — Sistem Informasi Akademik";
const DEFAULT_FAVICON = "/favicon.svg";
const OPTIONAL_FONTS = new Set(['Lexend', 'Poppins', 'Nunito', 'Caveat']);

const ensureMetaTag = (name) => {
  let tag = document.querySelector(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute("name", name);
    document.head.appendChild(tag);
  }
  return tag;
};

const ensureFaviconTag = () => {
  let tag = document.querySelector('link[rel="icon"]');
  if (!tag) {
    tag = document.createElement("link");
    tag.setAttribute("rel", "icon");
    document.head.appendChild(tag);
  }
  return tag;
};

/**
 * Terapkan identitas dokumen (judul, favicon, PWA manifest, dan ukuran kertas cetak).
 * Seluruh palet warna, radius, dan mode terang/gelap dikunci konsisten di src/index.css
 * agar ringan dan bebas konflik spesifisitas CSS.
 */
export const applyDocumentBranding = (settings = {}) => {
  if (typeof document === "undefined") return;

  settings = normalizeSchoolBranding(settings) || {};
  const font = String(settings.fontFamily || '').split(',')[0].replace(/['"]/g, '').trim();
  if (OPTIONAL_FONTS.has(font) && !document.getElementById(`school-font-${font}`)) {
    const stylesheet = document.createElement('link');
    stylesheet.id = `school-font-${font}`;
    stylesheet.rel = 'stylesheet';
    stylesheet.href = `https://fonts.googleapis.com/css2?family=${font}:wght@400;500;600;700;800&display=swap`;
    document.head.appendChild(stylesheet);
  }
  const appName = settings.appName || "KG2 School";
  document.title = settings.siteTitle || `${appName} — Sistem Informasi Akademik`;

  const favicon = ensureFaviconTag();
  const faviconHref = settings.faviconImage || DEFAULT_FAVICON;
  const faviconMime = /^data:([^;]+);/.exec(faviconHref)?.[1];
  favicon.setAttribute("href", faviconHref);
  if (faviconMime) favicon.setAttribute("type", faviconMime);
  else favicon.removeAttribute("type");

  const isDark = document.documentElement.classList.contains("dark");
  ensureMetaTag("theme-color").setAttribute("content", isDark ? "#09090B" : "#3DAA37");
  ensureMetaTag("description").setAttribute(
    "content",
    settings.siteDescription ||
      settings.heroSubtitle ||
      "Sistem informasi akademik, presensi, jadwal, dan manajemen sekolah terpusat."
  );

  // Dynamic PWA manifest
  if (faviconHref !== DEFAULT_FAVICON) {
    let manifestTag = document.querySelector('link[rel="manifest"]');
    if (!manifestTag) {
      manifestTag = document.createElement("link");
      manifestTag.setAttribute("rel", "manifest");
      document.head.appendChild(manifestTag);
    }
    const manifestData = {
      name: settings.siteTitle || appName,
      short_name: appName,
      description:
        settings.siteDescription ||
        settings.heroSubtitle ||
        "KG2 School — Sistem Informasi Akademik",
      theme_color: isDark ? "#09090B" : "#3DAA37",
      background_color: isDark ? "#09090B" : "#FFFFFF",
      display: "standalone",
      orientation: "portrait-primary",
      start_url: "/",
      scope: "/",
      icons: [
        { src: new URL(faviconHref, document.baseURI).href, sizes: "192x192", type: faviconMime, purpose: "any" },
        { src: new URL(faviconHref, document.baseURI).href, sizes: "512x512", type: faviconMime, purpose: "any maskable" },
      ],
    };

    const blob = new Blob([JSON.stringify(manifestData)], { type: "application/manifest+json" });
    manifestTag.setAttribute("href", URL.createObjectURL(blob));
  }

  // Dynamic Print Size (A4 / F4)
  let printStyle = document.getElementById("dynamic-print-style");
  if (!printStyle) {
    printStyle = document.createElement("style");
    printStyle.id = "dynamic-print-style";
    document.head.appendChild(printStyle);
  }
  const paperSize = settings.defaultPaperSize === "F4" ? "215mm 330mm" : "A4";
  const landscapeSize = settings.defaultPaperSize === "F4" ? "330mm 215mm" : "A4";
  printStyle.innerHTML = `
    @media print {
      @page { size: ${paperSize} portrait !important; margin: 10mm !important; }
      @page landscape-layout { size: ${landscapeSize} landscape !important; margin: 10mm !important; }
      @page portrait-layout { size: ${paperSize} portrait !important; margin: 10mm !important; }
    }
  `;
};

export const resetDocumentBranding = () => {
  if (typeof document === "undefined") return;
  document.title = DEFAULT_TITLE;
  ensureFaviconTag().setAttribute("href", DEFAULT_FAVICON);
  const printStyle = document.getElementById("dynamic-print-style");
  if (printStyle) printStyle.remove();
};
