import { useEffect, useMemo, useState } from 'react';
import { getMascotAsset, getMascotMood, REACTION_SEQUENCE } from '../utils/mascot.js';

const STORAGE_KEY = 'kurmon_dashboard_mascot';

const readSavedCharacter = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'kara' || saved === 'gana') return saved;
  } catch {
    // Penyimpanan browser dapat dinonaktifkan.
  }
  return new Date().getDate() % 2 === 0 ? 'gana' : 'kara';
};

export default function InteractiveMascot({ source, className = '', label = 'Maskot dashboard' }) {
  const baseMood = useMemo(() => getMascotMood(source), [source]);
  const [character, setCharacter] = useState(readSavedCharacter);
  const [reactionIndex, setReactionIndex] = useState(-1);

  useEffect(() => setReactionIndex(-1), [baseMood]);

  const mood = reactionIndex >= 0 ? REACTION_SEQUENCE[reactionIndex] : baseMood;
  const asset = getMascotAsset(character, mood);

  const react = (event) => {
    event.stopPropagation();
    setReactionIndex(current => (current + 1) % REACTION_SEQUENCE.length);
    setCharacter(current => {
      const nextCharacter = current === 'kara' ? 'gana' : 'kara';
      try {
        localStorage.setItem(STORAGE_KEY, nextCharacter);
      } catch {
        // Pilihan tetap aktif selama halaman dibuka.
      }
      return nextCharacter;
    });
  };

  return (
    <div
      className={`relative shrink-0 flex flex-col items-center ${className}`}
      onClick={event => event.stopPropagation()}
      onKeyDown={event => event.stopPropagation()}
    >
      <button
        type="button"
        onClick={react}
        className="group relative w-full flex-1 min-h-0 cursor-pointer border-none bg-transparent p-0 touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded-[var(--ui-radius-control)]"
        aria-label={`Buat ${character === 'kara' ? 'Kara' : 'Gana'} bereaksi`}
        title={`Klik ${character === 'kara' ? 'Kara' : 'Gana'} untuk melihat reaksi`}
      >
        <img
          key={`${character}-${mood}`}
          src={asset}
          alt={`${label} ${character === 'kara' ? 'Kara' : 'Gana'}`}
          className="w-full h-full object-contain select-none pointer-events-none drop-shadow-sm animate-in zoom-in-95 duration-200 group-active:scale-90"
          onError={(event) => {
            const fallback = `/maskot/05-Ekspresi/${character}-senyum.svg`;
            if (!event.currentTarget.src.endsWith(fallback)) event.currentTarget.src = fallback;
          }}
        />
      </button>
    </div>
  );
}
