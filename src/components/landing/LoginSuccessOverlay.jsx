import './landingDesktop.css';

/** Nama depan pengguna untuk sapaan setelah login berhasil. */
export const firstName = (user) => String(user?.name || user?.nama || user?.fullName || user?.username || '').trim().split(/\s+/)[0] || '';

const COLORS = ['#3daa37', '#ffcc2a', '#38bdf8', '#ec4899', '#a855f7', '#f97316'];
// Arah konfeti tetap (bukan acak) agar render stabil dan murni.
const PIECES = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2;
  const dist = 90 + (i % 4) * 26;
  return {
    dx: `${Math.round(Math.cos(angle) * dist)}px`,
    dy: `${Math.round(Math.sin(angle) * dist * 0.8 - 30)}px`,
    rot: `${(i % 2 ? 1 : -1) * (180 + i * 25)}deg`,
    color: COLORS[i % COLORS.length],
    delay: `${(i % 3) * 0.04}s`,
  };
});

/** Lapisan "Berhasil masuk" di atas kartu login: centang tergambar + konfeti + bar pengalihan. */
export default function LoginSuccessOverlay({ name }) {
  return (
    <div className="ld-success motion-keep" role="status" aria-live="polite">
      <div className="ld-confetti" aria-hidden="true">
        {PIECES.map((p, i) => (
          <i key={i} style={{ '--dx': p.dx, '--dy': p.dy, '--rot': p.rot, background: p.color, animationDelay: p.delay }} />
        ))}
      </div>
      <svg className="ld-success-ring" viewBox="0 0 72 72" aria-hidden="true">
        <circle cx="36" cy="36" r="34" />
        <path d="M22 37l9 9 19-20" />
      </svg>
      <b>Berhasil masuk</b>
      <small>{name ? `Halo, ${name}! Mengarahkan ke dashboard…` : 'Mengarahkan ke dashboard…'}</small>
      <div className="ld-success-bar"><span /></div>
    </div>
  );
}
