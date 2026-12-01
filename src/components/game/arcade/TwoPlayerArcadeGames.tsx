import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Bot, Keyboard, Users } from 'lucide-react';
import confetti from 'canvas-confetti';
import { MinigameNetworkEvent, RemotePlayer, RoleplayProfile } from '../../../types/game';
import { MultiplayerClient } from '../../../services/multiplayerClient';

export type TwoPGameKind = 'hockey' | 'pong';
export type TwoPSubMode = 'bot' | 'local-2p' | 'online';

interface TwoPlayerArcadeGamesProps {
  gameKind: TwoPGameKind;
  localProfile: RoleplayProfile;
  livePlayers: RemotePlayer[];
  multiplayerClient: MultiplayerClient | null;
  incomingEvent: MinigameNetworkEvent | null;
  matchId: string;
  hostId: string;
  remotePlayer: { id: string; name: string; color: string } | null;
  subMode: TwoPSubMode;
  onSubModeChange: (m: TwoPSubMode) => void;
  onBroadcastInvite: () => void;
  onAwardPoints: (points: number, label: string, emoji: string) => void;
  onPlaySfx: (kind: 'collect' | 'boost' | 'pearl' | 'unlock') => void;
}

export const TwoPlayerArcadeGames: React.FC<TwoPlayerArcadeGamesProps> = ({
  gameKind,
  localProfile,
  livePlayers,
  multiplayerClient,
  incomingEvent,
  matchId,
  hostId,
  remotePlayer,
  subMode,
  onSubModeChange,
  onBroadcastInvite,
  onAwardPoints,
  onPlaySfx,
}) => {
  const [phase, setPhase] = useState<'lobby' | 'playing' | 'done'>('lobby');
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [winner, setWinner] = useState<0 | 1 | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Unified physics state covering both vertical Air Hockey (340x420) & horizontal Pong (440x280)
  const physRef = useRef({
    p1x: 170, p1y: 350, p1Vx: 0, p1Vy: 0, p1WideUntil: 0,
    p2x: 170, p2y: 70,  p2Vx: 0, p2Vy: 0, p2WideUntil: 0,
    bx: 170,  by: 210,  bvx: 2.3, bvy: 3.1,
    s1: 0, s2: 0,
    p1Ptr: null as { x: number; y: number } | null,
    p2Ptr: null as { x: number; y: number } | null,
    flashUntil: 0,
    lastSyncAt: 0,
    sparks: [] as Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }>,
    powerOrb: { x: 220, y: 140, active: false, spawnAt: 0 },
  });

  const resetState = useCallback((kind: TwoPGameKind) => {
    const st = physRef.current;
    if (kind === 'hockey') {
      st.p1x = 170; st.p1y = 350; st.p2x = 170; st.p2y = 70;
      st.bx = 170; st.by = 210;
      st.bvx = (Math.random() > 0.5 ? 1 : -1) * 2.4;
      st.bvy = (Math.random() > 0.5 ? 1 : -1) * 3.0;
    } else {
      st.p1x = 24; st.p1y = 140; st.p2x = 416; st.p2y = 140;
      st.bx = 220; st.by = 140;
      st.bvx = (Math.random() > 0.5 ? 1 : -1) * 4.0;
      st.bvy = (Math.random() > 0.5 ? 1 : -1) * 2.2;
    }
    st.p1Vx = 0; st.p1Vy = 0; st.p2Vx = 0; st.p2Vy = 0;
    st.p1WideUntil = 0; st.p2WideUntil = 0;
    st.s1 = 0; st.s2 = 0;
    st.p1Ptr = null; st.p2Ptr = null;
    st.sparks = [];
    st.powerOrb = { x: 220, y: 70 + Math.random() * 140, active: false, spawnAt: Date.now() + 3500 };
    setScores([0, 0]);
    setWinner(null);
  }, []);

  useEffect(() => {
    setPhase('lobby');
    resetState(gameKind);
  }, [gameKind, resetState]);

  // Network updates for 2P physics
  useEffect(() => {
    if (!incomingEvent || incomingEvent.gameMode !== '2p' || incomingEvent.matchId !== matchId) return;
    if (incomingEvent.senderId === localProfile.id) return;

    if (incomingEvent.type === 'mg_start') {
      onSubModeChange('online');
      resetState(gameKind);
      setPhase('playing');
    } else if (incomingEvent.type === 'mg_progress') {
      const p = incomingEvent.payload || {};
      const st = physRef.current;
      if (typeof p.p2x === 'number' && typeof p.p2y === 'number') {
        st.p2x = p.p2x; st.p2y = p.p2y;
      } else if (typeof p.px === 'number' && typeof p.py === 'number') {
        st.bx = p.px; st.by = p.py;
        if (typeof p.p1x === 'number') st.p1x = p.p1x;
        if (typeof p.p1y === 'number') st.p1y = p.p1y;
        if (typeof p.s1 === 'number' && typeof p.s2 === 'number') {
          st.s1 = p.s1; st.s2 = p.s2;
          setScores([p.s1, p.s2]);
        }
      }
    } else if (incomingEvent.type === 'mg_finish') {
      const winIdx = incomingEvent.payload?.winnerIdx === 0 ? 0 : 1;
      setWinner(winIdx);
      setPhase('done');
    }
  }, [incomingEvent, matchId, localProfile.id, gameKind, resetState, onSubModeChange]);

  // =========================================================================
  // UNIFIED 60 FPS LOOP FOR AIR HOCKEY & TURBO PONG
  // =========================================================================
  useEffect(() => {
    if (phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const keys: Record<string, boolean> = {};
    let rafId = 0;
    let ended = false;
    const isAuth = subMode !== 'online' || hostId === localProfile.id;
    const isGuest = subMode === 'online' && hostId !== localProfile.id;

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
        e.preventDefault();
        keys[k] = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const addSparks = (x: number, y: number, color: string) => {
      for (let i = 0; i < 8; i++) {
        physRef.current.sparks.push({
          x, y,
          vx: (Math.random() - 0.5) * 5,
          vy: (Math.random() - 0.5) * 5,
          life: 16,
          color,
        });
      }
    };

    const endMatch = (winIdx: 0 | 1) => {
      if (ended) return;
      ended = true;
      cancelAnimationFrame(rafId);
      setWinner(winIdx);
      setPhase('done');
      const localWon = subMode === 'online' ? (winIdx === 0 && !isGuest) || (winIdx === 1 && isGuest) : winIdx === 0;
      const xp = localWon ? 160 : 60;
      onAwardPoints(xp, localWon ? `2P VICTORY: +${xp} XP` : `2P MATCH GG: +${xp} XP`, localWon ? '🏆' : '⚡');
      onPlaySfx('pearl');
      if (localWon) confetti({ particleCount: 70, spread: 65, origin: { y: 0.7 } });
      if (subMode === 'online' && isAuth) {
        multiplayerClient?.sendMinigameEvent({
          type: 'mg_finish',
          gameMode: '2p',
          matchId,
          payload: { winnerIdx: winIdx },
        });
      }
    };

    const loop = () => {
      if (ended) return;
      const st = physRef.current;
      const now = Date.now();

      if (gameKind === 'hockey') {
        const PR = 22, BR = 13, GH = 56;
        const old1x = st.p1x, old1y = st.p1y, old2x = st.p2x, old2y = st.p2y;

        if (!isGuest) {
          if (st.p1Ptr) { st.p1x += (st.p1Ptr.x - st.p1x) * 0.44; st.p1y += (st.p1Ptr.y - st.p1y) * 0.44; }
          else {
            if (keys['a']) st.p1x -= 5.6; if (keys['d']) st.p1x += 5.6;
            if (keys['w']) st.p1y -= 5.6; if (keys['s']) st.p1y += 5.6;
            if (subMode !== 'local-2p') {
              if (keys['arrowleft']) st.p1x -= 5.6; if (keys['arrowright']) st.p1x += 5.6;
              if (keys['arrowup']) st.p1y -= 5.6; if (keys['arrowdown']) st.p1y += 5.6;
            }
          }
          st.p1x = Math.max(PR + 4, Math.min(W - PR - 4, st.p1x));
          st.p1y = Math.max(H / 2 + PR + 2, Math.min(H - PR - 6, st.p1y));
        } else {
          if (st.p2Ptr) { st.p2x += (st.p2Ptr.x - st.p2x) * 0.44; st.p2y += (st.p2Ptr.y - st.p2y) * 0.44; }
          else {
            if (keys['a'] || keys['arrowleft']) st.p2x -= 5.6;
            if (keys['d'] || keys['arrowright']) st.p2x += 5.6;
            if (keys['w'] || keys['arrowup']) st.p2y -= 5.6;
            if (keys['s'] || keys['arrowdown']) st.p2y += 5.6;
          }
          st.p2x = Math.max(PR + 4, Math.min(W - PR - 4, st.p2x));
          st.p2y = Math.max(PR + 6, Math.min(H / 2 - PR - 2, st.p2y));
        }

        if (subMode === 'local-2p') {
          if (st.p2Ptr) { st.p2x += (st.p2Ptr.x - st.p2x) * 0.44; st.p2y += (st.p2Ptr.y - st.p2y) * 0.44; }
          else {
            if (keys['arrowleft']) st.p2x -= 5.6; if (keys['arrowright']) st.p2x += 5.6;
            if (keys['arrowup']) st.p2y -= 5.6; if (keys['arrowdown']) st.p2y += 5.6;
          }
          st.p2x = Math.max(PR + 4, Math.min(W - PR - 4, st.p2x));
          st.p2y = Math.max(PR + 6, Math.min(H / 2 - PR - 2, st.p2y));
        } else if (subMode === 'bot') {
          const tx = Math.max(PR + 10, Math.min(W - PR - 10, st.bx));
          const ty = st.by < H / 2 - 12 ? Math.min(H / 2 - PR - 8, st.by - 12) : 58;
          st.p2x += Math.max(-4.3, Math.min(4.3, (tx - st.p2x) * 0.24));
          st.p2y += Math.max(-4.0, Math.min(4.0, (ty - st.p2y) * 0.22));
        }
        st.p1Vx = st.p1x - old1x; st.p1Vy = st.p1y - old1y;
        st.p2Vx = st.p2x - old2x; st.p2Vy = st.p2y - old2y;

        if (isAuth) {
          st.bx += st.bvx; st.by += st.bvy;
          st.bvx *= 0.996; st.bvy *= 0.996;
          if (Math.hypot(st.bvx, st.bvy) < 2.2) { st.bvx *= 1.03; st.bvy *= 1.03; }
          if (st.bx < BR + 4) { st.bx = BR + 4; st.bvx = Math.abs(st.bvx); addSparks(st.bx, st.by, '#FBBF24'); }
          if (st.bx > W - BR - 4) { st.bx = W - BR - 4; st.bvx = -Math.abs(st.bvx); addSparks(st.bx, st.by, '#FBBF24'); }

          const inGoal = Math.abs(st.bx - W / 2) < GH;
          if (st.by < BR + 4) {
            if (inGoal) {
              st.s1++; setScores([st.s1, st.s2]); st.flashUntil = now + 380; onPlaySfx('collect');
              addSparks(st.bx, 12, '#06B6D4');
              if (st.s1 >= 5) { endMatch(0); return; }
              st.bx = W / 2; st.by = H / 2; st.bvx = (Math.random() > 0.5 ? 1 : -1) * 2.4; st.bvy = -2.9;
            } else { st.by = BR + 4; st.bvy = Math.abs(st.bvy); }
          }
          if (st.by > H - BR - 4) {
            if (inGoal) {
              st.s2++; setScores([st.s1, st.s2]); st.flashUntil = now + 380; onPlaySfx('collect');
              addSparks(st.bx, H - 12, '#EC4899');
              if (st.s2 >= 5) { endMatch(1); return; }
              st.bx = W / 2; st.by = H / 2; st.bvx = (Math.random() > 0.5 ? 1 : -1) * 2.4; st.bvy = 2.9;
            } else { st.by = H - BR - 4; st.bvy = -Math.abs(st.bvy); }
          }

          const hitPad = (px: number, py: number, pvx: number, pvy: number, col: string) => {
            const dx = st.bx - px, dy = st.by - py, dist = Math.hypot(dx, dy);
            if (dist > 0 && dist < PR + BR) {
              const nx = dx / dist, ny = dy / dist;
              st.bx = px + nx * (PR + BR + 1); st.by = py + ny * (PR + BR + 1);
              const dot = (st.bvx - pvx) * nx + (st.bvy - pvy) * ny;
              if (dot < 0) { st.bvx -= 1.85 * dot * nx; st.bvy -= 1.85 * dot * ny; }
              st.bvx += pvx * 0.45; st.bvy += pvy * 0.45;
              const spd = Math.hypot(st.bvx, st.bvy);
              if (spd > 9.5) { st.bvx = (st.bvx / spd) * 9.5; st.bvy = (st.bvy / spd) * 9.5; }
              addSparks(st.bx, st.by, col);
              onPlaySfx('boost');
            }
          };
          hitPad(st.p1x, st.p1y, st.p1Vx, st.p1Vy, '#06B6D4');
          hitPad(st.p2x, st.p2y, st.p2Vx, st.p2Vy, '#EC4899');
        }

        // Draw Air Hockey Rink
        ctx.fillStyle = now < st.flashUntil ? '#1E1B4B' : '#0F172A';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(W / 2, H / 2, 46, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#EC4899'; ctx.fillRect(W / 2 - GH, 0, GH * 2, 7);
        ctx.fillStyle = '#06B6D4'; ctx.fillRect(W / 2 - GH, H - 7, GH * 2, 7);
        ctx.strokeStyle = '#FBBF24'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, W - 4, H - 4);

        const drawMallet = (mx: number, my: number, fill: string, rim: string) => {
          ctx.fillStyle = fill; ctx.strokeStyle = rim; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(mx, my, PR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(mx, my, 7, 0, Math.PI * 2); ctx.fill();
        };
        drawMallet(st.p2x, st.p2y, '#EC4899', '#FBCFE8');
        drawMallet(st.p1x, st.p1y, '#06B6D4', '#A5F3FC');
        ctx.fillStyle = '#FDE047'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(st.bx, st.by, BR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else {
        // TURBO CURVE PONG (440x280)
        const old1y = st.p1y, old2y = st.p2y;
        const p1H = now < st.p1WideUntil ? 96 : 64;
        const p2H = now < st.p2WideUntil ? 96 : 64;

        if (!isGuest) {
          if (st.p1Ptr) st.p1y += (st.p1Ptr.y - st.p1y) * 0.45;
          else {
            if (keys['w'] || (subMode !== 'local-2p' && keys['arrowup'])) st.p1y -= 6.0;
            if (keys['s'] || (subMode !== 'local-2p' && keys['arrowdown'])) st.p1y += 6.0;
          }
          st.p1y = Math.max(p1H / 2 + 6, Math.min(H - p1H / 2 - 6, st.p1y));
        } else {
          if (st.p2Ptr) st.p2y += (st.p2Ptr.y - st.p2y) * 0.45;
          else {
            if (keys['w'] || keys['arrowup']) st.p2y -= 6.0;
            if (keys['s'] || keys['arrowdown']) st.p2y += 6.0;
          }
          st.p2y = Math.max(p2H / 2 + 6, Math.min(H - p2H / 2 - 6, st.p2y));
        }

        if (subMode === 'local-2p') {
          if (st.p2Ptr) st.p2y += (st.p2Ptr.y - st.p2y) * 0.45;
          else {
            if (keys['arrowup']) st.p2y -= 6.0;
            if (keys['arrowdown']) st.p2y += 6.0;
          }
          st.p2y = Math.max(p2H / 2 + 6, Math.min(H - p2H / 2 - 6, st.p2y));
        } else if (subMode === 'bot') {
          const diff = st.by - st.p2y;
          st.p2y += Math.max(-4.3, Math.min(4.3, diff * 0.22));
          st.p2y = Math.max(p2H / 2 + 6, Math.min(H - p2H / 2 - 6, st.p2y));
        }
        st.p1Vy = st.p1y - old1y; st.p2Vy = st.p2y - old2y;

        if (isAuth) {
          if (!st.powerOrb.active && now >= st.powerOrb.spawnAt) {
            st.powerOrb = { x: 140 + Math.random() * (W - 280), y: 45 + Math.random() * (H - 90), active: true, spawnAt: 0 };
          }
          st.bx += st.bvx; st.by += st.bvy;
          if (st.by < 8) { st.by = 8; st.bvy = Math.abs(st.bvy); addSparks(st.bx, st.by, '#38BDF8'); }
          if (st.by > H - 8) { st.by = H - 8; st.bvy = -Math.abs(st.bvy); addSparks(st.bx, st.by, '#38BDF8'); }

          if (st.powerOrb.active && Math.hypot(st.bx - st.powerOrb.x, st.by - st.powerOrb.y) < 20) {
            st.powerOrb.active = false;
            st.powerOrb.spawnAt = now + 5000;
            if (st.bvx > 0) st.p1WideUntil = now + 6500;
            else st.p2WideUntil = now + 6500;
            st.bvx *= 1.15;
            addSparks(st.powerOrb.x, st.powerOrb.y, '#FBBF24');
            onPlaySfx('pearl');
          }

          // P1 Paddle Left (x = 24)
          if (st.bvx < 0 && st.bx <= 34 && st.bx >= 14 && Math.abs(st.by - st.p1y) <= p1H / 2 + 8) {
            st.bvx = Math.min(9.5, Math.abs(st.bvx) * 1.07);
            st.bvy += st.p1Vy * 0.45 + ((st.by - st.p1y) / p1H) * 2.2;
            addSparks(30, st.by, '#06B6D4');
            onPlaySfx('boost');
          }
          // P2 Paddle Right (x = W - 24)
          if (st.bvx > 0 && st.bx >= W - 34 && st.bx <= W - 14 && Math.abs(st.by - st.p2y) <= p2H / 2 + 8) {
            st.bvx = -Math.min(9.5, Math.abs(st.bvx) * 1.07);
            st.bvy += st.p2Vy * 0.45 + ((st.by - st.p2y) / p2H) * 2.2;
            addSparks(W - 30, st.by, '#EC4899');
            onPlaySfx('boost');
          }

          if (st.bx > W + 10) {
            st.s1++; setScores([st.s1, st.s2]); st.flashUntil = now + 350; onPlaySfx('collect');
            if (st.s1 >= 5) { endMatch(0); return; }
            st.bx = W / 2; st.by = H / 2; st.bvx = -3.8; st.bvy = (Math.random() > 0.5 ? 1 : -1) * 2.2;
          }
          if (st.bx < -10) {
            st.s2++; setScores([st.s1, st.s2]); st.flashUntil = now + 350; onPlaySfx('collect');
            if (st.s2 >= 5) { endMatch(1); return; }
            st.bx = W / 2; st.by = H / 2; st.bvx = 3.8; st.bvy = (Math.random() > 0.5 ? 1 : -1) * 2.2;
          }
        }

        // Render Pong Arena
        ctx.fillStyle = now < st.flashUntil ? '#312E81' : '#0F172A';
        ctx.fillRect(0, 0, W, H);
        ctx.setLineDash([8, 8]);
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#06B6D4'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, W - 4, H - 4);

        if (st.powerOrb.active) {
          ctx.fillStyle = '#FBBF24';
          ctx.beginPath(); ctx.arc(st.powerOrb.x, st.powerOrb.y, 11, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#111827'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('W', st.powerOrb.x, st.powerOrb.y + 1);
        }

        ctx.fillStyle = '#06B6D4'; ctx.fillRect(18, st.p1y - p1H / 2, 12, p1H);
        ctx.fillStyle = '#EC4899'; ctx.fillRect(W - 30, st.p2y - p2H / 2, 12, p2H);
        ctx.fillStyle = '#FDE047';
        ctx.beginPath(); ctx.arc(st.bx, st.by, 9, 0, Math.PI * 2); ctx.fill();
      }

      // Draw Sparks for both 2P games
      for (let i = physRef.current.sparks.length - 1; i >= 0; i--) {
        const sp = physRef.current.sparks[i];
        sp.x += sp.vx; sp.y += sp.vy; sp.life--;
        if (sp.life <= 0) { physRef.current.sparks.splice(i, 1); continue; }
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = sp.life / 16;
        ctx.fillRect(sp.x - 2, sp.y - 2, 5, 5);
        ctx.globalAlpha = 1;
      }

      // Sync Online State (~22 Hz)
      if (subMode === 'online' && now - st.lastSyncAt > 45) {
        st.lastSyncAt = now;
        if (isAuth) {
          multiplayerClient?.sendMinigameEvent({
            type: 'mg_progress',
            gameMode: '2p',
            matchId,
            payload: {
              px: Math.round(st.bx), py: Math.round(st.by),
              p1x: Math.round(st.p1x), p1y: Math.round(st.p1y),
              s1: st.s1, s2: st.s2,
            },
          });
        } else {
          multiplayerClient?.sendMinigameEvent({
            type: 'mg_progress',
            gameMode: '2p',
            matchId,
            payload: { p2x: Math.round(st.p2x), p2y: Math.round(st.p2y) },
          });
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      ended = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [phase, gameKind, subMode, hostId, localProfile.id, multiplayerClient, matchId, onAwardPoints, onPlaySfx]);

  const startMatch = (mode: TwoPSubMode) => {
    onSubModeChange(mode);
    resetState(gameKind);
    if (mode === 'online' && hostId === localProfile.id) {
      multiplayerClient?.sendMinigameEvent({
        type: 'mg_start',
        gameMode: '2p',
        matchId,
        payload: {},
      });
    }
    setPhase('playing');
    onPlaySfx('unlock');
  };

  const updatePointers = (e: React.PointerEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    const st = physRef.current;
    const isGuest = subMode === 'online' && hostId !== localProfile.id;

    if ('touches' in e) {
      let p1: { x: number; y: number } | null = null;
      let p2: { x: number; y: number } | null = null;
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        const x = (t.clientX - rect.left) * sx;
        const y = (t.clientY - rect.top) * sy;
        const isFirstHalf = gameKind === 'hockey' ? y >= canvas.height / 2 : x < canvas.width / 2;
        if (isFirstHalf) p1 = { x, y };
        else p2 = { x, y };
      }
      if (isGuest) st.p2Ptr = p2 || p1;
      else {
        st.p1Ptr = p1 || (subMode !== 'local-2p' ? p2 : null);
        if (subMode === 'local-2p') st.p2Ptr = p2;
      }
    } else {
      const x = (e.clientX - rect.left) * sx;
      const y = (e.clientY - rect.top) * sy;
      if (isGuest) st.p2Ptr = { x, y };
      else st.p1Ptr = { x, y };
    }
  };

  const names: [string, string] =
    subMode === 'local-2p'
      ? [localProfile.displayName, gameKind === 'hockey' ? 'Player 2 [Arrows]' : 'Player 2 [↑/↓]']
      : subMode === 'online' && remotePlayer
      ? hostId === localProfile.id
        ? [localProfile.displayName, remotePlayer.name]
        : [remotePlayer.name, localProfile.displayName]
      : [localProfile.displayName, gameKind === 'hockey' ? 'Senju (AI)' : 'Momo (AI)'];

  return (
    <div className="space-y-2.5">
      {phase === 'lobby' && (
        <div className="space-y-3 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl p-3.5 shadow-[2.5px_2.5px_0px_#111827]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-black text-sm sm:text-base text-[#111827] dark:text-white">
              {gameKind === 'hockey' ? '🏒 Neon Air Hockey (FT5)' : '🏓 Turbo Curve Pong (FT5)'}
            </span>
            <span className="px-2 py-0.5 bg-[#E0F2FE] text-[#0369A1] border border-[#0284C7] rounded-full text-[10px] font-mono font-bold">
              {livePlayers.length} Live Online
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => startMatch('bot')}
              className="p-2.5 bg-[#FBBF24] hover:bg-amber-300 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[2.5px_2.5px_0px_#111827] flex flex-col items-center gap-1 min-h-[48px]"
            >
              <Bot className="w-5 h-5" />
              <span className="font-display font-black text-xs">VS AI ({gameKind === 'hockey' ? 'SENJU' : 'MOMO'})</span>
              <span className="font-mono text-[9px]">Mouse / Touch / WASD</span>
            </button>
            <button
              type="button"
              onClick={() => startMatch('local-2p')}
              className="p-2.5 bg-[#38BDF8] hover:bg-sky-300 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[2.5px_2.5px_0px_#111827] flex flex-col items-center gap-1 min-h-[48px]"
            >
              <Keyboard className="w-5 h-5" />
              <span className="font-display font-black text-xs">2P SAME DEVICE</span>
              <span className="font-mono text-[9px]">WASD vs Arrows / Multi-Touch</span>
            </button>
            <button
              type="button"
              onClick={onBroadcastInvite}
              className="p-2.5 bg-[#EC4899] hover:bg-pink-400 text-white border-2 border-[#111827] rounded-xl shadow-[2.5px_2.5px_0px_#111827] flex flex-col items-center gap-1 min-h-[48px]"
            >
              <Users className="w-5 h-5" />
              <span className="font-display font-black text-xs">ONLINE INVITE</span>
              <span className="font-mono text-[9px]">Room #{matchId}</span>
            </button>
          </div>

          {subMode === 'online' && (
            <div className="bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-dashed border-[#111827] dark:border-[#475569] rounded-xl p-2.5 flex items-center justify-between gap-2">
              <div className="text-xs font-mono text-[#111827] dark:text-slate-200">
                {remotePlayer ? `✅ ${remotePlayer.name} connected!` : `📡 Invite broadcasted! Waiting for P2…`}
              </div>
              {remotePlayer && hostId === localProfile.id && (
                <button
                  type="button"
                  onClick={() => startMatch('online')}
                  className="px-3 py-1.5 bg-[#10B981] text-white border-2 border-[#111827] rounded-lg font-display font-black text-xs min-h-[40px]"
                >
                  START!
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {phase !== 'lobby' && (
        <div className="flex flex-col items-center gap-2">
          <div className="w-full max-w-[440px] flex items-center justify-between gap-2 px-3 py-1.5 bg-white dark:bg-[#162033] border-2 border-[#111827] rounded-xl text-xs font-mono font-black">
            <span className="text-[#0284C7] truncate">🔵 {names[0]}: {scores[0]}</span>
            <span className="text-[10px] text-slate-400 flex-shrink-0">FT5</span>
            <span className="text-[#EC4899] truncate text-right">🔴 {names[1]}: {scores[1]}</span>
          </div>

          <canvas
            ref={canvasRef}
            width={gameKind === 'hockey' ? 340 : 440}
            height={gameKind === 'hockey' ? 420 : 280}
            onPointerDown={updatePointers}
            onPointerMove={(e) => { if (e.buttons > 0 || e.pointerType === 'mouse') updatePointers(e); }}
            onPointerUp={() => { physRef.current.p1Ptr = null; }}
            onTouchStart={(e) => { e.preventDefault(); updatePointers(e); }}
            onTouchMove={(e) => { e.preventDefault(); updatePointers(e); }}
            onTouchEnd={(e) => { updatePointers(e); }}
            className={`w-full ${
              gameKind === 'hockey' ? 'max-w-[340px]' : 'max-w-[440px]'
            } rounded-xl border-[2.5px] border-[#111827] shadow-[4px_4px_0px_#111827] touch-none select-none cursor-crosshair`}
          />

          {phase === 'done' && (
            <div className="w-full max-w-[440px] bg-[#FEF3C7] dark:bg-[#1E293B] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-3 text-center space-y-2 shadow-[3px_3px_0px_#111827]">
              <div className="font-display font-black text-base text-[#111827] dark:text-white">
                🏆 {winner === 0 ? names[0] : names[1]} WINS 5–{winner === 0 ? scores[1] : scores[0]}!
              </div>
              <button
                type="button"
                onClick={() => setPhase('lobby')}
                className="px-4 py-2 bg-[#10B981] text-white border-2 border-[#111827] rounded-xl font-display font-black text-xs uppercase min-h-[44px]"
              >
                Back to 2P Select
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
