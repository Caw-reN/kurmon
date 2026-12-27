/**
 * fileHelper.js
 * Utility functions for handling file conversion, download, previews, and smart client-side compression.
 */

const SAFE_BLOB_MIME_ALLOWLIST = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream',
]);

const isSafeDownloadUrl = (value) => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:') || trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

/**
 * Converts a Base64 Data URL or raw Base64 to a native Blob URL.
 * Enforces an explicit safe MIME allowlist to prevent same-origin XSS via active HTML/XML/SVG blobs.
 *
 * @param {string} base64Data - Base64 Data URL or raw Base64 string
 * @param {string} [forcedType] - Optional explicit safe MIME type override (e.g. 'application/pdf')
 * @returns {string} Safe Blob URL or safe HTTP/relative URL, or empty string if rejected
 */
export const base64ToBlobUrl = (base64Data, forcedType = null) => {
  if (!base64Data || typeof base64Data !== 'string') return '';
  let dataStr = base64Data.trim();

  // Allow already-safe relative / HTTP(S) / blob URLs directly
  if (dataStr.startsWith('blob:') || dataStr.startsWith('/') || /^https?:\/\//i.test(dataStr)) {
    return dataStr;
  }

  // If it's pure base64 without data URI scheme, default to forcedType or application/pdf
  if (!dataStr.startsWith('data:')) {
    if (!/^[A-Za-z0-9+/=\s]+$/.test(dataStr)) return '';
    const defaultMime = forcedType && SAFE_BLOB_MIME_ALLOWLIST.has(String(forcedType).toLowerCase())
      ? String(forcedType).toLowerCase()
      : 'application/pdf';
    dataStr = `data:${defaultMime};base64,${dataStr.replace(/\s+/g, '')}`;
  }

  try {
    const parts = dataStr.split(';base64,');
    if (parts.length !== 2) return '';
    const rawMime = (parts[0].split(':')[1] || '').trim().toLowerCase();
    const resolvedForced = forcedType ? String(forcedType).trim().toLowerCase() : null;
    const candidateMime = resolvedForced && SAFE_BLOB_MIME_ALLOWLIST.has(resolvedForced)
      ? resolvedForced
      : rawMime;
    const contentType = SAFE_BLOB_MIME_ALLOWLIST.has(candidateMime)
      ? candidateMime
      : 'application/octet-stream';
    const raw = window.atob(parts[1].trim());
    const rawLength = raw.length;
    const uInt8Array = new Uint8Array(rawLength);
    for (let i = 0; i < rawLength; ++i) {
      uInt8Array[i] = raw.charCodeAt(i);
    }
    const blob = new Blob([uInt8Array], { type: contentType });
    return URL.createObjectURL(blob);
  } catch (e) {
    console.error("Gagal mengubah base64 ke blob url:", e);
    return '';
  }
};

/**
 * Downloads a file safely by converting base64 or remote URL to a Blob URL
 * to prevent browser URL length limits and cross-origin download restrictions.
 *
 * @param {string} fileUrl - Data URL, Blob URL, relative or absolute HTTP URL
 * @param {string} fileName - Suggested filename for download
 */
export const downloadFile = async (fileUrl, fileName) => {
  if (!fileUrl || typeof fileUrl !== 'string') return;
  try {
    let url = '';

    // If it's a URL (http/https or relative path), fetch as blob to force download
    if (/^https?:\/\//i.test(fileUrl) || fileUrl.startsWith('/')) {
      try {
        const response = await fetch(fileUrl);
        if (response.ok) {
          const blob = await response.blob();
          url = URL.createObjectURL(blob);
        }
      } catch {
        url = fileUrl;
      }
    } else {
      url = base64ToBlobUrl(fileUrl);
    }

    if (!isSafeDownloadUrl(url)) return;

    const link = document.createElement('a');
    link.href = url;
    link.download = fileName || 'download';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (url !== fileUrl && url.startsWith('blob:')) {
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    }
  } catch (e) {
    console.error("Gagal mendownload file:", e);
    if (isSafeDownloadUrl(fileUrl)) {
      window.open(fileUrl, '_blank', 'noopener,noreferrer');
    }
  }
};

/**
 * Optimizes and compresses a PDF file on the client-side.
 * It uses PDF stream compression and strips unused object tables while keeping 100% visual fidelity.
 * Fully non-blocking using native FileReader asynchronous conversion and yields to the UI thread.
 * 
 * @param {File} file - PDF file object
 * @param {Function} [onProgress] - Optional callback (percent: number, statusText: string)
 * @returns {Promise<{ dataUrl: string, originalSizeStr: string, compressedSizeStr: string, savedPercent: number, isCompressed: boolean }>}
 */
export const optimizePdfFile = async (file, onProgress) => {
  const originalSize = file.size;
  const originalSizeStr = (originalSize / (1024 * 1024)).toFixed(2) + ' MB';

  // Helper to convert Blob/Uint8Array to data URL asynchronously without blocking
  const bufferToDataUrl = (uint8Array, mimeType = 'application/pdf') => {
    return new Promise((resolve, reject) => {
      const blob = new Blob([uint8Array], { type: mimeType });
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  try {
    if (onProgress) onProgress(15, 'Membaca berkas PDF...');
    await new Promise(r => setTimeout(r, 40));

    const arrayBuffer = await file.arrayBuffer();
    
    if (onProgress) onProgress(35, 'Menganalisis objek & font...');
    await new Promise(r => setTimeout(r, 40));

    const { PDFDocument } = await import('pdf-lib');
    const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
    
    if (onProgress) onProgress(65, 'Merampingkan stream PDF...');
    await new Promise(r => setTimeout(r, 40));

    // Save with object streams and compact xrefs
    const compressedBytes = await pdfDoc.save({ useObjectStreams: true, addDefaultPage: false });
    const compressedSize = compressedBytes.byteLength;
    
    if (onProgress) onProgress(88, 'Menyiapkan pratinjau dokumen...');

    if (compressedSize < originalSize) {
      const base64String = await bufferToDataUrl(compressedBytes);
      const compressedSizeStr = (compressedSize / (1024 * 1024)).toFixed(2) + ' MB';
      const savedPercent = Math.max(0, Math.round(((originalSize - compressedSize) / originalSize) * 100));
      
      if (onProgress) onProgress(100, 'Optimasi selesai!');
      return {
        dataUrl: base64String,
        originalSizeStr,
        compressedSizeStr,
        savedPercent,
        isCompressed: true
      };
    } else {
      const dataUrl = await bufferToDataUrl(new Uint8Array(arrayBuffer));
      if (onProgress) onProgress(100, 'Dokumen siap!');
      return {
        dataUrl,
        originalSizeStr,
        compressedSizeStr: originalSizeStr,
        savedPercent: 0,
        isCompressed: false
      };
    }
  } catch (err) {
    console.warn("Optimasi PDF dilewati, menggunakan berkas asli:", err);
    if (onProgress) onProgress(90, 'Memuat berkas asli...');
    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
    if (onProgress) onProgress(100, 'Dokumen siap!');
    return {
      dataUrl,
      originalSizeStr,
      compressedSizeStr: originalSizeStr,
      savedPercent: 0,
      isCompressed: false
    };
  }
};
