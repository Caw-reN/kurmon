import { letterhead } from './letterhead.js';
import { useDataStore } from '../store/useDataStore.js';
import { useAppStore } from '../store/useAppStore.js';

/** Converts a hex color string (#rrggbb or #rgb) to an [R, G, B] array. */
export function hexToRgbArray(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  return [
    parseInt(clean.slice(0, 2) || '0', 16),
    parseInt(clean.slice(2, 4) || '0', 16),
    parseInt(clean.slice(4, 6) || '0', 16),
  ];
}

/**
 * Reads the active primary color from CSS variables (set by branding.js)
 * or falls back to the appStore themeSettings.primaryColor.
 * Returns an [R, G, B] array suitable for jsPDF.
 */
export const getPrimaryColorRgb = () => {
  try {
    // Prefer the live CSS variable (reflects user-set theme)
    const cssColor = getComputedStyle(document.documentElement)
      .getPropertyValue('--ui-primary')
      .trim();
    if (cssColor) {
      return hexToRgbArray(cssColor);
    }
  } catch { /* ignore */ }

  // Fallback: read from Zustand store
  try {
    const storeColor = useAppStore.getState().themeSettings?.primaryColor;
    if (storeColor) return hexToRgbArray(storeColor);
  } catch { /* ignore */ }

  // Hard fallback: default green
  return [6, 78, 59];
};

/**
 * Returns a slightly lighter version of the primary color for table headers
 * (adds 20% white mixing so text stays readable).
 */
export const getPrimaryColorLight = () => {
  const [r, g, b] = getPrimaryColorRgb();
  const mix = (c) => Math.min(255, Math.round(c + (255 - c) * 0.65));
  return [mix(r), mix(g), mix(b)];
};

export const drawKopSurat = (doc) => {
  const dataState = useDataStore.getState();
  const settings = {
    ...(dataState.appSettings || {}),
    schoolProfile: dataState.schoolProfile || dataState.appSettings?.schoolProfile,
  };
  const h = letterhead(settings);
  const width = doc.internal.pageSize.getWidth();
  const available = width - 2*h.side;
  let y = h.top;
  function fitImage(src, maxWidth, maxHeight, centered) {
    if (!src || !maxHeight) return null;
    try {
      const props = doc.getImageProperties(src);
      const scale = Math.min(maxWidth / props.width, maxHeight / props.height);
      const w = props.width*scale, height = props.height*scale;
      doc.addImage(src, props.fileType, centered ? (width-w)/2 : h.side, h.top, w, height);
      return { w, height };
    } catch { return null; }
  }
  const banner = fitImage(h.banner, available, h.bannerHeight, true);
  if (banner) y += banner.height;
  else {
    const logo = fitImage(h.logo, h.logoSize, h.logoSize, false);
    const left = h.side + (logo ? logo.w+4 : 0);
    const textWidth = width - h.side - left;
    h.lines.forEach((line,i) => {
      if (!line) return;
      const size = [9,10,14,8,8][i];
      doc.setFont('helvetica', i<3 ? 'bold' : 'normal');
      doc.setFontSize(size);
      const lines = doc.splitTextToSize(String(line), textWidth);
      for (const row of lines) {
        y += size*0.42;
        doc.text(row, h.align === 'left' ? left : left+textWidth/2, y, { align:h.align });
      }
    });
    y = Math.max(y,h.top+(logo?.height || 0));
  }
  y += 2;
  if (h.divider !== 'none') {
    doc.setDrawColor(...getPrimaryColorRgb());
    doc.setLineWidth(h.divider === 'thick' ? 0.7 : 0.3);
    if (h.divider === 'dashed') doc.setLineDashPattern([1,1],0);
    doc.line(h.side,y,width-h.side,y);
    doc.setLineDashPattern([],0);
    if (h.divider === 'double') { y+=1; doc.line(h.side,y,width-h.side,y); }
  }
  // Reset graphic state so subsequent boxes/lines/text never inherit Kop Surat divider styling
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.setTextColor(15, 23, 42);
  return y+h.spacing+2;
};
