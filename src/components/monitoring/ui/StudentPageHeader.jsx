import './student-pages.css';
import { BookOpenCheck, CreditCard, FileText, Fingerprint, MapPin, PieChart, UserRound } from 'lucide-react';

const pageDetails = {
  Absensi: Fingerprint,
  Riwayat: PieChart,
  'Jurnal PKL': BookOpenCheck,
  'Lokasi PKL': MapPin,
  'Administrasi PKL': FileText,
  'Kartu Pelajar': CreditCard,
  Profil: UserRound,
};

export default function StudentPageHeader({ title, children }) {
  const Icon = pageDetails[title] || UserRound;
  return (
    <header className="student-page-heading">
      <div className="student-page-heading-main">
        <span className="student-page-heading-icon"><Icon size={19} aria-hidden="true" /></span>
        <div className="min-w-0">
          <h1>{title}</h1>
        </div>
      </div>
      {children && <div className="student-page-heading-actions">{children}</div>}
    </header>
  );
}
