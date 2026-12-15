import { useState, useEffect, useMemo, useRef } from 'react';
import { 
  FileText, Printer, FileSignature, Trash2, 
  AlertCircle, CheckCircle2, Search, Download, Check, Eye, RefreshCw, ChevronDown, ChevronUp,
  SlidersHorizontal, Save
} from '../../../components/ui/publicIconComponents.js';
import useAuthStore from '../../../store/monitoring/authStore.js';
import { useAppStore } from '../../../store/useAppStore';
import { useDataStore } from '../../../store/useDataStore';
import { PageHeader, Avatar } from '../../../components/monitoring/ui/index.js';
import { Button, Modal } from '../../../components/ui.jsx';
import { CustomSelect } from '../../../components/CustomSelect.jsx';

const JENIS_SURAT = [
  { key: 'pemberitahuan', label: 'Surat Pemberitahuan', desc: 'Pemberitahuan kegiatan kepada orang tua atau wali', category: 'Informasi' },
  { key: 'sp1', label: 'Surat Panggilan 1 (SP1)', desc: 'Peringatan pertama untuk siswa bermasalah kedisiplinan', category: 'Kedisiplinan' },
  { key: 'sp2', label: 'Surat Panggilan 2 (SP2)', desc: 'Peringatan kedua, orang tua/wali murid wajib hadir', category: 'Kedisiplinan' },
  { key: 'sp3', label: 'Surat Panggilan 3 (SP3)', desc: 'Peringatan ketiga, ancaman skorsing/pengembalian ke orang tua', category: 'Kedisiplinan' },
  { key: 'ket_aktif', label: 'Surat Keterangan Aktif', desc: 'Menerangkan bahwa siswa masih terdaftar aktif bersekolah', category: 'Keterangan' },
  { key: 'ket_lulus', label: 'Surat Keterangan Lulus', desc: 'Surat keterangan kelulusan sementara sebelum ijazah resmi', category: 'Keterangan' },
  { key: 'mutasi', label: 'Surat Keterangan Mutasi', desc: 'Surat pengantar perpindahan siswa ke sekolah lain', category: 'Administrasi' },
  { key: 'dispensasi', label: 'Surat Dispensasi', desc: 'Izin tidak mengikuti KBM untuk kegiatan/lomba resmi', category: 'Izin' },
  { key: 'custom', label: 'Template Custom', desc: 'Buat format template surat khusus sesuai kebutuhan', category: 'Lainnya' },
];

const NOTICE_TEMPLATE = {
  id: 'contoh-pemberitahuan',
  jenis: 'pemberitahuan',
  nama: 'Pemberitahuan untuk Orang Tua/Wali',
  builtin: true,
  isi_template: `Nomor       : {NOMOR_SURAT}
Lampiran    : {LAMPIRAN}
Perihal     : {PERIHAL}

Kepada Yth.
{PENERIMA}
di Tempat

Dengan hormat,

{ISI_SURAT}

Demikian pemberitahuan ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.

Bekasi, {TANGGAL}
Kepala Sekolah,



{NAMA_KEPSEK}

Tembusan:
{TEMBUSAN}`
};

const SCHOOL_NOTICE_EXAMPLE = {
  nomorSurat: 'B. 094/XI/KG2/2026',
  tanggalSurat: '30 November 2026',
  lampiran: '-',
  perihal: 'Pemberitahuan Kegiatan Asesmen Sumatif Akhir Semester Ganjil Kelas XII',
  penerima: 'Orang Tua/Wali Siswa/i Kelas XII\nSMK Karya Guna 2 Bekasi',
  dasarSurat: 'Kalender Pendidikan SMK TP. 2026/2027 Jawa Barat tentang pelaksanaan kegiatan Asesmen Sumatif Akhir Semester Ganjil.\nProgram Kerja Sekolah TP. 2026/2027 tentang pelaksanaan Asesmen Sumatif Akhir Semester Ganjil.',
  isiSurat: 'Sesuai butir di atas, dengan ini diberitahukan bahwa pelaksanaan Asesmen Sumatif Akhir Semester Ganjil akan dilaksanakan pada Tanggal 03 s.d. 09 Desember 2026 dengan ketentuan sbb:',
  ketentuan: 'Melunasi Sisa Tunggakan Daftar Ulang\nMembayar Uang Ujian Akhir Tahun Tahap 2 (Rp.750.000)\nLunas SPP sampai dengan bulan Desember 2026.\nPembayaran paling lambat tanggal 30 November 2026.',
  tembusan: 'Ketua Yayasan Karya Guna Bangsa Bekasi.',
};

function SchoolNoticeContent({ values, principalName }) {
  const list = value => String(value || '').split('\n').map(line => line.trim()).filter(Boolean);
  const ordered = (value, letters = false) => list(value).map((line, index) => (
    <div key={index} style={{ display: 'flex', gap: '3mm', marginBottom: '1mm', breakInside: 'avoid' }}>
      <span style={{ flex: '0 0 5mm' }}>{letters ? `${String.fromCharCode(97 + index)}.` : `${index + 1}.`}</span>
      <span style={{ flex: 1, textAlign: 'justify' }}>{line}</span>
    </div>
  ));

  return (
    <div style={{ fontFamily: '"Times New Roman", Times, serif', fontSize: '11pt', lineHeight: 1.32, color: '#111827' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '24mm 3mm 1fr', rowGap: '1mm' }}>
        <span>Nomor</span><span>:</span><span>{values.nomorSurat || '[Nomor surat]'}</span>
        <span>Lampiran</span><span>:</span><span>{values.lampiran || '-'}</span>
        <span>Perihal</span><span>:</span><span>{values.perihal || '[Perihal surat]'}</span>
      </div>

      <div style={{ marginTop: '17mm', marginLeft: '25mm', whiteSpace: 'pre-line' }}>
        Kepada Yth.<br />{values.penerima || '[Penerima surat]'}<br />di<br />Tempat
      </div>

      <div style={{ marginTop: '13mm' }}>Dengan Hormat,</div>
      <div style={{ display: 'flex', gap: '3mm', marginTop: '3mm' }}>
        <strong style={{ flex: '0 0 4mm' }}>1.</strong>
        <div style={{ flex: 1 }}><span>Dasar&nbsp;&nbsp;&nbsp;&nbsp;:</span><div style={{ marginLeft: '7mm', marginTop: '1mm' }}>{ordered(values.dasarSurat || '[Dasar kegiatan]', true)}</div></div>
      </div>
      <div style={{ display: 'flex', gap: '3mm', marginTop: '5mm' }}>
        <strong style={{ flex: '0 0 4mm' }}>2.</strong>
        <div style={{ flex: 1 }}>
          <div style={{ textAlign: 'justify', whiteSpace: 'pre-line' }}>{values.isiSurat || '[Pemberitahuan kegiatan]'}</div>
          <div style={{ marginLeft: '5mm', marginTop: '4mm' }}>{ordered(values.ketentuan || '[Ketentuan kegiatan]', true)}</div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '13mm', breakInside: 'avoid' }}>
        <div style={{ width: '63mm', textAlign: 'center' }}>
          <div>Bekasi, {values.tanggalSurat || '[Tanggal surat]'}</div>
          <div>KEPALA SEKOLAH</div>
          <div style={{ height: '27mm', display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true">
            {values.signatureImage && <img src={values.signatureImage} alt="" style={{ maxWidth: '53mm', maxHeight: '27mm', objectFit: 'contain' }} />}
          </div>
          <strong style={{ textDecoration: 'underline' }}>{principalName}</strong>
        </div>
      </div>
      <div style={{ marginTop: '1mm', breakInside: 'avoid' }}>Tembusan:<div style={{ marginLeft: '11mm', whiteSpace: 'pre-line' }}>{values.tembusan || '-'}</div></div>
    </div>
  );
}

const PRESET_DEFAULT_TEMPLATES = [
  {
    jenis: 'sp1',
    nama: 'Surat Panggilan Orang Tua (SP 1)',
    isi_template: `SURAT PANGGILAN ORANG TUA / WALI
Nomor: {NOMOR_SURAT}

Kepada Yth.
Bapak/Ibu Orang Tua / Wali dari:
Nama Siswa : {NAMA_SISWA}
NIS / NISN : {NIS} / {NISN}
Kelas / Jurusan : {KELAS} / {JURUSAN}
Wali Kelas : {WALI_KELAS}

Dengan hormat,
Sehubungan dengan adanya catatan kedisiplinan siswa di sekolah, dengan ini kami mengharap kehadiran Bapak/Ibu Orang Tua/Wali murid pada:

Hari / Tanggal : {TANGGAL}
Waktu : 08.00 WIB - Selesai
Tempat : Ruang Bimbingan Konseling (BK) {NAMA_SEKOLAH}
Keperluan : Koordinasi Pembinaan Kedisiplinan Siswa ({KETERANGAN})

Demikian surat panggilan ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.

{TANGGAL}
Kepala Sekolah,


{NAMA_KEPSEK}
NIP. {NIP_KEPSEK}`
  },
  {
    jenis: 'ket_aktif',
    nama: 'Surat Keterangan Siswa Aktif',
    isi_template: `SURAT KETERANGAN AKTIF SEKOLAH
Nomor: {NOMOR_SURAT}

Yang bertanda tangan di bawah ini Kepala {NAMA_SEKOLAH}, menerangkan dengan sesungguhnya bahwa:

Nama Lengkap : {NAMA_SISWA}
NIS / NISN : {NIS} / {NISN}
Kelas / Jurusan : {KELAS} / {JURUSAN}

Adalah benar-benar siswa yang terdaftar aktif mengikuti kegiatan belajar mengajar di {NAMA_SEKOLAH} pada Tahun Ajaran yang sedang berjalan.

Surat keterangan ini diberikan kepada yang bersangkutan untuk dipergunakan sebagai: {KETERANGAN}.

Demikian Surat Keterangan ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.

{TANGGAL}
Kepala Sekolah,


{NAMA_KEPSEK}
NIP. {NIP_KEPSEK}`
  },
  {
    jenis: 'dispensasi',
    nama: 'Surat Dispensasi Kegiatan Resmi',
    isi_template: `SURAT DISPENSASI / IZIN KEGIATAN
Nomor: {NOMOR_SURAT}

Yang bertanda tangan di bawah ini Kepala {NAMA_SEKOLAH}, memberikan dispensasi tidak mengikuti KBM kepada:

Nama Lengkap : {NAMA_SISWA}
NIS / NISN : {NIS} / {NISN}
Kelas / Jurusan : {KELAS} / {JURUSAN}

Untuk mengikuti kegiatan: {KETERANGAN}
Tanggal Kegiatan : {TANGGAL}

Demikian surat dispensasi ini dibuat untuk dipergunakan dan dimaklumi oleh bapak/ibu guru pengajar.

{TANGGAL}
Kepala Sekolah,


{NAMA_KEPSEK}
NIP. {NIP_KEPSEK}`
  }
];
const BUILTIN_TEMPLATES = [NOTICE_TEMPLATE, ...PRESET_DEFAULT_TEMPLATES.map((template, index) => ({ id: `contoh-${index}`, builtin: true, ...template }))];

const STANDARD_TEMPLATE_PREFIX = '[[SURAT_STANDAR_V1]]\n';
const isStandardTemplate = template => Boolean(template && template.id !== NOTICE_TEMPLATE.id);
const isLegacyTemplate = template => Boolean(template && !template.builtin && !template.isi_template?.startsWith(STANDARD_TEMPLATE_PREFIX));
const getTemplateBody = template => {
  const content = template?.isi_template || '';
  if (content.startsWith(STANDARD_TEMPLATE_PREFIX)) return content.slice(STANDARD_TEMPLATE_PREFIX.length);
  return content
    .replace(/^\s*SURAT[^\n]*\n(?:Nomor\s*:\s*\{NOMOR_SURAT\}\n)?\s*/i, '')
    .replace(/\n+\{TANGGAL\}\nKepala Sekolah,?\n+\{NAMA_KEPSEK\}(?:\nNIP\. \{NIP_KEPSEK\})?\s*$/i, '')
    .trim();
};

const TEMPLATE_STARTERS = [
  { key: 'pemberitahuan', label: 'Pemberitahuan', jenis: 'pemberitahuan', nama: 'Surat Pemberitahuan Kegiatan', body: 'Kepada Yth.\nBapak/Ibu Orang Tua/Wali Siswa\ndi Tempat\n\nDengan hormat,\nDengan ini kami memberitahukan bahwa {KETERANGAN}.\n\nDemikian pemberitahuan ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.' },
  { key: 'keterangan', label: 'Keterangan siswa', jenis: 'ket_aktif', nama: 'Surat Keterangan Siswa', body: 'Yang bertanda tangan di bawah ini Kepala {NAMA_SEKOLAH} menerangkan bahwa:\n\nNama: {NAMA_SISWA}\nNIS: {NIS}\nKelas: {KELAS}\n\nSiswa tersebut benar terdaftar di {NAMA_SEKOLAH}. Surat ini dibuat untuk {KETERANGAN}.\n\nDemikian surat keterangan ini dibuat untuk dipergunakan sebagaimana mestinya.' },
  { key: 'panggilan', label: 'Panggilan wali', jenis: 'sp1', nama: 'Surat Panggilan Orang Tua/Wali', body: 'Kepada Yth.\nBapak/Ibu Orang Tua/Wali {NAMA_SISWA}\ndi Tempat\n\nDengan hormat,\nKami mengharap kehadiran Bapak/Ibu untuk membahas {KETERANGAN}.\n\nNama siswa: {NAMA_SISWA}\nNIS: {NIS}\nKelas: {KELAS}\n\nDemikian surat panggilan ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.' },
  { key: 'kosong', label: 'Mulai kosong', jenis: 'custom', nama: '', body: '' },
];

const createEmptyLetterValues = () => ({
  nomorSurat: '',
  tanggalSurat: new Date().toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' }),
  lampiran: '-',
  perihal: '',
  penerima: '',
  dasarSurat: '',
  isiSurat: '',
  ketentuan: '',
  tembusan: '',
  signatureImage: '',
  keterangan: '',
  totalPoin: 0,
});
const currentLetterDate = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
const formatLetterDate = isoDate => isoDate ? new Date(`${isoDate}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

function StandardLetterContent({ title, body, values, principalName }) {
  return (
    <div style={{ fontFamily: '"Times New Roman", Times, serif', fontSize: '11pt', lineHeight: 1.32, color: '#111827' }}>
      <div style={{ textAlign: 'center', fontWeight: 700, textDecoration: 'underline', textTransform: 'uppercase' }}>{title}</div>
      <div style={{ textAlign: 'center' }}>Nomor: {values.nomorSurat || '[Nomor surat]'}</div>
      <div style={{ whiteSpace: 'pre-wrap', textAlign: 'justify', marginTop: '12mm' }}>{body}</div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14mm', breakInside: 'avoid' }}>
        <div style={{ width: '63mm', textAlign: 'center' }}>
          <div>Bekasi, {values.tanggalSurat || '[Tanggal surat]'}</div>
          <div>KEPALA SEKOLAH</div>
          <div style={{ height: '27mm', display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true">
            {values.signatureImage && <img src={values.signatureImage} alt="" style={{ maxWidth: '53mm', maxHeight: '27mm', objectFit: 'contain' }} />}
          </div>
          <strong style={{ textDecoration: 'underline' }}>{principalName}</strong>
        </div>
      </div>
    </div>
  );
}

const PLACEHOLDER_VARIABLES = [
  { var: '{NAMA_SISWA}', desc: 'Nama lengkap siswa' },
  { var: '{NIS}', desc: 'Nomor Induk Siswa' },
  { var: '{NISN}', desc: 'Nomor Induk Siswa Nasional' },
  { var: '{KELAS}', desc: 'Kelas siswa' },
  { var: '{JURUSAN}', desc: 'Jurusan/Kompetensi' },
  { var: '{NAMA_SEKOLAH}', desc: 'Nama resmi sekolah' },
  { var: '{NAMA_KEPSEK}', desc: 'Nama Kepala Sekolah' },
  { var: '{NIP_KEPSEK}', desc: 'NIP Kepala Sekolah' },
  { var: '{TANGGAL}', desc: 'Tanggal hari ini (Indonesian)' },
  { var: '{NOMOR_SURAT}', desc: 'Nomor agenda/penomoran surat' },
  { var: '{KETERANGAN}', desc: 'Keterangan / alasan khusus' },
  { var: '{LAMPIRAN}', desc: 'Lampiran surat' },
  { var: '{PERIHAL}', desc: 'Perihal surat' },
  { var: '{PENERIMA}', desc: 'Nama atau kelompok penerima' },
  { var: '{ISI_SURAT}', desc: 'Isi surat yang ditulis saat membuat surat' },
  { var: '{TEMBUSAN}', desc: 'Pihak yang menerima tembusan' },
  { var: '{TOTAL_POIN}', desc: 'Total poin pelanggaran siswa' },
  { var: '{WALI_KELAS}', desc: 'Nama Guru Wali Kelas' },
  { var: '{NIP_WALI_KELAS}', desc: 'NIP Guru Wali Kelas' },
];

function PrintPreviewPaper({ template, student, school, appSettings = {}, customValues = {}, liveMargins = {}, paperRef }) {
  const today = new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const isSchoolNotice = template?.id === NOTICE_TEMPLATE.id;
  const principalName = school?.kepala_sekolah || appSettings?.schoolProfile?.kepala_sekolah || appSettings?.kepsekName || '[Nama kepala sekolah]';
  
  const renderedContent = useMemo(() => {
    if (!template?.isi_template || template.id === NOTICE_TEMPLATE.id) return '';

    const namaSekolah = school?.nama_sekolah || school?.name || appSettings?.schoolName || 'SMK KARYA GUNA 2 BEKASI';
    const namaKepsek = school?.kepala_sekolah || appSettings?.schoolProfile?.kepala_sekolah || appSettings?.kepsekName || '[Nama kepala sekolah]';
    const nipKepsek = school?.nip_kepala_sekolah || school?.nip_kepsek || appSettings?.kepsekNip || '-';
    const studentNisn = student?.nisn || student?.payload?.nisn || student?.nis || '-';

    // Wali Kelas detection
    const classes = useDataStore.getState().classes || [];
    const teachers = useDataStore.getState().teachers || [];
    const clsName = student?.class_name || student?.kelas || '';
    const targetClass = classes.find(c => String(c.name || c.id || '').trim().toLowerCase() === String(clsName).trim().toLowerCase());
    let walasName = '';
    let walasNip = '';
    if (targetClass?.homeroom) {
      const t = teachers.find(tc => 
        String(tc.code || '').trim().toLowerCase() === String(targetClass.homeroom).trim().toLowerCase() || 
        String(tc.name || '').trim().toLowerCase() === String(targetClass.homeroom).trim().toLowerCase()
      );
      if (t) {
        walasName = t.name;
        walasNip = t.nip && t.nip !== '-' ? t.nip : '';
      } else {
        walasName = targetClass.homeroom;
      }
    }
    if (!walasName) {
      const t = teachers.find(tc => String(tc.walasClass || '').trim().toLowerCase() === String(clsName).trim().toLowerCase());
      if (t) {
        walasName = t.name;
        walasNip = t.nip && t.nip !== '-' ? t.nip : '';
      }
    }

    let content = getTemplateBody(template);
    content = content.replace(/{NAMA_SISWA}/g, student?.namaSiswa || student?.name || student?.nama || '[NAMA_SISWA]');
    content = content.replace(/{NIS}/g, student?.nis || '[NIS]');
    content = content.replace(/{NISN}/g, studentNisn);
    content = content.replace(/{KELAS}/g, student?.class_name || student?.kelas || '[KELAS]');
    content = content.replace(/{JURUSAN}/g, student?.major || student?.jurusan || (student?.class_name?.split(' ')[1] || 'Umum'));
    content = content.replace(/{WALI_KELAS}/g, walasName || '-');
    content = content.replace(/{NIP_WALI_KELAS}/g, walasNip || '-');
    content = content.replace(/{NAMA_SEKOLAH}/g, namaSekolah);
    content = content.replace(/{NAMA_KEPSEK}/g, namaKepsek);
    content = content.replace(/{NIP_KEPSEK}/g, nipKepsek);
    content = content.replace(/{TANGGAL}/g, customValues.tanggalSurat || today);
    content = content.replace(/{NOMOR_SURAT}/g, customValues.nomorSurat || '[Nomor surat]');
    content = content.replace(/{KETERANGAN}/g, customValues.keterangan || '[Keterangan]');
    content = content.replace(/{LAMPIRAN}/g, customValues.lampiran || '-');
    content = content.replace(/{PERIHAL}/g, customValues.perihal || '[Perihal surat]');
    content = content.replace(/{PENERIMA}/g, customValues.penerima || '[Penerima surat]');
    content = content.replace(/{ISI_SURAT}/g, customValues.isiSurat || '[Isi surat belum ditulis]');
    content = content.replace(/{TEMBUSAN}/g, customValues.tembusan || '-');
    content = content.replace(/{TOTAL_POIN}/g, String(customValues.totalPoin || student?.poin || '0'));
    return content;
  }, [template, student, school, appSettings, customValues, today]);

  const defaultLogo = '/logo-kg2.png';

  // Dynamic Layout & Margins from live props or appSettings
  const standardLayout = isSchoolNotice || isStandardTemplate(template);
  const kopMarginTop = standardLayout ? 12 : liveMargins.kopMarginTop ?? appSettings?.kopMarginTop ?? 15;
  const kopMarginSide = standardLayout ? 20 : liveMargins.kopMarginSide ?? appSettings?.kopMarginSide ?? 20;
  const kopMarginBottom = standardLayout ? 15 : liveMargins.kopMarginBottom ?? appSettings?.kopMarginBottom ?? 15;
  const kopSpacing = liveMargins.kopSpacing ?? appSettings?.kopSpacing ?? 20;
  const kopBannerHeight = liveMargins.kopBannerHeight ?? appSettings?.kopBannerHeight ?? 130;
  const kopLogoSize = liveMargins.kopLogoSize ?? appSettings?.kopLogoSize ?? 72;
  const kopAlign = liveMargins.kopAlign ?? appSettings?.kopAlign ?? 'center';
  const kopDivider = liveMargins.kopDivider ?? appSettings?.kopDivider ?? (appSettings?.useKopSuratGambar ? 'none' : 'double');
  const kopBannerFullWidth = liveMargins.kopBannerFullWidth ?? appSettings?.kopBannerFullWidth ?? false;

  return (
    <div 
      ref={paperRef}
      style={{
        paddingTop: `${kopMarginTop}mm`,
        paddingLeft: `${kopMarginSide}mm`,
        paddingRight: `${kopMarginSide}mm`,
        paddingBottom: `${kopMarginBottom}mm`,
        fontFamily: '"Times New Roman", Times, serif',
      }}
      className="print-paper-canvas bg-white shadow-sm rounded-[var(--ui-radius-small)] border border-slate-200 text-sm leading-relaxed font-serif text-slate-900 w-full max-w-[210mm] min-h-[297mm] mx-auto relative flex flex-col justify-between select-none animate-in fade-in transition-all duration-150"
    >
      <div>
        {/* Kop Surat Header */}
        {standardLayout ? (
          <div style={{ marginLeft: `-${Math.max(0, kopMarginSide - 10)}mm`, marginRight: `-${Math.max(0, kopMarginSide - 10)}mm`, marginBottom: '4mm', fontFamily: '"Times New Roman", Times, serif' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4mm', paddingBottom: '2mm' }}>
              <img
                src={defaultLogo}
                alt="Logo SMK Karya Guna 2 Bekasi"
                style={{ width: '31mm', height: '31mm', objectFit: 'contain', flexShrink: 0 }}
              />
              <div style={{ flex: 1, textAlign: 'center', lineHeight: 1.12 }}>
                <div style={{ fontSize: '12pt', fontWeight: 700 }}>YAYASAN KARYA GUNA BANGSA</div>
                <div style={{ fontSize: '12pt', fontWeight: 700 }}>SEKOLAH MENENGAH KEJURUAN KARYA GUNA 2 BEKASI</div>
                <div style={{ fontSize: '10pt', fontWeight: 700 }}>BIDANG KEAHLIAN : TEKNOLOGI DAN BISNIS MANAJEMEN</div>
                <div style={{ fontSize: '13pt', fontWeight: 700, marginTop: '1mm' }}>TERAKREDITASI “A”</div>
                <div style={{ fontSize: '8.5pt', marginTop: '1mm' }}>Kep. BAP-Prop Jawa Barat No:1347/BAP-SM/Sk/2021.Tgl. 08 Desember 2021</div>
                <div style={{ fontSize: '8.5pt' }}>Jl. Karang Satria Kp.cerewed Duren Jaya Bekasi Timur. Telp (021) 8800523</div>
              </div>
            </div>
            <div style={{ borderTop: '2px solid #111827', borderBottom: '1px solid #111827', height: '2mm' }} />
          </div>
        ) : appSettings?.useKopSuratGambar && appSettings?.kopSuratGambar ? (
          <div 
            style={{ 
              marginBottom: `${kopSpacing}px`,
              ...(kopBannerFullWidth ? {
                marginLeft: `-${kopMarginSide}mm`,
                marginRight: `-${kopMarginSide}mm`,
                marginTop: `-${kopMarginTop}mm`,
                paddingTop: `4mm`
              } : {})
            }} 
            className="w-full flex justify-center overflow-hidden"
          >
            <img 
              src={appSettings.kopSuratGambar} 
              alt="Kop Surat" 
              style={{ maxHeight: `${kopBannerHeight}px` }}
              className="w-full h-auto object-contain mx-auto transition-all" 
            />
          </div>
        ) : (
          <div 
            style={{ marginBottom: `${kopSpacing}px` }}
            className={`flex items-center gap-4 pb-3 ${
              kopDivider === 'double' ? 'border-b-4 border-double border-slate-900' :
              kopDivider === 'single' ? 'border-b border-slate-900' :
              kopDivider === 'thick' ? 'border-b-2 border-slate-900' :
              kopDivider === 'dashed' ? 'border-b-2 border-dashed border-slate-900' : ''
            }`}
          >
            <img 
              src={appSettings?.kopSuratLogo || school?.logo_url || appSettings?.schoolProfile?.logo_url || defaultLogo}
              alt="Logo" 
              style={{ width: `${kopLogoSize}px`, height: `${kopLogoSize}px` }}
              className="object-contain shrink-0" 
              onError={e => { if (!e.currentTarget.src.endsWith(defaultLogo)) e.currentTarget.src = defaultLogo; }}
            />
            <div className={`flex-1 ${kopAlign === 'left' ? 'text-left' : 'text-center'}`}>
              <p className="text-[11px] font-sans uppercase font-extrabold tracking-widest text-slate-600">
                {appSettings?.kopSuratBaris1 || 'YAYASAN KARYA GUNA BANGSA'}
              </p>
              {appSettings?.kopSuratBaris2 && (
                <p className="text-xs font-sans uppercase font-bold text-slate-700">
                  {appSettings.kopSuratBaris2}
                </p>
              )}
              <h2 className="font-black text-lg sm:text-xl uppercase tracking-wider font-sans text-slate-900 leading-tight">
                {appSettings?.kopSuratBaris3 || school?.nama_sekolah || school?.name || appSettings?.schoolName || 'SMK KARYA GUNA 2 BEKASI'}
              </h2>
              <p className="text-[11.5px] font-sans mt-0.5">
                {appSettings?.kopSuratAlamat || school?.alamat || 'Jl. Karang Satria RT.10/16, Kelurahan Duren Jaya, Kecamatan Bekasi Timur'}
              </p>
              <p className="text-[11px] font-sans text-slate-600">
                {appSettings?.kopSuratKontak || `Telp: ${school?.telepon || '085117551755'} | Website: ${school?.website || 'smkkg2.sch.id'} | Email: ${school?.email || '-'}`}
              </p>
            </div>
          </div>
        )}

        {/* Body Content */}
        {isSchoolNotice ? <SchoolNoticeContent values={customValues} principalName={principalName} /> : isStandardTemplate(template) ? <StandardLetterContent title={template.nama} body={renderedContent} values={customValues} principalName={principalName} /> : <div className="whitespace-pre-wrap text-justify leading-relaxed font-serif text-slate-800 text-[13px] sm:text-[13.5px]">
          {renderedContent || (
            <div className="py-20 text-center text-slate-300 italic font-sans">
              <FileSignature size={48} className="mx-auto mb-3 opacity-30" />
              Pilih template dan isi detail surat untuk menampilkan pratinjau A4.
            </div>
          )}
        </div>}
      </div>

    </div>
  );
}

export default function ESurat({ initialTab = 'cetak', readOnly, appSettings: propAppSettings, setAppSettings, onSave }) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [mobileStudioTab, setMobileStudioTab] = useState('form'); // 'form' | 'preview'
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTemplate, setSelectedTemplate] = useState(NOTICE_TEMPLATE);
  const [students, setStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [school, setSchool] = useState({});
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedClass, setSelectedClass] = useState('all');
  const [toast, setToast] = useState(null);
  const [showMarginSettings, setShowMarginSettings] = useState(false);

  const paperRef = useRef(null);
  const authToken = useAuthStore(state => state.user?.authToken);
  const storeAppSettings = useAppStore(state => state.appSettings) || {};
  const appSettings = propAppSettings || storeAppSettings;

  // Live Margins State (Editable right in E-Surat studio!)
  const [liveMargins, setLiveMargins] = useState({
    kopMarginTop: appSettings?.kopMarginTop ?? 15,
    kopMarginSide: appSettings?.kopMarginSide ?? 20,
    kopMarginBottom: appSettings?.kopMarginBottom ?? 15,
    kopSpacing: appSettings?.kopSpacing ?? 20,
    kopBannerHeight: appSettings?.kopBannerHeight ?? 130,
    kopBannerFullWidth: appSettings?.kopBannerFullWidth ?? false,
  });

  useEffect(() => {
    if (appSettings) {
      setLiveMargins({
        kopMarginTop: appSettings.kopMarginTop ?? 15,
        kopMarginSide: appSettings.kopMarginSide ?? 20,
        kopMarginBottom: appSettings.kopMarginBottom ?? 15,
        kopSpacing: appSettings.kopSpacing ?? 20,
        kopBannerHeight: appSettings.kopBannerHeight ?? 130,
        kopBannerFullWidth: appSettings.kopBannerFullWidth ?? false,
      });
    }
  }, [appSettings]);

  // Form Custom Values
  const [customValues, setCustomValues] = useState(createEmptyLetterValues);
  const [letterDateIso, setLetterDateIso] = useState(currentLetterDate);
  const [numberingMode, setNumberingMode] = useState('auto');
  const [autoNumber, setAutoNumber] = useState('');
  const [autoNumberDate, setAutoNumberDate] = useState('');
  const [manualNumber, setManualNumber] = useState('');
  const [numberingStatus, setNumberingStatus] = useState(null);
  const [numberingError, setNumberingError] = useState('');
  const [startAfter, setStartAfter] = useState('');
  const [isReservingNumber, setIsReservingNumber] = useState(false);

  // Modal State for Template CRUD
  const [showModal, setShowModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [form, setForm] = useState({ jenis: 'pemberitahuan', nama: '', isi_template: '', isLegacy: false });
  const templateBodyRef = useRef(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSavingMargins, setIsSavingMargins] = useState(false);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleSaveLiveMargins = async () => {
    setIsSavingMargins(true);
    try {
      const updated = {
        ...appSettings,
        ...liveMargins
      };
      if (setAppSettings) setAppSettings(updated);
      if (onSave) await onSave({ appSettings: updated }, "menyimpan margin surat");
      showToast('Pengaturan margin & posisi kop surat berhasil disimpan!');
    } catch {
      showToast('Gagal menyimpan margin.', 'error');
    }
    setIsSavingMargins(false);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [tplRes, stRes, scRes] = await Promise.all([
        fetch('/api/esurat/templates', { headers: { Authorization: `Bearer ${authToken}` } }),
        fetch('/api/students/active', { headers: { Authorization: `Bearer ${authToken}` } }),
        fetch('/api/school-profile', { headers: { Authorization: `Bearer ${authToken}` } }),
      ]);

      const tplData = await tplRes.json();
      const stData = await stRes.json();
      const scData = await scRes.json();

      const validTpls = [...BUILTIN_TEMPLATES, ...(tplData.ok && Array.isArray(tplData.data) ? tplData.data : [])];
      setTemplates(validTpls);
      setSelectedTemplate(current => validTpls.find(template => template.id === current?.id) || NOTICE_TEMPLATE);

      if (stData.ok && Array.isArray(stData.data)) {
        setStudents(stData.data);
      }
      if (scData.ok) setSchool(scData.data || {});
    } catch (e) {
      setTemplates(BUILTIN_TEMPLATES);
      setSelectedTemplate(NOTICE_TEMPLATE);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [authToken]);

  useEffect(() => {
    if (!authToken || readOnly) return;
    let cancelled = false;
    setNumberingStatus(null);
    setNumberingError('');
    fetch(`/api/esurat/number?date=${encodeURIComponent(letterDateIso)}`, { headers: { Authorization: `Bearer ${authToken}` } })
      .then(response => response.json().then(data => ({ ok: response.ok && data.ok, data })))
      .then(({ ok, data }) => {
        if (!cancelled) {
          if (ok) setNumberingStatus(data);
          else setNumberingError('Nomor otomatis belum tersedia. Gunakan nomor manual sementara.');
        }
      })
      .catch(() => { if (!cancelled) setNumberingError('Nomor otomatis belum tersedia. Gunakan nomor manual sementara.'); });
    return () => { cancelled = true; };
  }, [authToken, readOnly, letterDateIso]);

  const usableAutoNumber = autoNumberDate === letterDateIso ? autoNumber : '';

  const changeNumberingMode = mode => {
    setNumberingMode(mode);
    setCustomValues(previous => ({ ...previous, nomorSurat: mode === 'auto' ? usableAutoNumber : manualNumber }));
  };

  const reserveNumber = async () => {
    if (usableAutoNumber || isReservingNumber) return;
    setIsReservingNumber(true);
    setNumberingError('');
    try {
      const response = await fetch('/api/esurat/number', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ issueDate: letterDateIso, startAfter: startAfter === '' ? undefined : startAfter }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'Gagal mengambil nomor surat.');
      setAutoNumber(data.number);
      setAutoNumberDate(letterDateIso);
      setNumberingStatus({ year: data.year, month: data.month, lastNumber: data.sequenceNumber });
      setCustomValues(previous => ({ ...previous, nomorSurat: data.number }));
      showToast(`Nomor ${data.number} siap digunakan.`);
    } catch (error) {
      setNumberingError(error.message || 'Gagal mengambil nomor otomatis.');
    } finally {
      setIsReservingNumber(false);
    }
  };

  const resetLetter = () => {
    setCustomValues(createEmptyLetterValues());
    setLetterDateIso(currentLetterDate());
    setAutoNumber('');
    setAutoNumberDate('');
    setManualNumber('');
    setStartAfter('');
    setNumberingMode('auto');
    setSelectedStudent(null);
    setMobileStudioTab('form');
  };

  const uniqueClasses = useMemo(() => {
    const cls = new Set();
    students.forEach(s => {
      const c = s.class_name || s.kelas;
      if (c) cls.add(c);
    });
    return Array.from(cls).sort();
  }, [students]);

  const filteredStudents = useMemo(() => {
    return students.filter(s => {
      const name = s.namaSiswa || s.name || s.nama || '';
      const nis = s.nis || '';
      const matchSearch = !studentSearch || name.toLowerCase().includes(studentSearch.toLowerCase()) || nis.includes(studentSearch);
      const sClass = s.class_name || s.kelas;
      const matchClass = selectedClass === 'all' || sClass === selectedClass;
      return matchSearch && matchClass;
    });
  }, [students, studentSearch, selectedClass]);

  const isNotice = selectedTemplate?.id === NOTICE_TEMPLATE.id;
  const requiresStudent = /\{(?:NAMA_SISWA|NIS|NISN|KELAS|JURUSAN|WALI_KELAS)\}/.test(selectedTemplate?.isi_template || '');
  const missingFields = [
    !selectedTemplate && 'template surat',
    !customValues.nomorSurat.trim() && 'nomor surat',
    !customValues.tanggalSurat.trim() && 'tanggal surat',
    requiresStudent && !selectedStudent && 'siswa',
    !isNotice && /\{KETERANGAN\}/.test(selectedTemplate?.isi_template || '') && !customValues.keterangan.trim() && 'keterangan surat',
    isNotice && !customValues.perihal.trim() && 'perihal',
    isNotice && !customValues.penerima.trim() && 'penerima',
    isNotice && !customValues.dasarSurat.trim() && 'dasar kegiatan',
    isNotice && !customValues.isiSurat.trim() && 'pemberitahuan kegiatan',
    isNotice && !customValues.ketentuan.trim() && 'ketentuan kegiatan',
    !String(school?.kepala_sekolah || appSettings?.schoolProfile?.kepala_sekolah || appSettings?.kepsekName || '').trim() && 'nama kepala sekolah di Profil Sekolah',
  ].filter(Boolean);

  const canProduceLetter = () => {
    if (missingFields.length) {
      showToast('Lengkapi detail surat dan data sekolah yang ditandai sebelum mencetak.', 'error');
      return false;
    }
    return true;
  };

  const handlePrintDirect = () => {
    if (!canProduceLetter()) return;
    if (!paperRef.current) return;
    
    // Create an isolated hidden iframe for printing only the A4 paper canvas
    const printFrame = document.createElement('iframe');
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '0';
    printFrame.style.height = '0';
    printFrame.style.border = '0';
    document.body.appendChild(printFrame);

    const frameDoc = printFrame.contentWindow.document;
    frameDoc.open();
    frameDoc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Surat Sekolah</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 0;
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            html, body {
              margin: 0;
              padding: 0;
              background: #ffffff !important;
              font-family: "Times New Roman", Times, serif;
              color: #0f172a;
              width: 210mm;
            }
            .print-paper-canvas {
              width: 210mm;
              min-height: 297mm;
              margin: 0 auto;
              background: #ffffff !important;
              border: none !important;
              box-shadow: none !important;
            }
            img {
              max-width: 100%;
            }
            .text-center { text-align: center; }
            .text-left { text-align: left; }
            .text-right { text-align: right; }
            .text-justify { text-align: justify; }
            .font-bold { font-weight: 700; }
            .font-black { font-weight: 900; }
            .font-sans { font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
            .font-serif { font-family: "Times New Roman", Times, serif; }
            .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
            .uppercase { text-transform: uppercase; }
            .leading-relaxed { line-height: 1.625; }
            .leading-tight { line-height: 1.25; }
            .flex { display: flex; }
            .items-center { align-items: center; }
            .items-end { align-items: flex-end; }
            .justify-between { justify-content: space-between; }
            .justify-center { justify-content: center; }
            .flex-1 { flex: 1 1 0%; }
            .flex-col { flex-direction: column; }
            .border-b-4 { border-bottom-width: 4px; }
            .border-double { border-style: double; }
            .border-b { border-bottom-width: 1px; }
            .border-t { border-top-width: 1px; }
            .border-slate-900 { border-color: #0f172a; }
            .border-slate-100 { border-color: #f1f5f9; }
            .border-slate-200 { border-color: #e2e8f0; }
            .whitespace-pre-wrap { white-space: pre-wrap; }
            .italic { font-style: italic; }
            .underline { text-decoration: underline; }
            .w-full { width: 100%; }
            .shrink-0 { flex-shrink: 0; }
            .grid { display: grid; }
            .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
            .gap-1 { gap: 0.25rem; } .gap-2 { gap: 0.5rem; } .gap-3 { gap: 0.75rem; } .gap-4 { gap: 1rem; } .gap-6 { gap: 1.5rem; }
            .p-2 { padding: 0.5rem; } .p-4 { padding: 1rem; } .p-6 { padding: 1.5rem; } .pb-2 { padding-bottom: 0.5rem; } .pb-3 { padding-bottom: 0.75rem; } .pt-2 { padding-top: 0.5rem; } .pt-4 { padding-top: 1rem; }
            .mb-1 { margin-bottom: 0.25rem; } .mb-2 { margin-bottom: 0.5rem; } .mb-3 { margin-bottom: 0.75rem; } .mb-4 { margin-bottom: 1rem; } .mb-6 { margin-bottom: 1.5rem; }
            .mt-1 { margin-top: 0.25rem; } .mt-2 { margin-top: 0.5rem; } .mt-4 { margin-top: 1rem; } .mt-6 { margin-top: 1.5rem; } .mt-8 { margin-top: 2rem; } .mt-10 { margin-top: 2.5rem; }
            .text-xs { font-size: 0.75rem; } .text-sm { font-size: 0.875rem; } .text-base { font-size: 1rem; } .text-lg { font-size: 1.125rem; } .text-xl { font-size: 1.25rem; }
            .tracking-wide { letter-spacing: 0.025em; } .tracking-wider { letter-spacing: 0.05em; }
            .space-y-1 > :not(:first-child) { margin-top: 0.25rem; }
            .space-y-2 > :not(:first-child) { margin-top: 0.5rem; }
            .space-y-3 > :not(:first-child) { margin-top: 0.75rem; }
            .space-y-4 > :not(:first-child) { margin-top: 1rem; }
            table { width: 100%; border-collapse: collapse; }
            td, th { vertical-align: top; }
          </style>
        </head>
        <body>
          <div class="print-paper-canvas" style="${paperRef.current.getAttribute('style') || ''}">
            ${paperRef.current.innerHTML}
          </div>
          <script>
            window.onload = function() {
              window.focus();
              setTimeout(function() {
                window.print();
                setTimeout(function() {
                  window.parent.document.body.removeChild(window.frameElement);
                }, 1000);
              }, 250);
            };
          </script>
        </body>
      </html>
    `);
    frameDoc.close();
  };

  const handleExportPDF = async () => {
    if (!canProduceLetter()) return;
    if (!paperRef.current) return;
    setIsExportingPdf(true);
    try {
      const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'),
        import('html2canvas-pro')
      ]);
      const element = paperRef.current;
      
      // Ensure all images are loaded before generating canvas
      const images = element.querySelectorAll('img');
      await Promise.all(Array.from(images).map(img => {
        if (img.complete) return Promise.resolve();
        return new Promise(resolve => {
          img.onload = resolve;
          img.onerror = resolve;
        });
      }));

      const canvas = await html2canvas(element, { 
        scale: 2, 
        useCORS: true,
        allowTaint: false,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: 1200,
        onclone: (clonedDoc) => {
          clonedDoc.documentElement.classList.remove('dark');
        }
      });
      
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });
      
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pageHeightPixels = Math.floor(canvas.width * 297 / pdfWidth);
      for (let offset = 0; offset < canvas.height; offset += pageHeightPixels) {
        const sliceHeight = Math.min(pageHeightPixels, canvas.height - offset);
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = sliceHeight;
        pageCanvas.getContext('2d').drawImage(canvas, 0, offset, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
        if (offset > 0) pdf.addPage();
        pdf.addImage(pageCanvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, pdfWidth, sliceHeight * pdfWidth / canvas.width);
      }
      
      const studentCode = selectedStudent?.nis || 'Siswa';
      const templateTitle = (selectedTemplate?.nama || 'Dokumen').replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `Surat_${templateTitle}_${studentCode}.pdf`;
      pdf.save(fileName);
      showToast('PDF Surat berhasil diunduh!');
    } catch (err) {
      console.error('PDF Export Error:', err);
      showToast('Gagal memproses file PDF via renderer. Mencoba cetak...', 'error');
      handlePrintDirect();
    } finally {
      setIsExportingPdf(false);
    }
  };

  const openNewTemplate = () => {
    const starter = TEMPLATE_STARTERS[0];
    setEditingTemplate(null);
    setForm({ jenis: starter.jenis, nama: starter.nama, isi_template: starter.body, isLegacy: false, starter: starter.key });
    setShowModal(true);
  };

  const insertVariable = variable => {
    const input = templateBodyRef.current;
    const start = input?.selectionStart ?? form.isi_template.length;
    const end = input?.selectionEnd ?? start;
    const next = form.isi_template.slice(0, start) + variable + form.isi_template.slice(end);
    setForm(previous => ({ ...previous, isi_template: next }));
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + variable.length, start + variable.length);
    });
  };

  const handleSaveTemplate = async (e) => {
    if (e) e.preventDefault();
    if (!form.nama.trim() || !form.isi_template.trim()) {
      showToast('Nama dan isi template wajib diisi', 'error');
      return;
    }

    try {
      const response = await fetch('/api/esurat/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ id: editingTemplate?.id, jenis: form.jenis, nama: form.nama.trim(), isi_template: form.isLegacy ? form.isi_template.trim() : `${STANDARD_TEMPLATE_PREFIX}${form.isi_template.trim()}` })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(`HTTP ${response.status}`);
      showToast(editingTemplate ? 'Template berhasil diperbarui.' : 'Template baru berhasil ditambahkan.');
      setShowModal(false);
      loadData();
    } catch (err) {
      showToast('Gagal menyimpan template', 'error');
    }
  };

  const handleDeleteTemplate = async (id) => {
    if (typeof window !== 'undefined' && window.confirm) {
      if (!window.confirm('Apakah Anda yakin ingin menghapus template ini?')) return;
    }
    try {
      const response = await fetch('/api/esurat/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ action: 'delete', id })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(`HTTP ${response.status}`);
      showToast('Template berhasil dihapus.');
      loadData();
    } catch (e) {
      showToast('Gagal menghapus template', 'error');
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-300 pb-10">
      {/* Clean Page Header */}
      <PageHeader
        icon={FileSignature}
        title="Administrasi E-Surat"
        description="Buat surat resmi dalam tiga langkah."
        tabs={[
          { id: 'cetak', label: 'Buat Surat', icon: Printer },
          { id: 'template', label: `Template (${templates.length})`, icon: FileText },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        actions={activeTab === 'template' && !readOnly ? <Button size="sm" onClick={openNewTemplate}>Tambah Template</Button> : activeTab === 'cetak' ? <Button size="sm" variant="outline" onClick={resetLetter} disabled={isReservingNumber}>Surat Baru</Button> : null}
      />

      {/* ─── TAB 1: CETAK & STUDIO E-SURAT ───────────────────────────────────── */}
      {activeTab === 'cetak' && (
        <div className="space-y-4">
          <ol className="grid grid-cols-3 gap-2 rounded-[var(--ui-radius-card)] border border-slate-200 bg-white p-2 text-xs">
            <li className="rounded-[var(--ui-radius-control)] bg-sky-50 px-3 py-2 font-semibold text-sky-900">1 <span className="hidden sm:inline">·</span> Pilih format</li>
            <li className={`rounded-[var(--ui-radius-control)] px-3 py-2 font-semibold ${customValues.nomorSurat ? 'bg-sky-50 text-sky-900' : 'bg-slate-50 text-slate-600'}`}>2 <span className="hidden sm:inline">·</span> Isi surat</li>
            <li className={`rounded-[var(--ui-radius-control)] px-3 py-2 font-semibold ${missingFields.length === 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-50 text-slate-600'}`}>3 <span className="hidden sm:inline">·</span> Periksa &amp; cetak</li>
          </ol>
          {isLegacyTemplate(selectedTemplate) && <div role="status" className="rounded-[var(--ui-radius-card)] border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">Ini template lama. Tata letaknya sudah diselaraskan, tetapi isi lama mungkin masih memuat judul atau tanda tangan sendiri. Periksa pratinjau sebelum mencetak; buka tab Template untuk merapikannya.</div>}
          {/* Mobile Switcher between Form & Preview */}
          <div className="xl:hidden grid grid-cols-2 gap-2 rounded-[var(--ui-radius-card)] border border-slate-200 bg-white p-1.5">
            <Button
              variant={mobileStudioTab === 'form' ? 'primary' : 'ghost'}
              onClick={() => setMobileStudioTab('form')}
              className={`flex-1 ${mobileStudioTab !== 'form' ? 'text-slate-500' : ''}`}
            >
              <span className="flex items-center justify-center gap-1.5"><FileText size={14} /> Form Surat</span>
            </Button>
            <Button
              variant={mobileStudioTab === 'preview' ? 'primary' : 'ghost'}
              onClick={() => setMobileStudioTab('preview')}
              className={`flex-1 ${mobileStudioTab !== 'preview' ? 'text-slate-500' : ''}`}
            >
              <span className="flex items-center justify-center gap-1.5"><Eye size={14} /> Pratinjau</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            
            {/* Left Panel: Configuration Studio (5 cols) */}
            <div className={`xl:col-span-5 space-y-4 ${mobileStudioTab === 'preview' ? 'hidden xl:block' : 'block'}`}>
              
              {/* Optional page layout controls */}
              {!isStandardTemplate(selectedTemplate) && !isNotice && <div className="bg-white border border-slate-200 rounded-[var(--ui-radius-card)] p-4 shadow-xs space-y-3">
                <button type="button"
                  className="flex w-full items-center justify-between gap-2 text-left cursor-pointer select-none"
                  aria-expanded={showMarginSettings}
                  onClick={() => setShowMarginSettings(!showMarginSettings)}
                >
                  <span className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                    <SlidersHorizontal size={15} className="text-[var(--ui-primary)]" />
                    Pengaturan halaman (opsional)
                  </span>
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <span className="text-[11px]">Pratinjau langsung</span>
                    {showMarginSettings ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </div>
                </button>

                {showMarginSettings && (
                  <div className="space-y-3 pt-2 border-t border-slate-200/80 animate-in fade-in duration-150">
                    {/* Side Margins */}
                    <div>
                      <div className="flex justify-between items-center text-xs font-bold mb-1">
                        <span className="text-slate-700">Margin Samping Kiri & Kanan</span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-800 font-mono text-[11px]">
                          {liveMargins.kopMarginSide} mm
                        </span>
                      </div>
                      <input 
                        type="range" 
                        min="0" 
                        max="35" 
                        value={liveMargins.kopMarginSide} 
                        onChange={e => setLiveMargins({ ...liveMargins, kopMarginSide: Number(e.target.value) })}
                        className="w-full accent-[var(--ui-primary)] cursor-pointer"
                      />
                      <div className="flex justify-between text-[9px] text-slate-400 font-bold px-0.5">
                        <span>0mm (Mepet Tepi)</span>
                        <span>15mm (Standar)</span>
                        <span>35mm (Lebar)</span>
                      </div>
                    </div>

                    {/* Top Margin */}
                    <div>
                      <div className="flex justify-between items-center text-xs font-bold mb-1">
                        <span className="text-slate-700">Margin Atas Kertas</span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-800 font-mono text-[11px]">
                          {liveMargins.kopMarginTop} mm
                        </span>
                      </div>
                      <input 
                        type="range" 
                        min="0" 
                        max="40" 
                        value={liveMargins.kopMarginTop} 
                        onChange={e => setLiveMargins({ ...liveMargins, kopMarginTop: Number(e.target.value) })}
                        className="w-full accent-[var(--ui-primary)] cursor-pointer"
                      />
                    </div>

                    {/* Banner Height */}
                    {appSettings?.useKopSuratGambar && (
                      <div>
                        <div className="flex justify-between items-center text-xs font-bold mb-1">
                          <span className="text-slate-700">Tinggi Banner Kop</span>
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-800 font-mono text-[11px]">
                            {liveMargins.kopBannerHeight} px
                          </span>
                        </div>
                        <input 
                          type="range" 
                          min="50" 
                          max="250" 
                          value={liveMargins.kopBannerHeight} 
                          onChange={e => setLiveMargins({ ...liveMargins, kopBannerHeight: Number(e.target.value) })}
                          className="w-full accent-[var(--ui-primary)] cursor-pointer"
                        />
                      </div>
                    )}

                    {/* Full Width Banner Toggle */}
                    {appSettings?.useKopSuratGambar && (
                      <div className="flex items-center justify-between p-2 rounded bg-white border border-slate-200">
                        <span className="text-xs font-bold text-slate-700">Bentangkan Banner Penuh (Edge-to-Edge)</span>
                        <input 
                          type="checkbox"
                          checked={liveMargins.kopBannerFullWidth}
                          onChange={e => setLiveMargins({ ...liveMargins, kopBannerFullWidth: e.target.checked })}
                          className="w-4 h-4 rounded text-[var(--ui-primary)] cursor-pointer"
                        />
                      </div>
                    )}

                    {/* Spacing between kop and body */}
                    <div>
                      <div className="flex justify-between items-center text-xs font-bold mb-1">
                        <span className="text-slate-700">Jarak Rongga Kop ke Isi Surat</span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-800 font-mono text-[11px]">
                          {liveMargins.kopSpacing} px
                        </span>
                      </div>
                      <input 
                        type="range" 
                        min="0" 
                        max="50" 
                        value={liveMargins.kopSpacing} 
                        onChange={e => setLiveMargins({ ...liveMargins, kopSpacing: Number(e.target.value) })}
                        className="w-full accent-[var(--ui-primary)] cursor-pointer"
                      />
                    </div>

                    <div className="pt-2 flex justify-end">
                      <Button
                        variant="primary"
                        size="sm"
                        type="button"
                        onClick={handleSaveLiveMargins}
                        disabled={isSavingMargins}
                        className="w-full flex items-center justify-center gap-1.5 text-xs font-bold py-1.5 shadow-sm"
                      >
                        {isSavingMargins ? <RefreshCw size={13} className="animate-spin" /> : <Save size={13} />}
                        <span>Simpan Margin Permanen</span>
                      </Button>
                    </div>
                  </div>
                )}
              </div>}

              {/* Step 1: Template Selection */}
              <section className="rounded-[var(--ui-radius-card)] border border-slate-200 bg-white p-4 shadow-xs">
                <label className="mb-2 block text-sm font-semibold text-slate-900">1. Pilih format surat</label>
                <CustomSelect
                  value={String(selectedTemplate?.id ?? '')}
                  onChange={value => setSelectedTemplate(templates.find(template => String(template.id) === String(value)) || NOTICE_TEMPLATE)}
                  options={templates.map(template => ({ value: String(template.id), label: `${template.nama}${template.builtin ? ' · Bawaan' : ''}` }))}
                  searchable
                  placeholder="Cari format surat"
                />
                <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>{JENIS_SURAT.find(item => item.key === selectedTemplate?.jenis)?.label || 'Surat sekolah'}</span>
                  <button type="button" onClick={() => setActiveTab('template')} className="font-semibold text-[var(--ui-primary)] hover:underline">Kelola format</button>
                </div>
              </section>

              {/* Select a student only when the template uses student data. */}
              {requiresStudent && (
              <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-4 sm:p-5 shadow-[var(--ui-shadow-card)] space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <span className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[var(--ui-primary)] text-white text-[10px] flex items-center justify-center font-bold">2</span>
                    Pilih Siswa
                  </span>
                  {selectedStudent && (
                    <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-[var(--ui-radius-pill)] border border-emerald-200">
                      Siswa Terpilih
                    </span>
                  )}
                </div>

                {/* Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Cari NIS atau Nama..."
                      value={studentSearch}
                      onChange={e => setStudentSearch(e.target.value)}
                      className="w-full pl-8 pr-2.5 py-1.5 bg-[var(--ui-surface-muted)] hover:bg-white border border-[var(--ui-border-soft)] rounded-[var(--ui-radius-control)] text-xs font-bold focus:bg-white focus:outline-none focus:border-[var(--ui-primary)] transition-all"
                    />
                  </div>
                  <div>
                    <CustomSelect
                      value={selectedClass}
                      onChange={val => setSelectedClass(val)}
                      options={[
                        { value: 'all', label: 'Semua Kelas' },
                        ...uniqueClasses.map(c => ({ value: c, label: `Kelas ${c}` }))
                      ]}
                      searchable={true}
                      placeholder="Semua Kelas"
                    />
                  </div>
                </div>

                {/* Student Selectable List */}
                <div className="space-y-1.5 max-h-[190px] overflow-y-auto pr-1 divide-y divide-slate-100">
                  {filteredStudents.map(s => {
                    const isSelected = selectedStudent?.nis === s.nis;
                    const name = s.namaSiswa || s.name || s.nama;
                    const cls = s.class_name || s.kelas;

                    return (
                      <button type="button"
                        key={s.nis}
                        onClick={() => setSelectedStudent(s)}
                        className={`w-full text-left p-2.5 rounded-[var(--ui-radius-control)] cursor-pointer flex items-center justify-between gap-2.5 transition-all ${
                          isSelected 
                            ? 'bg-emerald-50/80 border border-emerald-300 text-emerald-800 font-black shadow-xs' 
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar name={name} size="xs" />
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold truncate">{name}</p>
                            <p className="text-[10px] text-slate-400 font-semibold">{s.nis} • {cls}</p>
                          </div>
                        </div>
                        {isSelected && <Check size={14} className="text-emerald-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              )}

              {/* Step 3: Numbering & Details */}
              <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-4 sm:p-5 shadow-[var(--ui-shadow-card)] space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <span className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[var(--ui-primary)] text-white text-[10px] flex items-center justify-center font-bold">{requiresStudent ? 3 : 2}</span>
                    Isi Detail Surat
                  </span>
                </div>

                <div><label htmlFor="letter-date" className="mb-1 block text-xs font-semibold text-slate-700">Tanggal surat *</label><input id="letter-date" type="date" value={letterDateIso} disabled={isReservingNumber} onChange={event => { const date = event.target.value; setLetterDateIso(date); setStartAfter(''); setCustomValues(previous => ({ ...previous, tanggalSurat: formatLetterDate(date), nomorSurat: numberingMode === 'auto' ? (autoNumberDate === date ? autoNumber : '') : previous.nomorSurat })); }} className="w-full rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-2 text-sm" /></div>
                <div className="rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="mb-2 font-semibold text-slate-900">Nomor surat *</p>
                  <div className="grid grid-cols-2 gap-1 rounded-[var(--ui-radius-control)] border border-slate-200 bg-white p-1" role="group" aria-label="Cara mengisi nomor surat">
                    <button type="button" onClick={() => changeNumberingMode('auto')} disabled={isReservingNumber} aria-pressed={numberingMode === 'auto'} className={`rounded-[var(--ui-radius-small)] px-3 py-2 font-semibold ${numberingMode === 'auto' ? 'bg-[var(--ui-primary)] text-white' : 'text-slate-600 hover:bg-slate-50'}`}>Otomatis</button>
                    <button type="button" onClick={() => changeNumberingMode('manual')} disabled={isReservingNumber} aria-pressed={numberingMode === 'manual'} className={`rounded-[var(--ui-radius-small)] px-3 py-2 font-semibold ${numberingMode === 'manual' ? 'bg-[var(--ui-primary)] text-white' : 'text-slate-600 hover:bg-slate-50'}`}>Manual</button>
                  </div>
                  {numberingMode === 'auto' ? <div className="mt-3 space-y-2">
                    {!usableAutoNumber && numberingStatus?.lastNumber === 0 && <label className="block font-semibold text-slate-700">Nomor terakhir yang sudah dipakai tahun {numberingStatus.year}<input type="number" min="0" max="99999" value={startAfter} onChange={event => setStartAfter(event.target.value)} placeholder="Isi 0 jika belum ada" className="mt-1 w-full rounded-[var(--ui-radius-control)] border border-slate-200 bg-white px-3 py-2 text-sm" /><span className="mt-1 block font-normal text-slate-500">Isi dari buku agenda agar nomor otomatis tidak mengulang nomor lama.</span></label>}
                    {usableAutoNumber ? <div className="rounded-[var(--ui-radius-control)] border border-emerald-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900">{usableAutoNumber}</div> : <button type="button" onClick={reserveNumber} disabled={isReservingNumber || readOnly || !letterDateIso || !numberingStatus || (numberingStatus.lastNumber === 0 && startAfter === '')} className="w-full rounded-[var(--ui-radius-control)] bg-[var(--ui-primary)] px-3 py-2.5 font-semibold text-white disabled:opacity-60">{isReservingNumber ? 'Mengambil nomor...' : 'Ambil nomor berikutnya'}</button>}
                    <p className="text-slate-500">Nomor dicatat saat tombol ditekan. Urutan berlaku per tahun; bulan mengikuti tanggal surat.</p>
                    {numberingStatus && <p className="text-slate-600">Terakhir dialokasikan tahun {numberingStatus.year}: {String(numberingStatus.lastNumber).padStart(3, '0')}.</p>}
                    {!usableAutoNumber && numberingStatus?.lastNumber > 0 && <details className="rounded-[var(--ui-radius-control)] border border-slate-200 bg-white px-3 py-2"><summary className="cursor-pointer font-semibold text-slate-700">Sesuaikan dengan buku agenda</summary><label className="mt-2 block text-slate-600">Jika ada nomor lebih baru di luar aplikasi, isi nomor urut terakhir<input type="number" min="0" max="99999" value={startAfter} onChange={event => setStartAfter(event.target.value)} placeholder="Opsional" className="mt-1 w-full rounded-[var(--ui-radius-control)] border border-slate-200 px-2.5 py-2 text-sm" /></label></details>}
                    {numberingError && <p role="alert" className="text-rose-700">{numberingError}</p>}
                  </div> : <div className="mt-3"><label htmlFor="manual-letter-number" className="mb-1 block font-semibold text-slate-700">Ketik nomor dari buku agenda</label><input id="manual-letter-number" type="text" value={manualNumber} placeholder="Contoh: B. 094/XI/KG2/2026" onChange={event => { setManualNumber(event.target.value); setCustomValues(previous => ({ ...previous, nomorSurat: event.target.value })); }} className="w-full rounded-[var(--ui-radius-control)] border border-slate-200 bg-white px-3 py-2 text-sm" /><p className="mt-1 text-slate-500">Nomor manual mengikuti buku agenda dan tidak mengubah urutan otomatis. Sesuaikan nomor terakhir saat kembali memakai mode otomatis.</p></div>}
                </div>

                {isNotice && <div className="space-y-3 border-t border-slate-100 pt-3">
                  <button type="button" disabled={isReservingNumber} onClick={() => { setNumberingMode('manual'); setManualNumber(SCHOOL_NOTICE_EXAMPLE.nomorSurat); setLetterDateIso('2026-11-30'); setStartAfter(''); setCustomValues(previous => ({ ...previous, ...SCHOOL_NOTICE_EXAMPLE })); }} className="rounded-[var(--ui-radius-control)] border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100">Isi sesuai contoh sekolah (2026)</button>
                  <p className="text-[11px] text-slate-500">Contoh berisi tanggal dan biaya tahun 2026. Perbarui semua detail sebelum menerbitkan surat baru.</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div><label className="mb-1 block text-xs font-semibold text-slate-700">Lampiran</label><input value={customValues.lampiran} onChange={e => setCustomValues({ ...customValues, lampiran: e.target.value })} placeholder="-" className="w-full rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-2 text-sm" /></div>
                    <div><label className="mb-1 block text-xs font-semibold text-slate-700">Perihal *</label><input value={customValues.perihal} onChange={e => setCustomValues({ ...customValues, perihal: e.target.value })} placeholder="Pemberitahuan kegiatan ..." className="w-full rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-2 text-sm" /></div>
                  </div>
                  <div><label className="mb-1 block text-xs font-semibold text-slate-700">Penerima *</label><textarea rows={2} value={customValues.penerima} onChange={e => setCustomValues({ ...customValues, penerima: e.target.value })} placeholder="Orang Tua/Wali Siswa/i Kelas XII\nSMK Karya Guna 2 Bekasi" className="w-full rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-2 text-sm" /></div>
                  <div><label className="mb-1 block text-xs font-semibold text-slate-700">1. Dasar kegiatan *</label><textarea rows={4} value={customValues.dasarSurat} onChange={e => setCustomValues({ ...customValues, dasarSurat: e.target.value })} placeholder="Satu dasar per baris; sistem memberi nomor a, b, dan seterusnya." className="w-full rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-2 text-sm leading-relaxed" /></div>
                  <div><label className="mb-1 block text-xs font-semibold text-slate-700">2. Pemberitahuan kegiatan *</label><textarea rows={4} value={customValues.isiSurat} onChange={e => setCustomValues({ ...customValues, isiSurat: e.target.value })} placeholder="Jelaskan kegiatan, tanggal pelaksanaan, dan tujuan pemberitahuan." className="w-full rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-2 text-sm leading-relaxed" /></div>
                  <div><label className="mb-1 block text-xs font-semibold text-slate-700">Ketentuan kegiatan *</label><textarea rows={5} value={customValues.ketentuan} onChange={e => setCustomValues({ ...customValues, ketentuan: e.target.value })} placeholder="Satu ketentuan per baris; sistem memberi nomor a, b, dan seterusnya." className="w-full rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-2 text-sm leading-relaxed" /></div>
                  <div><label className="mb-1 block text-xs font-semibold text-slate-700">Tembusan</label><input value={customValues.tembusan} onChange={e => setCustomValues({ ...customValues, tembusan: e.target.value })} placeholder="Contoh: Ketua Yayasan Karya Guna Bangsa Bekasi" className="w-full rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-2 text-sm" /></div>
                  <div className="rounded-[var(--ui-radius-control)] border border-dashed border-slate-300 px-3 py-2">
                    <label className="block text-xs font-semibold text-slate-700">Cap dan tanda tangan</label>
                    <p className="mt-0.5 text-[11px] text-slate-500">Opsional. Unggah gambar resmi jika harus tercetak bersama surat; jika kosong, sisakan ruang untuk cap dan tanda tangan basah.</p>
                    <div className="mt-2 flex items-center gap-2"><input type="file" accept="image/png,image/jpeg,image/webp" className="min-w-0 text-xs" onChange={event => { const file = event.target.files?.[0]; if (!file) return; if (file.size > 3 * 1024 * 1024) { showToast('Gambar maksimal 3 MB.', 'error'); return; } const reader = new FileReader(); reader.onload = () => setCustomValues(previous => ({ ...previous, signatureImage: String(reader.result || '') })); reader.readAsDataURL(file); }} />{customValues.signatureImage && <button type="button" onClick={() => setCustomValues(previous => ({ ...previous, signatureImage: '' }))} className="text-xs font-semibold text-rose-700">Hapus</button>}</div>
                  </div>
                </div>}

                {!isNotice && /\{KETERANGAN\}/.test(selectedTemplate?.isi_template || '') && <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Keterangan untuk surat ini *</label>
                  <textarea
                    rows={2}
                    value={customValues.keterangan}
                    onChange={e => setCustomValues({ ...customValues, keterangan: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] text-xs font-medium resize-none"
                    placeholder="Keperluan Administrasi Sekolah..."
                  />
                </div>}
              </div>

            </div>

            {/* Right Panel: Live A4 Document Preview (7 cols) */}
            <div className={`xl:col-span-7 ${mobileStudioTab === 'form' ? 'absolute left-[-10000px] top-0 w-[210mm] xl:static xl:w-auto' : 'block'}`}>
              <div className="rounded-[var(--ui-radius-card)] border border-slate-200 bg-white p-3 sm:p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-4 text-xs">
                  <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Eye size={14} /> Pratinjau surat A4
                  </span>
                  <span className="text-[10px] text-slate-500">A4 · Times New Roman</span>
                </div>

                <div className="overflow-x-auto pb-4">
                  <PrintPreviewPaper
                    template={selectedTemplate}
                    student={selectedStudent}
                    school={school}
                    appSettings={appSettings}
                    customValues={customValues}
                    liveMargins={liveMargins}
                    paperRef={paperRef}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 mt-2 text-[11px] text-slate-500">
                  <span>Periksa kop, isi, dan nama penandatangan.</span>
                  <span className={`shrink-0 font-semibold ${missingFields.length ? 'text-amber-700' : 'text-emerald-700'}`}>{missingFields.length ? 'Belum lengkap' : 'Siap dicetak'}</span>
                </div>
              </div>
            </div>

          </div>
          {missingFields.length > 0 && <div className="rounded-[var(--ui-radius-card)] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">Lengkapi sebelum cetak: {missingFields.join(', ')}.</div>}
          <div className="sticky bottom-2 z-20 grid grid-cols-2 gap-2 rounded-[var(--ui-radius-card)] border border-slate-200 bg-white/95 p-2 shadow-lg backdrop-blur-sm">
            <Button variant="outline" type="button" onClick={handleExportPDF} disabled={isExportingPdf || missingFields.length > 0} className="w-full justify-center gap-1.5 text-xs"><Download size={14} />{isExportingPdf ? 'Mengekspor...' : 'Unduh PDF'}</Button>
            <Button variant="primary" type="button" onClick={handlePrintDirect} disabled={missingFields.length > 0} className="w-full justify-center gap-1.5 text-xs">Cetak surat</Button>
          </div>
        </div>
      )}

      {/* ─── TAB 2: KELOLA TEMPLATE SURAT ────────────────────────────────────── */}
      {activeTab === 'template' && (
        <div className="space-y-4">
          <p className="text-xs text-slate-600">Semua format memakai kop sekolah dan Times New Roman. Template lama tetap tersimpan; periksa isinya saat mengedit sebelum mengubah ke format standar.</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {templates.length === 0 && <div className="md:col-span-3 rounded-[var(--ui-radius-card)] border border-dashed border-slate-300 bg-white px-5 py-10 text-center"><FileText size={26} className="mx-auto text-slate-400" /><p className="mt-2 text-sm font-semibold text-slate-800">Belum ada template surat</p><p className="mt-1 text-xs text-slate-500">Tambahkan template agar format surat dapat dipilih saat membuat dokumen.</p></div>}
            {templates.map(t => {
              const jenisObj = JENIS_SURAT.find(j => j.key === t.jenis);
              return (
                <div key={t.id} className="bg-white rounded-[var(--ui-radius-card)] p-4 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-[var(--ui-radius-pill)] bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {jenisObj?.label || t.jenis}
                      </span>
                      <span className="text-[10px] text-slate-500">{t.id === NOTICE_TEMPLATE.id ? 'Contoh sekolah' : isLegacyTemplate(t) ? 'Template lama' : 'Format standar'}</span>
                    </div>
                    <h4 className="font-black text-sm text-slate-800 leading-snug">{t.nama}</h4>
                    <p className="text-xs text-slate-500 mt-2 line-clamp-3 leading-relaxed bg-slate-50 p-2.5 rounded border border-slate-100">
                      {t.id === NOTICE_TEMPLATE.id ? 'Format mengikuti surat sekolah: kop yayasan, identitas surat, penerima, dasar, ketentuan, kepala sekolah, dan tembusan.' : getTemplateBody(t)}
                    </p>
                  </div>

                  {t.builtin ? (
                    <div className="flex flex-wrap justify-end gap-2">
                      {t.id !== NOTICE_TEMPLATE.id && !readOnly && <button type="button" onClick={() => { setEditingTemplate(null); setForm({ jenis: t.jenis, nama: t.nama, isi_template: getTemplateBody(t), isLegacy: false, starter: null }); setShowModal(true); }} className="rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Salin &amp; ubah</button>}
                      <button type="button" onClick={() => { setSelectedTemplate(t); setActiveTab('cetak'); }} className="rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Gunakan format</button>
                    </div>
                  ) : !readOnly && (
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTemplate(t);
                          setForm({ jenis: t.jenis, nama: t.nama, isi_template: isLegacyTemplate(t) ? t.isi_template : getTemplateBody(t), isLegacy: isLegacyTemplate(t), starter: null });
                          setShowModal(true);
                        }}
                        className="px-2.5 py-1 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-[var(--ui-radius-control)] flex items-center gap-1 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(t.id)}
                        aria-label={`Hapus template ${t.nama}`}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded bg-slate-100 hover:bg-rose-50 border border-slate-200 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal CRUD Template */}
      {showModal && (
        <Modal
          isOpen={showModal}
          onClose={() => setShowModal(false)}
          title={editingTemplate ? "Edit Template Surat" : "Buat Template Surat Baru"}
          maxWidth="max-w-3xl"
        >
          <form onSubmit={handleSaveTemplate} className="space-y-4 text-xs">
            {!editingTemplate && <div>
              <p className="mb-2 text-sm font-semibold text-slate-900">1. Pilih titik awal</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {TEMPLATE_STARTERS.map(starter => <button key={starter.key} type="button" onClick={() => setForm({ jenis: starter.jenis, nama: starter.nama, isi_template: starter.body, isLegacy: false, starter: starter.key })} className={`rounded-[var(--ui-radius-control)] border px-3 py-2.5 text-left text-xs font-semibold ${form.starter === starter.key ? 'border-[var(--ui-primary)] bg-sky-50 text-slate-900' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{starter.label}</button>)}
              </div>
            </div>}
            {form.isLegacy ? <div className="rounded-[var(--ui-radius-control)] border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="font-semibold">Template lama</p>
              <p className="mt-1">Isi lama masih mencakup bagian pembuka atau penutup. Periksa hasilnya di pratinjau surat. Anda bisa mengubahnya ke format standar tanpa mengubah template sebelum menekan Simpan.</p>
              <button type="button" onClick={() => setForm(previous => ({ ...previous, isi_template: getTemplateBody({ isi_template: previous.isi_template }), isLegacy: false }))} className="mt-2 rounded-[var(--ui-radius-control)] border border-amber-300 bg-white px-2.5 py-1.5 font-semibold">Ubah ke format standar</button>
            </div> : <p className="rounded-[var(--ui-radius-control)] border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-slate-700">Kop sekolah, judul, nomor surat, tanggal, dan tanda tangan kepala sekolah ditambahkan otomatis. Tulis isi suratnya saja.</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">2. Jenis surat</label>
                <CustomSelect
                  value={form.jenis}
                  onChange={val => setForm(prev => ({ ...prev, jenis: val }))}
                  options={JENIS_SURAT.map(j => ({ value: j.key, label: j.label }))}
                  searchable={false}
                  placeholder="Pilih Kategori Surat"
                />
              </div>
              <div>
                <label htmlFor="template-name" className="text-xs font-semibold text-slate-700 block mb-1">Judul surat *</label>
                <input
                  id="template-name"
                  type="text"
                  required
                  placeholder="Contoh: Surat Pemberitahuan Kegiatan"
                  value={form.nama}
                  onChange={e => setForm({ ...form, nama: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] font-bold text-xs"
                />
              </div>
            </div>

            <div>
              <label htmlFor="template-body" className="mb-1 block text-xs font-semibold text-slate-700">3. Isi surat *</label>
              <p className="mb-2 text-[11px] text-slate-500">Contoh sudah bisa langsung diedit. Data siswa dan sekolah bisa disisipkan lewat tombol variabel di bawah.</p>
              <textarea
                id="template-body"
                ref={templateBodyRef}
                required
                rows={12}
                value={form.isi_template}
                onChange={e => setForm({ ...form, isi_template: e.target.value })}
                placeholder="Tulis isi surat di sini..."
                style={{ fontFamily: '"Times New Roman", Times, serif' }}
                className="w-full p-3 text-sm leading-relaxed rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)]"
              />
            </div>

            <details className="rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50 p-3">
              <summary className="cursor-pointer text-xs font-semibold text-slate-700">Sisipkan data otomatis (opsional)</summary>
              <p className="mt-2 mb-2 text-[11px] text-slate-500">Letakkan kursor pada isi surat, lalu pilih data yang ingin dimasukkan.</p>
              <div className="flex flex-wrap gap-1.5">
                {PLACEHOLDER_VARIABLES.filter(v => !['{NOMOR_SURAT}', '{TANGGAL}', '{NAMA_KEPSEK}', '{NIP_KEPSEK}', '{LAMPIRAN}', '{PERIHAL}', '{PENERIMA}', '{ISI_SURAT}', '{TEMBUSAN}'].includes(v.var)).map(v => (
                  <button
                    key={v.var}
                    type="button"
                    onClick={() => insertVariable(v.var)}
                    className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] font-bold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                    title={v.desc}
                  >
                    {v.var}
                  </button>
                ))}
              </div>
            </details>

            <div className="pt-2 flex justify-end gap-2">
              <Button variant="outline" size="sm" type="button" onClick={() => setShowModal(false)}>
                Batal
              </Button>
              <Button variant="primary" size="sm" type="submit">
                Simpan Template
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Floating Toast Notification */}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-[var(--ui-radius-control)] shadow-[var(--ui-shadow-modal)] font-bold text-xs flex items-center gap-2 animate-in slide-in-from-bottom-5 text-white z-[100] ${
          toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
        }`}>
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />} 
          <span>{toast.message}</span>
        </div>
      )}

      {/* Print Media Query CSS */}
      <style>{`
        @media print {
          body, html {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 210mm !important;
          }
          body * {
            visibility: hidden !important;
          }
          .print-paper-canvas, .print-paper-canvas * {
            visibility: visible !important;
          }
          .print-paper-canvas {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 210mm !important;
            min-height: 297mm !important;
            margin: 0 !important;
            box-shadow: none !important;
            border: none !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
    </div>
  );
}
