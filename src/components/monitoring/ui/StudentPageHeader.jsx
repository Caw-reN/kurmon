import './student-pages.css';
import { BookOpenCheck, CreditCard, FileText, Fingerprint, MapPin, PieChart, UserRound } from 'lucide-react';

const pageDetails = {
  Absensi: { Icon: Fingerprint, description: 'Status dan catatan kehadiran sekolah.' },
  Riwayat: { Icon: PieChart, description: 'Rekap kehadiran dan catatan harian.' },
  'Jurnal PKL': { Icon: BookOpenCheck, description: 'Catat kegiatan dan pantau validasi pembimbing.' },
  'Lokasi PKL': { Icon: MapPin, description: 'Informasi tempat dan periode praktik kerja.' },
  'Administrasi PKL': { Icon: FileText, description: 'Surat, penempatan, dan pengajuan perpindahan.' },
  'Kartu Pelajar': { Icon: CreditCard, description: 'Lihat dan kelola kartu pelajar digital.' },
  Profil: { Icon: UserRound, description: 'Data diri dan informasi akun siswa.' },
};

export default function StudentPageHeader({ title, children }) {
  const { Icon = UserRound, description = '' } = pageDetails[title] || {};
  return (
    <header className="student-page-heading">
      <div className="student-page-heading-main">
        <span className="student-page-heading-icon"><Icon size={19} aria-hidden="true" /></span>
        <div className="min-w-0">
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
      </div>
      {children && <div className="student-page-heading-actions">{children}</div>}
    </header>
  );
}
