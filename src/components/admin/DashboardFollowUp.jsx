import { MENU_REGISTRY } from '../../utils/menuRegistry.js';

const destinations = ['jurnal_harian', 'kedisiplinan_absensi', 'pkl_jurnal', 'hikvision', 'akademik'];

export default function DashboardFollowUp({ checkIsAllowed, onNavigate }) {
  const links = destinations
    .map((id) => MENU_REGISTRY.find((item) => item.id === id))
    .filter((item) => item && checkIsAllowed(item.id, item.featureKey));

  if (!links.length) return null;

  return (
    <section aria-labelledby="dashboard-follow-up" className="mb-4 min-w-0 rounded-[var(--ui-radius-card)] border border-slate-200 bg-white p-3 print:hidden">
      <h2 id="dashboard-follow-up" className="mb-2 text-sm font-bold text-slate-900">Akses Tindak Lanjut</h2>
      <div className="flex flex-wrap gap-2">
        {links.map(({ id, label }) => (
          <button key={id} type="button" onClick={() => onNavigate(id)}
            className="max-w-full rounded-[var(--ui-radius-small)] border border-slate-200 px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:border-[var(--ui-primary)] focus-visible:outline-2 focus-visible:outline-[var(--ui-primary)]">
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
