import { useEffect, useState } from 'react';
import './landingDesktop.css';

const MASKOT = '/maskot/05-Ekspresi/';
const PRELOAD = ['kara-senyum', 'kara-penasaran', 'kara-kaget', 'kara-gembira', 'kara-berpikir'];

/**
 * Kepala Kara yang mengintip dari balik kartu login.
 * - mood: nama berkas ekspresi di /maskot/05-Ekspresi (tanpa .svg)
 * - cover: sayap menutup mata (saat mengisi kata sandi)
 * - peek: sayap kanan sedikit turun (sandi sedang ditampilkan)
 * - fx: 'error' (geleng + keringat) | 'success' (lompat + kilau); fxKey mengulang animasinya
 */
export default function KaraPeek({ mood = 'kara-senyum', cover = false, peek = false, fx = null, fxKey = 0, className = '' }) {
  const [shownMood, setShownMood] = useState(mood);
  const [swapCount, setSwapCount] = useState(0);
  if (shownMood !== mood) {
    setShownMood(mood);
    setSwapCount((n) => n + 1);
  }

  useEffect(() => {
    // Muat semua ekspresi lebih awal agar pergantian wajah tidak berkedip.
    PRELOAD.forEach((name) => { const img = new Image(); img.src = `${MASKOT}${name}.svg`; });
  }, []);

  return (
    <div className={`ld-kara-peek motion-keep${cover ? ' cover' : ''}${cover && peek ? ' peek' : ''} ${className}`} aria-hidden="true">
      <div key={`${fx || 'idle'}-${fxKey}`} className={`ld-kara-fx${fx ? ` is-${fx}` : ''}`}>
        <div key={swapCount} className={`ld-kara-head${swapCount ? ' swap' : ''}`}>
          <img src={`${MASKOT}${shownMood}.svg`} alt="" draggable="false" />
          <span className="ld-wing l" />
          <span className="ld-wing r" />
        </div>
        {fx === 'error' && <span className="ld-sweat" />}
        {fx === 'success' && <><span className="ld-spark" /><span className="ld-spark" /><span className="ld-spark" /><span className="ld-spark" /></>}
      </div>
    </div>
  );
}
