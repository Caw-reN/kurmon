import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from '../ui/publicIconComponents.js';

const lanes = [2, 0, 3, 1, 4, 2, 4, 1];
const lanePosition = lane => `${(lane + 0.5) * 20}%`;
const fallTime = 1500;
const initialRound = { index: 0, progress: 0, score: 0, status: 'idle' };

export default function KaraSignalGame() {
  const [round, setRound] = useState(initialRound);
  const [lane, setLane] = useState(2);
  const laneRef = useRef(2);
  const controlRef = useRef(null);

  function move(delta) {
    const next = Math.max(0, Math.min(4, laneRef.current + delta));
    laneRef.current = next;
    setLane(next);
  }

  function start() {
    laneRef.current = 2;
    setLane(2);
    setRound({ ...initialRound, status: 'running' });
    controlRef.current?.focus();
  }

  useEffect(() => {
    if (round.status !== 'running') return;
    let frame;
    let began;
    let index = 0;
    let score = 0;
    let lastPaint = 0;
    function tick(now) {
      began ??= now;
      const elapsed = now - began;
      const next = Math.min(lanes.length, Math.floor(elapsed / fallTime));
      if (next > index) {
        // Frames skipped by a background tab count as missed packets.
        if (next === index + 1 && laneRef.current === lanes[index]) score++;
        index = next;
      }
      if (index >= lanes.length) {
        setRound({ index: lanes.length - 1, progress: 1, score, status: 'done' });
        return;
      }
      if (now - lastPaint >= 33) {
        setRound({ index, progress: (elapsed % fallTime) / fallTime, score, status: 'running' });
        lastPaint = now;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [round.status]);

  const running = round.status === 'running';
  return (
    <div ref={controlRef} tabIndex={0} aria-label="Mini-game Sambung Sinyal" className="kara-game"
      onKeyDown={event => {
        if (!running || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }}>
      <div className="kara-hud">
        <h2>Sambung Sinyal</h2>
        <span aria-label={`Sinyal tertangkap ${round.score} dari ${lanes.length}`}>{round.score}/{lanes.length}</span>
      </div>
      <div className={`kara-arena ${running ? 'kara-running' : ''}`} aria-hidden="true">
        <div className="kara-night-grid" />
        <div className="kara-ground" />
        {(running ? [lanes[round.index]] : [0, 2, 4]).map((target, i) => (
          <span key={target} className="kara-packet" style={{
            left: lanePosition(target),
            top: running ? `${8 + round.progress * 70}%` : `${28 + (i % 2) * 16}%`,
          }} />
        ))}
        <img className="kara-sprite" src="/maskot/kara-pixel-maintenance.png" alt="" width="32" height="27" style={{ left: lanePosition(lane) }} />
      </div>
      <div className="kara-game-footer">
        <div className="kara-game-controls">
          <button type="button" aria-label="Gerakkan Kara ke kiri" disabled={!running || lane === 0} onClick={() => move(-1)}><ChevronLeft size={18} /></button>
          <button type="button" aria-label="Gerakkan Kara ke kanan" disabled={!running || lane === 4} onClick={() => move(1)}><ChevronRight size={18} /></button>
        </div>
        {running
          ? <p className="kara-game-hint">Tangkap paket sebelum jatuh</p>
          : <button type="button" className="kara-start" onClick={start}>{round.status === 'done' ? 'Main lagi' : 'Mulai main'}</button>}
      </div>
      <p className="kara-game-result" aria-live="polite">{round.status === 'done'
        ? `Kara menangkap ${round.score} dari ${lanes.length} sinyal.`
        : <><span className="kara-desktop-hint">Gunakan panah kiri dan kanan.</span><span className="kara-mobile-hint">Ketuk tombol panah untuk bergerak.</span></>}</p>
    </div>
  );
}
