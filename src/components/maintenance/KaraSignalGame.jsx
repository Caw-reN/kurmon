import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Phone, RefreshCw, Shield } from '../ui/publicIconComponents.js';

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

export default function KaraSignalGame({
  title = 'Sistem Sedang Dalam Pemeliharaan',
  message = 'Kami sedang memperbarui layanan. Silakan cek kembali beberapa saat lagi.',
  estimatedEnd = '',
  contactInfo = '',
  appName = 'KG2 School',
  schoolName = 'SMK Karya Guna 2 Bekasi',
  preview = false,
  isChecking = false,
  onCheckStatus,
  onOpenAdmin,
}) {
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
    rootRef.current?.focus();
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
      if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target?.closest?.('dialog[open]')) {
        return;
      }

      if (status !== 'running') {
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
  const padScore = (value) => String(value).padStart(2, '0');

  const handleStageTap = (event) => {
    if (!running || preview) return;
    if (event.target?.closest?.('button')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    move(clickX < rect.width / 2 ? -1 : 1);
  };

  return (
    <section
      ref={rootRef}
      tabIndex={0}
      aria-label={`${title} - Mini-game Sambung Sinyal`}
      className={`kara-fullscreen ${preview ? 'kara-fullscreen-preview' : ''} ${running ? 'kara-is-running' : ''} ${feedback?.type === 'miss' ? 'kara-hit-miss' : ''}`}
      onPointerDown={handleStageTap}
    >
      {/* Full-bleed pixel sky background & stars */}
      <div className="kara-sky-layer" aria-hidden="true">
        <div className="kara-starfield" />
        <div className="kara-pixel-clouds" />
      </div>

      {/* Minimal floating HUD inside the game sky */}
      <div className="kara-hud-bar">
        <div className="kara-hud-stats" aria-live="polite">
          <div className="kara-score-group">
            <span className="kara-hud-label">SKOR</span>
            <span className="kara-hud-value" aria-label={`Skor ${score}`}>{padScore(score)}</span>
          </div>
          <div className="kara-score-group kara-score-hi">
            <span className="kara-hud-label">HI</span>
            <span className="kara-hud-value" aria-label={`Rekor ${highScore}`}>{padScore(highScore)}</span>
          </div>
          <div className="kara-lives" aria-label={`Sisa nyawa ${lives} dari ${MAX_LIVES}`}>
            {Array.from({ length: MAX_LIVES }).map((_, idx) => (
              <span key={idx} className={`kara-life-pip ${idx < lives ? 'is-alive' : 'is-lost'}`} />
            ))}
          </div>
        </div>

        <div className="kara-hud-actions">
          <button
            type="button"
            onClick={onCheckStatus}
            disabled={preview || isChecking}
            aria-busy={isChecking}
            className="kara-hud-btn"
            title="Cek status server"
          >
            <RefreshCw size={14} className={isChecking ? 'motion-safe:animate-spin' : ''} aria-hidden="true" />
            <span className="kara-hud-btn-label">{isChecking ? 'Cek…' : 'Cek status'}</span>
          </button>
          <button
            type="button"
            disabled={preview}
            onClick={onOpenAdmin}
            className="kara-hud-btn kara-hud-btn-admin"
            title="Masuk Admin"
          >
            <Shield size={14} aria-hidden="true" />
            <span className="kara-hud-btn-label">Admin</span>
          </button>
        </div>
      </div>

      {/* Centered playable 5-lane stage over full-bleed sky */}
      <div className="kara-playfield">
        <div className="kara-lane-guides" aria-hidden="true" />

        {/* Idle / Gameover floating overlay inside the sky (disappears during play) */}
        {!running && (
          <div className="kara-overlay">
            {status === 'idle' ? (
              <>
                <p className="kara-status-pill">
                  <span className="kara-status-dot" aria-hidden="true" />
                  <span>PEMELIHARAAN</span>
                </p>
                <h1 id="maintenance-title" className="kara-overlay-title">{title}</h1>
                <p className="kara-overlay-message">{message}</p>
                {(estimatedEnd || contactInfo) && (
                  <div className="kara-overlay-meta">
                    {estimatedEnd && (
                      <span className="kara-meta-chip">
                        <Clock size={13} aria-hidden="true" />
                        <span>{estimatedEnd}</span>
                      </span>
                    )}
                    {contactInfo && (
                      <span className="kara-meta-chip">
                        <Phone size={13} aria-hidden="true" />
                        <span>{contactInfo}</span>
                      </span>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <p className="kara-status-pill kara-status-gameover">
                  <span>SINYAL TERPUTUS</span>
                </p>
                <h1 id="maintenance-title" className="kara-overlay-title">Skor {padScore(score)}</h1>
                <p className="kara-overlay-message">
                  {score >= highScore && score > 0
                    ? `Rekor baru! Kara menangkap ${score} paket sinyal.`
                    : `Kara menangkap ${score} paket sinyal · Rekor ${highScore}.`}
                </p>
              </>
            )}

            <button type="button" className="kara-start-btn" disabled={preview} onClick={start}>
              {status === 'gameover' ? 'Main lagi' : 'Mulai main'}
            </button>
            <p className="kara-overlay-hint">
              <span className="kara-desktop-hint">Tekan Spasi untuk mulai · Panah kiri / kanan untuk bergerak</span>
              <span className="kara-mobile-hint">Ketuk tombol panah atau sisi layar untuk bergerak</span>
            </p>
          </div>
        )}

        {/* Active or idle pixel signal packets */}
        <div className="kara-entities" aria-hidden="true">
          {running ? (
            <span
              key={packet.id}
              className="kara-packet kara-packet-live"
              style={{
                left: laneCenter(packet.lane),
                top: `${8 + packet.progress * 74}%`,
              }}
            />
          ) : (
            [0, 2, 4].map((idleLane, idx) => (
              <span
                key={idleLane}
                className="kara-packet kara-packet-idle"
                style={{
                  left: laneCenter(idleLane),
                  top: `${16 + (idx % 2) * 14}%`,
                }}
              />
            ))
          )}

          {feedback && running && (
            <span
              key={`fb-${feedback.id}`}
              className={`kara-pop ${feedback.type === 'catch' ? 'kara-pop-catch' : 'kara-pop-miss'}`}
              style={{ left: laneCenter(feedback.lane) }}
            >
              {feedback.type === 'catch' ? '+1' : 'MISS'}
            </span>
          )}

          <img
            className={`kara-sprite ${feedback?.type === 'catch' && running ? 'kara-sprite-hop' : ''}`}
            src="/maskot/kara-pixel-maintenance.png"
            alt=""
            width="64"
            height="54"
            style={{ left: laneCenter(lane) }}
          />
        </div>
      </div>

      {/* Full-bleed pixel grass terrain & responsive bottom controls */}
      <div className="kara-ground-band">
        <div className="kara-ground-surface" aria-hidden="true" />
        <div className="kara-ground-dock">
          <div className="kara-controls">
            <button
              type="button"
              className="kara-ctrl-btn"
              aria-label="Gerakkan Kara ke kiri"
              disabled={!running || lane === 0}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (running && lane > 0) move(-1);
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (e.detail === 0 && running && lane > 0) move(-1);
              }}
            >
              <ChevronLeft size={20} aria-hidden="true" />
              <span className="kara-mobile-ctrl-label">Kiri</span>
            </button>
            <button
              type="button"
              className="kara-ctrl-btn"
              aria-label="Gerakkan Kara ke kanan"
              disabled={!running || lane === LANE_COUNT - 1}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (running && lane < LANE_COUNT - 1) move(1);
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (e.detail === 0 && running && lane < LANE_COUNT - 1) move(1);
              }}
            >
              <span className="kara-mobile-ctrl-label">Kanan</span>
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </div>

          <p className="kara-brand-stamp">
            <span>{appName}</span>
            <span aria-hidden="true">·</span>
            <span>{schoolName}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
