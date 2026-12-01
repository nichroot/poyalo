import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Trophy, Users, Bot, Keyboard, Zap, Crown, Sparkles, Play, RotateCcw } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  MinigameMode,
  MinigameNetworkEvent,
  RemotePlayer,
  RoleplayProfile,
} from '../../types/game';
import { MultiplayerClient } from '../../services/multiplayerClient';

interface GlobalVillageArcadeModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: MinigameMode;
  localProfile: RoleplayProfile;
  livePlayers: RemotePlayer[];
  multiplayerClient: MultiplayerClient | null;
  incomingEvent: MinigameNetworkEvent | null;
  pendingInvite?: { gameMode: '2p' | '3p'; matchId: string; hostName: string } | null;
  onClearPendingInvite?: () => void;
  onAwardPoints: (points: number, label: string, emoji: string) => void;
  onPlaySfx: (kind: 'collect' | 'boost' | 'pearl' | 'unlock') => void;
}

type TwoPSubMode = 'bot' | 'local-2p' | 'online';

interface SeatParticipant {
  id: string;
  name: string;
  color: string;
  isBot: boolean;
  isLocal: boolean;
}

const NPC_BOT_POOL: SeatParticipant[] = [
  { id: 'bot_senju', name: 'Senju', color: '#403B3E', isBot: true, isLocal: false },
  { id: 'bot_momo', name: 'Momo', color: '#3B82F6', isBot: true, isLocal: false },
  { id: 'bot_fatima', name: 'Fatima', color: '#FF5722', isBot: true, isLocal: false },
  { id: 'bot_rohan', name: 'Rohan', color: '#10B981', isBot: true, isLocal: false },
];

export const GlobalVillageArcadeModal: React.FC<GlobalVillageArcadeModalProps> = ({
  isOpen,
  onClose,
  initialMode = '1p',
  localProfile,
  livePlayers,
  multiplayerClient,
  incomingEvent,
  pendingInvite,
  onClearPendingInvite,
  onAwardPoints,
  onPlaySfx,
}) => {
  const [activeTab, setActiveTab] = useState<MinigameMode>(initialMode);

  // =========================================================================
  // 1-PLAYER: SKY CARPET DASH (60 FPS Ring & Coin Flier)
  // =========================================================================
  const [soloPhase, setSoloPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [soloScore, setSoloScore] = useState(0);
  const [soloHighScore, setSoloHighScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('poyalo_gv_carpet_high') || 0);
    } catch {
      return 0;
    }
  });
  const soloCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const soloThrustRef = useRef(false);
  const soloHighRef = useRef(soloHighScore);
  soloHighRef.current = soloHighScore;

  // =========================================================================
  // 2-PLAYER: NEON AIR HOCKEY — DUBAI STRIKER (First to 5 Goals)
  // =========================================================================
  const [twoPSubMode, setTwoPSubMode] = useState<TwoPSubMode>('bot');
  const [twoPPhase, setTwoPPhase] = useState<'lobby' | 'playing' | 'done'>('lobby');
  const [twoPMatchId, setTwoPMatchId] = useState<string>(() => `gv2_${Math.random().toString(36).slice(2, 7)}`);
  const [twoPHostId, setTwoPHostId] = useState<string>(localProfile.id);
  const [twoPRemotePlayer, setTwoPRemotePlayer] = useState<SeatParticipant | null>(null);
  const [hockeyScore, setHockeyScore] = useState<[number, number]>([0, 0]);
  const [hockeyWinner, setHockeyWinner] = useState<0 | 1 | null>(null);
  const hockeyCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hockeyStateRef = useRef({
    p1x: 170, p1y: 350, p1Vx: 0, p1Vy: 0,
    p2x: 170, p2y: 70,  p2Vx: 0, p2Vy: 0,
    px: 170,  py: 210, pvx: 2.2, pvy: 3.1,
    s1: 0,    s2: 0,
    p1Pointer: null as { x: number; y: number } | null,
    p2Pointer: null as { x: number; y: number } | null,
    goalFlashUntil: 0,
    lastSyncAt: 0,
  });

  // =========================================================================
  // 3-PLAYER: BUMPER CROWN ARENA (Last Explorer Standing, Best of 3 Rounds)
  // =========================================================================
  const [threePPhase, setThreePPhase] = useState<'lobby' | 'playing' | 'done'>('lobby');
  const [threePMatchId, setThreePMatchId] = useState<string>(() => `gv3_${Math.random().toString(36).slice(2, 7)}`);
  const [threePHostId, setThreePHostId] = useState<string>(localProfile.id);
  const [threePSeats, setThreePSeats] = useState<SeatParticipant[]>([
    { id: localProfile.id, name: localProfile.displayName, color: localProfile.avatarColor, isBot: false, isLocal: true },
  ]);
  const [threePRound, setThreePRound] = useState(1);
  const [threePScores, setThreePScores] = useState<Record<string, number>>({});
  const [threePBanner, setThreePBanner] = useState<string>('Bump rivals off the glowing rooftop!');
  const [dashCooldownPct, setDashCooldownPct] = useState(100);

  const arenaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const arenaStickRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const arenaDashQueuedRef = useRef(false);
  const arenaKeysRef = useRef<Record<string, boolean>>({});
  const arenaActorsRef = useRef<Array<{
    id: string;
    name: string;
    color: string;
    isBot: boolean;
    isLocal: boolean;
    x: number;
    y: number;
    vx: number;
    vy: number;
    alive: boolean;
    dashCooldown: number;
    shieldUntil: number;
  }>>([]);
  const arenaHazardsRef = useRef<{
    radius: number;
    roundActive: boolean;
    roundEndWaitUntil: number;
    orbs: Array<{ x: number; y: number; kind: 'boost' | 'shield' }>;
    boulders: Array<{ x: number; y: number; vx: number; vy: number }>;
    lastSyncAt: number;
  }>({
    radius: 156,
    roundActive: true,
    roundEndWaitUntil: 0,
    orbs: [],
    boulders: [],
    lastSyncAt: 0,
  });

  const threePRoundRef = useRef(threePRound);
  threePRoundRef.current = threePRound;
  const threePScoresRef = useRef(threePScores);
  threePScoresRef.current = threePScores;
  const threePSeatsRef = useRef(threePSeats);
  threePSeatsRef.current = threePSeats;

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialMode);
  }, [isOpen, initialMode]);

  // Accept incoming invite from HUD
  useEffect(() => {
    if (!isOpen || !pendingInvite) return;
    if (pendingInvite.gameMode === '2p') {
      setActiveTab('2p');
      setTwoPSubMode('online');
      setTwoPMatchId(pendingInvite.matchId);
      setTwoPHostId('');
      setTwoPRemotePlayer({
        id: 'host_pending',
        name: pendingInvite.hostName,
        color: '#FF5722',
        isBot: false,
        isLocal: false,
      });
      setTwoPPhase('lobby');
      multiplayerClient?.sendMinigameEvent({
        type: 'mg_lobby',
        gameMode: '2p',
        matchId: pendingInvite.matchId,
        payload: { action: 'join', name: localProfile.displayName, color: localProfile.avatarColor },
      });
    } else {
      setActiveTab('3p');
      setThreePMatchId(pendingInvite.matchId);
      setThreePHostId('');
      setThreePPhase('lobby');
      multiplayerClient?.sendMinigameEvent({
        type: 'mg_lobby',
        gameMode: '3p',
        matchId: pendingInvite.matchId,
        payload: { action: 'join', name: localProfile.displayName, color: localProfile.avatarColor },
      });
    }
    onClearPendingInvite?.();
  }, [isOpen, pendingInvite, multiplayerClient, localProfile, onClearPendingInvite]);

  // =========================================================================
  // ROUTE REALTIME MULTIPLAYER EVENTS
  // =========================================================================
  useEffect(() => {
    if (!incomingEvent || !isOpen) return;
    if (incomingEvent.senderId === localProfile.id) return;

    if (incomingEvent.gameMode === '2p' && incomingEvent.matchId === twoPMatchId) {
      if (incomingEvent.type === 'mg_lobby') {
        const action = incomingEvent.payload?.action;
        if (action === 'join') {
          setTwoPSubMode('online');
          setTwoPRemotePlayer({
            id: incomingEvent.senderId,
            name: incomingEvent.senderName,
            color: incomingEvent.avatarColor,
            isBot: false,
            isLocal: false,
          });
          multiplayerClient?.sendMinigameEvent({
            type: 'mg_lobby',
            gameMode: '2p',
            matchId: twoPMatchId,
            payload: { action: 'ack', hostId: localProfile.id },
          });
        } else if (action === 'ack') {
          setTwoPHostId(incomingEvent.senderId);
          setTwoPRemotePlayer({
            id: incomingEvent.senderId,
            name: incomingEvent.senderName,
            color: incomingEvent.avatarColor,
            isBot: false,
            isLocal: false,
          });
        }
      } else if (incomingEvent.type === 'mg_start') {
        setTwoPSubMode('online');
        resetHockeyMatch();
        setTwoPPhase('playing');
      } else if (incomingEvent.type === 'mg_progress') {
        const p = incomingEvent.payload || {};
        if (typeof p.p2x === 'number' && typeof p.p2y === 'number') {
          // Guest (P2) sending paddle pos to Host
          hockeyStateRef.current.p2x = p.p2x;
          hockeyStateRef.current.p2y = p.p2y;
        } else if (typeof p.px === 'number' && typeof p.py === 'number') {
          // Host sending authoritative puck + P1 + scores to Guest
          const st = hockeyStateRef.current;
          st.px = p.px;
          st.py = p.py;
          if (typeof p.p1x === 'number') st.p1x = p.p1x;
          if (typeof p.p1y === 'number') st.p1y = p.p1y;
          if (typeof p.s1 === 'number' && typeof p.s2 === 'number') {
            st.s1 = p.s1;
            st.s2 = p.s2;
            setHockeyScore([p.s1, p.s2]);
          }
        }
      } else if (incomingEvent.type === 'mg_finish') {
        const winIdx = incomingEvent.payload?.winnerIdx === 0 ? 0 : 1;
        setHockeyWinner(winIdx);
        setTwoPPhase('done');
      }
    }

    if (incomingEvent.gameMode === '3p' && incomingEvent.matchId === threePMatchId) {
      if (incomingEvent.type === 'mg_lobby') {
        const action = incomingEvent.payload?.action;
        if (action === 'join') {
          setThreePSeats(prev => {
            if (prev.some(s => s.id === incomingEvent.senderId) || prev.length >= 3) return prev;
            const next = [
              ...prev,
              {
                id: incomingEvent.senderId,
                name: incomingEvent.senderName,
                color: incomingEvent.avatarColor,
                isBot: false,
                isLocal: false,
              },
            ];
            if (threePHostId === localProfile.id) {
              multiplayerClient?.sendMinigameEvent({
                type: 'mg_lobby',
                gameMode: '3p',
                matchId: threePMatchId,
                payload: { action: 'roster', seats: next, hostId: localProfile.id },
              });
            }
            return next;
          });
        } else if (action === 'roster' && Array.isArray(incomingEvent.payload?.seats)) {
          const raw = incomingEvent.payload.seats as SeatParticipant[];
          setThreePHostId(String(incomingEvent.payload?.hostId || incomingEvent.senderId));
          setThreePSeats(raw.map(s => ({ ...s, isLocal: s.id === localProfile.id })));
        }
      } else if (incomingEvent.type === 'mg_start') {
        const raw = Array.isArray(incomingEvent.payload?.seats)
          ? (incomingEvent.payload.seats as SeatParticipant[])
          : threePSeats;
        const seats = raw.map(s => ({ ...s, isLocal: s.id === localProfile.id }));
        initArenaMatch(seats);
        setThreePPhase('playing');
      } else if (incomingEvent.type === 'mg_progress') {
        const p = incomingEvent.payload || {};
        if (typeof p.ax === 'number' && typeof p.ay === 'number') {
          const actor = arenaActorsRef.current.find(a => a.id === incomingEvent.senderId);
          if (actor) {
            actor.x = p.ax;
            actor.y = p.ay;
            if (typeof p.vx === 'number') actor.vx = p.vx;
            if (typeof p.vy === 'number') actor.vy = p.vy;
            if (typeof p.alive === 'boolean') actor.alive = p.alive;
          }
        }
      } else if (incomingEvent.type === 'mg_round') {
        const p = incomingEvent.payload || {};
        if (p.scores && typeof p.scores === 'object') {
          setThreePScores(p.scores as Record<string, number>);
        }
        if (typeof p.round === 'number') {
          if (p.round > 3) {
            setThreePPhase('done');
          } else {
            setThreePRound(p.round);
            spawnArenaRound(threePSeatsRef.current);
          }
        }
        if (typeof p.banner === 'string') setThreePBanner(p.banner);
      }
    }
  }, [incomingEvent, isOpen, localProfile, multiplayerClient, twoPMatchId, threePMatchId, threePHostId, threePSeats]);

  // =========================================================================
  // GAME 1: 1P SKY CARPET DASH ENGINE (60 FPS Canvas)
  // =========================================================================
  useEffect(() => {
    if (!isOpen || activeTab !== '1p' || soloPhase !== 'playing') return;
    const canvas = soloCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    let cy = H * 0.5;
    let vy = 0;
    let score = 0;
    let combo = 1;
    let speed = 3.3;
    let tick = 0;
    let rafId = 0;
    let alive = true;

    const stars = Array.from({ length: 28 }, () => ({
      x: Math.random() * W,
      y: Math.random() * (H - 35),
      s: 1 + Math.random() * 2,
    }));
    const items: Array<{ x: number; y: number; r: number; kind: 'coin' | 'hoop' | 'vortex'; got?: boolean }> = [];
    const particles: Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }> = [];

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        e.preventDefault();
        soloThrustRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        soloThrustRef.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const endRun = () => {
      alive = false;
      cancelAnimationFrame(rafId);
      setSoloScore(score);
      setSoloPhase('done');
      const xp = Math.min(240, Math.max(25, Math.round(score * 0.6)));
      onAwardPoints(xp, `CARPET DASH: +${xp} XP`, '🧞');
      onPlaySfx('pearl');
      if (score > soloHighRef.current) {
        setSoloHighScore(score);
        try {
          localStorage.setItem('poyalo_gv_carpet_high', String(score));
        } catch {}
        confetti({ particleCount: 65, spread: 70, origin: { y: 0.7 } });
      }
    };

    const loop = () => {
      if (!alive) return;
      tick++;
      speed = Math.min(7.2, 3.3 + tick * 0.0022);

      // Physics
      vy += soloThrustRef.current ? -0.52 : 0.34;
      vy = Math.max(-6.5, Math.min(6.8, vy));
      cy += vy;

      // Ceiling & Ground bounds bounce or crash
      if (cy < 20) { cy = 20; vy = 0.5; }
      if (cy > H - 28) {
        endRun();
        return;
      }

      // Carpet spark trail
      if (tick % 2 === 0) {
        particles.push({
          x: 68,
          y: cy + 5,
          vx: -speed * 0.8,
          vy: (Math.random() - 0.5) * 1.4,
          life: 16,
          color: soloThrustRef.current ? '#38BDF8' : '#FBBF24',
        });
      }

      // Spawn obstacles & collectibles
      if (tick % Math.max(26, Math.floor(46 - speed * 2.5)) === 0) {
        const r = Math.random();
        if (r < 0.38) {
          items.push({ x: W + 24, y: 36 + Math.random() * (H - 80), r: 16, kind: 'vortex' });
        } else if (r < 0.66) {
          items.push({ x: W + 24, y: 46 + Math.random() * (H - 96), r: 22, kind: 'hoop' });
        } else {
          items.push({ x: W + 24, y: 36 + Math.random() * (H - 80), r: 13, kind: 'coin' });
        }
      }

      // Draw Sky Backdrop (Global Village Night Silhouette)
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(1, '#312E81');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = '#FDE047';
      stars.forEach(s => {
        s.x -= speed * 0.25;
        if (s.x < 0) s.x = W;
        ctx.fillRect(s.x, s.y, s.s, s.s);
      });

      // Floor strip
      ctx.fillStyle = '#EC4899';
      ctx.fillRect(0, H - 16, W, 16);
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, H - 18, W, 3);

      // Update & draw items
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.x -= speed;
        if (it.x < -36) {
          if (it.kind === 'hoop' && !it.got) combo = 1;
          items.splice(i, 1);
          continue;
        }

        const dist = Math.hypot(it.x - 82, it.y - cy);
        if (!it.got && dist < it.r + 14) {
          if (it.kind === 'vortex') {
            endRun();
            return;
          }
          it.got = true;
          const add = (it.kind === 'hoop' ? 25 : 10) * combo;
          score += add;
          if (it.kind === 'hoop') combo = Math.min(4, combo + 1);
          setSoloScore(score);
          onPlaySfx(it.kind === 'hoop' ? 'boost' : 'collect');
          for (let p = 0; p < 8; p++) {
            particles.push({
              x: it.x,
              y: it.y,
              vx: (Math.random() - 0.5) * 4,
              vy: (Math.random() - 0.5) * 4,
              life: 18,
              color: it.kind === 'hoop' ? '#06B6D4' : '#FDE047',
            });
          }
          items.splice(i, 1);
          continue;
        }

        if (it.kind === 'vortex') {
          ctx.save();
          ctx.translate(it.x, it.y);
          ctx.rotate(tick * 0.14);
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.arc(0, 0, it.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FCA5A5';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, it.r - 5, 0, Math.PI * 1.4);
          ctx.stroke();
          ctx.restore();
        } else if (it.kind === 'hoop') {
          ctx.strokeStyle = '#06B6D4';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.ellipse(it.x, it.y, 11, it.r, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillStyle = '#FBBF24';
          ctx.beginPath();
          ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#111827';
          ctx.font = 'bold 12px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★', it.x, it.y + 1);
        }
      }

      // Draw Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.life--;
        if (pt.life <= 0) { particles.splice(i, 1); continue; }
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = pt.life / 18;
        ctx.fillRect(pt.x - 2, pt.y - 2, 5, 5);
        ctx.globalAlpha = 1;
      }

      // Draw Flying Carpet + Explorer
      ctx.save();
      ctx.translate(82, cy);
      ctx.rotate(Math.max(-0.35, Math.min(0.35, vy * 0.05)));
      // Neon Magic Carpet
      ctx.fillStyle = '#EC4899';
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.5;
      ctx.fillRect(-18, 2, 36, 8);
      ctx.strokeRect(-18, 2, 36, 8);
      // Explorer Rider
      ctx.fillStyle = localProfile.avatarColor || '#1B3FFF';
      ctx.fillRect(-7, -11, 14, 13);
      ctx.fillStyle = '#FCD34D';
      ctx.beginPath();
      ctx.arc(0, -16, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Canvas Score Pill
      ctx.fillStyle = 'rgba(17,24,39,0.85)';
      ctx.fillRect(8, 8, 122, 24);
      ctx.fillStyle = '#FDE047';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`SCORE ${score}  x${combo}`, 14, 24);

      if (tick % 20 === 0) {
        score += 1;
        setSoloScore(score);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      soloThrustRef.current = false;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isOpen, activeTab, soloPhase, localProfile.avatarColor, onAwardPoints, onPlaySfx]);

  // =========================================================================
  // GAME 2: 2P NEON AIR HOCKEY — DUBAI STRIKER
  // =========================================================================
  const resetHockeyMatch = useCallback(() => {
    const st = hockeyStateRef.current;
    st.p1x = 170; st.p1y = 350; st.p1Vx = 0; st.p1Vy = 0;
    st.p2x = 170; st.p2y = 70;  st.p2Vx = 0; st.p2Vy = 0;
    st.px = 170;  st.py = 210;
    st.pvx = (Math.random() > 0.5 ? 1 : -1) * 2.4;
    st.pvy = (Math.random() > 0.5 ? 1 : -1) * 3.0;
    st.s1 = 0; st.s2 = 0;
    st.p1Pointer = null; st.p2Pointer = null;
    st.goalFlashUntil = 0;
    setHockeyScore([0, 0]);
    setHockeyWinner(null);
  }, []);

  const broadcastTwoPInvite = () => {
    const id = `gv2_${Math.random().toString(36).slice(2, 7)}`;
    setTwoPSubMode('online');
    setTwoPMatchId(id);
    setTwoPHostId(localProfile.id);
    setTwoPRemotePlayer(null);
    multiplayerClient?.sendMinigameEvent({
      type: 'mg_lobby',
      gameMode: '2p',
      matchId: id,
      payload: { action: 'invite', hostName: localProfile.displayName },
    });
  };

  const startHockeyMatch = (mode: TwoPSubMode) => {
    setTwoPSubMode(mode);
    resetHockeyMatch();
    if (mode === 'online' && twoPHostId === localProfile.id) {
      multiplayerClient?.sendMinigameEvent({
        type: 'mg_start',
        gameMode: '2p',
        matchId: twoPMatchId,
        payload: {},
      });
    }
    setTwoPPhase('playing');
    onPlaySfx('unlock');
  };

  useEffect(() => {
    if (!isOpen || activeTab !== '2p' || twoPPhase !== 'playing') return;
    const canvas = hockeyCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;   // 340
    const H = canvas.height;  // 420
    const PADDLE_R = 22;
    const PUCK_R = 13;
    const GOAL_HALF = 56;
    const keys: Record<string, boolean> = {};
    let rafId = 0;
    let ended = false;
    const isAuthoritative = twoPSubMode !== 'online' || twoPHostId === localProfile.id;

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

    const resolvePaddleCollision = (px: number, py: number, pvx: number, pvy: number) => {
      const st = hockeyStateRef.current;
      const dx = st.px - px;
      const dy = st.py - py;
      const dist = Math.hypot(dx, dy);
      const minDist = PADDLE_R + PUCK_R;
      if (dist > 0 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        st.px = px + nx * (minDist + 1);
        st.py = py + ny * (minDist + 1);
        const relVx = st.pvx - pvx;
        const relVy = st.pvy - pvy;
        const dot = relVx * nx + relVy * ny;
        if (dot < 0) {
          st.pvx -= 1.85 * dot * nx;
          st.pvy -= 1.85 * dot * ny;
        }
        st.pvx += pvx * 0.45;
        st.pvy += pvy * 0.45;
        const spd = Math.hypot(st.pvx, st.pvy);
        if (spd > 9.5) {
          st.pvx = (st.pvx / spd) * 9.5;
          st.pvy = (st.pvy / spd) * 9.5;
        }
        onPlaySfx('boost');
      }
    };

    const finishHockey = (winIdx: 0 | 1) => {
      if (ended) return;
      ended = true;
      cancelAnimationFrame(rafId);
      setHockeyWinner(winIdx);
      setTwoPPhase('done');
      const isLocalWin =
        twoPSubMode === 'online'
          ? (winIdx === 0 && twoPHostId === localProfile.id) || (winIdx === 1 && twoPHostId !== localProfile.id)
          : winIdx === 0;
      const xp = isLocalWin ? 160 : 60;
      onAwardPoints(xp, isLocalWin ? `AIR HOCKEY WIN: +${xp} XP` : `AIR HOCKEY GG: +${xp} XP`, isLocalWin ? '🏒' : '⚡');
      onPlaySfx('pearl');
      if (isLocalWin) confetti({ particleCount: 70, spread: 65, origin: { y: 0.7 } });
      if (twoPSubMode === 'online' && isAuthoritative) {
        multiplayerClient?.sendMinigameEvent({
          type: 'mg_finish',
          gameMode: '2p',
          matchId: twoPMatchId,
          payload: { winnerIdx: winIdx },
        });
      }
    };

    const loop = () => {
      if (ended) return;
      const st = hockeyStateRef.current;
      const now = Date.now();

      const oldP1x = st.p1x, oldP1y = st.p1y;
      const oldP2x = st.p2x, oldP2y = st.p2y;

      // Local P1 movement (WASD + Mouse/Touch bottom zone — or Top zone if Online Guest!)
      const isOnlineGuest = twoPSubMode === 'online' && twoPHostId !== localProfile.id;
      const moveSpeed = 5.4;

      if (!isOnlineGuest) {
        if (st.p1Pointer) {
          st.p1x += (st.p1Pointer.x - st.p1x) * 0.42;
          st.p1y += (st.p1Pointer.y - st.p1y) * 0.42;
        } else {
          if (keys['a']) st.p1x -= moveSpeed;
          if (keys['d']) st.p1x += moveSpeed;
          if (keys['w']) st.p1y -= moveSpeed;
          if (keys['s']) st.p1y += moveSpeed;
          if (twoPSubMode !== 'local-2p') {
            if (keys['arrowleft']) st.p1x -= moveSpeed;
            if (keys['arrowright']) st.p1x += moveSpeed;
            if (keys['arrowup']) st.p1y -= moveSpeed;
            if (keys['arrowdown']) st.p1y += moveSpeed;
          }
        }
        st.p1x = Math.max(PADDLE_R + 4, Math.min(W - PADDLE_R - 4, st.p1x));
        st.p1y = Math.max(H / 2 + PADDLE_R + 2, Math.min(H - PADDLE_R - 6, st.p1y));
      } else {
        // Online Guest controls P2 top half using WASD/Arrows or Touch
        if (st.p2Pointer) {
          st.p2x += (st.p2Pointer.x - st.p2x) * 0.42;
          st.p2y += (st.p2Pointer.y - st.p2y) * 0.42;
        } else {
          if (keys['a'] || keys['arrowleft']) st.p2x -= moveSpeed;
          if (keys['d'] || keys['arrowright']) st.p2x += moveSpeed;
          if (keys['w'] || keys['arrowup']) st.p2y -= moveSpeed;
          if (keys['s'] || keys['arrowdown']) st.p2y += moveSpeed;
        }
        st.p2x = Math.max(PADDLE_R + 4, Math.min(W - PADDLE_R - 4, st.p2x));
        st.p2y = Math.max(PADDLE_R + 6, Math.min(H / 2 - PADDLE_R - 2, st.p2y));
      }

      // Same-Device P2 (Arrow keys + top multi-touch pointer) OR AI Senju
      if (twoPSubMode === 'local-2p') {
        if (st.p2Pointer) {
          st.p2x += (st.p2Pointer.x - st.p2x) * 0.42;
          st.p2y += (st.p2Pointer.y - st.p2y) * 0.42;
        } else {
          if (keys['arrowleft']) st.p2x -= moveSpeed;
          if (keys['arrowright']) st.p2x += moveSpeed;
          if (keys['arrowup']) st.p2y -= moveSpeed;
          if (keys['arrowdown']) st.p2y += moveSpeed;
        }
        st.p2x = Math.max(PADDLE_R + 4, Math.min(W - PADDLE_R - 4, st.p2x));
        st.p2y = Math.max(PADDLE_R + 6, Math.min(H / 2 - PADDLE_R - 2, st.p2y));
      } else if (twoPSubMode === 'bot') {
        // Smart AI Senju tracks puck laterally and strikes when puck enters top zone
        const targetX = Math.max(PADDLE_R + 10, Math.min(W - PADDLE_R - 10, st.px));
        const targetY = st.py < H / 2 - 10 ? Math.min(H / 2 - PADDLE_R - 8, st.py - 12) : 58;
        st.p2x += Math.max(-4.3, Math.min(4.3, (targetX - st.p2x) * 0.24));
        st.p2y += Math.max(-4.0, Math.min(4.0, (targetY - st.p2y) * 0.22));
      }

      st.p1Vx = st.p1x - oldP1x; st.p1Vy = st.p1y - oldP1y;
      st.p2Vx = st.p2x - oldP2x; st.p2Vy = st.p2y - oldP2y;

      if (isAuthoritative) {
        // Puck physics
        st.px += st.pvx;
        st.py += st.pvy;
        st.pvx *= 0.996;
        st.pvy *= 0.996;
        if (Math.hypot(st.pvx, st.pvy) < 2.2) {
          st.pvx *= 1.03;
          st.pvy *= 1.03;
        }

        // Left & right walls
        if (st.px < PUCK_R + 4) { st.px = PUCK_R + 4; st.pvx = Math.abs(st.pvx); }
        if (st.px > W - PUCK_R - 4) { st.px = W - PUCK_R - 4; st.pvx = -Math.abs(st.pvx); }

        const inGoalSpan = Math.abs(st.px - W / 2) < GOAL_HALF;
        // Top goal (P1 scores!)
        if (st.py < PUCK_R + 4) {
          if (inGoalSpan) {
            st.s1 += 1;
            setHockeyScore([st.s1, st.s2]);
            st.goalFlashUntil = now + 400;
            onPlaySfx('collect');
            if (st.s1 >= 5) { finishHockey(0); return; }
            st.px = W / 2; st.py = H / 2;
            st.pvx = (Math.random() > 0.5 ? 1 : -1) * 2.3; st.pvy = -2.8;
          } else {
            st.py = PUCK_R + 4;
            st.pvy = Math.abs(st.pvy);
          }
        }
        // Bottom goal (P2 scores!)
        if (st.py > H - PUCK_R - 4) {
          if (inGoalSpan) {
            st.s2 += 1;
            setHockeyScore([st.s1, st.s2]);
            st.goalFlashUntil = now + 400;
            onPlaySfx('collect');
            if (st.s2 >= 5) { finishHockey(1); return; }
            st.px = W / 2; st.py = H / 2;
            st.pvx = (Math.random() > 0.5 ? 1 : -1) * 2.3; st.pvy = 2.8;
          } else {
            st.py = H - PUCK_R - 4;
            st.pvy = -Math.abs(st.pvy);
          }
        }

        resolvePaddleCollision(st.p1x, st.p1y, st.p1Vx, st.p1Vy);
        resolvePaddleCollision(st.p2x, st.p2y, st.p2Vx, st.p2Vy);
      }

      // Network Sync (~22 Hz)
      if (twoPSubMode === 'online' && now - st.lastSyncAt > 45) {
        st.lastSyncAt = now;
        if (isAuthoritative) {
          multiplayerClient?.sendMinigameEvent({
            type: 'mg_progress',
            gameMode: '2p',
            matchId: twoPMatchId,
            payload: {
              px: Math.round(st.px), py: Math.round(st.py),
              p1x: Math.round(st.p1x), p1y: Math.round(st.p1y),
              s1: st.s1, s2: st.s2,
            },
          });
        } else {
          multiplayerClient?.sendMinigameEvent({
            type: 'mg_progress',
            gameMode: '2p',
            matchId: twoPMatchId,
            payload: { p2x: Math.round(st.p2x), p2y: Math.round(st.p2y) },
          });
        }
      }

      // Draw Rink
      ctx.fillStyle = now < st.goalFlashUntil ? '#1E1B4B' : '#0F172A';
      ctx.fillRect(0, 0, W, H);

      // Center line & circle
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 46, 0, Math.PI * 2);
      ctx.stroke();

      // Goal Slots
      ctx.fillStyle = '#EC4899';
      ctx.fillRect(W / 2 - GOAL_HALF, 0, GOAL_HALF * 2, 7);
      ctx.fillStyle = '#06B6D4';
      ctx.fillRect(W / 2 - GOAL_HALF, H - 7, GOAL_HALF * 2, 7);

      // Side Rink Borders
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, W - 4, H - 4);

      // Paddles
      const drawMallet = (mx: number, my: number, fill: string, rim: string) => {
        ctx.fillStyle = fill;
        ctx.strokeStyle = rim;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(mx, my, PADDLE_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(mx, my, 7, 0, Math.PI * 2);
        ctx.fill();
      };
      drawMallet(st.p2x, st.p2y, '#EC4899', '#FBCFE8');
      drawMallet(st.p1x, st.p1y, '#06B6D4', '#A5F3FC');

      // Neon Puck
      ctx.fillStyle = '#FDE047';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(st.px, st.py, PUCK_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      ended = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isOpen, activeTab, twoPPhase, twoPSubMode, twoPHostId, localProfile.id, multiplayerClient, twoPMatchId, onAwardPoints, onPlaySfx]);

  // =========================================================================
  // GAME 3: 3-PLAYER BUMPER CROWN ARENA
  // =========================================================================
  const spawnArenaRound = useCallback((seats: SeatParticipant[]) => {
    const cx = 170;
    const cy = 170;
    const angles = [-Math.PI / 2, (Math.PI * 5) / 6, Math.PI / 6];
    arenaActorsRef.current = seats.slice(0, 3).map((s, idx) => ({
      ...s,
      x: cx + Math.cos(angles[idx]) * 82,
      y: cy + Math.sin(angles[idx]) * 82,
      vx: 0,
      vy: 0,
      alive: true,
      dashCooldown: 0,
      shieldUntil: 0,
    }));
    arenaHazardsRef.current = {
      radius: 152,
      roundActive: true,
      roundEndWaitUntil: 0,
      orbs: [
        { x: cx, y: cy - 35, kind: 'boost' },
        { x: cx, y: cy + 35, kind: 'shield' },
      ],
      boulders: [
        { x: cx - 50, y: cy, vx: 1.5, vy: 1.8 },
      ],
      lastSyncAt: 0,
    };
  }, []);

  const initArenaMatch = useCallback((seats: SeatParticipant[]) => {
    const zero: Record<string, number> = {};
    seats.forEach(s => { zero[s.id] = 0; });
    setThreePSeats(seats);
    setThreePScores(zero);
    setThreePRound(1);
    setThreePBanner('Bump rivals off edge!');
    spawnArenaRound(seats);
  }, [spawnArenaRound]);

  const startThreePMatch = () => {
    const filled = [...threePSeats];
    let botIdx = 0;
    while (filled.length < 3 && botIdx < NPC_BOT_POOL.length) {
      const candidate = NPC_BOT_POOL[botIdx++];
      if (!filled.some(s => s.name === candidate.name)) filled.push(candidate);
    }
    setThreePHostId(localProfile.id);
    initArenaMatch(filled);
    setThreePPhase('playing');
    onPlaySfx('unlock');

    multiplayerClient?.sendMinigameEvent({
      type: 'mg_start',
      gameMode: '3p',
      matchId: threePMatchId,
      payload: { seats: filled },
    });
  };

  const broadcastThreePInvite = () => {
    const id = `gv3_${Math.random().toString(36).slice(2, 7)}`;
    setThreePMatchId(id);
    setThreePHostId(localProfile.id);
    setThreePSeats([
      { id: localProfile.id, name: localProfile.displayName, color: localProfile.avatarColor, isBot: false, isLocal: true },
    ]);
    setThreePPhase('lobby');
    multiplayerClient?.sendMinigameEvent({
      type: 'mg_lobby',
      gameMode: '3p',
      matchId: id,
      payload: { action: 'invite', hostName: localProfile.displayName },
    });
  };

  useEffect(() => {
    if (!isOpen || activeTab !== '3p' || threePPhase !== 'playing') return;
    const canvas = arenaCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;   // 340
    const H = canvas.height;  // 340
    const CX = W / 2;
    const CY = H / 2;
    const PLAYER_R = 16;
    let rafId = 0;
    let stopped = false;

    const isHost = threePHostId === localProfile.id;

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
        arenaKeysRef.current[k] = true;
        if (k === ' ') arenaDashQueuedRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      arenaKeysRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const loop = () => {
      if (stopped) return;
      const now = Date.now();
      const hz = arenaHazardsRef.current;
      const actors = arenaActorsRef.current;

      // Shrink arena gently over time
      if (hz.roundActive && hz.radius > 74) {
        hz.radius -= 0.048;
      }

      // 1. Move local player + AI bots (if Host)
      actors.forEach(a => {
        if (!a.alive) return;

        if (a.isLocal) {
          let ax = arenaStickRef.current.dx;
          let ay = arenaStickRef.current.dy;
          if (arenaKeysRef.current['a'] || arenaKeysRef.current['arrowleft']) ax -= 1;
          if (arenaKeysRef.current['d'] || arenaKeysRef.current['arrowright']) ax += 1;
          if (arenaKeysRef.current['w'] || arenaKeysRef.current['arrowup']) ay -= 1;
          if (arenaKeysRef.current['s'] || arenaKeysRef.current['arrowdown']) ay += 1;
          const len = Math.hypot(ax, ay);
          if (len > 0.05) {
            a.vx += (ax / len) * 0.44;
            a.vy += (ay / len) * 0.44;
          }
          if (arenaDashQueuedRef.current && now >= a.dashCooldown) {
            arenaDashQueuedRef.current = false;
            const dashDirX = len > 0.05 ? ax / len : (CX - a.x) / Math.max(1, Math.hypot(CX - a.x, CY - a.y));
            const dashDirY = len > 0.05 ? ay / len : (CY - a.y) / Math.max(1, Math.hypot(CX - a.x, CY - a.y));
            a.vx += dashDirX * 6.8;
            a.vy += dashDirY * 6.8;
            a.dashCooldown = now + 1600;
            onPlaySfx('boost');
          } else {
            arenaDashQueuedRef.current = false;
          }
          const cdPct = a.dashCooldown <= now ? 100 : Math.min(100, Math.round(100 - ((a.dashCooldown - now) / 1600) * 100));
          setDashCooldownPct(cdPct);
        } else if (a.isBot && isHost) {
          // Smart NPC Bot AI: stay inside safe zone & dash-bump nearest live rival!
          const distFromCenter = Math.hypot(a.x - CX, a.y - CY);
          let steerX = 0;
          let steerY = 0;
          if (distFromCenter > hz.radius - 28) {
            steerX = CX - a.x;
            steerY = CY - a.y;
          } else {
            const target = actors
              .filter(o => o.alive && o.id !== a.id)
              .sort((u, v) => Math.hypot(u.x - a.x, u.y - a.y) - Math.hypot(v.x - a.x, v.y - a.y))[0];
            if (target) {
              steerX = target.x - a.x;
              steerY = target.y - a.y;
              if (Math.hypot(steerX, steerY) < 42 && now >= a.dashCooldown && Math.random() < 0.08) {
                const len = Math.max(1, Math.hypot(steerX, steerY));
                a.vx += (steerX / len) * 5.8;
                a.vy += (steerY / len) * 5.8;
                a.dashCooldown = now + 1900;
              }
            }
          }
          const sLen = Math.hypot(steerX, steerY);
          if (sLen > 0.05) {
            a.vx += (steerX / sLen) * 0.34;
            a.vy += (steerY / sLen) * 0.34;
          }
        }

        // Friction & Position step
        a.vx *= 0.90;
        a.vy *= 0.90;
        a.x += a.vx;
        a.y += a.vy;

        // Orb Pickups
        hz.orbs.forEach((o, idx) => {
          if (Math.hypot(a.x - o.x, a.y - o.y) < PLAYER_R + 10) {
            if (o.kind === 'shield') a.shieldUntil = now + 4500;
            else a.dashCooldown = 0;
            onPlaySfx('collect');
            const ang = Math.random() * Math.PI * 2;
            const rad = Math.random() * (hz.radius * 0.55);
            hz.orbs[idx] = {
              x: CX + Math.cos(ang) * rad,
              y: CY + Math.sin(ang) * rad,
              kind: o.kind,
            };
          }
        });

        // Ring-out check
        if (Math.hypot(a.x - CX, a.y - CY) > hz.radius) {
          a.alive = false;
          onPlaySfx('pearl');
        }
      });

      // 2. Player vs Player Elastic Bumper Knockback
      for (let i = 0; i < actors.length; i++) {
        for (let j = i + 1; j < actors.length; j++) {
          const u = actors[i];
          const v = actors[j];
          if (!u.alive || !v.alive) continue;
          const dx = v.x - u.x;
          const dy = v.y - u.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0 && dist < PLAYER_R * 2) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = PLAYER_R * 2 - dist;
            u.x -= nx * (overlap * 0.5);
            u.y -= ny * (overlap * 0.5);
            v.x += nx * (overlap * 0.5);
            v.y += ny * (overlap * 0.5);

            const knockU = now < v.shieldUntil ? 6.2 : 4.2;
            const knockV = now < u.shieldUntil ? 6.2 : 4.2;
            u.vx -= nx * knockU;
            u.vy -= ny * knockU;
            v.vx += nx * knockV;
            v.vy += ny * knockV;
            onPlaySfx('boost');
          }
        }
      }

      // 3. Moving Hazard Dune Boulders
      if (isHost) {
        hz.boulders.forEach(b => {
          b.x += b.vx;
          b.y += b.vy;
          if (Math.hypot(b.x - CX, b.y - CY) > hz.radius - 10) {
            const nx = (CX - b.x) / Math.max(1, Math.hypot(CX - b.x, CY - b.y));
            const ny = (CY - b.y) / Math.max(1, Math.hypot(CX - b.x, CY - b.y));
            b.vx = nx * 2.1 + (Math.random() - 0.5);
            b.vy = ny * 2.1 + (Math.random() - 0.5);
          }
          actors.forEach(a => {
            if (!a.alive) return;
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d < PLAYER_R + 10) {
              const nx = (a.x - b.x) / Math.max(1, d);
              const ny = (a.y - b.y) / Math.max(1, d);
              a.vx += nx * 5.2;
              a.vy += ny * 5.2;
            }
          });
        });
      }

      // Sync local player state over network (~22 Hz)
      const localActor = actors.find(a => a.isLocal);
      if (localActor && now - hz.lastSyncAt > 45) {
        hz.lastSyncAt = now;
        multiplayerClient?.sendMinigameEvent({
          type: 'mg_progress',
          gameMode: '3p',
          matchId: threePMatchId,
          payload: {
            ax: Math.round(localActor.x),
            ay: Math.round(localActor.y),
            vx: Number(localActor.vx.toFixed(1)),
            vy: Number(localActor.vy.toFixed(1)),
            alive: localActor.alive,
          },
        });
      }

      // 4. Round End Evaluation (on Host)
      const aliveList = actors.filter(a => a.alive);
      if (isHost && hz.roundActive && aliveList.length <= 1) {
        hz.roundActive = false;
        hz.roundEndWaitUntil = now + 1500;
        const survivor = aliveList[0];
        const nextScores = { ...threePScoresRef.current };
        if (survivor) {
          nextScores[survivor.id] = (nextScores[survivor.id] || 0) + 1;
        }
        setThreePScores(nextScores);
        const bannerMsg = survivor ? `👑 ${survivor.name} wins Round ${threePRoundRef.current}!` : `💥 Double KO! Draw Round!`;
        setThreePBanner(bannerMsg);
      }

      if (isHost && !hz.roundActive && now >= hz.roundEndWaitUntil) {
        const nextRound = threePRoundRef.current + 1;
        if (nextRound > 3) {
          stopped = true;
          cancelAnimationFrame(rafId);
          const finalScores = threePScoresRef.current;
          setThreePPhase('done');
          const sorted = [...threePSeatsRef.current].sort((a, b) => (finalScores[b.id] || 0) - (finalScores[a.id] || 0));
          const rank = sorted.findIndex(s => s.id === localProfile.id);
          const xp = rank === 0 ? 220 : rank === 1 ? 120 : 60;
          onAwardPoints(xp, rank === 0 ? `3P ARENA CROWN: +${xp} XP` : `3P RANK #${rank + 1}: +${xp} XP`, rank === 0 ? '👑' : '🎡');
          onPlaySfx('pearl');
          if (rank === 0) confetti({ particleCount: 80, spread: 75, origin: { y: 0.65 } });
          multiplayerClient?.sendMinigameEvent({
            type: 'mg_round',
            gameMode: '3p',
            matchId: threePMatchId,
            payload: { round: 4, scores: finalScores },
          });
          return;
        } else {
          setThreePRound(nextRound);
          const nextMsg = `Round ${nextRound} / 3 — FIGHT!`;
          setThreePBanner(nextMsg);
          spawnArenaRound(threePSeatsRef.current);
          multiplayerClient?.sendMinigameEvent({
            type: 'mg_round',
            gameMode: '3p',
            matchId: threePMatchId,
            payload: { round: nextRound, scores: threePScoresRef.current, banner: nextMsg },
          });
        }
      }

      // 5. Render Circular Bumper Arena
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, W, H);

      // Lava/Void Warning Glow Ring
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#EC4899';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(CX, CY, hz.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Concentric floor tiles
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(CX, CY, hz.radius * 0.55, 0, Math.PI * 2);
      ctx.stroke();

      // Orbs
      hz.orbs.forEach(o => {
        ctx.fillStyle = o.kind === 'shield' ? '#38BDF8' : '#FBBF24';
        ctx.beginPath();
        ctx.arc(o.x, o.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(o.kind === 'shield' ? '🛡' : '⚡', o.x, o.y);
      });

      // Rolling Hazard Boulders
      hz.boulders.forEach(b => {
        ctx.fillStyle = '#EF4444';
        ctx.strokeStyle = '#FCA5A5';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      // Explorers
      actors.forEach(a => {
        if (!a.alive) return;
        if (now < a.shieldUntil) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(a.x, a.y, PLAYER_R + 5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = a.color;
        ctx.strokeStyle = a.isLocal ? '#FDE047' : '#FFFFFF';
        ctx.lineWidth = a.isLocal ? 3.5 : 2;
        ctx.beginPath();
        ctx.arc(a.x, a.y, PLAYER_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(a.name.slice(0, 8), a.x, a.y - PLAYER_R - 6);
      });

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isOpen, activeTab, threePPhase, threePHostId, localProfile.id, multiplayerClient, threePMatchId, spawnArenaRound, onAwardPoints, onPlaySfx]);

  if (!isOpen) return null;

  // Pointer helpers for 2P Air Hockey (handles both single mouse & multi-touch split screen!)
  const updateHockeyPointers = (e: React.PointerEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = hockeyCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const st = hockeyStateRef.current;

    if ('touches' in e) {
      let p1: { x: number; y: number } | null = null;
      let p2: { x: number; y: number } | null = null;
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        const x = (t.clientX - rect.left) * scaleX;
        const y = (t.clientY - rect.top) * scaleY;
        if (y >= canvas.height / 2) p1 = { x, y };
        else p2 = { x, y };
      }
      if (twoPSubMode === 'online' && twoPHostId !== localProfile.id) {
        st.p2Pointer = p2 || p1;
      } else {
        st.p1Pointer = p1;
        if (twoPSubMode === 'local-2p') st.p2Pointer = p2;
      }
    } else {
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;
      if (twoPSubMode === 'online' && twoPHostId !== localProfile.id) {
        st.p2Pointer = { x, y };
      } else {
        st.p1Pointer = { x, y };
      }
    }
  };

  // Pointer stick helper for 3P Bumper Arena
  const handleArenaPointer = (e: React.PointerEvent<HTMLCanvasElement>, active: boolean) => {
    if (!active) {
      arenaStickRef.current = { dx: 0, dy: 0 };
      return;
    }
    const canvas = arenaCanvasRef.current;
    const localActor = arenaActorsRef.current.find(a => a.isLocal);
    if (!canvas || !localActor) return;
    const rect = canvas.getBoundingClientRect();
    const tx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const ty = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const dx = tx - localActor.x;
    const dy = ty - localActor.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 6) {
      arenaStickRef.current = { dx: dx / dist, dy: dy / dist };
    } else {
      arenaStickRef.current = { dx: 0, dy: 0 };
    }
  };

  const twoPNames: [string, string] =
    twoPSubMode === 'local-2p'
      ? [localProfile.displayName, 'Player 2 [Arrows]']
      : twoPSubMode === 'online' && twoPRemotePlayer
      ? twoPHostId === localProfile.id
        ? [localProfile.displayName, twoPRemotePlayer.name]
        : [twoPRemotePlayer.name, localProfile.displayName]
      : [localProfile.displayName, 'Senju (AI)'];

  const threePSorted = [...threePSeats].sort(
    (a, b) => (threePScores[b.id] || 0) - (threePScores[a.id] || 0)
  );

  return (
    <div className="fixed inset-0 z-50 bg-[#111827]/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-xl max-h-[94vh] overflow-y-auto bg-[#FDFBF7] dark:bg-[#0F172A] border-[3px] border-[#111827] dark:border-[#CBD5E1] rounded-2xl shadow-[6px_6px_0px_#111827] dark:shadow-[6px_6px_0px_#334155] flex flex-col">
        {/* Top Carnaval Arcade Marquee */}
        <div className="bg-gradient-to-r from-[#EC4899] via-[#F59E0B] to-[#06B6D4] p-3 border-b-[3px] border-[#111827] dark:border-[#CBD5E1] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#111827] text-[#FDE047] rounded-full text-[9px] font-mono font-black uppercase">
              <Sparkles className="w-3 h-3" />
              <span>60FPS Global Village Arcade</span>
            </div>
            <h2 className="font-display font-black text-base sm:text-xl text-white drop-shadow-[2px_2px_0px_#111827] truncate mt-0.5">
              🎡 PAVILION GAMES (1P · 2P · 3P)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Global Village Arcade"
            className="w-9 h-9 bg-white hover:bg-rose-100 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[2px_2px_0px_#111827] flex items-center justify-center flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-2 bg-white dark:bg-[#162033] border-b-2 border-[#111827] dark:border-[#334155]">
          {[
            { id: '1p' as const, label: '1P · CARPET', sub: 'Ring Dash', color: 'bg-[#FBBF24] text-[#111827]' },
            { id: '2p' as const, label: '2P · HOCKEY', sub: 'Air Striker', color: 'bg-[#06B6D4] text-[#111827]' },
            { id: '3p' as const, label: '3P · ARENA', sub: 'Bumper Crown', color: 'bg-[#EC4899] text-white' },
          ].map(tab => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-2 px-1 rounded-xl border-2 border-[#111827] dark:border-[#CBD5E1] transition-all flex flex-col items-center justify-center min-h-[48px] ${
                  active
                    ? `${tab.color} shadow-[2.5px_2.5px_0px_#111827] -translate-y-0.5`
                    : 'bg-[#FDFBF7] dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] opacity-80 hover:opacity-100'
                }`}
              >
                <span className="font-display font-black text-xs sm:text-sm leading-none">{tab.label}</span>
                <span className="font-mono text-[9px] sm:text-[10px] font-bold opacity-85 mt-0.5">{tab.sub}</span>
              </button>
            );
          })}
        </div>

        {/* ================================================================ */}
        {/* 1-PLAYER: SKY CARPET DASH                                        */}
        {/* ================================================================= */}
        {activeTab === '1p' && (
          <div className="p-3 space-y-2.5">
            <div className="flex items-center justify-between bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl px-3 py-2 text-xs font-mono font-black">
              <span className="text-[#111827] dark:text-white">SCORE: <strong className="text-[#EC4899]">{soloScore}</strong></span>
              <span className="text-[#10B981]">BEST: {soloHighScore}</span>
            </div>

            {soloPhase === 'ready' && (
              <div className="text-center py-6 px-4 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl space-y-3">
                <div className="text-4xl">🧞‍♂️✨</div>
                <h3 className="font-display font-black text-lg text-[#111827] dark:text-white">
                  SKY CARPET DASH
                </h3>
                <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
                  Hold <kbd className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 rounded">SPACE</kbd> / Touch screen to boost upward. Fly through Cyan Hoops (+25x combo) & Coins (+10x), dodge Red Vortexes & Ground!
                </p>
                <button
                  type="button"
                  onClick={() => { setSoloScore(0); setSoloPhase('playing'); onPlaySfx('unlock'); }}
                  className="px-6 py-3 bg-[#FBBF24] hover:bg-amber-300 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] font-display font-black text-sm uppercase inline-flex items-center gap-2 min-h-[48px]"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Fly Carpet!</span>
                </button>
              </div>
            )}

            {soloPhase === 'playing' && (
              <div className="flex flex-col items-center gap-2">
                <canvas
                  ref={soloCanvasRef}
                  width={480}
                  height={250}
                  onPointerDown={() => { soloThrustRef.current = true; }}
                  onPointerUp={() => { soloThrustRef.current = false; }}
                  onPointerLeave={() => { soloThrustRef.current = false; }}
                  onTouchStart={(e) => { e.preventDefault(); soloThrustRef.current = true; }}
                  onTouchEnd={() => { soloThrustRef.current = false; }}
                  className="w-full rounded-xl border-[2.5px] border-[#111827] shadow-[3px_3px_0px_#111827] touch-none select-none cursor-pointer"
                />
                <div className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400">
                  HOLD TOUCH / CLICK CANVAS / SPACE TO FLY UP!
                </div>
              </div>
            )}

            {soloPhase === 'done' && (
              <div className="text-center py-5 bg-[#FEF3C7] dark:bg-[#1E293B] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-4 space-y-2.5 shadow-[3px_3px_0px_#111827]">
                <Trophy className="w-9 h-9 mx-auto text-[#D97706]" />
                <div className="font-display font-black text-xl text-[#111827] dark:text-white">
                  CRASHED! FINAL SCORE: {soloScore}
                </div>
                <button
                  type="button"
                  onClick={() => { setSoloScore(0); setSoloPhase('playing'); onPlaySfx('unlock'); }}
                  className="px-5 py-2.5 bg-[#10B981] text-white border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] font-display font-black text-xs uppercase inline-flex items-center gap-1.5 min-h-[48px]"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Fly Again</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* 2-PLAYER: NEON AIR HOCKEY — DUBAI STRIKER                        */}
        {/* ================================================================= */}
        {activeTab === '2p' && (
          <div className="p-3 space-y-2.5">
            {twoPPhase === 'lobby' && (
              <div className="space-y-3 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl p-3.5 shadow-[2.5px_2.5px_0px_#111827]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-black text-sm sm:text-base text-[#111827] dark:text-white">
                    🏒 Neon Air Hockey (First to 5!)
                  </span>
                  <span className="px-2 py-0.5 bg-[#E0F2FE] text-[#0369A1] border border-[#0284C7] rounded-full text-[10px] font-mono font-bold">
                    {livePlayers.length} Live Online
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => startHockeyMatch('bot')}
                    className="p-2.5 bg-[#FBBF24] hover:bg-amber-300 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[2.5px_2.5px_0px_#111827] flex flex-col items-center gap-1 min-h-[48px]"
                  >
                    <Bot className="w-5 h-5" />
                    <span className="font-display font-black text-xs">VS AI SENJU</span>
                    <span className="font-mono text-[9px]">Mouse / Touch / WASD</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startHockeyMatch('local-2p')}
                    className="p-2.5 bg-[#38BDF8] hover:bg-sky-300 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[2.5px_2.5px_0px_#111827] flex flex-col items-center gap-1 min-h-[48px]"
                  >
                    <Keyboard className="w-5 h-5" />
                    <span className="font-display font-black text-xs">2P SPLIT TOUCH/KB</span>
                    <span className="font-mono text-[9px]">WASD vs Arrows / Dual Touch</span>
                  </button>
                  <button
                    type="button"
                    onClick={broadcastTwoPInvite}
                    className="p-2.5 bg-[#EC4899] hover:bg-pink-400 text-white border-2 border-[#111827] rounded-xl shadow-[2.5px_2.5px_0px_#111827] flex flex-col items-center gap-1 min-h-[48px]"
                  >
                    <Users className="w-5 h-5" />
                    <span className="font-display font-black text-xs">ONLINE INVITE</span>
                    <span className="font-mono text-[9px]">Room #{twoPMatchId}</span>
                  </button>
                </div>

                {twoPSubMode === 'online' && (
                  <div className="bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-dashed border-[#111827] dark:border-[#475569] rounded-xl p-2.5 flex items-center justify-between gap-2">
                    <div className="text-xs font-mono text-[#111827] dark:text-slate-200">
                      {twoPRemotePlayer
                        ? `✅ ${twoPRemotePlayer.name} connected! Ready to drop puck!`
                        : `📡 Invite broadcasted! Waiting for Player 2…`}
                    </div>
                    {twoPRemotePlayer && twoPHostId === localProfile.id && (
                      <button
                        type="button"
                        onClick={() => startHockeyMatch('online')}
                        className="px-3 py-1.5 bg-[#10B981] text-white border-2 border-[#111827] rounded-lg font-display font-black text-xs min-h-[40px]"
                      >
                        DROP PUCK!
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {twoPPhase !== 'lobby' && (
              <div className="flex flex-col items-center gap-2">
                <div className="w-full max-w-[340px] flex items-center justify-between gap-2 px-3 py-1.5 bg-white dark:bg-[#162033] border-2 border-[#111827] rounded-xl text-xs font-mono font-black">
                  <span className="text-[#0284C7] truncate">🔵 {twoPNames[0]}: {hockeyScore[0]}</span>
                  <span className="text-[10px] text-slate-400 flex-shrink-0">FT5</span>
                  <span className="text-[#EC4899] truncate text-right">🔴 {twoPNames[1]}: {hockeyScore[1]}</span>
                </div>

                <canvas
                  ref={hockeyCanvasRef}
                  width={340}
                  height={420}
                  onPointerDown={updateHockeyPointers}
                  onPointerMove={(e) => { if (e.buttons > 0 || e.pointerType === 'mouse') updateHockeyPointers(e); }}
                  onPointerUp={() => { hockeyStateRef.current.p1Pointer = null; }}
                  onTouchStart={(e) => { e.preventDefault(); updateHockeyPointers(e); }}
                  onTouchMove={(e) => { e.preventDefault(); updateHockeyPointers(e); }}
                  onTouchEnd={(e) => { updateHockeyPointers(e); }}
                  className="w-full max-w-[340px] rounded-xl border-[2.5px] border-[#111827] shadow-[4px_4px_0px_#111827] touch-none select-none cursor-crosshair"
                />

                {twoPPhase === 'done' && (
                  <div className="w-full max-w-[340px] bg-[#FEF3C7] dark:bg-[#1E293B] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-3 text-center space-y-2 shadow-[3px_3px_0px_#111827]">
                    <div className="font-display font-black text-base text-[#111827] dark:text-white">
                      🏆 {hockeyWinner === 0 ? twoPNames[0] : twoPNames[1]} WINS 5–{hockeyWinner === 0 ? hockeyScore[1] : hockeyScore[0]}!
                    </div>
                    <button
                      type="button"
                      onClick={() => setTwoPPhase('lobby')}
                      className="px-4 py-2 bg-[#10B981] text-white border-2 border-[#111827] rounded-xl font-display font-black text-xs uppercase min-h-[44px]"
                    >
                      Play Again / Mode Select
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* 3-PLAYER: BUMPER CROWN ARENA (Last Explorer Standing)            */}
        {/* ================================================================ */}
        {activeTab === '3p' && (
          <div className="p-3 space-y-2.5">
            {threePPhase === 'lobby' && (
              <div className="space-y-3 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl p-3.5 shadow-[2.5px_2.5px_0px_#111827]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display font-black text-sm sm:text-base text-[#111827] dark:text-white">
                      👑 3-Player Bumper Crown Arena
                    </h3>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Knock rivals off the shrinking rooftop (Best of 3 Rounds)!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={broadcastThreePInvite}
                    className="px-3 py-1.5 bg-[#EC4899] text-white border-2 border-[#111827] rounded-xl shadow-[2px_2px_0px_#111827] font-mono font-black text-[10px] uppercase flex-shrink-0 min-h-[40px]"
                  >
                    📡 Invite Room
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[0, 1, 2].map(idx => {
                    const seat = threePSeats[idx];
                    return (
                      <div
                        key={idx}
                        className="p-2 bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#475569] rounded-xl text-center"
                      >
                        <div className="text-[9px] font-mono font-black text-slate-500">PLAYER {idx + 1}</div>
                        {seat ? (
                          <>
                            <div
                              className="w-7 h-7 rounded-full border-2 border-[#111827] mx-auto my-1"
                              style={{ backgroundColor: seat.color }}
                            />
                            <div className="font-display font-black text-xs text-[#111827] dark:text-white truncate">
                              {seat.name}
                            </div>
                          </>
                        ) : (
                          <div className="py-2 text-[10px] font-mono text-slate-400">Open (or AI Bot)</div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={startThreePMatch}
                  className="w-full py-3 bg-[#FBBF24] hover:bg-amber-300 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] font-display font-black text-sm uppercase flex items-center justify-center gap-2 min-h-[48px]"
                >
                  <Crown className="w-4 h-4" />
                  <span>
                    {threePSeats.length === 3
                      ? 'Launch 3P Online Arena!'
                      : 'Fill Seats with Smart AI & Fight (3P)'}
                  </span>
                </button>
              </div>
            )}

            {threePPhase !== 'lobby' && (
              <div className="flex flex-col items-center gap-2">
                <div className="w-full grid grid-cols-3 gap-1.5">
                  {threePSorted.map((seat, rank) => (
                    <div
                      key={seat.id}
                      className={`p-1.5 rounded-xl border-2 border-[#111827] text-center ${
                        rank === 0 ? 'bg-[#FEF08A] text-[#111827]' : 'bg-white dark:bg-[#162033] text-[#111827] dark:text-white'
                      }`}
                    >
                      <div className="text-[9px] font-mono font-black truncate">{seat.name}</div>
                      <div className="font-display font-black text-sm text-[#EC4899]">{threePScores[seat.id] || 0} 🏆</div>
                    </div>
                  ))}
                </div>

                <div className="w-full flex items-center justify-between gap-2 px-3 py-1 bg-[#111827] text-[#FDE047] rounded-full text-[11px] font-mono font-black">
                  <span className="whitespace-nowrap">RND {Math.min(3, threePRound)}/3</span>
                  <span className="truncate text-white">{threePBanner}</span>
                </div>

                <canvas
                  ref={arenaCanvasRef}
                  width={340}
                  height={340}
                  onPointerDown={(e) => handleArenaPointer(e, true)}
                  onPointerMove={(e) => { if (e.buttons > 0 || e.pointerType === 'touch') handleArenaPointer(e, true); }}
                  onPointerUp={(e) => handleArenaPointer(e, false)}
                  onPointerLeave={(e) => handleArenaPointer(e, false)}
                  className="w-full max-w-[340px] rounded-2xl border-[2.5px] border-[#111827] shadow-[4px_4px_0px_#111827] touch-none select-none cursor-crosshair"
                />

                {threePPhase === 'playing' && (
                  <div className="w-full max-w-[340px] flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
                      WASD / Drag to steer
                    </span>
                    <button
                      type="button"
                      onClick={() => { arenaDashQueuedRef.current = true; }}
                      className="px-4 py-2 bg-[#EC4899] active:scale-95 text-white border-2 border-[#111827] rounded-xl shadow-[2.5px_2.5px_0px_#111827] font-display font-black text-xs uppercase min-h-[44px] flex items-center gap-1.5"
                    >
                      <Zap className="w-4 h-4" />
                      <span>BUMP DASH [SPACE] ({dashCooldownPct}%)</span>
                    </button>
                  </div>
                )}

                {threePPhase === 'done' && (
                  <div className="w-full max-w-[340px] bg-[#FEF3C7] dark:bg-[#1E293B] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-3 text-center space-y-2 shadow-[3px_3px_0px_#111827]">
                    <div className="font-display font-black text-base text-[#111827] dark:text-white">
                      👑 {threePSorted[0]?.name} WINS THE 3P ARENA!
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setThreePSeats([
                          {
                            id: localProfile.id,
                            name: localProfile.displayName,
                            color: localProfile.avatarColor,
                            isBot: false,
                            isLocal: true,
                          },
                        ]);
                        setThreePPhase('lobby');
                      }}
                      className="px-4 py-2 bg-[#EC4899] text-white border-2 border-[#111827] rounded-xl font-display font-black text-xs uppercase min-h-[44px]"
                    >
                      Back to 3P Lobby
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
