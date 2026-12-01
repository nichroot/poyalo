import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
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

type PavilionTargetKind = 'target' | 'lantern' | 'pearl' | 'bomb';
interface SoloSlot {
  id: number;
  kind: PavilionTargetKind | null;
  expiresAt: number;
}

type DuelSignal = 'green' | 'gold' | 'red';
type TwoPSubMode = 'bot' | 'local-2p' | 'online';

interface SeatParticipant {
  id: string;
  name: string;
  color: string;
  isBot: boolean;
  isLocal: boolean;
}

interface TriplePrompt {
  question: string;
  options: { label: string; emoji: string }[];
  correctIdx: number;
}

const TRIPLE_CROWN_BANK: TriplePrompt[] = [
  {
    question: 'Tap the INDIA GATE Pavilion emblem!',
    options: [
      { label: 'India Gate', emoji: '🇮🇳' },
      { label: 'Japan Torii', emoji: '🇯🇵' },
      { label: 'Egypt Sphinx', emoji: '🇪🇬' },
      { label: 'Turkey Bazaar', emoji: '🇹🇷' },
    ],
    correctIdx: 0,
  },
  {
    question: 'Tap the TOKYO NEON Pavilion!',
    options: [
      { label: 'Morocco Gate', emoji: '🇲🇦' },
      { label: 'Tokyo Pavilion', emoji: '🏮' },
      { label: 'UAE Wind-Tower', emoji: '🇦🇪' },
      { label: 'Italy Gondola', emoji: '🇮🇹' },
    ],
    correctIdx: 1,
  },
  {
    question: 'Which Global Village snack melts on hot saj?',
    options: [
      { label: 'Snow Cone', emoji: '🍧' },
      { label: 'Miso Soup', emoji: '🥣' },
      { label: 'Chips Oman Regag', emoji: '🌯' },
      { label: 'Pretzel', emoji: '🥨' },
    ],
    correctIdx: 2,
  },
  {
    question: 'Tap the EMIRATES Pavilions Icon!',
    options: [
      { label: 'London Clock', emoji: '🕰️' },
      { label: 'Paris Arch', emoji: '🗼' },
      { label: 'Thailand Temple', emoji: '🏯' },
      { label: 'Al Majlis Falcon', emoji: '🦅' },
    ],
    correctIdx: 3,
  },
  {
    question: 'Tap the Floating Carnival FIREWORKS!',
    options: [
      { label: 'Night Fireworks', emoji: '🎆' },
      { label: 'Desert Cactus', emoji: '🌵' },
      { label: 'Arctic Igloo', emoji: '🧊' },
      { label: 'Submarine', emoji: '🤿' },
    ],
    correctIdx: 0,
  },
  {
    question: 'Which tea keeps Global Village nights going?',
    options: [
      { label: 'Ice Slushie', emoji: '🥤' },
      { label: 'Saffron Karak', emoji: '☕' },
      { label: 'Tomato Juice', emoji: '🍅' },
      { label: 'Milkshake', emoji: '🥛' },
    ],
    correctIdx: 1,
  },
  {
    question: 'Tap the CARNAVAL FERRIS WHEEL!',
    options: [
      { label: 'Camel Saddle', emoji: '🐪' },
      { label: 'Abra Boat', emoji: '🛶' },
      { label: 'Carnaval Wheel', emoji: '🎡' },
      { label: 'Pearl Shell', emoji: '🐚' },
    ],
    correctIdx: 2,
  },
];

const NPC_BOT_POOL: SeatParticipant[] = [
  { id: 'bot_senju', name: 'Senju', color: '#403B3E', isBot: true, isLocal: false },
  { id: 'bot_fatima', name: 'Fatima', color: '#FF5722', isBot: true, isLocal: false },
  { id: 'bot_momo', name: 'Momo', color: '#93C5FD', isBot: true, isLocal: false },
  { id: 'bot_rohan', name: 'Rohan', color: '#1B3FFF', isBot: true, isLocal: false },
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
  // 1-PLAYER: PAVILION POP RUSH
  // =========================================================================
  const [soloPhase, setSoloPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [soloTimeLeft, setSoloTimeLeft] = useState(25);
  const [soloScore, setSoloScore] = useState(0);
  const [soloCombo, setSoloCombo] = useState(1);
  const [soloHighScore, setSoloHighScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('poyalo_gv_1p_high') || 0);
    } catch {
      return 0;
    }
  });
  const [soloSlots, setSoloSlots] = useState<SoloSlot[]>(() =>
    Array.from({ length: 9 }, (_, id) => ({ id, kind: null, expiresAt: 0 }))
  );

  // =========================================================================
  // 2-PLAYER: NEON KARAK SPRINT DUEL
  // =========================================================================
  const [twoPSubMode, setTwoPSubMode] = useState<TwoPSubMode>('bot');
  const [twoPPhase, setTwoPPhase] = useState<'lobby' | 'playing' | 'done'>('lobby');
  const [twoPMatchId, setTwoPMatchId] = useState<string>(() => `gv2_${Math.random().toString(36).slice(2, 7)}`);
  const [twoPHostId, setTwoPHostId] = useState<string>(localProfile.id);
  const [twoPRemotePlayer, setTwoPRemotePlayer] = useState<SeatParticipant | null>(null);
  const [twoPSignal, setTwoPSignal] = useState<DuelSignal>('green');
  const [twoPProgress, setTwoPProgress] = useState<[number, number]>([0, 0]);
  const [twoPLockUntil, setTwoPLockUntil] = useState<[number, number]>([0, 0]);
  const [twoPTimeLeft, setTwoPTimeLeft] = useState(22);
  const [twoPWinnerIdx, setTwoPWinnerIdx] = useState<0 | 1 | null>(null);

  // =========================================================================
  // 3-PLAYER: GLOBAL VILLAGE TRIPLE CROWN
  // =========================================================================
  const [threePPhase, setThreePPhase] = useState<'lobby' | 'playing' | 'done'>('lobby');
  const [threePMatchId, setThreePMatchId] = useState<string>(() => `gv3_${Math.random().toString(36).slice(2, 7)}`);
  const [threePHostId, setThreePHostId] = useState<string>(localProfile.id);
  const [threePSeats, setThreePSeats] = useState<SeatParticipant[]>([
    { id: localProfile.id, name: localProfile.displayName, color: localProfile.avatarColor, isBot: false, isLocal: true },
  ]);
  const [threePRoundIdx, setThreePRoundIdx] = useState(0);
  const [threePPromptOrder, setThreePPromptOrder] = useState<number[]>([0, 1, 2, 3, 4]);
  const [threePScores, setThreePScores] = useState<Record<string, number>>({});
  const [threePRoundDoneIds, setThreePRoundDoneIds] = useState<string[]>([]);
  const [threePRoundStatus, setThreePRoundStatus] = useState<string>('Ready to crown the champion!');
  const [threePRoundTimeLeft, setThreePRoundTimeLeft] = useState(6);

  const soloScoreRef = useRef(0);
  soloScoreRef.current = soloScore;
  const twoPSignalRef = useRef<DuelSignal>('green');
  twoPSignalRef.current = twoPSignal;
  const twoPProgressRef = useRef<[number, number]>([0, 0]);
  twoPProgressRef.current = twoPProgress;
  const threePDoneRef = useRef<string[]>([]);
  threePDoneRef.current = threePRoundDoneIds;
  const threePScoresRef = useRef<Record<string, number>>({});
  threePScoresRef.current = threePScores;

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialMode);
  }, [isOpen, initialMode]);

  // Accept incoming invitation passed in from HUD/VGWorldGame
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
  // HANDLE NETWORKED 2P / 3P EVENTS FROM CLOUDFLARE WORKER OR BROADCASTCHANNEL
  // =========================================================================
  useEffect(() => {
    if (!incomingEvent || !isOpen) return;
    if (incomingEvent.senderId === localProfile.id) return;

    if (incomingEvent.gameMode === '2p') {
      if (incomingEvent.type === 'mg_lobby') {
        const action = incomingEvent.payload?.action;
        if (action === 'join' && incomingEvent.matchId === twoPMatchId) {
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
        } else if (action === 'ack' && incomingEvent.matchId === twoPMatchId) {
          setTwoPHostId(incomingEvent.senderId);
          setTwoPRemotePlayer({
            id: incomingEvent.senderId,
            name: incomingEvent.senderName,
            color: incomingEvent.avatarColor,
            isBot: false,
            isLocal: false,
          });
        }
      } else if (incomingEvent.type === 'mg_start' && incomingEvent.matchId === twoPMatchId) {
        setTwoPSubMode('online');
        setTwoPProgress([0, 0]);
        setTwoPLockUntil([0, 0]);
        setTwoPTimeLeft(22);
        setTwoPWinnerIdx(null);
        setTwoPSignal('green');
        setTwoPPhase('playing');
      } else if (incomingEvent.type === 'mg_round' && incomingEvent.matchId === twoPMatchId) {
        const sig = incomingEvent.payload?.signal as DuelSignal | undefined;
        if (sig) setTwoPSignal(sig);
      } else if (incomingEvent.type === 'mg_progress' && incomingEvent.matchId === twoPMatchId) {
        const val = Number(incomingEvent.payload?.progress || 0);
        setTwoPProgress(prev => {
          const updated: [number, number] = [prev[0], Math.min(100, Math.max(0, val))];
          return updated;
        });
      } else if (incomingEvent.type === 'mg_finish' && incomingEvent.matchId === twoPMatchId) {
        const winnerId = String(incomingEvent.payload?.winnerId || '');
        setTwoPWinnerIdx(winnerId === localProfile.id ? 0 : 1);
        setTwoPPhase('done');
      }
    }

    if (incomingEvent.gameMode === '3p') {
      if (incomingEvent.type === 'mg_lobby' && incomingEvent.matchId === threePMatchId) {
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
          const rawSeats = incomingEvent.payload.seats as SeatParticipant[];
          setThreePHostId(String(incomingEvent.payload?.hostId || incomingEvent.senderId));
          setThreePSeats(
            rawSeats.map(s => ({ ...s, isLocal: s.id === localProfile.id }))
          );
        }
      } else if (incomingEvent.type === 'mg_start' && incomingEvent.matchId === threePMatchId) {
        const order = Array.isArray(incomingEvent.payload?.order)
          ? (incomingEvent.payload.order as number[])
          : [0, 1, 2, 3, 4];
        const seats = Array.isArray(incomingEvent.payload?.seats)
          ? (incomingEvent.payload.seats as SeatParticipant[]).map(s => ({
              ...s,
              isLocal: s.id === localProfile.id,
            }))
          : threePSeats;
        setThreePSeats(seats);
        setThreePPromptOrder(order);
        const zeroScores: Record<string, number> = {};
        seats.forEach(s => { zeroScores[s.id] = 0; });
        setThreePScores(zeroScores);
        setThreePRoundIdx(0);
        setThreePRoundDoneIds([]);
        setThreePRoundTimeLeft(6);
        setThreePRoundStatus('Round 1 — GO!');
        setThreePPhase('playing');
      } else if (incomingEvent.type === 'mg_answer' && incomingEvent.matchId === threePMatchId) {
        const rIdx = Number(incomingEvent.payload?.roundIdx ?? -1);
        const deltaPts = Number(incomingEvent.payload?.deltaPts ?? 0);
        const statusMsg = String(incomingEvent.payload?.status || '');
        if (rIdx === threePRoundIdx) {
          setThreePRoundDoneIds(prev =>
            prev.includes(incomingEvent.senderId) ? prev : [...prev, incomingEvent.senderId]
          );
          setThreePScores(prev => ({
            ...prev,
            [incomingEvent.senderId]: Math.max(0, (prev[incomingEvent.senderId] || 0) + deltaPts),
          }));
          if (statusMsg) setThreePRoundStatus(statusMsg);
        }
      } else if (incomingEvent.type === 'mg_round' && incomingEvent.matchId === threePMatchId) {
        const nextRound = Number(incomingEvent.payload?.nextRound ?? 0);
        if (nextRound >= 5) {
          setThreePPhase('done');
        } else {
          setThreePRoundIdx(nextRound);
          setThreePRoundDoneIds([]);
          setThreePRoundTimeLeft(6);
          setThreePRoundStatus(`Round ${nextRound + 1} — GO!`);
        }
      }
    }
  }, [incomingEvent, isOpen, localProfile, multiplayerClient, twoPMatchId, threePMatchId, threePHostId, threePRoundIdx, threePSeats]);

  // =========================================================================
  // 1P GAME LOOP
  // =========================================================================
  const finishSoloGame = useCallback((finalScore: number) => {
    setSoloPhase('done');
    const reward = Math.min(200, Math.max(25, Math.round(finalScore / 2)));
    onAwardPoints(reward, `CARNAVAL 1P: +${reward} XP`, '🎯');
    onPlaySfx('pearl');
    if (finalScore > soloHighScore) {
      setSoloHighScore(finalScore);
      try {
        localStorage.setItem('poyalo_gv_1p_high', String(finalScore));
      } catch {}
      confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
    }
  }, [onAwardPoints, onPlaySfx, soloHighScore]);

  useEffect(() => {
    if (!isOpen || soloPhase !== 'playing') return;
    const countdown = setInterval(() => {
      setSoloTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(countdown);
          finishSoloGame(soloScoreRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const spawner = setInterval(() => {
      const now = Date.now();
      setSoloSlots(prev => {
        const next = prev.map(s => (s.expiresAt < now ? { ...s, kind: null, expiresAt: 0 } : s));
        const activeCount = next.filter(s => s.kind !== null).length;
        if (activeCount < 3) {
          const empty = next.filter(s => s.kind === null);
          if (empty.length > 0) {
            const pick = empty[Math.floor(Math.random() * empty.length)];
            const roll = Math.random();
            const kind: PavilionTargetKind =
              roll < 0.16 ? 'bomb' : roll < 0.34 ? 'pearl' : roll < 0.62 ? 'lantern' : 'target';
            next[pick.id] = { id: pick.id, kind, expiresAt: now + (kind === 'pearl' ? 1150 : 1450) };
          }
        }
        return next;
      });
    }, 340);

    return () => {
      clearInterval(countdown);
      clearInterval(spawner);
    };
  }, [isOpen, soloPhase, finishSoloGame]);

  const startSoloGame = () => {
    setSoloScore(0);
    setSoloCombo(1);
    setSoloTimeLeft(25);
    setSoloSlots(Array.from({ length: 9 }, (_, id) => ({ id, kind: null, expiresAt: 0 })));
    setSoloPhase('playing');
    onPlaySfx('unlock');
  };

  const handleSoloTap = (slotId: number) => {
    if (soloPhase !== 'playing') return;
    const slot = soloSlots[slotId];
    if (!slot || !slot.kind) {
      setSoloCombo(1);
      return;
    }
    const kind = slot.kind;
    setSoloSlots(prev => prev.map(s => (s.id === slotId ? { ...s, kind: null, expiresAt: 0 } : s)));
    if (kind === 'bomb') {
      setSoloScore(s => Math.max(0, s - 15));
      setSoloCombo(1);
      return;
    }
    const basePts = kind === 'pearl' ? 25 : kind === 'lantern' ? 15 : 10;
    const gained = basePts * soloCombo;
    setSoloScore(s => s + gained);
    setSoloCombo(c => Math.min(4, c + 1));
    onPlaySfx(kind === 'pearl' ? 'collect' : 'boost');
  };

  // =========================================================================
  // 2P GAME LOGIC & TIMERS
  // =========================================================================
  const twoPNames = useMemo<[string, string]>(() => {
    if (twoPSubMode === 'local-2p') return [localProfile.displayName, 'Player 2 [L]'];
    if (twoPSubMode === 'online' && twoPRemotePlayer) return [localProfile.displayName, twoPRemotePlayer.name];
    return [localProfile.displayName, 'Senju (AI)'];
  }, [twoPSubMode, localProfile.displayName, twoPRemotePlayer]);

  const finishTwoP = useCallback((winner: 0 | 1, notifyNet = false) => {
    setTwoPWinnerIdx(winner);
    setTwoPPhase('done');
    const pts = winner === 0 ? 150 : 50;
    onAwardPoints(pts, winner === 0 ? `2P DUEL WON: +${pts} XP` : `2P DUEL GG: +${pts} XP`, winner === 0 ? '⚡' : '☕');
    if (winner === 0) confetti({ particleCount: 60, spread: 70, origin: { y: 0.7 } });
    onPlaySfx('pearl');
    if (notifyNet && twoPSubMode === 'online') {
      const winnerId = winner === 0 ? localProfile.id : (twoPRemotePlayer?.id || 'p2');
      multiplayerClient?.sendMinigameEvent({
        type: 'mg_finish',
        gameMode: '2p',
        matchId: twoPMatchId,
        payload: { winnerId },
      });
    }
  }, [twoPSubMode, localProfile.id, twoPRemotePlayer, multiplayerClient, twoPMatchId, onAwardPoints, onPlaySfx]);

  const tapTwoP = useCallback((idx: 0 | 1) => {
    if (twoPPhase !== 'playing') return;
    if (twoPSubMode === 'online' && idx === 1) return;
    const now = Date.now();
    if (now < twoPLockUntil[idx]) return;

    let nextVal = twoPProgress[idx];
    if (twoPSignal === 'red') {
      nextVal = Math.max(0, nextVal - 8);
      setTwoPLockUntil(prev => {
        const next: [number, number] = [...prev] as [number, number];
        next[idx] = now + 900;
        return next;
      });
    } else {
      const step = twoPSignal === 'gold' ? 9 : 5;
      nextVal = Math.min(100, nextVal + step);
      onPlaySfx('boost');
    }

    setTwoPProgress(prev => {
      const updated: [number, number] = [...prev] as [number, number];
      updated[idx] = nextVal;
      return updated;
    });

    if (twoPSubMode === 'online' && idx === 0) {
      multiplayerClient?.sendMinigameEvent({
        type: 'mg_progress',
        gameMode: '2p',
        matchId: twoPMatchId,
        payload: { progress: nextVal },
      });
    }

    if (nextVal >= 100) {
      finishTwoP(idx, true);
    }
  }, [twoPPhase, twoPSubMode, twoPLockUntil, twoPProgress, twoPSignal, multiplayerClient, twoPMatchId, finishTwoP, onPlaySfx]);

  useEffect(() => {
    if (!isOpen || activeTab !== '2p' || twoPPhase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'a') {
        e.preventDefault();
        tapTwoP(0);
      } else if (k === 'l' && twoPSubMode === 'local-2p') {
        e.preventDefault();
        tapTwoP(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, activeTab, twoPPhase, twoPSubMode, tapTwoP]);

  useEffect(() => {
    if (!isOpen || twoPPhase !== 'playing') return;
    const clock = setInterval(() => {
      setTwoPTimeLeft(t => {
        if (t <= 1) {
          clearInterval(clock);
          const curr = twoPProgressRef.current;
          finishTwoP(curr[0] >= curr[1] ? 0 : 1, true);
          return 0;
        }
        return t - 1;
      });
    }, 1000);

    // Host or solo controller cycles traffic-light signals
    const isSignalOwner = twoPSubMode !== 'online' || twoPHostId === localProfile.id;
    const signalTimer = isSignalOwner
      ? setInterval(() => {
          const r = Math.random();
          const sig: DuelSignal = r < 0.28 ? 'red' : r < 0.56 ? 'gold' : 'green';
          setTwoPSignal(sig);
          if (twoPSubMode === 'online') {
            multiplayerClient?.sendMinigameEvent({
              type: 'mg_round',
              gameMode: '2p',
              matchId: twoPMatchId,
              payload: { signal: sig },
            });
          }
        }, 1650)
      : null;

    // AI rival runner for Bot mode
    const botTimer =
      twoPSubMode === 'bot'
        ? setInterval(() => {
            const currSig = twoPSignalRef.current;
            if (currSig === 'red') return;
            const boost = currSig === 'gold' ? 7 : 4;
            const prev = twoPProgressRef.current;
            const p2 = Math.min(100, prev[1] + boost);
            setTwoPProgress([prev[0], p2]);
            if (p2 >= 100) finishTwoP(1, false);
          }, 290)
        : null;

    return () => {
      clearInterval(clock);
      if (signalTimer) clearInterval(signalTimer);
      if (botTimer) clearInterval(botTimer);
    };
  }, [isOpen, twoPPhase, twoPSubMode, twoPHostId, localProfile.id, multiplayerClient, twoPMatchId, finishTwoP]);

  const hostOrStartTwoP = (mode: TwoPSubMode) => {
    setTwoPSubMode(mode);
    setTwoPProgress([0, 0]);
    setTwoPLockUntil([0, 0]);
    setTwoPTimeLeft(22);
    setTwoPWinnerIdx(null);
    setTwoPSignal('green');
    if (mode === 'online') {
      if (twoPHostId === localProfile.id) {
        multiplayerClient?.sendMinigameEvent({
          type: 'mg_start',
          gameMode: '2p',
          matchId: twoPMatchId,
          payload: {},
        });
      }
    }
    setTwoPPhase('playing');
    onPlaySfx('unlock');
  };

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

  // =========================================================================
  // 3P TRIPLE CROWN GAME LOOP
  // =========================================================================
  const finishThreeP = useCallback((finalScores: Record<string, number>, seats: SeatParticipant[]) => {
    setThreePPhase('done');
    const sorted = [...seats].sort((a, b) => (finalScores[b.id] || 0) - (finalScores[a.id] || 0));
    const localRank = sorted.findIndex(s => s.id === localProfile.id);
    const reward = localRank === 0 ? 220 : localRank === 1 ? 120 : 60;
    onAwardPoints(
      reward,
      localRank === 0 ? `3P CHAMPION: +${reward} XP` : `3P RANK #${localRank + 1}: +${reward} XP`,
      localRank === 0 ? '👑' : '🎡'
    );
    if (localRank === 0) confetti({ particleCount: 80, spread: 75, origin: { y: 0.65 } });
    onPlaySfx('pearl');
  }, [localProfile.id, onAwardPoints, onPlaySfx]);

  const advanceThreePRound = useCallback((nextIdx: number) => {
    if (threePHostId !== localProfile.id) return;
    if (nextIdx >= 5) {
      finishThreeP(threePScores, threePSeats);
      multiplayerClient?.sendMinigameEvent({
        type: 'mg_round',
        gameMode: '3p',
        matchId: threePMatchId,
        payload: { nextRound: 5 },
      });
      return;
    }
    setThreePRoundIdx(nextIdx);
    setThreePRoundDoneIds([]);
    setThreePRoundTimeLeft(6);
    setThreePRoundStatus(`Round ${nextIdx + 1} — GO!`);
    multiplayerClient?.sendMinigameEvent({
      type: 'mg_round',
      gameMode: '3p',
      matchId: threePMatchId,
      payload: { nextRound: nextIdx },
    });
  }, [threePHostId, localProfile.id, threePScores, threePSeats, multiplayerClient, threePMatchId, finishThreeP]);

  useEffect(() => {
    if (!isOpen || threePPhase !== 'playing') return;
    const sec = setInterval(() => {
      setThreePRoundTimeLeft(t => {
        if (t <= 1) {
          clearInterval(sec);
          if (threePHostId === localProfile.id) {
            advanceThreePRound(threePRoundIdx + 1);
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);

    // NPC bots react naturally (1.1s–2.5s) on host
    const botTimers: ReturnType<typeof setTimeout>[] = [];
    if (threePHostId === localProfile.id) {
      threePSeats
        .filter(s => s.isBot)
        .forEach(bot => {
          const delay = 1150 + Math.floor(Math.random() * 1400);
          const tid = setTimeout(() => {
            const done = threePDoneRef.current;
            if (done.includes(bot.id)) return;
            const isCorrect = Math.random() < 0.78;
            const orderBonus = Math.max(1, 3 - done.length);
            const delta = isCorrect ? orderBonus : 0;
            threePDoneRef.current = [...done, bot.id];
            setThreePRoundDoneIds(prev => (prev.includes(bot.id) ? prev : [...prev, bot.id]));
            setThreePScores(prev => ({
              ...prev,
              [bot.id]: (prev[bot.id] || 0) + delta,
            }));
            setThreePRoundStatus(
              isCorrect ? `${bot.name} scored +${delta}!` : `${bot.name} missed!`
            );
          }, delay);
          botTimers.push(tid);
        });
    }

    return () => {
      clearInterval(sec);
      botTimers.forEach(clearTimeout);
    };
  }, [isOpen, threePPhase, threePRoundIdx, threePHostId, localProfile.id, threePSeats, advanceThreePRound]);

  // Auto-advance round quickly once all 3 seats answered
  useEffect(() => {
    if (threePPhase !== 'playing' || threePHostId !== localProfile.id) return;
    if (threePRoundDoneIds.length >= 3) {
      const t = setTimeout(() => advanceThreePRound(threePRoundIdx + 1), 650);
      return () => clearTimeout(t);
    }
  }, [threePPhase, threePHostId, localProfile.id, threePRoundDoneIds.length, threePRoundIdx, advanceThreePRound]);

  const startThreePWithFill = () => {
    const filled = [...threePSeats];
    let botIdx = 0;
    while (filled.length < 3 && botIdx < NPC_BOT_POOL.length) {
      const candidate = NPC_BOT_POOL[botIdx++];
      if (!filled.some(s => s.name === candidate.name)) {
        filled.push(candidate);
      }
    }
    const shuffled = Array.from({ length: TRIPLE_CROWN_BANK.length }, (_, i) => i)
      .sort(() => Math.random() - 0.5)
      .slice(0, 5);
    const zero: Record<string, number> = {};
    filled.forEach(s => { zero[s.id] = 0; });

    setThreePHostId(localProfile.id);
    setThreePSeats(filled);
    setThreePPromptOrder(shuffled);
    setThreePScores(zero);
    setThreePRoundIdx(0);
    setThreePRoundDoneIds([]);
    setThreePRoundTimeLeft(6);
    setThreePRoundStatus('Round 1 — GO!');
    setThreePPhase('playing');
    onPlaySfx('unlock');

    multiplayerClient?.sendMinigameEvent({
      type: 'mg_start',
      gameMode: '3p',
      matchId: threePMatchId,
      payload: { seats: filled, order: shuffled },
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

  const handleThreePAnswer = (optIdx: number) => {
    if (threePPhase !== 'playing' || threePRoundDoneIds.includes(localProfile.id)) return;
    const prompt = TRIPLE_CROWN_BANK[threePPromptOrder[threePRoundIdx] ?? 0];
    const isCorrect = optIdx === prompt.correctIdx;
    const orderBonus = Math.max(1, 3 - threePRoundDoneIds.length);
    const deltaPts = isCorrect ? orderBonus : 0;
    const status = isCorrect
      ? `${localProfile.displayName} nailed +${deltaPts}! ⚡`
      : `${localProfile.displayName} missed!`;

    setThreePRoundDoneIds(prev => [...prev, localProfile.id]);
    setThreePScores(prev => ({
      ...prev,
      [localProfile.id]: (prev[localProfile.id] || 0) + deltaPts,
    }));
    setThreePRoundStatus(status);
    onPlaySfx(isCorrect ? 'boost' : 'collect');

    multiplayerClient?.sendMinigameEvent({
      type: 'mg_answer',
      gameMode: '3p',
      matchId: threePMatchId,
      payload: { roundIdx: threePRoundIdx, deltaPts, status },
    });
  };

  if (!isOpen) return null;

  const activeTriplePrompt = TRIPLE_CROWN_BANK[threePPromptOrder[threePRoundIdx] ?? 0];
  const threePSorted = [...threePSeats].sort(
    (a, b) => (threePScores[b.id] || 0) - (threePScores[a.id] || 0)
  );

  return (
    <div className="fixed inset-0 z-50 bg-[#111827]/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[#FDFBF7] dark:bg-[#0F172A] border-[3px] border-[#111827] dark:border-[#CBD5E1] rounded-2xl shadow-[6px_6px_0px_#111827] dark:shadow-[6px_6px_0px_#334155] flex flex-col">
        {/* Top Carnaval Marquee Header */}
        <div className="bg-gradient-to-r from-[#EC4899] via-[#F59E0B] to-[#06B6D4] p-3 sm:p-4 border-b-[3px] border-[#111827] dark:border-[#CBD5E1] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#111827] text-[#FDE047] rounded-full text-[10px] font-mono font-black uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              <span>Global Village Carnaval</span>
            </div>
            <h2 className="font-display font-black text-lg sm:text-xl text-white drop-shadow-[2px_2px_0px_#111827] truncate mt-0.5">
              🎡 PAVILION ARCADE (1P · 2P · 3P)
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

        {/* 1P / 2P / 3P Mode Switcher Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-2.5 sm:p-3 bg-white dark:bg-[#162033] border-b-2 border-[#111827] dark:border-[#334155]">
          {[
            { id: '1p' as const, label: '1P · SOLO', sub: 'Pop Rush', color: 'bg-[#FBBF24] text-[#111827]' },
            { id: '2p' as const, label: '2P · DUEL', sub: 'Karak Sprint', color: 'bg-[#06B6D4] text-[#111827]' },
            { id: '3p' as const, label: '3P · CROWN', sub: 'Triple Blitz', color: 'bg-[#EC4899] text-white' },
          ].map(tab => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-2 px-1.5 rounded-xl border-2 border-[#111827] dark:border-[#CBD5E1] transition-all flex flex-col items-center justify-center min-h-[48px] ${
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
        {/* TAB 1: 1-PLAYER PAVILION POP RUSH                                */}
        {/* ================================================================ */}
        {activeTab === '1p' && (
          <div className="p-3 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl p-2.5 shadow-[2.5px_2.5px_0px_#111827]">
              <div className="flex items-center gap-3">
                <div className="text-center">
                  <div className="text-[9px] font-mono uppercase text-slate-500 dark:text-slate-400">Score</div>
                  <div className="font-display font-black text-lg text-[#111827] dark:text-white">{soloScore}</div>
                </div>
                <div className="text-center">
                  <div className="text-[9px] font-mono uppercase text-slate-500 dark:text-slate-400">Combo</div>
                  <div className="font-mono font-black text-sm text-[#FF5722]">x{soloCombo}</div>
                </div>
                <div className="text-center">
                  <div className="text-[9px] font-mono uppercase text-slate-500 dark:text-slate-400">Best</div>
                  <div className="font-mono font-black text-sm text-[#10B981]">{soloHighScore}</div>
                </div>
              </div>
              <div className="px-3 py-1 bg-[#111827] text-[#FDE047] rounded-full font-mono font-black text-xs">
                ⏱ {soloTimeLeft}s
              </div>
            </div>

            {soloPhase === 'ready' && (
              <div className="text-center py-6 space-y-3 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl p-4">
                <p className="font-display font-black text-base sm:text-lg text-[#111827] dark:text-white">
                  Pop Carnaval Targets (🎯 +10, 🏮 +15, 🪙 +25)
                </p>
                <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
                  Avoid Sandstorm Bombs (💣 -15). Chain hits for up to 4x combo bonus!
                </p>
                <button
                  type="button"
                  onClick={startSoloGame}
                  className="px-6 py-3 bg-[#FBBF24] hover:bg-amber-300 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] font-display font-black text-sm uppercase inline-flex items-center gap-2 min-h-[48px]"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start 1P Midway</span>
                </button>
              </div>
            )}

            {soloPhase === 'playing' && (
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {soloSlots.map(slot => {
                  const icon =
                    slot.kind === 'pearl'
                      ? '🪙'
                      : slot.kind === 'lantern'
                      ? '🏮'
                      : slot.kind === 'target'
                      ? '🎯'
                      : slot.kind === 'bomb'
                      ? '💣'
                      : '';
                  const bg =
                    slot.kind === 'pearl'
                      ? 'bg-[#FEF08A] border-[#CA8A04]'
                      : slot.kind === 'lantern'
                      ? 'bg-[#FED7AA] border-[#EA580C]'
                      : slot.kind === 'target'
                      ? 'bg-[#BAE6FD] border-[#0284C7]'
                      : slot.kind === 'bomb'
                      ? 'bg-[#FECACA] border-[#DC2626]'
                      : 'bg-slate-100 dark:bg-[#1E293B] border-[#111827]/30 dark:border-[#334155]';
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => handleSoloTap(slot.id)}
                      className={`h-20 sm:h-24 rounded-xl border-2 border-[#111827] dark:border-[#CBD5E1] ${bg} shadow-[3px_3px_0px_#111827] active:translate-y-0.5 flex flex-col items-center justify-center transition-transform select-none`}
                    >
                      <span className="text-3xl sm:text-4xl leading-none">{icon || '🎪'}</span>
                      <span className="font-mono font-black text-[9px] mt-1 text-[#111827] dark:text-slate-200">
                        {slot.kind === 'bomb' ? '-15' : slot.kind ? 'TAP!' : '...'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {soloPhase === 'done' && (
              <div className="text-center py-5 space-y-3 bg-[#FEF3C7] dark:bg-[#1E293B] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-4 shadow-[3px_3px_0px_#111827]">
                <Trophy className="w-10 h-10 mx-auto text-[#D97706]" />
                <div className="font-display font-black text-xl text-[#111827] dark:text-white">
                  FINAL SCORE: {soloScore} PTS!
                </div>
                <div className="text-xs font-mono font-bold text-[#059669] dark:text-[#34D399]">
                  +{Math.min(200, Math.max(25, Math.round(soloScore / 2)))} XP added to your World Score!
                </div>
                <button
                  type="button"
                  onClick={startSoloGame}
                  className="px-5 py-2.5 bg-[#10B981] text-white border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] font-display font-black text-xs uppercase inline-flex items-center gap-1.5 min-h-[48px]"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Play Again</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: 2-PLAYER NEON KARAK SPRINT DUEL                           */}
        {/* ================================================================ */}
        {activeTab === '2p' && (
          <div className="p-3 sm:p-4 space-y-3">
            {twoPPhase === 'lobby' && (
              <div className="space-y-3 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl p-3.5 shadow-[2.5px_2.5px_0px_#111827]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-black text-sm sm:text-base text-[#111827] dark:text-white">
                    Choose 2-Player Mode
                  </span>
                  <span className="px-2 py-0.5 bg-[#E0F2FE] text-[#0369A1] border border-[#0284C7] rounded-full text-[10px] font-mono font-bold">
                    {livePlayers.length} Live Nearby
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => hostOrStartTwoP('bot')}
                    className="p-2.5 bg-[#FBBF24] hover:bg-amber-300 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[2.5px_2.5px_0px_#111827] flex flex-col items-center gap-1 min-h-[48px]"
                  >
                    <Bot className="w-5 h-5" />
                    <span className="font-display font-black text-xs">VS AI SENJU</span>
                    <span className="font-mono text-[9px]">Instant 2P Duel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => hostOrStartTwoP('local-2p')}
                    className="p-2.5 bg-[#38BDF8] hover:bg-sky-300 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[2.5px_2.5px_0px_#111827] flex flex-col items-center gap-1 min-h-[48px]"
                  >
                    <Keyboard className="w-5 h-5" />
                    <span className="font-display font-black text-xs">2P SAME SCREEN</span>
                    <span className="font-mono text-[9px]">[A] vs [L] / Split</span>
                  </button>
                  <button
                    type="button"
                    onClick={broadcastTwoPInvite}
                    className="p-2.5 bg-[#EC4899] hover:bg-pink-400 text-white border-2 border-[#111827] rounded-xl shadow-[2.5px_2.5px_0px_#111827] flex flex-col items-center gap-1 min-h-[48px]"
                  >
                    <Users className="w-5 h-5" />
                    <span className="font-display font-black text-xs">ONLINE INVITE</span>
                    <span className="font-mono text-[9px]">Table #{twoPMatchId}</span>
                  </button>
                </div>

                {twoPSubMode === 'online' && (
                  <div className="bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-dashed border-[#111827] dark:border-[#475569] rounded-xl p-2.5 flex items-center justify-between gap-2">
                    <div className="text-xs font-mono text-[#111827] dark:text-slate-200">
                      {twoPRemotePlayer
                        ? `✅ ${twoPRemotePlayer.name} joined your 2P table!`
                        : `📡 Invite sent to room! Waiting for Player 2…`}
                    </div>
                    {twoPRemotePlayer && twoPHostId === localProfile.id && (
                      <button
                        type="button"
                        onClick={() => hostOrStartTwoP('online')}
                        className="px-3 py-1.5 bg-[#10B981] text-white border-2 border-[#111827] rounded-lg font-display font-black text-xs min-h-[40px]"
                      >
                        START MATCH!
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {twoPPhase !== 'lobby' && (
              <div className="space-y-3">
                {/* Traffic Light Signal Banner */}
                <div
                  className={`border-2 border-[#111827] rounded-xl p-3 text-center shadow-[3px_3px_0px_#111827] transition-colors ${
                    twoPSignal === 'red'
                      ? 'bg-[#EF4444] text-white'
                      : twoPSignal === 'gold'
                      ? 'bg-[#FBBF24] text-[#111827]'
                      : 'bg-[#10B981] text-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono font-black uppercase">
                    <span>{twoPSubMode === 'online' ? '🌐 Online 2P' : twoPSubMode === 'local-2p' ? '⌨️ Shared 2P' : '🤖 Vs Rival'}</span>
                    <span>⏱ {twoPTimeLeft}s</span>
                  </div>
                  <div className="font-display font-black text-lg sm:text-xl mt-0.5">
                    {twoPSignal === 'red'
                      ? '🛑 RED LIGHT — DO NOT TAP! (-8%)'
                      : twoPSignal === 'gold'
                      ? '⚡ GOLDEN KARAK FEVER — MASH x2!'
                      : '🟢 GREEN LIGHT — TAP TO SPRINT!'}
                  </div>
                </div>

                {/* Live Race Bars */}
                {[0, 1].map(idx => (
                  <div key={idx} className="bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl p-2.5">
                    <div className="flex justify-between text-xs font-mono font-black text-[#111827] dark:text-white mb-1">
                      <span>{idx === 0 ? '🔵' : '🟠'} {twoPNames[idx]}</span>
                      <span>{twoPProgress[idx]}%</span>
                    </div>
                    <div className="w-full h-4 bg-slate-200 dark:bg-slate-800 border-2 border-[#111827] rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-100 ${idx === 0 ? 'bg-[#1B3FFF]' : 'bg-[#FF5722]'}`}
                        style={{ width: `${twoPProgress[idx]}%` }}
                      />
                    </div>
                  </div>
                ))}

                {twoPPhase === 'playing' && (
                  <div className={`grid ${twoPSubMode === 'local-2p' ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                    <button
                      type="button"
                      onClick={() => tapTwoP(0)}
                      className="py-4 bg-[#1B3FFF] hover:bg-blue-600 active:scale-95 text-white border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] font-display font-black text-base uppercase min-h-[56px] select-none"
                    >
                      <Zap className="w-5 h-5 inline mr-1" />
                      {twoPSubMode === 'local-2p' ? 'P1 TAP [A]' : 'TAP / SPACE TO DASH!'}
                    </button>
                    {twoPSubMode === 'local-2p' && (
                      <button
                        type="button"
                        onClick={() => tapTwoP(1)}
                        className="py-4 bg-[#FF5722] hover:bg-orange-600 active:scale-95 text-white border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] font-display font-black text-base uppercase min-h-[56px] select-none"
                      >
                        <Zap className="w-5 h-5 inline mr-1" />
                        P2 TAP [L]
                      </button>
                    )}
                  </div>
                )}

                {twoPPhase === 'done' && (
                  <div className="bg-[#FEF3C7] dark:bg-[#1E293B] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-4 text-center space-y-2 shadow-[3px_3px_0px_#111827]">
                    <div className="font-display font-black text-lg text-[#111827] dark:text-white">
                      🏆 {twoPWinnerIdx === 0 ? `${twoPNames[0]} WINS THE DUEL!` : `${twoPNames[1]} TAKES THE WIN!`}
                    </div>
                    <button
                      type="button"
                      onClick={() => setTwoPPhase('lobby')}
                      className="px-5 py-2.5 bg-[#10B981] text-white border-2 border-[#111827] rounded-xl shadow-[2.5px_2.5px_0px_#111827] font-display font-black text-xs uppercase min-h-[48px]"
                    >
                      Back to 2P Modes
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: 3-PLAYER GLOBAL VILLAGE TRIPLE CROWN                      */}
        {/* ================================================================ */}
        {activeTab === '3p' && (
          <div className="p-3 sm:p-4 space-y-3">
            {threePPhase === 'lobby' && (
              <div className="space-y-3 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl p-3.5 shadow-[2.5px_2.5px_0px_#111827]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display font-black text-sm sm:text-base text-[#111827] dark:text-white">
                      👑 3-Player Triple Crown Lobby
                    </h3>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Up to 3 live friends or fill empty seats with POYALO NPCs!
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

                {/* 3 Seat Slots */}
                <div className="grid grid-cols-3 gap-2">
                  {[0, 1, 2].map(idx => {
                    const seat = threePSeats[idx];
                    return (
                      <div
                        key={idx}
                        className="p-2 bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#475569] rounded-xl text-center"
                      >
                        <div className="text-[9px] font-mono font-black text-slate-500">SEAT {idx + 1}</div>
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
                  onClick={startThreePWithFill}
                  className="w-full py-3 bg-[#FBBF24] hover:bg-amber-300 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] font-display font-black text-sm uppercase flex items-center justify-center gap-2 min-h-[48px]"
                >
                  <Crown className="w-4 h-4" />
                  <span>
                    {threePSeats.length === 3
                      ? 'Start 3-Player Online Match!'
                      : `Fill Open Seats with NPCs & Start (3P)`}
                  </span>
                </button>
              </div>
            )}

            {threePPhase !== 'lobby' && (
              <div className="space-y-3">
                {/* 3-Player Live Scoreboard */}
                <div className="grid grid-cols-3 gap-2">
                  {threePSorted.map((seat, rank) => (
                    <div
                      key={seat.id}
                      className={`p-2 rounded-xl border-2 border-[#111827] text-center shadow-[2px_2px_0px_#111827] ${
                        rank === 0
                          ? 'bg-[#FEF08A] text-[#111827]'
                          : 'bg-white dark:bg-[#162033] text-[#111827] dark:text-white'
                      }`}
                    >
                      <div className="text-[9px] font-mono font-black">
                        {rank === 0 ? '👑 #1' : `#${rank + 1}`} {seat.isBot ? '(NPC)' : ''}
                      </div>
                      <div className="font-display font-black text-xs truncate">{seat.name}</div>
                      <div className="font-mono font-black text-base text-[#EC4899]">{threePScores[seat.id] || 0} PTS</div>
                    </div>
                  ))}
                </div>

                {threePPhase === 'playing' && activeTriplePrompt && (
                  <div className="bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl p-3 space-y-2.5 shadow-[3px_3px_0px_#111827]">
                    <div className="flex items-center justify-between text-[10px] font-mono font-black">
                      <span className="px-2 py-0.5 bg-[#EC4899] text-white rounded-full">
                        ROUND {threePRoundIdx + 1} / 5
                      </span>
                      <span className="text-[#FF5722]">⏱ {threePRoundTimeLeft}s · {threePRoundStatus}</span>
                    </div>
                    <h4 className="font-display font-black text-base sm:text-lg text-[#111827] dark:text-white text-center">
                      {activeTriplePrompt.question}
                    </h4>
                    <div className="grid grid-cols-2 gap-2">
                      {activeTriplePrompt.options.map((opt, idx) => {
                        const alreadyAnswered = threePRoundDoneIds.includes(localProfile.id);
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={alreadyAnswered}
                            onClick={() => handleThreePAnswer(idx)}
                            className={`p-3 rounded-xl border-2 border-[#111827] shadow-[2.5px_2.5px_0px_#111827] flex items-center gap-2 font-display font-black text-xs sm:text-sm min-h-[52px] transition-all ${
                              alreadyAnswered
                                ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                                : 'bg-[#FDFBF7] dark:bg-[#0F172A] hover:bg-[#FBBF24] hover:text-[#111827] text-[#111827] dark:text-white active:translate-y-0.5'
                            }`}
                          >
                            <span className="text-xl flex-shrink-0">{opt.emoji}</span>
                            <span className="text-left leading-tight break-words">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {threePPhase === 'done' && (
                  <div className="bg-[#FEF3C7] dark:bg-[#1E293B] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-4 text-center space-y-2 shadow-[3px_3px_0px_#111827]">
                    <Crown className="w-10 h-10 mx-auto text-[#D97706]" />
                    <div className="font-display font-black text-lg text-[#111827] dark:text-white">
                      🏆 CHAMPION: {threePSorted[0]?.name} ({threePScores[threePSorted[0]?.id || ''] || 0} PTS)!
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
                      className="px-5 py-2.5 bg-[#EC4899] text-white border-2 border-[#111827] rounded-xl shadow-[2.5px_2.5px_0px_#111827] font-display font-black text-xs uppercase min-h-[48px]"
                    >
                      Play Another 3P Tournament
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
