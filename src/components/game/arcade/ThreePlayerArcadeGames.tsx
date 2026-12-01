import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Crown, Users, Zap } from 'lucide-react';
import confetti from 'canvas-confetti';
import { MinigameNetworkEvent, RoleplayProfile } from '../../../types/game';
import { MultiplayerClient } from '../../../services/multiplayerClient';

export type ThreePGameKind = 'trigoal' | 'jumpclub';

export interface ThreePSeat {
  id: string;
  name: string;
  color: string;
  isBot: boolean;
  isLocal: boolean;
}

const NPC_POOL: ThreePSeat[] = [
  { id: 'bot_senju', name: 'Senju', color: '#EC4899', isBot: true, isLocal: false },
  { id: 'bot_momo', name: 'Momo', color: '#F59E0B', isBot: true, isLocal: false },
  { id: 'bot_fatima', name: 'Fatima', color: '#10B981', isBot: true, isLocal: false },
];

interface ThreePlayerArcadeGamesProps {
  gameKind: ThreePGameKind;
  localProfile: RoleplayProfile;
  multiplayerClient: MultiplayerClient | null;
  incomingEvent: MinigameNetworkEvent | null;
  matchId: string;
  hostId: string;
  seats: ThreePSeat[];
  onSeatsChange: (next: ThreePSeat[]) => void;
  onHostChange: (id: string) => void;
  onBroadcastInvite: () => void;
  onAwardPoints: (points: number, label: string, emoji: string) => void;
  onPlaySfx: (kind: 'collect' | 'boost' | 'pearl' | 'unlock') => void;
}

export const ThreePlayerArcadeGames: React.FC<ThreePlayerArcadeGamesProps> = ({
  gameKind,
  localProfile,
  multiplayerClient,
  incomingEvent,
  matchId,
  hostId,
  seats,
  onSeatsChange,
  onHostChange,
  onBroadcastInvite,
  onAwardPoints,
  onPlaySfx,
}) => {
  const [phase, setPhase] = useState<'lobby' | 'playing' | 'done'>('lobby');
  const [statusLives, setStatusLives] = useState<number[]>([5, 5, 5]);
  const [winnerName, setWinnerName] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Tri-Goal state: 3 players guard 3 120-degree sectors!
  // Seat 0 = Bottom (center pi/2), Seat 1 = Top-Left (center -5pi/6), Seat 2 = Top-Right (center -pi/6)
  const SECTOR_CENTERS = [Math.PI / 2, -Math.PI * 5 / 6, -Math.PI / 6];
  const SECTOR_COLORS = ['#06B6D4', '#EC4899', '#F59E0B'];

  const triRef = useRef({
    offsets: [0, 0, 0], // normalized [-1..1] along each player's 100-deg arc
    lives: [5, 5, 5],
    pucks: [] as Array<{ x: number; y: number; vx: number; vy: number }>,
    ptrOffset: null as number | null,
    lastSyncAt: 0,
    sparks: [] as Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }>,
  });

  // Jump Club state: 3 runners jumping incoming sweeping laser bars
  const jumpRef = useRef({
    ys: [0, 0, 0],
    vys: [0, 0, 0],
    lives: [3, 3, 3],
    invuln: [0, 0, 0],
    jumpQueued: false,
    bars: [] as Array<{ x: number; h: number; w: number; speed: number; gold: boolean; high: boolean }>,
    lastSyncAt: 0,
  });

  const seatsRef = useRef(seats);
  seatsRef.current = seats;

  const resetAll = useCallback((kind: ThreePGameKind, activeSeats: ThreePSeat[]) => {
    const t = triRef.current;
    t.offsets = [0, 0, 0];
    t.lives = [5, 5, 5];
    t.pucks = [
      { x: 175, y: 175, vx: 2.3, vy: -2.6 },
      { x: 165, y: 185, vx: -2.5, vy: 2.2 },
    ];
    t.ptrOffset = null;
    t.sparks = [];

    const j = jumpRef.current;
    j.ys = [0, 0, 0];
    j.vys = [0, 0, 0];
    j.lives = [3, 3, 3];
    j.invuln = [0, 0, 0];
    j.jumpQueued = false;
    j.bars = [{ x: 460, h: 24, w: 16, speed: 3.4, gold: false, high: false }];

    setStatusLives(kind === 'trigoal' ? [5, 5, 5] : [3, 3, 3]);
    setWinnerName('');
    onSeatsChange(activeSeats);
  }, [onSeatsChange]);

  useEffect(() => {
    setPhase('lobby');
  }, [gameKind]);

  // Network router for 3P realtime games
  useEffect(() => {
    if (!incomingEvent || incomingEvent.gameMode !== '3p' || incomingEvent.matchId !== matchId) return;
    if (incomingEvent.senderId === localProfile.id) return;

    if (incomingEvent.type === 'mg_start') {
      const raw = Array.isArray(incomingEvent.payload?.seats)
        ? (incomingEvent.payload.seats as ThreePSeat[])
        : seatsRef.current;
      const mapped = raw.map(s => ({ ...s, isLocal: s.id === localProfile.id }));
      onHostChange(String(incomingEvent.payload?.hostId || incomingEvent.senderId));
      resetAll(gameKind, mapped);
      setPhase('playing');
    } else if (incomingEvent.type === 'mg_progress') {
      const p = incomingEvent.payload || {};
      const seatIdx = seatsRef.current.findIndex(s => s.id === incomingEvent.senderId);
      if (typeof p.offset === 'number' && seatIdx >= 0) {
        triRef.current.offsets[seatIdx] = p.offset;
      }
      if (Array.isArray(p.pucks)) triRef.current.pucks = p.pucks as any;
      if (Array.isArray(p.lives)) {
        triRef.current.lives = p.lives as number[];
        jumpRef.current.lives = p.lives as number[];
        setStatusLives(p.lives as number[]);
      }
      if (typeof p.jy === 'number' && seatIdx >= 0) {
        jumpRef.current.ys[seatIdx] = p.jy;
      }
      if (Array.isArray(p.bars)) {
        jumpRef.current.bars = p.bars as any;
      }
    } else if (incomingEvent.type === 'mg_finish') {
      setWinnerName(String(incomingEvent.payload?.winnerName || 'Champion'));
      setPhase('done');
    }
  }, [incomingEvent, matchId, localProfile.id, gameKind, resetAll, onHostChange]);

  const launchMatch = () => {
    const filled = [...seats];
    let bIdx = 0;
    while (filled.length < 3 && bIdx < NPC_POOL.length) {
      const bot = NPC_POOL[bIdx++];
      if (!filled.some(s => s.name === bot.name)) filled.push(bot);
    }
    onHostChange(localProfile.id);
    resetAll(gameKind, filled);
    setPhase('playing');
    onPlaySfx('unlock');

    multiplayerClient?.sendMinigameEvent({
      type: 'mg_start',
      gameMode: '3p',
      matchId,
      payload: { seats: filled, hostId: localProfile.id },
    });
  };

  // =========================================================================
  // GAME 1: 3P TRI-GOAL AIR STRIKER
  // =========================================================================
  useEffect(() => {
    if (gameKind !== 'trigoal' || phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;   // 350
    const H = canvas.height;  // 350
    const CX = W / 2;
    const CY = H / 2;
    const R = 148;
    const GOAL_HALF_ARC = 0.42; // ~48 deg goal opening per 120 deg sector
    const PADDLE_DIST = R - 18;
    const PADDLE_R = 17;
    const PUCK_R = 10;
    const keys: Record<string, boolean> = {};
    let rafId = 0;
    let stopped = false;

    const myIdx = Math.max(0, seatsRef.current.findIndex(s => s.isLocal));
    const isAuth = hostId === localProfile.id;

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['a', 'd', 'arrowleft', 'arrowright', 'j', 'l'].includes(k)) {
        e.preventDefault();
        keys[k] = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const endTri = (winIdx: number) => {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(rafId);
      const winSeat = seatsRef.current[winIdx];
      const name = winSeat?.name || 'Winner';
      setWinnerName(name);
      setPhase('done');
      const localWon = winIdx === myIdx;
      const xp = localWon ? 220 : 80;
      onAwardPoints(xp, localWon ? `TRI-GOAL CHAMPION: +${xp} XP` : `TRI-GOAL FINISHED: +${xp} XP`, localWon ? '👑' : '⚽');
      onPlaySfx('pearl');
      if (localWon) confetti({ particleCount: 75, spread: 70, origin: { y: 0.7 } });
      if (isAuth) {
        multiplayerClient?.sendMinigameEvent({
          type: 'mg_finish',
          gameMode: '3p',
          matchId,
          payload: { winnerName: name },
        });
      }
    };

    const getPaddlePos = (idx: number, offset: number) => {
      // Smooth curved patrol along each sector's inner arc
      const ang = SECTOR_CENTERS[idx] + offset * 0.56;
      return {
        x: CX + Math.cos(ang) * PADDLE_DIST,
        y: CY + Math.sin(ang) * PADDLE_DIST,
      };
    };

    const angleDiff = (a: number, b: number) => {
      let d = a - b;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return d;
    };

    const loop = () => {
      if (stopped) return;
      const st = triRef.current;
      const now = Date.now();
      const curSeats = seatsRef.current;

      // Move local paddle cleanly left/right
      if (st.ptrOffset !== null) {
        st.offsets[myIdx] += (st.ptrOffset - st.offsets[myIdx]) * 0.4;
      } else {
        let dir = 0;
        if (keys['a'] || keys['arrowleft']) dir -= 1;
        if (keys['d'] || keys['arrowright']) dir += 1;
        st.offsets[myIdx] += dir * 0.065;
      }
      st.offsets[myIdx] = Math.max(-1, Math.min(1, st.offsets[myIdx]));

      // Same-device optional P2 helper [J/L] if Seat 1 is bot
      if (curSeats[1]?.isBot && (keys['j'] || keys['l'])) {
        st.offsets[1] = Math.max(-1, Math.min(1, st.offsets[1] + (keys['l'] ? 0.065 : -0.065)));
      }

      // Smart AI Keepers for empty/bot seats
      if (isAuth) {
        [0, 1, 2].forEach(idx => {
          if (idx === myIdx || !curSeats[idx]?.isBot || st.lives[idx] <= 0) return;
          const nearestPuck = [...st.pucks].sort((pA, pB) => {
            const dA = Math.abs(angleDiff(Math.atan2(pA.y - CY, pA.x - CX), SECTOR_CENTERS[idx]));
            const dB = Math.abs(angleDiff(Math.atan2(pB.y - CY, pB.x - CX), SECTOR_CENTERS[idx]));
            return dA - dB;
          })[0];
          if (nearestPuck) {
            const puckAng = Math.atan2(nearestPuck.y - CY, nearestPuck.x - CX);
            const rel = Math.max(-1, Math.min(1, angleDiff(puckAng, SECTOR_CENTERS[idx]) / 0.56));
            st.offsets[idx] += Math.max(-0.048, Math.min(0.048, (rel - st.offsets[idx]) * 0.25));
          }
        });
      }

      // Authoritative Puck Physics
      if (isAuth) {
        for (let pi = 0; pi < st.pucks.length; pi++) {
          const pk = st.pucks[pi];
          pk.x += pk.vx;
          pk.y += pk.vy;

          // Keep steady lively speed
          const spd = Math.hypot(pk.vx, pk.vy);
          if (spd < 2.8) { pk.vx *= 1.04; pk.vy *= 1.04; }
          if (spd > 6.4) { pk.vx = (pk.vx / spd) * 6.4; pk.vy = (pk.vy / spd) * 6.4; }

          // Paddle Collisions
          [0, 1, 2].forEach(idx => {
            if (st.lives[idx] <= 0) return;
            const pd = getPaddlePos(idx, st.offsets[idx]);
            const dx = pk.x - pd.x;
            const dy = pk.y - pd.y;
            const d = Math.hypot(dx, dy);
            if (d > 0 && d < PADDLE_R + PUCK_R) {
              const nx = dx / d;
              const ny = dy / d;
              pk.x = pd.x + nx * (PADDLE_R + PUCK_R + 1);
              pk.y = pd.y + ny * (PADDLE_R + PUCK_R + 1);
              const dot = pk.vx * nx + pk.vy * ny;
              if (dot < 0) {
                pk.vx -= 2.02 * dot * nx;
                pk.vy -= 2.02 * dot * ny;
              }
              onPlaySfx('boost');
              for (let k = 0; k < 5; k++) {
                st.sparks.push({ x: pk.x, y: pk.y, vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4, life: 14, color: SECTOR_COLORS[idx] });
              }
            }
          });

          // Circular Rim & 3-Goal Check
          const rx = pk.x - CX;
          const ry = pk.y - CY;
          const rDist = Math.hypot(rx, ry);
          if (rDist > R - PUCK_R) {
            const hitAngle = Math.atan2(ry, rx);
            let scoredAgainst = -1;
            [0, 1, 2].forEach(idx => {
              if (st.lives[idx] > 0 && Math.abs(angleDiff(hitAngle, SECTOR_CENTERS[idx])) < GOAL_HALF_ARC) {
                scoredAgainst = idx;
              }
            });

            if (scoredAgainst >= 0) {
              st.lives[scoredAgainst] = Math.max(0, st.lives[scoredAgainst] - 1);
              setStatusLives([...st.lives]);
              onPlaySfx('collect');
              for (let k = 0; k < 10; k++) {
                st.sparks.push({ x: pk.x, y: pk.y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, life: 18, color: '#EF4444' });
              }
              pk.x = CX; pk.y = CY;
              const launchAng = Math.random() * Math.PI * 2;
              pk.vx = Math.cos(launchAng) * 3.3;
              pk.vy = Math.sin(launchAng) * 3.3;

              const aliveIdxs = [0, 1, 2].filter(i => st.lives[i] > 0);
              if (aliveIdxs.length <= 1) {
                endTri(aliveIdxs[0] ?? 0);
                return;
              }
            } else {
              // Reflect cleanly off solid outer wall segment!
              const nx = rx / rDist;
              const ny = ry / rDist;
              pk.x = CX + nx * (R - PUCK_R - 1);
              pk.y = CY + ny * (R - PUCK_R - 1);
              const dot = pk.vx * nx + pk.vy * ny;
              if (dot > 0) {
                pk.vx -= 2 * dot * nx;
                pk.vy -= 2 * dot * ny;
              }
            }
          }
        }
      }

      // Network Sync (~22 Hz)
      if (now - st.lastSyncAt > 45) {
        st.lastSyncAt = now;
        multiplayerClient?.sendMinigameEvent({
          type: 'mg_progress',
          gameMode: '3p',
          matchId,
          payload: isAuth
            ? {
                offset: Number(st.offsets[myIdx].toFixed(2)),
                pucks: st.pucks.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), vx: Number(p.vx.toFixed(1)), vy: Number(p.vy.toFixed(1)) })),
                lives: st.lives,
              }
            : { offset: Number(st.offsets[myIdx].toFixed(2)) },
        });
      }

      // Render Tri-Goal Rink
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(CX, CY, R, 0, Math.PI * 2);
      ctx.fill();

      // Solid white rim + 3 glowing Colored Goal Zones
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(CX, CY, R, 0, Math.PI * 2);
      ctx.stroke();

      [0, 1, 2].forEach(idx => {
        ctx.strokeStyle = st.lives[idx] > 0 ? SECTOR_COLORS[idx] : '#334155';
        ctx.lineWidth = st.lives[idx] > 0 ? 10 : 5;
        ctx.beginPath();
        ctx.arc(CX, CY, R, SECTOR_CENTERS[idx] - GOAL_HALF_ARC, SECTOR_CENTERS[idx] + GOAL_HALF_ARC);
        ctx.stroke();
      });

      // Center logo circle
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(CX, CY, 34, 0, Math.PI * 2);
      ctx.stroke();

      // Draw Paddles + Player Labels
      [0, 1, 2].forEach(idx => {
        if (st.lives[idx] <= 0) return;
        const pd = getPaddlePos(idx, st.offsets[idx]);
        ctx.fillStyle = SECTOR_COLORS[idx];
        ctx.strokeStyle = idx === myIdx ? '#FFFFFF' : '#111827';
        ctx.lineWidth = idx === myIdx ? 4 : 3;
        ctx.beginPath();
        ctx.arc(pd.x, pd.y, PADDLE_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      // Draw Pucks
      st.pucks.forEach(pk => {
        ctx.fillStyle = '#FDE047';
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, PUCK_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      // Draw Sparks
      for (let i = st.sparks.length - 1; i >= 0; i--) {
        const sp = st.sparks[i];
        sp.x += sp.vx; sp.y += sp.vy; sp.life--;
        if (sp.life <= 0) { st.sparks.splice(i, 1); continue; }
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = sp.life / 18;
        ctx.fillRect(sp.x - 2, sp.y - 2, 5, 5);
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [gameKind, phase, hostId, localProfile.id, multiplayerClient, matchId, onAwardPoints, onPlaySfx]);

  // =========================================================================
  // GAME 2: 3P NEON LASER JUMP CLUB (1-Tap Survival!)
  // =========================================================================
  useEffect(() => {
    if (gameKind !== 'jumpclub' || phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;   // 440
    const H = canvas.height;  // 260
    const FLOOR_Y = H - 36;
    const PLAYER_XS = [80, 145, 210];
    const COLORS = ['#06B6D4', '#EC4899', '#F59E0B'];
    let tick = 0;
    let rafId = 0;
    let stopped = false;

    const myIdx = Math.max(0, seatsRef.current.findIndex(s => s.isLocal));
    const isAuth = hostId === localProfile.id;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        e.preventDefault();
        jumpRef.current.jumpQueued = true;
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const endClub = (winIdx: number) => {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(rafId);
      const winName = seatsRef.current[winIdx]?.name || 'Champion';
      setWinnerName(winName);
      setPhase('done');
      const localWon = winIdx === myIdx;
      const xp = localWon ? 220 : 80;
      onAwardPoints(xp, localWon ? `JUMP CLUB CROWN: +${xp} XP` : `JUMP CLUB GG: +${xp} XP`, localWon ? '👑' : '🚧');
      onPlaySfx('pearl');
      if (localWon) confetti({ particleCount: 75, spread: 70, origin: { y: 0.7 } });
      if (isAuth) {
        multiplayerClient?.sendMinigameEvent({
          type: 'mg_finish',
          gameMode: '3p',
          matchId,
          payload: { winnerName: winName },
        });
      }
    };

    const loop = () => {
      if (stopped) return;
      tick++;
      const now = Date.now();
      const j = jumpRef.current;
      const curSeats = seatsRef.current;

      // Local Jump trigger
      if (j.jumpQueued) {
        j.jumpQueued = false;
        if (j.lives[myIdx] > 0 && j.ys[myIdx] >= -2) {
          j.vys[myIdx] = -9.8;
          onPlaySfx('boost');
        }
      }

      // Smart jumping AI for Bot seats
      if (isAuth) {
        [0, 1, 2].forEach(idx => {
          if (idx === myIdx || !curSeats[idx]?.isBot || j.lives[idx] <= 0) return;
          const approaching = j.bars.find(b => !b.high && b.x > PLAYER_XS[idx] && b.x - PLAYER_XS[idx] < b.speed * 13);
          if (approaching && j.ys[idx] >= -2 && Math.random() < 0.75) {
            j.vys[idx] = -9.6;
          }
        });
      }

      // Vertical Gravity & Floor clamping
      [0, 1, 2].forEach(idx => {
        if (j.lives[idx] <= 0) return;
        j.vys[idx] += 0.52;
        j.ys[idx] += j.vys[idx];
        if (j.ys[idx] > 0) {
          j.ys[idx] = 0;
          j.vys[idx] = 0;
        }
      });

      // Spawn & move neon bars on Host
      if (isAuth) {
        const spawnPeriod = Math.max(48, Math.floor(88 - tick * 0.025));
        if (tick % spawnPeriod === 0) {
          const isHigh = Math.random() < 0.25;
          j.bars.push({
            x: W + 24,
            w: 16,
            h: isHigh ? 24 : 22 + Math.random() * 14,
            speed: Math.min(6.8, 3.4 + tick * 0.0022),
            gold: isHigh,
            high: isHigh,
          });
        }

        for (let bi = j.bars.length - 1; bi >= 0; bi--) {
          const b = j.bars[bi];
          b.x -= b.speed;
          if (b.x < -30) { j.bars.splice(bi, 1); continue; }

          // Check hit per player
          [0, 1, 2].forEach(idx => {
            if (j.lives[idx] <= 0 || now < j.invuln[idx]) return;
            const px = PLAYER_XS[idx];
            const py = FLOOR_Y + j.ys[idx];
            const barTop = b.high ? FLOOR_Y - 56 : FLOOR_Y - b.h;
            const barBottom = b.high ? FLOOR_Y - 34 : FLOOR_Y;

            const overlapX = Math.abs(b.x - px) < 15;
            const overlapY = py > barTop + 2 && py - 28 < barBottom;
            if (overlapX && overlapY) {
              j.lives[idx] -= 1;
              j.invuln[idx] = now + 900;
              setStatusLives([...j.lives]);
              onPlaySfx('collect');
              const aliveIdxs = [0, 1, 2].filter(i => j.lives[i] > 0);
              if (aliveIdxs.length <= 1) {
                endClub(aliveIdxs[0] ?? 0);
              }
            }
          });
        }
      }

      // Sync Online (~22 Hz)
      if (now - j.lastSyncAt > 45) {
        j.lastSyncAt = now;
        multiplayerClient?.sendMinigameEvent({
          type: 'mg_progress',
          gameMode: '3p',
          matchId,
          payload: isAuth
            ? { jy: Math.round(j.ys[myIdx]), lives: j.lives, bars: j.bars.slice(0, 4) }
            : { jy: Math.round(j.ys[myIdx]) },
        });
      }

      // Render Neon Laser Runway
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
      ctx.strokeStyle = '#EC4899';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, FLOOR_Y); ctx.lineTo(W, FLOOR_Y); ctx.stroke();

      // Draw Sweep Bars
      j.bars.forEach(b => {
        ctx.fillStyle = b.high ? '#FBBF24' : '#EF4444';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        const top = b.high ? FLOOR_Y - 56 : FLOOR_Y - b.h;
        ctx.fillRect(b.x - b.w / 2, top, b.w, b.h);
        ctx.strokeRect(b.x - b.w / 2, top, b.w, b.h);
      });

      // Draw 3 Explorers
      [0, 1, 2].forEach(idx => {
        if (j.lives[idx] <= 0) return;
        if (now < j.invuln[idx] && tick % 6 < 3) return;
        const px = PLAYER_XS[idx];
        const py = FLOOR_Y + j.ys[idx];
        ctx.fillStyle = COLORS[idx];
        ctx.strokeStyle = idx === myIdx ? '#FFFFFF' : '#111827';
        ctx.lineWidth = 3;
        ctx.fillRect(px - 11, py - 28, 22, 28);
        ctx.strokeRect(px - 11, py - 28, 22, 28);
        ctx.fillStyle = '#FCD34D';
        ctx.beginPath(); ctx.arc(px, py - 35, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(curSeats[idx]?.name.slice(0, 6) || `P${idx + 1}`, px, py - 48);
      });

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [gameKind, phase, hostId, localProfile.id, multiplayerClient, matchId, onAwardPoints, onPlaySfx]);

  const handleTriPointer = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const normX = ((clientX - rect.left) / rect.width) * 2 - 1; // [-1..1]
    // Invert X on Bottom Sector (center PI/2 -> clockwise angle increases LEFT!)
    triRef.current.ptrOffset = Math.max(-1, Math.min(1, -normX));
  };

  return (
    <div className="space-y-2.5">
      {phase === 'lobby' && (
        <div className="space-y-3 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl p-3.5 shadow-[2.5px_2.5px_0px_#111827]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-black text-sm sm:text-base text-[#111827] dark:text-white">
                {gameKind === 'trigoal' ? '⚽ 3-Way Tri-Goal Air Hockey' : '🚧 3-Player Neon Jump Club'}
              </h3>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {gameKind === 'trigoal'
                  ? 'Slide left/right to guard your colored goal arc with 2 flying pucks!'
                  : '1-Tap JUMP [Space / Tap] over sweeping red lasers! Last survivor wins!'}
              </p>
            </div>
            <button
              type="button"
              onClick={onBroadcastInvite}
              className="px-3 py-1.5 bg-[#EC4899] text-white border-2 border-[#111827] rounded-xl shadow-[2px_2px_0px_#111827] font-mono font-black text-[10px] uppercase flex-shrink-0 min-h-[40px]"
            >
              <Users className="w-3.5 h-3.5 inline mr-1" />
              Invite
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map(idx => {
              const seat = seats[idx];
              return (
                <div
                  key={idx}
                  className="p-2 bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#475569] rounded-xl text-center"
                >
                  <div className="text-[9px] font-mono font-black" style={{ color: SECTOR_COLORS[idx] }}>
                    GOAL {idx + 1}
                  </div>
                  {seat ? (
                    <>
                      <div className="w-6 h-6 rounded-full border-2 border-[#111827] mx-auto my-1" style={{ backgroundColor: seat.color }} />
                      <div className="font-display font-black text-xs text-[#111827] dark:text-white truncate">{seat.name}</div>
                    </>
                  ) : (
                    <div className="py-1.5 text-[10px] font-mono text-slate-400">Open (AI Fill)</div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={launchMatch}
            className="w-full py-3 bg-[#FBBF24] hover:bg-amber-300 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] font-display font-black text-sm uppercase flex items-center justify-center gap-2 min-h-[48px]"
          >
            <Crown className="w-4 h-4" />
            <span>{seats.length === 3 ? 'Start 3P Match!' : 'Fill Seats with Keepers & Play (3P)'}</span>
          </button>
        </div>
      )}

      {phase !== 'lobby' && (
        <div className="flex flex-col items-center gap-2">
          {/* 3-Seat Live Lives Header */}
          <div className="w-full grid grid-cols-3 gap-1.5">
            {seats.slice(0, 3).map((s, idx) => (
              <div
                key={s.id}
                className="p-1.5 rounded-xl border-2 border-[#111827] bg-white dark:bg-[#162033] text-center"
              >
                <div className="text-[10px] font-display font-black truncate" style={{ color: SECTOR_COLORS[idx] }}>
                  {s.name}
                </div>
                <div className="text-xs leading-tight mt-0.5">
                  {statusLives[idx] > 0 ? '❤️'.repeat(statusLives[idx]) : '💀 OUT'}
                </div>
              </div>
            ))}
          </div>

          <canvas
            ref={canvasRef}
            width={gameKind === 'trigoal' ? 350 : 440}
            height={gameKind === 'trigoal' ? 350 : 260}
            onPointerDown={(e) => {
              if (gameKind === 'trigoal') handleTriPointer(e.clientX);
              else jumpRef.current.jumpQueued = true;
            }}
            onPointerMove={(e) => {
              if (gameKind === 'trigoal' && (e.buttons > 0 || e.pointerType === 'mouse' || e.pointerType === 'touch')) {
                handleTriPointer(e.clientX);
              }
            }}
            onPointerUp={() => { triRef.current.ptrOffset = null; }}
            onTouchStart={(e) => {
              e.preventDefault();
              if (gameKind === 'trigoal' && e.touches[0]) handleTriPointer(e.touches[0].clientX);
              else jumpRef.current.jumpQueued = true;
            }}
            onTouchMove={(e) => {
              e.preventDefault();
              if (gameKind === 'trigoal' && e.touches[0]) handleTriPointer(e.touches[0].clientX);
            }}
            className={`w-full ${
              gameKind === 'trigoal' ? 'max-w-[350px]' : 'max-w-[440px]'
            } rounded-2xl border-[2.5px] border-[#111827] shadow-[4px_4px_0px_#111827] touch-none select-none cursor-pointer`}
          />

          {phase === 'playing' && (
            <div className="w-full max-w-[440px] flex items-center justify-between gap-2 text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300">
              {gameKind === 'trigoal' ? (
                <span className="w-full text-center">Slide finger/mouse OR press A / D (Arrows) to guard bottom goal!</span>
              ) : (
                <button
                  type="button"
                  onClick={() => { jumpRef.current.jumpQueued = true; }}
                  className="w-full py-3 bg-[#EC4899] active:scale-95 text-white border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] font-display font-black text-sm uppercase min-h-[48px]"
                >
                  <Zap className="w-4 h-4 inline mr-1" />
                  JUMP OVER LASER! [SPACE]
                </button>
              )}
            </div>
          )}

          {phase === 'done' && (
            <div className="w-full max-w-[440px] bg-[#FEF3C7] dark:bg-[#1E293B] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-3 text-center space-y-2 shadow-[3px_3px_0px_#111827]">
              <div className="font-display font-black text-base text-[#111827] dark:text-white">
                👑 {winnerName} WINS THE 3P CROWN!
              </div>
              <button
                type="button"
                onClick={() => setPhase('lobby')}
                className="px-4 py-2 bg-[#EC4899] text-white border-2 border-[#111827] rounded-xl font-display font-black text-xs uppercase min-h-[44px]"
              >
                Back to 3P Lobby
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
