import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from '../ui/publicIconComponents.js';

const LANE_COUNT = 5;
const MAX_LIVES = 3;
const BASE_FALL_MS = 1450;
const MIN_FALL_MS = 720;
const HIGH_SCORE_KEY = 'kg2_kara_signal_highscore_v1';

const laneCenter = (lane) => `${(lane + 0.5) * (100 / LANE_COUNT)}%`;

function readHighScore() {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_KEY);
    const parsed = Number.parseInt(raw || '0', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(score) {
  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

function pickNextLane(previousLane) {
  const candidates = [];
  for (let i = 0; i < LANE_COUNT; i += 1) {
    if (i !== previousLane) candidates.push(i);
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}

const PACKET_COLORS = ['#1f7a1a', '#2563eb', '#d97706'];

function SignalMark({ color }) {
  return (
    <svg viewBox="0 0 32 26" fill="none" stroke={color} strokeWidth="3.4" strokeLinecap="round" aria-hidden="true">
      <path d="M3 9.5C10.5 2.4 21.5 2.4 29 9.5" /><path d="M8.5 15.2c4.3-4 10.7-4 15 0" /><circle cx="16" cy="21.3" r="1.7" fill={color} />
    </svg>
  );
}

/** Mini-game di papan tulis: Kara menangkap sinyal selama pemeliharaan berlangsung. */
export default function KaraSignalGame({ preview = false }) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'running' | 'gameover'
  const [lane, setLane] = useState(2);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => (typeof window !== 'undefined' ? readHighScore() : 0));
  const [lives, setLives] = useState(MAX_LIVES);
  const [packet, setPacket] = useState({ lane: 2, progress: 0, id: 0 });
  const [feedback, setFeedback] = useState(null); // { type: 'catch' | 'miss', lane: number, id: number }

  const laneRef = useRef(2);
  const highScoreRef = useRef(highScore);
  const rootRef = useRef(null);

  useEffect(() => {
    highScoreRef.current = highScore;
  }, [highScore]);

  const move = useCallback((delta) => {
    const next = Math.max(0, Math.min(LANE_COUNT - 1, laneRef.current + delta));
    laneRef.current = next;
    setLane(next);
  }, []);

  const start = useCallback(() => {
    if (preview) return;
    laneRef.current = 2;
    setLane(2);
    setScore(0);
    setLives(MAX_LIVES);
    setFeedback(null);
    setPacket({ lane: pickNextLane(-1), progress: 0, id: Date.now() });
    setStatus('running');
    rootRef.current?.focus({ preventScroll: true });
    rootRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [preview]);

  useEffect(() => {
    if (status !== 'running') return undefined;

    let frameId = 0;
    let activeScore = 0;
    let activeLives = MAX_LIVES;
    let currentLane = pickNextLane(-1);
    let packetId = 1;
    let packetStartedAt = performance.now();
    let lastPaint = 0;

    setPacket({ lane: currentLane, progress: 0, id: packetId });

    const tick = (now) => {
      const fallDuration = Math.max(MIN_FALL_MS, BASE_FALL_MS - activeScore * 45);
      const elapsed = now - packetStartedAt;
      const progress = elapsed / fallDuration;

      if (progress >= 1) {
        const caught = laneRef.current === currentLane;
        if (caught) {
          activeScore += 1;
          setScore(activeScore);
          setFeedback({ type: 'catch', lane: currentLane, id: packetId });
          if (activeScore > highScoreRef.current) {
            highScoreRef.current = activeScore;
            setHighScore(activeScore);
            saveHighScore(activeScore);
          }
        } else {
          activeLives -= 1;
          setLives(activeLives);
          setFeedback({ type: 'miss', lane: currentLane, id: packetId });
          if (activeLives <= 0) {
            setStatus('gameover');
            return;
          }
        }

        currentLane = pickNextLane(currentLane);
        packetId += 1;
        packetStartedAt = now;
        lastPaint = now;
        setPacket({ lane: currentLane, progress: 0, id: packetId });
      } else if (now - lastPaint >= 24) {
        lastPaint = now;
        setPacket({ lane: currentLane, progress, id: packetId });
      }

      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [status]);

  useEffect(() => {
    if (preview) return undefined;
    const handleWindowKeyDown = (event) => {
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (status !== 'running') {
        // Enter/Spasi di tombol atau tautan lain harus tetap menjalankan tombol itu.
        if (tag === 'BUTTON' || tag === 'A') return;
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          start();
        }
        return;
      }

      if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
        event.preventDefault();
        move(-1);
      } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
        event.preventDefault();
        move(1);
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [move, preview, start, status]);

  const running = status === 'running';
  const moodName = running && feedback ? (feedback.type === 'catch' ? 'kara-gembira' : 'kara-kaget') : status === 'gameover' ? 'kara-sedih' : 'kara-senyum';
  const isRecord = score > 0 && score >= highScore;

  const handleStageTap = (event) => {
    if (!running || preview) return;
    const rect = event.currentTarget.getBoundingClientRect();
    move(event.clientX - rect.left < rect.width / 2 ? -1 : 1);
  };

  const arrow = (delta, label, Icon, atEdge) => (
    <button
      type="button"
      className="mt-key"
      aria-label={label}
      disabled={!running || atEdge}
      onPointerDown={() => move(delta)}
      onClick={(e) => { if (e.detail === 0) move(delta); }}
    >
      <Icon size={20} aria-hidden="true" />
    </button>
  );

  return (
    <section ref={rootRef} tabIndex={-1} aria-label="Mini-game Tangkap Sinyal" className={`ka-wb mt-board motion-keep${feedback?.type === 'miss' && running ? ' is-miss' : ''}`}>
      <div className="ka-wb-surface mt-stage" onPointerDown={handleStageTap}>
        <div className={`mt-lanes${running ? ' is-active' : ''}`} aria-hidden="true">{Array.from({ length: LANE_COUNT }, (_, i) => <span key={i} className={running && i === lane ? 'is-on' : ''} />)}</div>

        {!running && (
          <div className="mt-prompt">
            {status === 'idle' ? (
              <>
                <h2>Tangkap sinyal</h2>
                <p>Sambil menunggu, bantu Kara menangkap sinyal yang jatuh.</p>
              </>
            ) : (
              <>
                <h2>Skor {score}</h2>
                <p>{isRecord ? 'Rekor baru!' : `Rekormu ${highScore}. Coba lagi?`}</p>
              </>
            )}
            <button type="button" className="mt-play" disabled={preview} onClick={start}>{status === 'gameover' ? 'Main lagi' : 'Mulai main'}</button>
            <small className="mt-hint-key">Spasi untuk mulai, panah kiri dan kanan untuk bergerak</small>
            <small className="mt-hint-tap">Ketuk sisi kiri atau kanan papan untuk bergerak</small>
          </div>
        )}

        <div className="mt-field" aria-hidden="true">
          {running ? (
            <span key={packet.id} className="mt-packet" style={{ left: laneCenter(packet.lane), top: `${packet.progress * 100}%` }}>
              <SignalMark color={PACKET_COLORS[packet.id % PACKET_COLORS.length]} />
            </span>
          ) : [0, 4].map((idleLane, idx) => (
            <span key={idleLane} className="mt-packet is-idle" style={{ left: laneCenter(idleLane), top: `${idx ? 74 : 90}%` }}><SignalMark color={PACKET_COLORS[idx]} /></span>
          ))}
          {feedback && running && (
            <span key={`fb-${feedback.id}`} className={`mt-pop is-${feedback.type}`} style={{ left: laneCenter(feedback.lane) }}>{feedback.type === 'catch' ? '+1' : 'Lepas'}</span>
          )}
        </div>
        <img key={feedback?.type === 'catch' && running ? `hop-${feedback.id}` : 'kara'} className={`mt-kara${feedback?.type === 'catch' && running ? ' is-hop' : ''}`} src={`/maskot/05-Ekspresi/${moodName}.svg`} alt="" draggable="false" style={{ left: laneCenter(lane) }} />
      </div>

      <div className="ka-wb-tray mt-tray">
        <div className="mt-stats">
          <span>Skor <b>{score}</b></span>
          <span>Rekor <b>{highScore}</b></span>
          <span className="mt-lives" role="img" aria-label={`Sisa kesempatan ${lives} dari ${MAX_LIVES}`}>
            {Array.from({ length: MAX_LIVES }, (_, i) => <i key={i} className={i < lives ? '' : 'is-lost'} />)}
          </span>
        </div>
        <div className="mt-keys">
          {arrow(-1, 'Gerakkan Kara ke kiri', ChevronLeft, lane === 0)}
          {arrow(1, 'Gerakkan Kara ke kanan', ChevronRight, lane === LANE_COUNT - 1)}
        </div>
      </div>
    </section>
  );
}
