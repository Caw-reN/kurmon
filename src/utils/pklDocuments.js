import { printLetterhead, printPageStyle, waitForPrintImages } from './letterhead.js';
import { getSchoolName } from './schoolIdentity.js';
import { PKL_LETTER_CODE, PKL_LETTER_STATUSES, pklLetterUrl } from './pklLetterVerification.js';

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);

export function formatIndonesianDate(value) {
  if (!value) return '-';
  const clean = String(value).slice(0, 10);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(clean) ? new Date(`${clean}T12:00:00Z`) : new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function calculatePklGradeSummary({ sikap = 0, teknis = 0, laporan = 0 } = {}) {
  const s = Math.min(100, Math.max(0, Number(sikap) || 0));
  const t = Math.min(100, Math.max(0, Number(teknis) || 0));
  const l = Math.min(100, Math.max(0, Number(laporan) || 0));
  const nilaiAkhir = Math.round(s * 0.3 + t * 0.5 + l * 0.2);
  let predikat = 'Kurang';
  let huruf = 'D';
  if (nilaiAkhir >= 86) {
    predikat = 'Sangat Baik';
    huruf = 'A';
  } else if (nilaiAkhir >= 75) {
    predikat = 'Baik';
    huruf = 'B';
  } else if (nilaiAkhir >= 60) {
    predikat = 'Cukup';
    huruf = 'C';
  }
  return { sikap: s, teknis: t, laporan: l, nilaiAkhir, predikat, huruf };
}

export function buildSuratPengantarHtml({ surat = {}, appSettings = {}, pklSettings = {}, verification } = {}) {
  const schoolName = getSchoolName(appSettings);
  const profile = appSettings?.schoolProfile || {};
  const city = profile.kota || profile.city || 'Bekasi';
  const kepsekName = profile.kepala_sekolah || profile.principal_name || appSettings?.kepsekName || 'Kepala Sekolah';
  const kepsekNip = profile.nip_kepala_sekolah || profile.nip_kepsek || profile.principal_nip || appSettings?.kepsekNip || '';
  const companyName = surat.nama_perusahaan || surat.pt_name_temp || surat.pt_name || 'Perusahaan Mitra';
  const companyAddress = surat.pt_address || 'Di Tempat';
  const nomorSurat = surat.nomor_surat || '....................................';
  const todayFormatted = formatIndonesianDate(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }));
  const periodText = pklSettings?.startDate && pklSettings?.endDate
    ? `${formatIndonesianDate(pklSettings.startDate)} s.d. ${formatIndonesianDate(pklSettings.endDate)}`
    : 'sesuai jadwal pelaksanaan PKL tahun berjalan';

  const students = Array.isArray(surat.students) ? surat.students : [];
  const studentRows = students.length > 0
    ? students.map((st, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${escapeHtml(st.nama || '-')}</td>
        <td style="text-align:center;">${escapeHtml(st.nis || '-')}</td>
        <td style="text-align:center;">${escapeHtml(st.nisn || '-')}</td>
        <td style="text-align:center;">${escapeHtml(st.kelas || '-')}</td>
      </tr>`).join('')
    : `<tr><td colspan="5" style="text-align:center;color:#64748b;">Tidak ada daftar siswa terlampir</td></tr>`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Surat Pengantar PKL - ${escapeHtml(companyName)}</title>
  <style>
    ${printPageStyle(appSettings, 'portrait')}
    body {
      font-family: 'Times New Roman', Georgia, serif;
      color: #0f172a;
      font-size: 12pt;
      line-height: 1.55;
      margin: 0;
    }
    .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    .meta-table td { padding: 2px 4px; vertical-align: top; }
    .students-table { width: 100%; border-collapse: collapse; margin: 14px 0 18px; font-size: 11pt; }
    .students-table th, .students-table td { border: 1px solid #334155; padding: 6px 8px; }
    .students-table th { background: #f1f5f9; font-weight: 700; text-align: center; }
    .signature-row { display: flex; justify-content: flex-end; gap: 16px; margin-top: 28px; break-inside: avoid; }
    .signature-box { flex: 1 1 180px; max-width: 260px; text-align: left; }
    .signature-space { height: 68px; }
    .verification-box { width: 120px; flex: none; text-align: center; font-size: 10pt; line-height: 1.3; }
    .verification-box a { color: inherit; text-decoration: none; }
    .verification-box img { display: block; margin: 0 auto 3px; width: 27mm; height: 27mm; }
  </style>
</head>
<body>
  ${printLetterhead(appSettings, 'portrait')}

  <table class="meta-table">
    <tr>
      <td style="width:95px;">Nomor</td>
      <td style="width:14px;">:</td>
      <td><strong>${escapeHtml(nomorSurat)}</strong></td>
      <td style="text-align:right;">${escapeHtml(city)}, ${escapeHtml(todayFormatted)}</td>
    </tr>
    <tr>
      <td>Lampiran</td>
      <td>:</td>
      <td colspan="2">1 (satu) berkas</td>
    </tr>
    <tr>
      <td>Perihal</td>
      <td>:</td>
      <td colspan="2"><strong>Permohonan Penempatan Praktik Kerja Lapangan (PKL)</strong></td>
    </tr>
  </table>

  <div style="margin: 18px 0 14px;">
    <div>Kepada Yth.</div>
    <div><strong>Pimpinan / HRD ${escapeHtml(companyName)}</strong></div>
    <div>${escapeHtml(companyAddress)}</div>
  </div>

  <p style="text-align:justify; text-indent: 32px; margin: 0 0 10px;">
    Dengan hormat, dalam rangka pelaksanaan program pendidikan sistem ganda serta peningkatan kompetensi keahlian peserta didik ${escapeHtml(schoolName)}, kami bermaksud mengajukan permohonan penempatan Praktik Kerja Lapangan (PKL) bagi peserta didik kami pada instansi/perusahaan yang Bapak/Ibu pimpin untuk periode <strong>${escapeHtml(periodText)}</strong>.
  </p>

  <p style="margin: 0 0 8px;">Adapun data peserta didik yang kami ajukan adalah sebagai berikut:</p>

  <table class="students-table">
    <thead>
      <tr>
        <th style="width:36px;">No</th>
        <th>Nama Lengkap</th>
        <th style="width:105px;">NIS</th>
        <th style="width:110px;">NISN</th>
        <th style="width:100px;">Kelas</th>
      </tr>
    </thead>
    <tbody>
      ${studentRows}
    </tbody>
  </table>

  <p style="text-align:justify; text-indent: 32px; margin: 0 0 10px;">
    Besar harapan kami Bapak/Ibu berkenan menerima peserta didik tersebut untuk melaksanakan PKL serta memberikan bimbingan selama kegiatan berlangsung. Atas perhatian dan kerja sama yang baik, kami ucapkan terima kasih.
  </p>

  <div class="signature-row">
    ${verification ? `
      <div class="verification-box">
        <a href="${escapeHtml(verification.url)}">
          <img src="${escapeHtml(verification.image)}" alt="QR untuk membuka arsip surat PKL sekolah" />
          Cek arsip surat
        </a>
      </div>` : ''}
    <div class="signature-box">
      <div>Disiapkan oleh,</div>
      <div><strong>Hubungan Industri</strong></div>
      <div class="signature-space"></div>
      <div>________________________</div>
    </div>
    <div class="signature-box">
      <div>Mengetahui,</div>
      <div><strong>Kepala ${escapeHtml(schoolName)}</strong></div>
      <div class="signature-space"></div>
      <div><strong><u>${escapeHtml(kepsekName)}</u></strong></div>
      ${kepsekNip ? `<div style="font-size:10.5pt;">NIP/NUPTK. ${escapeHtml(kepsekNip)}</div>` : ''}
    </div>
  </div>
</body>
</html>`;
}

export function buildSertifikatPklHtml({ student = {}, grade = {}, appSettings = {}, pklSettings = {} }) {
  const schoolName = getSchoolName(appSettings);
  const profile = appSettings?.schoolProfile || {};
  const city = profile.kota || profile.city || 'Bekasi';
  const kepsekName = profile.kepala_sekolah || profile.principal_name || appSettings?.kepsekName || 'Kepala Sekolah';
  const kepsekNip = profile.nip_kepala_sekolah || profile.nip_kepsek || profile.principal_nip || appSettings?.kepsekNip || '';
  const summary = calculatePklGradeSummary(grade);
  const todayFormatted = formatIndonesianDate(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }));
  const periodText = pklSettings?.startDate && pklSettings?.endDate
    ? `${formatIndonesianDate(pklSettings.startDate)} s.d. ${formatIndonesianDate(pklSettings.endDate)}`
    : 'Tahun Pelajaran Berjalan';
  const certNumber = grade.nomorSertifikat || `SERT-PKL/${student.nis || '000'}/${new Date().getFullYear()}`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Sertifikat PKL - ${escapeHtml(student.nama || student.nis || 'Siswa')}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    @media print { body { margin: 0 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
    body {
      font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      background: #ffffff;
    }
    .cert-frame {
      border: 6px double #064e3b;
      padding: 18px 28px;
      min-height: 178mm;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .cert-header { text-align: center; border-bottom: 2px solid #cbd5e1; padding-bottom: 10px; }
    .cert-school { font-size: 13pt; font-weight: 800; color: #064e3b; letter-spacing: 0.06em; text-transform: uppercase; }
    .cert-title { font-size: 24pt; font-weight: 900; letter-spacing: 0.1em; color: #0f172a; margin: 6px 0 2px; }
    .cert-no { font-size: 10pt; color: #475569; font-family: ui-monospace, Consolas, monospace; }
    .cert-body { text-align: center; padding: 12px 16px; }
    .student-name { font-size: 20pt; font-weight: 900; color: #064e3b; margin: 6px 0 4px; border-bottom: 1.5px solid #94a3b8; display: inline-block; padding: 0 24px 3px; }
    .student-meta { font-size: 10.5pt; color: #334155; margin-bottom: 12px; }
    .score-table { width: 82%; margin: 12px auto 0; border-collapse: collapse; font-size: 10pt; }
    .score-table th, .score-table td { border: 1px solid #cbd5e1; padding: 6px 10px; }
    .score-table th { background: #ecfdf5; color: #064e3b; font-weight: 800; }
    .cert-footer { display: flex; justify-content: space-between; align-items: flex-end; padding: 10px 24px 0; font-size: 10pt; }
    .sig-col { width: 240px; text-align: center; }
    .sig-space { height: 52px; }
  </style>
</head>
<body>
  <div class="cert-frame">
    <div class="cert-header">
      <div class="cert-school">${escapeHtml(schoolName)}</div>
      <div class="cert-title">SERTIFIKAT PRAKTIK KERJA LAPANGAN</div>
      <div class="cert-no">Nomor: ${escapeHtml(certNumber)}</div>
    </div>

    <div class="cert-body">
      <div style="font-size:10.5pt;color:#475569;">Diberikan dengan bangga kepada:</div>
      <div class="student-name">${escapeHtml(student.nama || '-')}</div>
      <div class="student-meta">
        NIS: <strong>${escapeHtml(student.nis || '-')}</strong> &nbsp;·&nbsp;
        Kelas: <strong>${escapeHtml(student.kelas || '-')}</strong> &nbsp;·&nbsp;
        Konsentrasi Keahlian: <strong>${escapeHtml(student.jurusan || '-')}</strong>
      </div>
      <p style="font-size:10.5pt;max-width:86%;margin:0 auto;line-height:1.55;color:#1e293b;">
        Telah menyelesaikan program <strong>Praktik Kerja Lapangan (PKL)</strong> di
        <strong>${escapeHtml(student.perusahaan || 'Mitra DUDI')}</strong>
        pada periode <strong>${escapeHtml(periodText)}</strong> dengan hasil penilaian sebagai berikut:
      </p>

      <table class="score-table">
        <thead>
          <tr>
            <th>Disiplin &amp; Sikap (30%)</th>
            <th>Kompetensi Teknis (50%)</th>
            <th>Laporan &amp; Presentasi (20%)</th>
            <th>Nilai Akhir</th>
            <th>Predikat</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="text-align:center;font-weight:700;">${summary.sikap}</td>
            <td style="text-align:center;font-weight:700;">${summary.teknis}</td>
            <td style="text-align:center;font-weight:700;">${summary.laporan}</td>
            <td style="text-align:center;font-weight:900;color:#064e3b;font-size:11.5pt;">${summary.nilaiAkhir}</td>
            <td style="text-align:center;font-weight:800;">${summary.huruf} (${summary.predikat})</td>
          </tr>
        </tbody>
      </table>
      ${grade.catatan ? `<p style="font-size:9.5pt;color:#475569;margin:10px auto 0;max-width:82%;font-style:italic;">Catatan: ${escapeHtml(grade.catatan)}</p>` : ''}
    </div>

    <div class="cert-footer">
      <div class="sig-col">
        <div>Pembimbing Industri / Sekolah,</div>
        <div class="sig-space"></div>
        <div><strong><u>${escapeHtml(student.guruPembimbing || 'Pembimbing PKL')}</u></strong></div>
      </div>
      <div class="sig-col">
        <div>${escapeHtml(city)}, ${escapeHtml(todayFormatted)}</div>
        <div><strong>Kepala ${escapeHtml(schoolName)}</strong></div>
        <div class="sig-space"></div>
        <div><strong><u>${escapeHtml(kepsekName)}</u></strong></div>
        ${kepsekNip ? `<div style="font-size:9pt;color:#475569;">NIP/NUPTK. ${escapeHtml(kepsekNip)}</div>` : ''}
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function printSuratPengantar({ surat, appSettings, pklSettings }) {
  return openPrintDocument(async () => {
    let verification;
    if (PKL_LETTER_STATUSES.includes(surat?.status) && PKL_LETTER_CODE.test(surat?.qr_code || '')) {
      const url = pklLetterUrl(surat.qr_code, window.location.origin);
      const { default: QRCode } = await import('qrcode');
      verification = { url, image: await QRCode.toDataURL(url, { margin: 4, width: 480 }) };
    }
    return buildSuratPengantarHtml({ surat, appSettings, pklSettings, verification });
  });
}

export async function openPrintDocument(content) {
  const win = window.open('', '_blank', 'width=960,height=720');
  if (!win) {
    throw new Error('Pop-up cetak diblokir browser. Izinkan pop-up untuk mencetak dokumen.');
  }
  let html;
  try {
    html = typeof content === 'function' ? await content() : content;
  } catch (error) {
    win.close();
    throw error;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  await waitForPrintImages(win.document);
  win.focus();
  win.print();
}
