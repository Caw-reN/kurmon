import { lazy, Suspense, useState } from 'react';
import { Briefcase, Users, ClipboardCheck, MapPin, LayoutDashboard } from '../../../components/ui/publicIconComponents.js';
import { PageHeader } from '../../../components/monitoring/ui/index.js';

const TeacherDashboard = lazy(() => import('../../monitoring/teacher/Dashboard.jsx'));
const SiswaBinaan = lazy(() => import('../../monitoring/teacher/SiswaBinaan.jsx'));
const ValidasiJurnal = lazy(() => import('../../monitoring/teacher/ValidasiJurnal.jsx'));
const KunjunganPKL = lazy(() => import('../../monitoring/teacher/KunjunganPKL.jsx'));

const TabFallback = () => (
  <div className="flex items-center justify-center py-16">
    <div className="h-7 w-7 animate-spin rounded-full border-3 border-[var(--ui-primary)] border-t-transparent" />
  </div>
);

export default function BimbinganPKLGuru() {
  const [section, setSection] = useState('ringkasan');

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-300 pb-10">
      <PageHeader
        icon={Briefcase}
        title="Bimbingan PKL"
        description="Kelola siswa binaan, validasi jurnal harian, penilaian, dan check-in kunjungan DUDI langsung dari dashboard Anda."
        tabs={[
          { id: 'ringkasan', label: 'Ringkasan', icon: LayoutDashboard },
          { id: 'siswa', label: 'Siswa Binaan', icon: Users },
          { id: 'validasi', label: 'Validasi Jurnal', icon: ClipboardCheck },
          { id: 'kunjungan', label: 'Kunjungan DUDI', icon: MapPin },
        ]}
        activeTab={section}
        onTabChange={setSection}
      />

      <Suspense fallback={<TabFallback />}>
        {section === 'ringkasan' && (
          <TeacherDashboard embedded onSelectSection={setSection} />
        )}
        {section === 'siswa' && <SiswaBinaan />}
        {section === 'validasi' && <ValidasiJurnal />}
        {section === 'kunjungan' && <KunjunganPKL />}
      </Suspense>
    </div>
  );
}
