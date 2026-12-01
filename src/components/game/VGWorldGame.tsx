import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { Keyboard } from 'lucide-react';
import { INITIAL_VG_WORLD_COLLECTIBLES } from '../../data/gameAssets';
import { WORLD_LANDMARKS, WorldLandmark } from '../../data/worldLandmarks';
import {
  ChatMessage,
  CollectibleItem,
  MinigameMode,
  MinigameNetworkEvent,
  MultiplayerConnectionMode,
  RemotePlayer,
  RoleplayAction,
  RoleplayProfile,
  TravelEmote
} from '../../types/game';
import { GlobalVillageArcadeModal } from './GlobalVillageArcadeModal';
import {
  applyCharacterPose,
  CharacterBillboard,
  CharacterRig,
  createCharacterBillboard,
  createCharacterRig,
  disposeObjectTree,
  updateCharacterBillboard
} from './characterRig';
import {
  getConfiguredWsUrl,
  getInitialRoomCode,
  loadRoleplayProfile,
  MultiplayerClient,
  saveConfiguredWsUrl,
  saveRoleplayProfile,
  saveRoomCode
} from '../../services/multiplayerClient';
import { VirtualJoystick } from './VirtualJoystick';
import { GameHUD } from './GameHUD';
import { PlaceSearchModal } from './PlaceSearchModal';
import { RoleplayDrawer } from './RoleplayDrawer';
import { MultiplayerChatOverlay } from './MultiplayerChatOverlay';
import aadhuWaveAudioUrl from '../../assets/audio/aadhu_wave.mp3';
import aadhuDanceAudioUrl from '../../assets/audio/aadhu_dance.mp3';
import senjuSitAudioUrl from '../../assets/audio/senju_sit.mp3';

interface VGWorldGameProps {
  onScoreUpdate?: (score: number, collectedCount: number) => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onShowNavigationBars?: () => void;
  isDarkMode?: boolean;
}

type TimeOfDay = 'day' | 'sunset' | 'night';

// ---------------------------------------------------------------------------
// WEB AUDIO SOUND SYNTH — 100% offline
// ---------------------------------------------------------------------------
function playSoundEffect(type: 'pickup' | 'jump' | 'bounce' | 'boost' | 'chest' | 'teleport') {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    switch (type) {
      case 'jump':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(480, now + 0.15);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
        osc.start(now); osc.stop(now + 0.18);
        break;
      case 'bounce':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.exponentialRampToValueAtTime(750, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(320, now + 0.3);
        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
        osc.start(now); osc.stop(now + 0.35);
        break;
      case 'boost':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(1100, now + 0.18);
        osc.frequency.exponentialRampToValueAtTime(150, now + 0.4);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
        osc.start(now); osc.stop(now + 0.4);
        break;
      case 'chest':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.exponentialRampToValueAtTime(1046.50, now + 0.24);
        gain.gain.setValueAtTime(0.35, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.55);
        osc.start(now); osc.stop(now + 0.55);
        break;
      case 'teleport':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(1350, now + 0.25);
        gain.gain.setValueAtTime(0.35, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.38);
        osc.start(now); osc.stop(now + 0.38);
        break;
      default:
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
        osc.start(now); osc.stop(now + 0.3);
    }
  } catch { /* silently ignore audio errors on unsupported browsers */ }
}

// ---------------------------------------------------------------------------
// MAIN COMPONENT
// ---------------------------------------------------------------------------
export const VGWorldGame: React.FC<VGWorldGameProps> = ({
  onScoreUpdate,
  isFullscreen = false,
  onToggleFullscreen,
  onShowNavigationBars,
  isDarkMode = false
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );
  const [showTouchJoystick, setShowTouchJoystick] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    return window.innerWidth < 768 || coarse;
  });
  const [showDesktopControls, setShowDesktopControls] = useState<boolean>(true);
  const [isPointerLocked, setIsPointerLocked] = useState<boolean>(false);
  const [openChatSignal, setOpenChatSignal] = useState<number>(0);

  // React state — kept minimal to avoid unnecessary re-renders of 3D scene
  const [collectibles, setCollectibles] = useState<CollectibleItem[]>(INITIAL_VG_WORLD_COLLECTIBLES);
  const [score, setScore] = useState<number>(0);
  const [unlockedItem, setUnlockedItem] = useState<CollectibleItem | null>(null);
  const [nearbyPlayerName, setNearbyPlayerName] = useState<string | undefined>(undefined);
  const [nearbyPlayerEmote, setNearbyPlayerEmote] = useState<string | undefined>(undefined);
  const [playerEmote, setPlayerEmote] = useState<{ text: string; expires: number } | null>(null);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(() => (isDarkMode ? 'night' : 'day'));
  const prevDarkModeRef = useRef<boolean>(isDarkMode);
  useEffect(() => {
    if (prevDarkModeRef.current !== isDarkMode) {
      prevDarkModeRef.current = isDarkMode;
      setTimeOfDay(isDarkMode ? 'night' : 'day');
    }
  }, [isDarkMode]);
  const [speedBoostActive, setSpeedBoostActive] = useState<boolean>(false);
  const [activeBadge, setActiveBadge] = useState<{ text: string; icon: string } | null>(null);
  const [showPlaceSearch, setShowPlaceSearch] = useState<boolean>(false);
  const [activeWaypoint, setActiveWaypoint] = useState<WorldLandmark | null>(null);
  const [playerCoords, setPlayerCoords] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
  const [waypointDistance, setWaypointDistance] = useState<number>(0);
  const [discoveredLandmarks, setDiscoveredLandmarks] = useState<string[]>([]);

  // Multiplayer & Roleplay state
  const [rpProfile, setRpProfile] = useState<RoleplayProfile>(() => loadRoleplayProfile());
  const [roomCode, setRoomCode] = useState<string>(() => getInitialRoomCode());
  const [wsUrl, setWsUrl] = useState<string>(() => getConfiguredWsUrl());
  const [connectionMode, setConnectionMode] = useState<MultiplayerConnectionMode>('local-tabs');
  const [statusDetail, setStatusDetail] = useState<string | undefined>(undefined);
  const [livePlayers, setLivePlayers] = useState<RemotePlayer[]>([]);
  const [showNpcs, setShowNpcs] = useState<boolean>(true);
  const [showRoleplayDrawer, setShowRoleplayDrawer] = useState<boolean>(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [currentAction, setCurrentAction] = useState<RoleplayAction>('idle');

  // Global Village Carnaval Minigames state
  const [showGlobalVillageModal, setShowGlobalVillageModal] = useState<boolean>(false);
  const [gvInitialMode, setGvInitialMode] = useState<MinigameMode>('1p');
  const [nearGvZone, setNearGvZone] = useState<MinigameMode | 'hub' | null>(null);
  const [incomingMinigameEvent, setIncomingMinigameEvent] = useState<MinigameNetworkEvent | null>(null);
  const [pendingMinigameInvite, setPendingMinigameInvite] = useState<{
    gameMode: '2p' | '3p';
    matchId: string;
    hostName: string;
  } | null>(null);
  const lastGvZoneRef = useRef<MinigameMode | 'hub' | null>(null);
  const openArcadeModalRef = useRef<((mode?: MinigameMode) => void) | null>(null);

  // Score callback & UI hotkey refs — prevent re-mounting 3D scene on React prop/state updates
  const onScoreUpdateRef = useRef(onScoreUpdate);
  useEffect(() => { onScoreUpdateRef.current = onScoreUpdate; }, [onScoreUpdate]);
  const onToggleFullscreenRef = useRef(onToggleFullscreen);
  useEffect(() => { onToggleFullscreenRef.current = onToggleFullscreen; }, [onToggleFullscreen]);
  const handleToggleTimeOfDayRef = useRef<(() => void) | null>(null);
  const handleSelectActionRef = useRef<((a: RoleplayAction) => void) | null>(null);
  const showTouchJoystickRef = useRef<boolean>(showTouchJoystick);
  useEffect(() => { showTouchJoystickRef.current = showTouchJoystick; }, [showTouchJoystick]);
  const composerOpenRef = useRef<boolean>(false);
  const modalOpenRef = useRef<boolean>(false);
  const togglePointerLockRef = useRef<(() => void) | null>(null);
  const exitPointerLockRef = useRef<(() => void) | null>(null);

  // Atmosphere sync — fast path, never rebuilds WebGL scene
  const updateAtmosphereRef = useRef<((mode: TimeOfDay) => void) | null>(null);
  useEffect(() => {
    if (updateAtmosphereRef.current) updateAtmosphereRef.current(timeOfDay);
  }, [timeOfDay]);

  // Game refs — all mutable game state lives here to avoid React overhead in animate()
  const jumpRequestedAtRef = useRef<number>(0);
  const speedBoostExpiresRef = useRef<number>(0);
  const speedBoostActiveRef = useRef<boolean>(false); // mirrors React state without triggering renders every frame
  const teleportTargetRef = useRef<{ x: number; y: number; z: number; landmarkName: string; cameraAngle?: number } | null>(null);
  const activeWaypointRef = useRef<WorldLandmark | null>(null);
  const moveVectorRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const keysPressed = useRef<{ [key: string]: boolean }>({});
  const scoreRef = useRef<number>(0);
  const collectedIdsRef = useRef<Set<string>>(new Set()); // authoritative source for what's been collected
  const boostPadCooldownRef = useRef<{ [k: string]: number }>({}); // per-pad boost cooldown timestamps
  const respawnTimersRef = useRef<{ [id: string]: number }>({}); // timestamps for 45s secret loot respawns
  const lastNearbyRef = useRef<string | undefined>(undefined);
  const lastCoordsRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const lastWaypointDistRef = useRef<number>(-1);

  // Badge ref — avoid stale closure issue
  const activeBadgeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showBadge = useCallback((text: string, icon: string) => {
    if (activeBadgeTimeoutRef.current) clearTimeout(activeBadgeTimeoutRef.current);
    setActiveBadge({ text, icon });
    activeBadgeTimeoutRef.current = setTimeout(() => setActiveBadge(null), 2400);
  }, []);

  // Sync waypoint ref
  useEffect(() => { activeWaypointRef.current = activeWaypoint; }, [activeWaypoint]);

  // Multiplayer refs synced cleanly for animate() zero-overhead reads
  const npcPlayersRef = useRef<RemotePlayer[]>([
    { id: 'usr_rohan',  displayName: 'Rohan',   role: 'Tourista',     avatarColor: '#1B3FFF', isNpc: true, x:  -3.5, y: 0.0,  z:  -6.5, rotationY:  0.4, currentEmote: 'Hello! Enjoying the sights! 👋' },
    { id: 'usr_fatima', displayName: 'Fatima',  role: 'Spice Guide',  avatarColor: '#FF5722', isNpc: true, x:  -7.0, y: 0.0,  z:  28.0, rotationY: -1.5, currentEmote: 'The fragrant spices smell amazing! 🧄' },
    { id: 'usr_alex',   displayName: 'Alex',    role: 'Traveler',     avatarColor: '#10B981', isNpc: true, x:  26.0, y: 3.6,  z:   2.0, rotationY: -1.5, currentEmote: 'Crossing the Creek! 🌉' },
    { id: 'usr_zayn',   displayName: 'Zayn',    role: 'Local',        avatarColor: '#EC4899', isNpc: true, x:  44.0, y: 0.0,  z: -31.0, rotationY: -0.8, currentEmote: 'So peaceful by the fountain ⛲' },
    { id: 'usr_aadhu',  displayName: 'Aadhu',   role: 'Runner',       avatarColor: '#EF4444', customVariant: 'aadhu', isNpc: true, x: -31.6, y: 0.25, z:  56.0, rotationY:  0.35, scale: 0.80, currentEmote: 'Bro Momo, seriously—why is Neychor literally the best?! 🤔👑' },
    { id: 'usr_momo',   displayName: 'Momo',    role: 'Local',        avatarColor: '#93C5FD', customVariant: 'momo',  isNpc: true, x: -28.4, y: 0.25, z:  56.0, rotationY: -0.35, scale: 1.04, currentEmote: 'Idk man, don’t ask—Neychor just IS the absolute best! 😎👑' },
    { id: 'usr_karim',  displayName: 'Karim',   role: 'Karak Master', avatarColor: '#EF4444', isNpc: true, x:  82.5, y: 0.0,  z:  10.5, rotationY: -1.1, currentEmote: 'Fresh saffron Karak & sea breeze! ☕' },
    { id: 'usr_nova',   displayName: 'Nova',    role: 'Sky Pilot',    avatarColor: '#06B6D4', isNpc: true, x:   4.0, y: 0.0,  z: -90.0, rotationY:  0.2, currentEmote: 'Holo-Deck views are unreal from up top! 🛸' },
    { id: 'usr_layla',  displayName: 'Layla',   role: 'Historian',    avatarColor: '#B45309', isNpc: true, x: -79.5, y: 0.15, z:  34.0, rotationY:  1.4, currentEmote: 'Welcome to Al Reef courtyard! 🧭' },
    { id: 'usr_senju',  displayName: 'Senju',   role: 'MDX Student',  avatarColor: '#403B3E', customVariant: 'senju', isNpc: true, x:  66.0, y: 0.1,  z: -58.5, rotationY:  0.0, scale: 1.04, currentEmote: 'Yo welcome to MDX Dubai! Delete negativity & grab Karak! 📱😎' },
  ]);
  const livePlayersRef = useRef<RemotePlayer[]>([]);
  const showNpcsRef = useRef<boolean>(true);
  const currentActionRef = useRef<RoleplayAction>('idle');
  const localTransformRef = useRef({ x: 0, y: 0, z: 0, rotationY: 0 });
  const localProfileRef = useRef<RoleplayProfile>(rpProfile);
  const updateLocalJacketRef = useRef<((color: string) => void) | null>(null);
  const multiplayerClientRef = useRef<MultiplayerClient | null>(null);
  const activeVoiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const npcReactionUntilRef = useRef<Record<string, number>>({});

  const playNpcVoiceClip = useCallback((url: string) => {
    if (activeVoiceAudioRef.current) {
      activeVoiceAudioRef.current.pause();
      activeVoiceAudioRef.current.currentTime = 0;
    }
    const audio = new Audio(url);
    audio.volume = 0.9;
    activeVoiceAudioRef.current = audio;
    audio.play().catch(() => {});
  }, []);

  useEffect(() => { livePlayersRef.current = livePlayers; }, [livePlayers]);
  useEffect(() => { showNpcsRef.current = showNpcs; }, [showNpcs]);
  useEffect(() => { localProfileRef.current = rpProfile; }, [rpProfile]);

  // Connect & maintain multiplayer room session cleanly
  useEffect(() => {
    const client = new MultiplayerClient({
      onModeChange: (mode, detail) => {
        setConnectionMode(mode);
        setStatusDetail(detail);
      },
      onPlayersChange: (players) => {
        setLivePlayers(players);
      },
      onChatMessage: (message) => {
        setChatMessages((prev) => [...prev.slice(-29), message]);
      },
      onMinigameEvent: (ev) => {
        setIncomingMinigameEvent(ev);
        if (ev.type === 'mg_lobby' && ev.payload?.action === 'invite') {
          setPendingMinigameInvite({
            gameMode: ev.gameMode,
            matchId: ev.matchId,
            hostName: String(ev.payload?.hostName || ev.senderName),
          });
        }
      },
    });
    multiplayerClientRef.current = client;

    const connectCurrent = () => {
      client.connect(localProfileRef.current, roomCode, wsUrl, {
        ...localTransformRef.current,
        action: currentActionRef.current,
      });
    };

    connectCurrent();

    const onOnlineStatusChange = () => connectCurrent();
    const onBeforeUnload = () => client.dispose();
    window.addEventListener('online', onOnlineStatusChange);
    window.addEventListener('offline', onOnlineStatusChange);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      window.removeEventListener('online', onOnlineStatusChange);
      window.removeEventListener('offline', onOnlineStatusChange);
      window.removeEventListener('beforeunload', onBeforeUnload);
      client.dispose();
      multiplayerClientRef.current = null;
    };
  }, [roomCode, wsUrl]);

  // ---------------------------------------------------------------------------
  // CALLBACKS — stable refs, never recreated
  // ---------------------------------------------------------------------------
  const handleJoystickMove = useCallback((vec: { x: number; y: number }) => {
    moveVectorRef.current = vec;
  }, []);

  const handleSendChat = useCallback((text: string) => {
    setPlayerEmote({ text, expires: Date.now() + 5500 });
    multiplayerClientRef.current?.sendChat(text);
  }, []);

  const handleSendEmote = useCallback((emote: TravelEmote) => {
    handleSendChat(emote);
  }, [handleSendChat]);

  const handleSelectAction = useCallback((next: RoleplayAction) => {
    currentActionRef.current = next;
    setCurrentAction(next);
    multiplayerClientRef.current?.sendState({
      ...localTransformRef.current,
      action: next,
    });

    const { x: px, z: pz } = localTransformRef.current;
    const now = Date.now();
    const aadhu = npcPlayersRef.current.find(n => n.id === 'usr_aadhu');
    if (aadhu && Math.hypot(px - aadhu.x, pz - aadhu.z) <= 9.0) {
      if (next === 'wave') {
        aadhu.action = 'wave';
        npcReactionUntilRef.current.usr_aadhu = now + 3500;
        playNpcVoiceClip(aadhuWaveAudioUrl);
      } else if (next === 'dance') {
        aadhu.action = 'dance';
        npcReactionUntilRef.current.usr_aadhu = now + 4500;
        playNpcVoiceClip(aadhuDanceAudioUrl);
      }
    }

    const senju = npcPlayersRef.current.find(n => n.id === 'usr_senju');
    if (senju && Math.hypot(px - senju.x, pz - senju.z) <= 9.0) {
      if (next === 'sit') {
        senju.action = 'sit';
        npcReactionUntilRef.current.usr_senju = now + 15000;
        playNpcVoiceClip(senjuSitAudioUrl);
      }
    }
  }, [playNpcVoiceClip]);

  const handleUpdateProfile = useCallback((next: RoleplayProfile) => {
    setRpProfile(next);
    saveRoleplayProfile(next);
    updateLocalJacketRef.current?.(next.avatarColor);
    multiplayerClientRef.current?.updateProfile(next);
    showBadge(`JOINED AS ${next.displayName.toUpperCase()}`, '🎭');
  }, [showBadge]);

  const handleChangeRoom = useCallback((nextRoom: string) => {
    const clean = saveRoomCode(nextRoom);
    setChatMessages([]);
    setRoomCode(clean);
    showBadge(`ROOM #${clean.toUpperCase()}`, '🌐');
  }, [showBadge]);

  const handleSaveWsUrl = useCallback((nextUrl: string) => {
    const clean = saveConfiguredWsUrl(nextUrl);
    setWsUrl(clean);
    showBadge(clean ? 'LINKING CLOUD SERVER...' : 'SWITCHED TO LOCAL TABS', '🔌');
  }, [showBadge]);

  const handleLocatePlayer = useCallback((player: RemotePlayer) => {
    const faceAngle = player.rotationY || 0;
    const targetX = player.x + Math.sin(faceAngle) * 2.6;
    const targetZ = player.z + Math.cos(faceAngle) * 2.6;
    const safeX = targetX > 89 && (targetZ < 11 || targetZ > 17)
      ? 88.5
      : Math.max(-113, Math.min(112, targetX));
    teleportTargetRef.current = {
      x: safeX,
      y: player.y || 0,
      z: Math.max(-123, Math.min(123, targetZ)),
      landmarkName: player.displayName,
      cameraAngle: faceAngle,
    };
  }, []);

  const handleJump = useCallback(() => {
    jumpRequestedAtRef.current = Date.now();
  }, []);

  // Auto-clear local speech bubble emote cleanly when timer expires
  useEffect(() => {
    if (!playerEmote) return;
    const delay = Math.max(0, playerEmote.expires - Date.now());
    const t = setTimeout(() => setPlayerEmote(null), delay);
    return () => clearTimeout(t);
  }, [playerEmote]);

  const handleSprint = useCallback(() => {
    speedBoostExpiresRef.current = Date.now() + 3500;
    playSoundEffect('boost');
    showBadge('TURBO SPRINT!', '⚡');
  }, [showBadge]);

  const handleToggleTimeOfDay = useCallback(() => {
    setTimeOfDay(prev => prev === 'day' ? 'sunset' : prev === 'sunset' ? 'night' : 'day');
  }, []);
  useEffect(() => {
    handleToggleTimeOfDayRef.current = handleToggleTimeOfDay;
    handleSelectActionRef.current = handleSelectAction;
  }, [handleToggleTimeOfDay, handleSelectAction]);

  useEffect(() => {
    modalOpenRef.current = showPlaceSearch || showRoleplayDrawer || showGlobalVillageModal;
    if (showPlaceSearch || showRoleplayDrawer || showGlobalVillageModal) {
      keysPressed.current = {};
      exitPointerLockRef.current?.();
    }
  }, [showPlaceSearch, showRoleplayDrawer, showGlobalVillageModal]);

  const handleOpenGlobalVillageArcade = useCallback((mode: MinigameMode = '1p') => {
    setGvInitialMode(mode);
    setShowGlobalVillageModal(true);
    exitPointerLockRef.current?.();
  }, []);

  useEffect(() => {
    openArcadeModalRef.current = handleOpenGlobalVillageArcade;
  }, [handleOpenGlobalVillageArcade]);

  const handleAwardMinigamePoints = useCallback((points: number, label: string, emoji: string) => {
    scoreRef.current += points;
    setScore(scoreRef.current);
    onScoreUpdateRef.current?.(scoreRef.current, collectedIdsRef.current.size);
    showBadge(label, emoji);
  }, [showBadge]);

  const handleTeleportTo = useCallback((landmark: WorldLandmark) => {
    if (landmark.id === 'qasba-canal') {
      teleportTargetRef.current = {
        x: -30,
        y: 0.25,
        z: 58.6,
        landmarkName: landmark.name,
        cameraAngle: 0,
      };
      return;
    }
    if (landmark.id === 'global-village') {
      teleportTargetRef.current = {
        x: 11,
        y: 0.12,
        z: 87.2,
        landmarkName: landmark.name,
        cameraAngle: Math.PI,
      };
      return;
    }
    const isSouth = landmark.coords.z > 0;
    teleportTargetRef.current = {
      x: landmark.coords.x,
      y: landmark.coords.y,
      z: landmark.coords.z + (isSouth ? -4.5 : 4.5),
      landmarkName: landmark.name,
      cameraAngle: isSouth ? Math.PI : 0,
    };
  }, []);

  // ---------------------------------------------------------------------------
  // MAIN THREE.JS SETUP EFFECT — runs once only ([])
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. SCENE
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#87CEEB');
    scene.fog = new THREE.FogExp2('#87CEEB', 0.007);

    // 2. CAMERA
    const width  = container.clientWidth  || window.innerWidth;
    const height = container.clientHeight || (window.innerHeight - 130);
    const isMobile = width < 768;
    const isDesktop = width >= 1024;
    const aspect = width / height;
    const fov = aspect < 1.0 ? 66 : 50;
    const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 750);
    const targetCameraPos = new THREE.Vector3();

    // 3. RENDERER (Crisp anti-aliased rendering with soft shadows; 2x Retina & 2048 shadows on Desktop)
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      precision: 'highp',
      stencil: false,
      depth: true
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isDesktop ? 2.0 : 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap; // Ultra-crisp soft shadows
    container.appendChild(renderer.domElement);

    // 4. LIGHTING
    const ambientLight = new THREE.AmbientLight('#FFFBEB', 0.85);
    scene.add(ambientLight);
    const hemiLight = new THREE.HemisphereLight('#FFFFFF', '#E8D2A6', 0.6);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#F59E0B', 2.0);
    sunLight.position.set(45, 55, 30);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(isDesktop ? 2048 : 1024, isDesktop ? 2048 : 1024);
    const shadowExtent = isDesktop ? 46 : 32;
    sunLight.shadow.camera.near   =  10;
    sunLight.shadow.camera.far    =  160;
    sunLight.shadow.camera.left   = -shadowExtent;
    sunLight.shadow.camera.right  =  shadowExtent;
    sunLight.shadow.camera.top    =  shadowExtent;
    sunLight.shadow.camera.bottom = -shadowExtent;
    sunLight.shadow.bias = -0.0012;
    sunLight.shadow.radius = 1.6;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // Night point lights
    const lanternBridge = new THREE.PointLight('#FBBF24', 0, 20);
    lanternBridge.position.set(26, 4.8, 0);
    const lanternBurj   = new THREE.PointLight('#38BDF8', 0, 30);
    lanternBurj.position.set(30, 8, -50);
    const lanternSouk   = new THREE.PointLight('#F59E0B', 0, 22);
    lanternSouk.position.set(-6, 3.5, 28);
    const lanternCamp   = new THREE.PointLight('#EA580C', 0, 22);
    lanternCamp.position.set(-48, 2.0, -53);
    const lanternEast   = new THREE.PointLight('#FB923C', 0, 32);
    lanternEast.position.set(86, 5.0, 12);
    const lanternWest   = new THREE.PointLight('#FBBF24', 0, 34);
    lanternWest.position.set(-88, 6.0, 32);
    const lanternMdx    = new THREE.PointLight('#F87171', 0, 28);
    lanternMdx.position.set(66, 5.2, -59.5);
    const lanternGv     = new THREE.PointLight('#F472B6', 0, 38);
    lanternGv.position.set(11, 7.5, 95);
    const lanternGlowMat = new THREE.MeshBasicMaterial({ color: '#FEF3C7' });
    scene.add(lanternBridge, lanternBurj, lanternSouk, lanternCamp, lanternEast, lanternWest, lanternMdx, lanternGv);

    // Star field — only visible at night
    const starGeo = new THREE.BufferGeometry();
    const starCount = 600;
    const starVerts = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starVerts[i * 3]     = (Math.random() - 0.5) * 600;
      starVerts[i * 3 + 1] = 80 + Math.random() * 120;
      starVerts[i * 3 + 2] = (Math.random() - 0.5) * 600;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starVerts, 3));
    const starMat = new THREE.PointsMaterial({ color: '#FFFFFF', size: 0.6, sizeAttenuation: true, transparent: true, opacity: 0 });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // Procedural Low-Poly 3D Clouds
    const cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.MeshLambertMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.92 });
    const cloudPositions: [number, number, number, number][] = [
      [-65, 42, -50, 1.2], [-25, 48, -70, 1.0], [30, 40, -45, 1.4], [75, 52, -20, 0.9],
      [-50, 45,  10, 1.1], [ 10, 44,  25, 1.3], [60, 48,  40, 1.0], [-35, 42,  60, 1.2],
      [ 25, 50,  75, 1.1], [-70, 46,  80, 1.3], [-10, 40, -20, 0.9], [ 50, 44, -75, 1.2],
      [-105, 45, -35, 1.3], [100, 48, 25, 1.2], [5, 46, -108, 1.1]
    ];
    cloudPositions.forEach(([cx, cy, cz, scale]) => {
      const cg = new THREE.Group();
      const m1 = new THREE.Mesh(new THREE.BoxGeometry(7.0, 2.2, 4.2), cloudMat);
      const m2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 3.4), cloudMat);
      m2.position.set(1.4, 0.35, 0);
      cg.add(m1, m2);
      cg.scale.set(scale, scale, scale);
      cg.position.set(cx, cy, cz);
      cloudsGroup.add(cg);
    });
    scene.add(cloudsGroup);

    // Stylized glowing sun orb
    const sunOrbMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
    const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(6.5, 16, 16), sunOrbMat);
    sunOrb.position.set(90, 85, 60);
    scene.add(sunOrb);

    // Atmosphere switcher — updated by React state changes via ref
    const updateAtmosphere = (mode: TimeOfDay) => {
      if (mode === 'sunset') {
        scene.background = new THREE.Color('#F97316');
        scene.fog = new THREE.FogExp2('#EA580C', 0.0078);
        ambientLight.color.set('#FEF08A'); ambientLight.intensity = 0.7;
        sunLight.color.set('#EF4444');     sunLight.intensity = 2.4;
        lanternBridge.intensity = 1.2; lanternBurj.intensity = 0.8;
        lanternSouk.intensity   = 1.0; lanternCamp.intensity = 1.5;
        lanternEast.intensity   = 1.8; lanternWest.intensity = 1.8;
        lanternMdx.intensity    = 1.6; lanternGv.intensity   = 2.0;
        lanternGlowMat.color.set('#FBBF24');
        starMat.opacity = 0;
        cloudMat.color.set('#FDBA74');
        sunOrbMat.color.set('#EF4444');
        sunOrb.position.set(110, 35, 60);
        cloudsGroup.visible = true; sunOrb.visible = true;
      } else if (mode === 'night') {
        scene.background = new THREE.Color('#0F172A');
        scene.fog = new THREE.FogExp2('#0F172A', 0.0095);
        ambientLight.color.set('#312E81'); ambientLight.intensity = 0.45;
        sunLight.color.set('#6366F1');     sunLight.intensity = 0.6;
        lanternBridge.intensity = 2.8; lanternBurj.intensity = 3.5;
        lanternSouk.intensity   = 3.0; lanternCamp.intensity = 3.2;
        lanternEast.intensity   = 3.2; lanternWest.intensity = 3.2;
        lanternMdx.intensity    = 3.0; lanternGv.intensity   = 3.6;
        lanternGlowMat.color.set('#FDE047');
        starMat.opacity = 1;
        cloudsGroup.visible = false; sunOrb.visible = false;
      } else {
        scene.background = new THREE.Color('#87CEEB');
        scene.fog = new THREE.FogExp2('#87CEEB', 0.006);
        ambientLight.color.set('#FFFBEB'); ambientLight.intensity = 0.85;
        sunLight.color.set('#F59E0B');     sunLight.intensity = 2.0;
        lanternBridge.intensity = 0; lanternBurj.intensity = 0;
        lanternSouk.intensity   = 0; lanternCamp.intensity = 0;
        lanternEast.intensity   = 0; lanternWest.intensity = 0;
        lanternMdx.intensity    = 0; lanternGv.intensity   = 0;
        lanternGlowMat.color.set('#FEF3C7');
        starMat.opacity = 0;
        cloudMat.color.set('#FFFFFF');
        sunOrbMat.color.set('#FDE047');
        sunOrb.position.set(110, 85, 60);
        cloudsGroup.visible = true; sunOrb.visible = true;
      }
    };
    updateAtmosphereRef.current = updateAtmosphere;
    updateAtmosphere(isDarkMode ? 'night' : 'day');

    // 5. SHARED MATERIALS
    const sharedSandMat     = new THREE.MeshLambertMaterial({ color: '#E8D2A6' });
    const sharedDuneMat     = new THREE.MeshLambertMaterial({ color: '#D97706' });
    const sharedRoadMat     = new THREE.MeshLambertMaterial({ color: '#374151' });
    const sharedParkMat     = new THREE.MeshLambertMaterial({ color: '#16A34A' });
    const sharedWalkwayMat  = new THREE.MeshLambertMaterial({ color: '#F1F5F9' });
    const sharedWoodMat     = new THREE.MeshLambertMaterial({ color: '#78350F' });
    const sharedBuildingMat = new THREE.MeshLambertMaterial({ color: '#D4B996' });
    const sharedFoliageMat  = new THREE.MeshLambertMaterial({ color: '#15803D' });
    const sharedGoldMat     = new THREE.MeshLambertMaterial({ color: '#D4AF37' });
    const sharedSilverMat   = new THREE.MeshLambertMaterial({ color: '#E2E8F0' });

    // 6. GROUND — 440×440 expanded horizon
    const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(440, 440), sharedSandMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    // Grid
    const gridHelper = new THREE.GridHelper(440, 220, '#9ca3af', '#d1d5db');
    gridHelper.position.y = 0.02;
    (gridHelper.material as THREE.Material).opacity = 0.18;
    (gridHelper.material as THREE.Material).transparent = true;
    scene.add(gridHelper);

    // 7. MAJESTIC RED SAND DUNES (Western & Northern Horizon Reserve — 100% Grounded, Zero Floating)
    // Geometry base vertices are translated and anchored subterraneanly at y = -0.2 (impossible to float)
    const createDune = (
      cx: number,
      cz: number,
      rx: number,
      rz: number,
      height: number,
      rotY = 0
    ) => {
      const g = new THREE.Group();
      // Main deep red desert dune
      const geo = new THREE.ConeGeometry(1, 1, 18);
      geo.translate(0, 0.5, 0); // Translate base to y = 0, apex to y = 1.0
      const mesh = new THREE.Mesh(geo, sharedDuneMat);
      mesh.scale.set(rx, height, rz);
      mesh.position.set(0, -0.2, 0); // Sunk 0.2 units below ground plane
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      g.add(mesh);

      // Sunlit windward ridge crest highlight (low-poly stylized desert rim)
      const crestGeo = new THREE.ConeGeometry(1, 1, 14);
      crestGeo.translate(0, 0.5, 0);
      const crestMat = new THREE.MeshLambertMaterial({ color: '#E8A246' });
      const crestMesh = new THREE.Mesh(crestGeo, crestMat);
      crestMesh.scale.set(rx * 0.75, height * 0.94, rz * 0.72);
      crestMesh.position.set(rx * 0.08, -0.19, -rz * 0.06);
      g.add(crestMesh);

      g.position.set(cx, 0, cz);
      g.rotation.y = rotY;
      return g;
    };

    scene.add(
      // Far North-Western Horizon Dune Ridge
      createDune(-62, -78, 22, 16, 5.5, 0.35),
      // Far Western Perimeter Dune (framing behind the camp clearing)
      createDune(-67, -46, 16, 24, 5.0, -0.2),
      // Deep Northern Desert Dune
      createDune(-38, -84, 18, 14, 4.6, 0.15),
      // South-Western Transition Dune
      createDune(-66, -18, 15, 20, 4.2, 0.3),
      // Deep Corner Ridge
      createDune(-72, -88, 20, 20, 6.2, -0.1),
      // Expanded Far Horizon Sand Dunes
      createDune(-88, -104, 22, 18, 6.2, 0.2),
      createDune(-102, -8, 16, 20, 4.8, -0.3),
      createDune(-76, 102, 20, 16, 5.0, 0.25)
    );

    // 8. ROAD NETWORK
    const createRoad = (w: number, d: number, x: number, z: number, rotY = 0) => {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), sharedRoadMat);
      r.rotation.x = -Math.PI / 2; r.rotation.z = rotY;
      r.position.set(x, 0.03, z); r.receiveShadow = true;
      return r;
    };
    scene.add(
      createRoad(10, 180, -10, 0), createRoad(110, 10, -15, 20, Math.PI / 2), createRoad(110, 10, -15, -25, Math.PI / 2),
      createRoad(12, 190,  32, 0), createRoad( 90, 10,  32, -45, Math.PI / 2), createRoad( 80, 10, 32, 45, Math.PI / 2),
      // Al Qasba Seaside Boulevard Connection (linking city grid to Al Qasba Canal District)
      createRoad(44, 8, -31, 48),
      // Expanded District Boulevards (North Future, East Jumeirah Beachfront, West Heritage)
      createRoad(10, 44,   0, -71),
      createRoad(22,  8,  -2, -55),
      createRoad(36,  8,  62,   6),
      createRoad(30,  8, -63,  48),
      createRoad( 8, 22, -73,  40),
      createRoad(12,  8, -76,  32),
      // Knowledge Park Boulevard spur leading to Middlesex University Dubai
      createRoad(36,  8,  52, -48),
      createRoad(10, 12,  66, -50),
      // South Festival Boulevard linking to Global Village Gate of the World
      createRoad(38,  8,  11,  80)
    );

    // Paved Pedestrian Walkway along Al Qasba Avenue
    const qasbaSidewalk = new THREE.Mesh(new THREE.PlaneGeometry(44, 2.5), sharedWalkwayMat);
    qasbaSidewalk.rotation.x = -Math.PI / 2;
    qasbaSidewalk.position.set(-31, 0.04, 52.5);
    qasbaSidewalk.receiveShadow = true;
    scene.add(qasbaSidewalk);

    // Lush Manicured Green Oasis Parks
    // Downtown Spire Park Lawn (Surrounding Burj Khalifa)
    const dtPark = new THREE.Mesh(new THREE.BoxGeometry(52, 0.1, 50), sharedParkMat);
    dtPark.position.set(28, 0.04, -55);
    dtPark.receiveShadow = true;
    // Khor Dubai Waterfront Park Lawns (West & East banks)
    const creekParkW = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.08, 76), sharedParkMat);
    creekParkW.position.set(5.0, 0.04, 2.5);
    creekParkW.receiveShadow = true;
    const creekParkE = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.08, 76), sharedParkMat);
    creekParkE.position.set(47.0, 0.04, 2.5);
    creekParkE.receiveShadow = true;
    scene.add(dtPark, creekParkW, creekParkE);

    // 9. KHOR DUBAI WATERWAY (Confined to canal channel from z = -35 to +40)
    const creekMat = new THREE.MeshLambertMaterial({ color: '#38BDF8', transparent: true, opacity: 0.88 });
    const creekMesh = new THREE.Mesh(new THREE.PlaneGeometry(34, 76), creekMat);
    creekMesh.rotation.x = -Math.PI / 2;
    creekMesh.position.set(26, 0.05, 2.5);
    creekMesh.receiveShadow = true;
    scene.add(creekMesh);

    // Creek quay walls (aligned with canal channel)
    const quayGeo = new THREE.BoxGeometry(1.5, 0.8, 76);
    const quayW = new THREE.Mesh(quayGeo, sharedBuildingMat); quayW.position.set( 8.5, 0.4, 2.5); scene.add(quayW);
    const quayE = new THREE.Mesh(quayGeo, sharedBuildingMat); quayE.position.set(43.5, 0.4, 2.5); scene.add(quayE);

    // 10. GRAND ARCH BRIDGE
    const bridgeGroup = new THREE.Group();
    const segments = 22;
    const postGeo  = new THREE.CylinderGeometry(0.1, 0.1, 1.2, 6);
    for (let i = 0; i <= segments; i++) {
      const t  = i / segments;
      const bx = 7.5 + t * 37.0;
      const by = 0.4 + Math.sin(t * Math.PI) * 3.2;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(37.0 / segments + 0.1, 0.4, 8.0), sharedWoodMat);
      seg.position.set(bx, by, 0); seg.castShadow = true; seg.receiveShadow = true;
      bridgeGroup.add(seg);
      if (i % 2 === 0) {
        for (const rz of [-3.8, 3.8]) {
          const post = new THREE.Mesh(postGeo, sharedGoldMat);
          post.position.set(bx, by + 0.7, rz);
          bridgeGroup.add(post);
        }
      }
    }
    scene.add(bridgeGroup);

    // 11. ABRA BOATS
    const createAbra = (zPos: number) => {
      const ag = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.6, 6.5), sharedWoodMat); hull.position.y = 0.3; ag.add(hull);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 5.0), sharedGoldMat); roof.position.y = 1.6; ag.add(roof);
      ag.position.set(20, 0, zPos);
      return ag;
    };
    const abra1 = createAbra(-18);
    const abra2 = createAbra( 22);
    scene.add(abra1, abra2);

    // 12. LANDMARKS

    // a) BURJ KHALIFA & DOWNTOWN FOUNTAIN PLAZA (100% On Dry Land & Walkable!)
    const downtownPlaza = new THREE.Mesh(
      new THREE.BoxGeometry(46, 0.3, 44),
      new THREE.MeshLambertMaterial({ color: '#1E293B' })
    );
    downtownPlaza.position.set(28, 0.15, -55);
    downtownPlaza.receiveShadow = true;
    scene.add(downtownPlaza);

    // Downtown Fountain Lake Basin (Reflective lake around the tower base)
    const fountainLake = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 14, 0.15, 32),
      new THREE.MeshLambertMaterial({ color: '#0284C7', emissive: '#0369A1', emissiveIntensity: 0.35 })
    );
    fountainLake.position.set(28, 0.25, -55);
    scene.add(fountainLake);

    const bkGroup = new THREE.Group();
    const bkDark    = new THREE.MeshLambertMaterial({ color: '#334155' });
    const bkCyanBand = new THREE.MeshLambertMaterial({ color: '#38BDF8', emissive: '#0284C7', emissiveIntensity: 0.75 });
    for (let i = 0; i < 7; i++) {
      const size = 8 - i * 1.0;
      const h = 8.5;
      const box = new THREE.Mesh(new THREE.BoxGeometry(size, h, size), i % 2 === 0 ? bkDark : sharedSilverMat);
      box.position.y = i * h + h / 2; box.castShadow = true; box.receiveShadow = true;
      bkGroup.add(box);
      const ring = new THREE.Mesh(new THREE.BoxGeometry(size + 0.35, 0.3, size + 0.35), bkCyanBand);
      ring.position.y = i * h + h; bkGroup.add(ring);
    }
    const bkSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.55, 16, 6), sharedSilverMat);
    bkSpire.position.y = 66; bkSpire.castShadow = true; bkGroup.add(bkSpire);
    const bkBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), new THREE.MeshBasicMaterial({ color: '#EF4444' }));
    bkBeacon.position.y = 75; bkGroup.add(bkBeacon);
    const bkLobby = new THREE.Mesh(new THREE.BoxGeometry(11, 2.2, 11), new THREE.MeshLambertMaterial({ color: '#0F172A' }));
    bkLobby.position.y = 1.1; bkGroup.add(bkLobby);
    bkGroup.position.set(28, 0.2, -55);
    scene.add(bkGroup);

    // b) DUBAI FRAME
    const dfGroup = new THREE.Group();
    const pillarGeo = new THREE.BoxGeometry(2.5, 26, 2.5);
    const dfP1 = new THREE.Mesh(pillarGeo, sharedGoldMat); dfP1.position.set(-7, 13, 0); dfP1.castShadow = true;
    const dfP2 = new THREE.Mesh(pillarGeo, sharedGoldMat); dfP2.position.set( 7, 13, 0); dfP2.castShadow = true;
    for (const lx of [-7.8, -6.2, 6.2, 7.8]) {
      const lat = new THREE.Mesh(new THREE.BoxGeometry(0.2, 24, 0.2), sharedGoldMat);
      lat.position.set(lx, 13, 0); dfGroup.add(lat);
    }
    const dfBridge    = new THREE.Mesh(new THREE.BoxGeometry(16.5, 2.5, 2.5), sharedGoldMat); dfBridge.position.set(0, 25, 0); dfBridge.castShadow = true;
    const dfGlassFloor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.15, 2.0), new THREE.MeshLambertMaterial({ color: '#38BDF8', transparent: true, opacity: 0.65 }));
    dfGlassFloor.position.set(0, 23.8, 0);
    dfGroup.add(dfP1, dfP2, dfBridge, dfGlassFloor);
    dfGroup.position.set(-25, 0, -35);
    scene.add(dfGroup);

    // c) BURJ AL ARAB (Iconic Curved Dhow Sail, Rear Mast Arch & Cantilevered Helipad)
    const baaGroup = new THREE.Group();
    const sailWhiteMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.15, metalness: 0.05 });
    const steelArchMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.3, metalness: 0.6 });
    const skyviewMat   = new THREE.MeshLambertMaterial({ color: '#38BDF8', transparent: true, opacity: 0.8 });

    // 1. Sweeping Curved Spinnaker Sail (Layered white curved arc structure)
    for (let s = 0; s < 9; s++) {
      const prog = s / 8;
      const tierH = 2.6;
      const sailWidth = 10.5 * Math.sin(prog * Math.PI * 0.85);
      const sailZ = Math.cos(prog * Math.PI * 0.7) * 3.5;
      const sailTier = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, tierH - 0.2, Math.max(1.5, sailWidth)),
        sailWhiteMat
      );
      sailTier.position.set(0, s * tierH + tierH / 2 + 0.4, sailZ);
      sailTier.castShadow = true;
      baaGroup.add(sailTier);
    }

    // 2. Rear Structural Exoskeleton Mast Truss (Twin Inverted-V Columns)
    const mastLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 26, 8), steelArchMat);
    mastLeft.position.set(-2.0, 13.5, -3.2);
    mastLeft.rotation.z = -0.06;
    mastLeft.rotation.x = -0.15;
    const mastRight = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 26, 8), steelArchMat);
    mastRight.position.set(2.0, 13.5, -3.2);
    mastRight.rotation.z = 0.06;
    mastRight.rotation.x = -0.15;
    baaGroup.add(mastLeft, mastRight);

    // 3. Spire Mast Summit
    const baaSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 9, 6), sharedSilverMat);
    baaSpire.position.set(0, 27, 0);
    baaGroup.add(baaSpire);

    // 4. Cantilevered Circular Helipad (Jutting out forward over ocean)
    const helipad = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.35, 20), new THREE.MeshLambertMaterial({ color: '#1E293B' }));
    helipad.position.set(0, 21.0, 5.8);
    const helipadH = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.8, 18), new THREE.MeshBasicMaterial({ color: '#FBBF24', side: THREE.DoubleSide }));
    helipadH.rotation.x = -Math.PI / 2; helipadH.position.set(0, 21.2, 5.8);
    const helipadBeam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.6, 5.5), steelArchMat);
    helipadBeam.position.set(0, 20.3, 3.2);
    baaGroup.add(helipad, helipadH, helipadBeam);

    // 5. Skyview Panoramic Restaurant Capsule (Cantilevered under the summit)
    const skyviewBar = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.6, 2.6), skyviewMat);
    skyviewBar.position.set(0, 19.2, -1.8);
    baaGroup.add(skyviewBar);

    // 6. Artificial Triangular/Circular Island Base with sea breakers
    const island = new THREE.Mesh(new THREE.CylinderGeometry(14, 15, 0.7, 32), new THREE.MeshLambertMaterial({ color: '#E2E8F0' }));
    island.position.y = 0.35;
    const waveBreaker = new THREE.Mesh(new THREE.TorusGeometry(14.8, 0.6, 8, 32), sharedBuildingMat);
    waveBreaker.rotation.x = Math.PI / 2;
    waveBreaker.position.y = 0.35;
    const baaCause = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.4, 16), sharedWoodMat);
    baaCause.position.set(0, 0.35, -12);
    baaGroup.add(island, waveBreaker, baaCause);

    baaGroup.position.set(40, 0, 25);
    scene.add(baaGroup);

    // d) MUSEUM OF THE FUTURE
    const motfGroup = new THREE.Group();
    const motfHill  = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 11.0, 2.4, 28), sharedFoliageMat);
    motfHill.position.y = 1.2; motfHill.receiveShadow = true; motfGroup.add(motfHill);
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(4.8, 2.3, 16, 44),
      new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.22, metalness: 0.85 })
    );
    torus.position.y = 7.2; torus.castShadow = true; motfGroup.add(torus);
    const slitMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
    for (let s = 0; s < 8; s++) {
      const angle = (s * Math.PI * 2) / 8;
      const slit  = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2, 0.35), slitMat);
      slit.position.set(Math.cos(angle) * 4.8, 7.2 + Math.sin(angle) * 2.3, 0);
      motfGroup.add(slit);
    }
    motfGroup.position.set(-35, 0, 15); motfGroup.rotation.y = Math.PI / 4;
    scene.add(motfGroup);

    // Innovation Plaza Promenade around MOTF
    const motfPlaza = new THREE.Mesh(new THREE.BoxGeometry(26, 0.12, 24), new THREE.MeshLambertMaterial({ color: '#1E293B' }));
    motfPlaza.position.set(-35, 0.06, 15);
    motfPlaza.receiveShadow = true;
    scene.add(motfPlaza);

    // e) AIN DUBAI FERRIS WHEEL
    const ainGroup = new THREE.Group();
    const pylonGeo = new THREE.CylinderGeometry(0.4, 0.7, 24, 8);
    const pylon1   = new THREE.Mesh(pylonGeo, sharedSilverMat); pylon1.position.set(-4, 11, 0); pylon1.rotation.z = -0.16; pylon1.castShadow = true;
    const pylon2   = new THREE.Mesh(pylonGeo, sharedSilverMat); pylon2.position.set( 4, 11, 0); pylon2.rotation.z =  0.16; pylon2.castShadow = true;
    ainGroup.add(pylon1, pylon2);
    const wheelGroup = new THREE.Group(); wheelGroup.position.set(0, 17, 0);
    const rim  = new THREE.Mesh(new THREE.TorusGeometry(12, 0.45, 12, 36), sharedSilverMat); wheelGroup.add(rim);
    const podGeo  = new THREE.SphereGeometry(0.7, 10, 10);
    const podMat  = new THREE.MeshLambertMaterial({ color: '#38BDF8', emissive: '#0284C7', emissiveIntensity: 0.4 });
    const spokeGeo = new THREE.CylinderGeometry(0.08, 0.08, 23.6, 4);
    for (let a = 0; a < 6; a++) { const sp = new THREE.Mesh(spokeGeo, sharedSilverMat); sp.rotation.z = (a * Math.PI) / 6; wheelGroup.add(sp); }
    for (let c = 0; c < 12; c++) {
      const angle = (c * Math.PI * 2) / 12;
      const pod = new THREE.Mesh(podGeo, podMat);
      pod.position.set(Math.cos(angle) * 12, Math.sin(angle) * 12, 0);
      wheelGroup.add(pod);
    }
    ainGroup.add(wheelGroup);
    ainGroup.position.set(55, 0, 50);
    scene.add(ainGroup);

    // f) SPICE & GOLD SOUK BAZAAR
    const soukGroup = new THREE.Group();
    const awningMats = [
      new THREE.MeshLambertMaterial({ color: '#DC2626' }),
      new THREE.MeshLambertMaterial({ color: '#F59E0B' }),
      new THREE.MeshLambertMaterial({ color: '#10B981' }),
      new THREE.MeshLambertMaterial({ color: '#2563EB' }),
    ];
    const createStall = (sx: number, sz: number, mat: THREE.MeshLambertMaterial) => {
      const s = new THREE.Group();
      const counter = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.0, 2.0), sharedWoodMat); counter.position.y = 0.5; s.add(counter);
      const awning  = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.1, 2.6), mat); awning.position.set(0, 2.2, 0.2); awning.rotation.x = 0.15; s.add(awning);
      for (const px of [-1.7, 1.7]) { const p = new THREE.Mesh(postGeo, sharedWoodMat); p.position.set(px, 1.3, 1.2); s.add(p); }
      s.position.set(sx, 0, sz);
      return s;
    };
    soukGroup.add(createStall(-10, 24, awningMats[0]), createStall(-4, 24, awningMats[1]),
                  createStall(-10, 32, awningMats[2]), createStall(-4, 32, awningMats[3]));
    // Grounded Spice & Gold Souk Entrance Archway (twin anchored pillars + lintel + gold cornice)
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.8, 1.2), sharedWoodMat);
    archTop.position.set(-7, 3.8, 19);
    archTop.castShadow = true;
    const archCornice = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.22, 1.4), sharedGoldMat);
    archCornice.position.set(-7, 4.3, 19);
    soukGroup.add(archTop, archCornice);
    for (const ax of [-10.8, -3.2]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.8, 0.9), sharedWoodMat);
      pillar.position.set(ax, 1.9, 19);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.35, 1.15), sharedBuildingMat);
      plinth.position.set(ax, 0.175, 19);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), lanternGlowMat);
      lantern.position.set(ax, 3.15, 19.62);
      soukGroup.add(pillar, plinth, lantern);
    }
    scene.add(soukGroup);

    // g) BEDOUIN DESERT CAMP (100% Grounded Authentic Desert Majlis at x: -48, z: -55)
    const campGroup = new THREE.Group();

    // 1. Campsite Packed-Earth Clearing Base (flush at ground level y = 0.015)
    const campGround = new THREE.Mesh(
      new THREE.CircleGeometry(12.5, 28),
      new THREE.MeshLambertMaterial({ color: '#C27838' })
    );
    campGround.rotation.x = -Math.PI / 2;
    campGround.position.set(-48, 0.015, -55);
    campGround.receiveShadow = true;
    campGroup.add(campGround);

    // 2. Traditional Pitched Goat-Hair Tent (Beit al-Sha'ar)
    const tentRoofMat = new THREE.MeshLambertMaterial({ color: '#271B12' }); // Rich woven dark goat hair
    // Rear sloped canopy
    const rearRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 3.2), tentRoofMat);
    rearRoof.position.set(-48, 2.45, -58.0);
    rearRoof.rotation.x = -0.25;
    rearRoof.castShadow = true;
    // Front sloped canopy
    const frontRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 2.6), tentRoofMat);
    frontRoof.position.set(-48, 2.65, -55.4);
    frontRoof.rotation.x = 0.22;
    frontRoof.castShadow = true;
    // Center ridge beam
    const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.16, 0.16), sharedWoodMat);
    ridgeBeam.position.set(-48, 2.95, -56.7);
    ridgeBeam.castShadow = true;
    campGroup.add(rearRoof, frontRoof, ridgeBeam);

    // Tall center support poles (running from ground y = 0 up to ridge beam)
    const centerPoleGeo = new THREE.CylinderGeometry(0.11, 0.13, 2.95, 8);
    [-51.0, -45.0].forEach(px => {
      const pole = new THREE.Mesh(centerPoleGeo, sharedWoodMat);
      pole.position.set(px, 1.47, -56.7);
      pole.castShadow = true;
      campGroup.add(pole);
    });

    // Four eaves support poles (running from ground y = 0 up to tent eaves)
    const rearPoleGeo  = new THREE.CylinderGeometry(0.09, 0.11, 2.15, 6);
    const frontPoleGeo = new THREE.CylinderGeometry(0.09, 0.11, 2.45, 6);
    [-51.2, -44.8].forEach(px => {
      const rPole = new THREE.Mesh(rearPoleGeo, sharedWoodMat);
      rPole.position.set(px, 1.07, -59.3);
      rPole.castShadow = true;
      const fPole = new THREE.Mesh(frontPoleGeo, sharedWoodMat);
      fPole.position.set(px, 1.22, -54.3);
      fPole.castShadow = true;
      campGroup.add(rPole, fPole);
    });

    // Rear and side windbreak woven wool fabric walls
    const tentFabricMat = new THREE.MeshLambertMaterial({ color: '#7F1D1D' }); // Deep Bedouin maroon
    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.0, 0.1), tentFabricMat);
    rearWall.position.set(-48, 1.0, -59.3);
    rearWall.castShadow = true;
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.0, 4.8), tentFabricMat);
    sideWall.position.set(-51.2, 1.0, -56.8);
    sideWall.castShadow = true;
    campGroup.add(rearWall, sideWall);

    // 3. Woven Arabian Floor Carpet & Majlis Seating
    const carpetMat = new THREE.MeshLambertMaterial({ color: '#991B1B' });
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.04, 4.4), carpetMat);
    carpet.position.set(-48, 0.03, -56.8);
    carpet.receiveShadow = true;
    const runnerMat = new THREE.MeshLambertMaterial({ color: '#B45309' });
    const runner = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.05, 3.8), runnerMat);
    runner.position.set(-48, 0.04, -56.8);
    runner.receiveShadow = true;
    campGroup.add(carpet, runner);

    // Plush Sadu embroidered floor cushions (Takia / Masnad)
    const cushionGeo = new THREE.BoxGeometry(1.4, 0.32, 0.65);
    const cushionMat = new THREE.MeshLambertMaterial({ color: '#DC2626' });
    // Rear row
    [-50.0, -48.0, -46.0].forEach(cx => {
      const c = new THREE.Mesh(cushionGeo, cushionMat);
      c.position.set(cx, 0.19, -58.5);
      campGroup.add(c);
    });
    // West & East side rows
    const sideCushionGeo = new THREE.BoxGeometry(0.65, 0.32, 1.3);
    [-57.5, -55.8].forEach(cz => {
      const cW = new THREE.Mesh(sideCushionGeo, cushionMat);
      cW.position.set(-50.2, 0.19, cz);
      const cE = new THREE.Mesh(sideCushionGeo, cushionMat);
      cE.position.set(-45.8, 0.19, cz);
      campGroup.add(cW, cE);
    });

    // 4. Carved Brass Coffee Table & Golden Dallah Pot
    const coffeeTable = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 0.24, 14), new THREE.MeshLambertMaterial({ color: '#D97706' }));
    coffeeTable.position.set(-48, 0.14, -56.6);
    const dallah = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 0.5, 8), sharedGoldMat);
    dallah.position.set(-48, 0.49, -56.6);
    const dallahSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.28, 6), sharedGoldMat);
    dallahSpout.position.set(-48, 0.6, -56.4);
    dallahSpout.rotation.x = 0.5;
    const dallahLid = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 6), sharedGoldMat);
    dallahLid.position.set(-48, 0.82, -56.6);
    const cupMat = new THREE.MeshLambertMaterial({ color: '#F8FAFC' });
    const cup1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.09, 8), cupMat);
    cup1.position.set(-48.25, 0.29, -56.4);
    const cup2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.09, 8), cupMat);
    cup2.position.set(-47.75, 0.29, -56.4);
    campGroup.add(coffeeTable, dallah, dallahSpout, dallahLid, cup1, cup2);

    // 5. Traditional Stone Campfire Fire-pit (sitting firmly on the desert sand)
    const fireBase = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.22, 8, 16), sharedBuildingMat);
    fireBase.rotation.x = Math.PI / 2;
    fireBase.position.set(-48, 0.12, -51.8);
    const coals = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 0.8, 0.08, 12),
      new THREE.MeshLambertMaterial({ color: '#1F2937', emissive: '#EA580C', emissiveIntensity: 0.8 })
    );
    coals.position.set(-48, 0.06, -51.8);
    const flameMesh = new THREE.Mesh(new THREE.ConeGeometry(0.44, 1.05, 7), new THREE.MeshBasicMaterial({ color: '#F97316' }));
    flameMesh.position.set(-48, 0.58, -51.8);
    campGroup.add(fireBase, coals, flameMesh);

    // 6. Wooden Camel Hitching Station & Feed Sacks
    const hitchPost1 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 6), sharedWoodMat);
    hitchPost1.position.set(-42, 0.75, -53.5);
    const hitchPost2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 6), sharedWoodMat);
    hitchPost2.position.set(-42, 0.75, -56.5);
    const hitchBeam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 3.4), sharedWoodMat);
    hitchBeam.position.set(-42, 1.35, -55.0);
    const sackMat = new THREE.MeshLambertMaterial({ color: '#CA8A04' });
    const sack1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.7), sackMat);
    sack1.position.set(-42.4, 0.25, -54.2);
    const sack2 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.65), sackMat);
    sack2.position.set(-42.4, 0.23, -55.8);
    campGroup.add(hitchPost1, hitchPost2, hitchBeam, sack1, sack2);

    // 7. Terracotta Water Amphoras (Al-Jahla)
    const amphoraMat = new THREE.MeshLambertMaterial({ color: '#B45309' });
    const jar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 0.65, 8), amphoraMat);
    jar1.position.set(-45.0, 0.33, -53.6);
    const jar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.28, 0.55, 8), amphoraMat);
    jar2.position.set(-44.4, 0.28, -53.2);
    campGroup.add(jar1, jar2);

    scene.add(campGroup);

    // h) MIRACLE OASIS & FOUNTAIN
    const oasisGroup = new THREE.Group();
    const fBase  = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.6, 24), sharedBuildingMat); fBase.position.set(50, 0.3, -35);
    const fTier  = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.4, 16), sharedBuildingMat); fTier.position.set(50, 1.2, -35);
    const fCent  = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 2.0, 8),  sharedBuildingMat); fCent.position.set(50, 1.5, -35);
    const fWater = new THREE.Mesh(new THREE.CircleGeometry(4.2, 24), new THREE.MeshLambertMaterial({ color: '#38BDF8' }));
    fWater.rotation.x = -Math.PI / 2; fWater.position.set(50, 0.58, -35);
    oasisGroup.add(fBase, fTier, fCent, fWater);
    const bArch1 = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.5, 8, 20), new THREE.MeshLambertMaterial({ color: '#EC4899' })); bArch1.position.set(44, 2.8, -35); bArch1.rotation.y = Math.PI / 2;
    const bArch2 = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.5, 8, 20), new THREE.MeshLambertMaterial({ color: '#FBBF24' })); bArch2.position.set(56, 2.8, -35); bArch2.rotation.y = Math.PI / 2;
    oasisGroup.add(bArch1, bArch2);
    scene.add(oasisGroup);

    // i) AL QASBA WATERFRONT CANAL DISTRICT
    const qasbaGroup = new THREE.Group();

    // 1. Turquoise Canal Water Channel (running East-West between x: -52 and -8 at z: 65)
    const qasbaWaterMat = new THREE.MeshLambertMaterial({ color: '#06B6D4', transparent: true, opacity: 0.88 });
    const qasbaWater = new THREE.Mesh(new THREE.PlaneGeometry(44, 12), qasbaWaterMat);
    qasbaWater.rotation.x = -Math.PI / 2;
    qasbaWater.position.set(-30, 0.05, 65);
    qasbaGroup.add(qasbaWater);

    // Stone quayside coping curbs along the canal edges
    const qQuayGeo = new THREE.BoxGeometry(44, 0.35, 1.2);
    const quayNorth = new THREE.Mesh(qQuayGeo, sharedBuildingMat); quayNorth.position.set(-30, 0.18, 58.5);
    const quaySouth = new THREE.Mesh(qQuayGeo, sharedBuildingMat); quaySouth.position.set(-30, 0.18, 71.5);
    qasbaGroup.add(quayNorth, quaySouth);

    // 2. North & South Waterfront Promenades (Paved pedestrian walkways)
    const promenadeMat = new THREE.MeshLambertMaterial({ color: '#F1F5F9' });
    const promNorth = new THREE.Mesh(new THREE.BoxGeometry(44, 0.25, 7.5), promenadeMat);
    promNorth.position.set(-30, 0.12, 54.5);
    promNorth.receiveShadow = true;
    const promSouth = new THREE.Mesh(new THREE.BoxGeometry(44, 0.25, 7.5), promenadeMat);
    promSouth.position.set(-30, 0.12, 75.5);
    promSouth.receiveShadow = true;
    qasbaGroup.add(promNorth, promSouth);

    // Canal Waterfront Park Greenery Lawns
    const qParkN = new THREE.Mesh(new THREE.BoxGeometry(44, 0.08, 4.5), sharedParkMat);
    qParkN.position.set(-30, 0.04, 49.5);
    qParkN.receiveShadow = true;
    const qParkS = new THREE.Mesh(new THREE.BoxGeometry(44, 0.08, 4.5), sharedParkMat);
    qParkS.position.set(-30, 0.04, 80.5);
    qParkS.receiveShadow = true;
    qasbaGroup.add(qParkN, qParkS);

    // 3. Twin Venetian Arch Footbridges (West at x: -40, East at x: -20)
    const createQasbaBridge = (bx: number) => {
      const bg = new THREE.Group();
      // Solid arch bridge vault base underneath the timber steps
      const bridgeVault = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.6, 14.0), sharedBuildingMat);
      bridgeVault.position.set(bx, 0.9, 65);
      bridgeVault.castShadow = true; bridgeVault.receiveShadow = true;
      bg.add(bridgeVault);

      const bSegs = 14;
      for (let s = 0; s <= bSegs; s++) {
        const prog = s / bSegs;
        const bz = 58 + prog * 14.0;
        const by = 0.25 + Math.sin(prog * Math.PI) * 2.0;
        const step = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, 14.0 / bSegs + 0.1), sharedWoodMat);
        step.position.set(bx, by, bz);
        step.castShadow = true; step.receiveShadow = true;
        bg.add(step);

        // Railings
        if (s % 2 === 0) {
          for (const rx of [-1.75, 1.75]) {
            const rPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6), sharedGoldMat);
            rPost.position.set(bx + rx, by + 0.6, bz);
            bg.add(rPost);
          }
        }
      }
      return bg;
    };
    qasbaGroup.add(createQasbaBridge(-40), createQasbaBridge(-20));

    // 4. Canal-side Outdoor Café Bistros (parasols & tables)
    const parasolColors = ['#DC2626', '#2563EB', '#F59E0B', '#10B981'];
    const cafePositions: [number, number, number][] = [
      [-46, 54.5, 0], [-34, 54.5, 1],
      [-46, 75.5, 2], [-34, 75.5, 3]
    ];
    cafePositions.forEach(([cx, cz, colorIdx]) => {
      const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.7, 10), sharedWoodMat);
      tbl.position.set(cx, 0.45, cz);
      const pPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), sharedGoldMat);
      pPole.position.set(cx, 1.4, cz);
      const pTop  = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.65, 8), new THREE.MeshLambertMaterial({ color: parasolColors[colorIdx] }));
      pTop.position.set(cx, 2.5, cz);
      qasbaGroup.add(tbl, pPole, pTop);
    });

    // 5. Al Qasba Moorish Cultural Pavilion (facing the canal at x: -30, z: 81)
    const pavBase = new THREE.Mesh(new THREE.BoxGeometry(14, 4.6, 7.5), sharedBuildingMat);
    pavBase.position.set(-30, 2.3, 81.5);
    pavBase.castShadow = true; pavBase.receiveShadow = true;
    for (const ax of [-4.0, 0, 4.0]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.25, 8, 16), sharedGoldMat);
      arch.position.set(-30 + ax, 3.0, 77.8);
      qasbaGroup.add(arch);
    }
    const pavDome = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 16, 12),
      new THREE.MeshLambertMaterial({ color: '#06B6D4' })
    );
    pavDome.position.set(-30, 5.8, 81.5);
    pavDome.castShadow = true;
    qasbaGroup.add(pavBase, pavDome);

    // 6. Moored Traditional Abras in Canal Water
    const createMooredAbra = (mx: number, mz: number, rotY: number) => {
      const ag = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 5.0), sharedWoodMat); hull.position.y = 0.22; ag.add(hull);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 4.0), sharedGoldMat); canopy.position.y = 1.25; ag.add(canopy);
      ag.position.set(mx, 0, mz);
      ag.rotation.y = rotY;
      return ag;
    };
    qasbaGroup.add(createMooredAbra(-32, 63.5, 0.1), createMooredAbra(-26, 66.5, -0.15));

    scene.add(qasbaGroup);

    // 13. AL FAHIDI HISTORIC DISTRICT
    const obsBase  = new THREE.Mesh(new THREE.BoxGeometry(10, 5.5, 12), sharedBuildingMat); obsBase.position.set(-16, 2.75, -18); obsBase.castShadow = true; obsBase.receiveShadow = true; scene.add(obsBase);
    const obsDeck  = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.3, 11.6), sharedWoodMat);  obsDeck.position.set(-16, 5.65, -18); obsDeck.receiveShadow = true; scene.add(obsDeck);
    const rampLen  = 7.0;
    const ramp     = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(rampLen, 5.5), 0.4, 2.4), sharedWoodMat);
    ramp.position.set(-12.5, 2.75, -18); ramp.rotation.z = Math.atan2(5.5, rampLen); ramp.castShadow = true; scene.add(ramp);

    const houseTrimMat   = new THREE.MeshLambertMaterial({ color: '#B8976F' });
    const houseFrameMat  = new THREE.MeshLambertMaterial({ color: '#451A03' });
    const houseWindowMat = new THREE.MeshLambertMaterial({ color: '#1E293B', emissive: '#92400E', emissiveIntensity: 0.35 });
    const houseAwningMat = new THREE.MeshLambertMaterial({ color: '#991B1B' });

    const createHouse = (
      x: number,
      z: number,
      w: number,
      h: number,
      d: number,
      doorFace: 'east' | 'west' | 'north' | 'south' = 'east'
    ) => {
      const g = new THREE.Group();

      // Main coral-limestone body & stepped plinth
      const main = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), sharedBuildingMat);
      main.position.y = h / 2;
      main.castShadow = true;
      main.receiveShadow = true;
      g.add(main);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.45, d + 0.35), houseTrimMat);
      plinth.position.y = 0.225;
      plinth.receiveShadow = true;
      g.add(plinth);

      // Roof terrace & parapet cornice walls
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.32, d + 0.28), houseTrimMat);
      cornice.position.y = h - 0.16;
      g.add(cornice);

      const parapetN = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.55, 0.32), houseTrimMat);
      parapetN.position.set(0, h + 0.275, -d / 2 + 0.08);
      const parapetS = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.55, 0.32), houseTrimMat);
      parapetS.position.set(0, h + 0.275, d / 2 - 0.08);
      const parapetW = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.55, d + 0.2), houseTrimMat);
      parapetW.position.set(-w / 2 + 0.08, h + 0.275, 0);
      const parapetE = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.55, d + 0.2), houseTrimMat);
      parapetE.position.set(w / 2 - 0.08, h + 0.275, 0);
      g.add(parapetN, parapetS, parapetW, parapetE);

      // Protruding chandal timber beams along upper facade
      const beamCount = Math.max(3, Math.floor(w / 2.2));
      for (let i = 0; i < beamCount; i++) {
        const bx = -w / 2 + 1.1 + (i * (w - 2.2)) / Math.max(1, beamCount - 1);
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, d + 0.7), houseFrameMat);
        beam.position.set(bx, h - 0.55, 0);
        g.add(beam);
      }

      // Open-arch Barjeel wind-tower
      const towX = w / 3 - 0.4;
      const towZ = -d / 3 + 0.4;
      const towSize = 2.6;
      const towH = 3.6;
      const towBase = new THREE.Mesh(new THREE.BoxGeometry(towSize + 0.2, 0.6, towSize + 0.2), houseTrimMat);
      towBase.position.set(towX, h + 0.3, towZ);
      g.add(towBase);

      for (const px of [-1, 1]) {
        for (const pz of [-1, 1]) {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, towH - 0.8, 0.45), sharedBuildingMat);
          pillar.position.set(towX + px * (towSize / 2 - 0.25), h + 0.6 + (towH - 0.8) / 2, towZ + pz * (towSize / 2 - 0.25));
          pillar.castShadow = true;
          g.add(pillar);
        }
      }
      // Internal wind-catcher X-baffles
      const baffle1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, towH - 1.1, towSize - 0.4), houseTrimMat);
      baffle1.position.set(towX, h + 0.6 + (towH - 1.1) / 2, towZ);
      baffle1.rotation.y = Math.PI / 4;
      const baffle2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, towH - 1.1, towSize - 0.4), houseTrimMat);
      baffle2.position.set(towX, h + 0.6 + (towH - 1.1) / 2, towZ);
      baffle2.rotation.y = -Math.PI / 4;
      const towCap = new THREE.Mesh(new THREE.BoxGeometry(towSize + 0.45, 0.45, towSize + 0.45), houseTrimMat);
      towCap.position.set(towX, h + towH, towZ);
      towCap.castShadow = true;
      const towPole1 = new THREE.Mesh(new THREE.BoxGeometry(towSize + 1.1, 0.14, 0.14), houseFrameMat);
      towPole1.position.set(towX, h + towH - 0.35, towZ);
      const towPole2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, towSize + 1.1), houseFrameMat);
      towPole2.position.set(towX, h + towH - 0.35, towZ);
      g.add(baffle1, baffle2, towCap, towPole1, towPole2);

      // Helper to add a framed shuttered window on a facade
      const addWindow = (wx: number, wy: number, wz: number, rotY: number) => {
        const wg = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.65, 0.14), houseFrameMat);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.3, 0.18), houseWindowMat);
        const sill  = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.16, 0.28), houseTrimMat);
        sill.position.y = -0.82;
        wg.add(frame, glass, sill);
        wg.position.set(wx, wy, wz);
        wg.rotation.y = rotY;
        g.add(wg);
      };

      // Windows on all 4 facades (skipping ground-center on doorFace)
      const winYUpper = h - 1.65;
      const winYLower = 1.95;
      for (const offset of [-w * 0.27, w * 0.27]) {
        addWindow(offset, winYUpper, d / 2 + 0.02, 0);
        addWindow(offset, winYUpper, -d / 2 - 0.02, Math.PI);
        if (doorFace !== 'south') addWindow(offset, winYLower, d / 2 + 0.02, 0);
        if (doorFace !== 'north') addWindow(offset, winYLower, -d / 2 - 0.02, Math.PI);
      }
      for (const offset of [-d * 0.27, d * 0.27]) {
        addWindow(w / 2 + 0.02, winYUpper, offset, Math.PI / 2);
        addWindow(-w / 2 - 0.02, winYUpper, offset, -Math.PI / 2);
        if (doorFace !== 'east') addWindow(w / 2 + 0.02, winYLower, offset, Math.PI / 2);
        if (doorFace !== 'west') addWindow(-w / 2 - 0.02, winYLower, offset, -Math.PI / 2);
      }

      // Carved wooden double-doorway + awning + lantern on doorFace
      const doorGroup = new THREE.Group();
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.9, 0.22), houseTrimMat);
      doorFrame.position.y = 1.45;
      const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.55, 0.26), houseFrameMat);
      doorLeaf.position.y = 1.32;
      const doorDivider = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.55, 0.3), houseTrimMat);
      doorDivider.position.y = 1.32;
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.28, 0.9), houseTrimMat);
      step.position.set(0, 0.14, 0.45);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.14, 1.35), houseAwningMat);
      awning.position.set(0, 3.05, 0.65);
      awning.rotation.x = 0.22;
      const doorLantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), lanternGlowMat);
      doorLantern.position.set(1.3, 2.45, 0.25);
      doorGroup.add(doorFrame, doorLeaf, doorDivider, step, awning, doorLantern);

      if (doorFace === 'east') {
        doorGroup.position.set(w / 2 + 0.02, 0, 0);
        doorGroup.rotation.y = Math.PI / 2;
      } else if (doorFace === 'west') {
        doorGroup.position.set(-w / 2 - 0.02, 0, 0);
        doorGroup.rotation.y = -Math.PI / 2;
      } else if (doorFace === 'south') {
        doorGroup.position.set(0, 0, d / 2 + 0.02);
      } else {
        doorGroup.position.set(0, 0, -d / 2 - 0.02);
        doorGroup.rotation.y = Math.PI;
      }
      g.add(doorGroup);

      g.position.set(x, 0, z);
      return g;
    };
    scene.add(
      createHouse(-18, 8, 11, 6.0, 14, 'east'),
      createHouse(-6, -26, 8, 4.8, 9, 'west'),
      createHouse(-23, 34, 9, 5.2, 10, 'east'),
      createHouse(-28, -6, 12, 6.5, 12, 'east')
    );

    // 13b. JUMEIRAH SUNSET BEACHFRONT, KARAK SHACK & OCEAN PIER (East Coast)
    const eastCoastGroup = new THREE.Group();
    const oceanMat = new THREE.MeshLambertMaterial({ color: '#0284C7', transparent: true, opacity: 0.9 });
    const oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(128.5, 440), oceanMat);
    oceanMesh.rotation.x = -Math.PI / 2;
    oceanMesh.position.set(155.75, 0.06, 0);
    oceanMesh.receiveShadow = true;
    eastCoastGroup.add(oceanMesh);

    const beachStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 130),
      new THREE.MeshLambertMaterial({ color: '#FDE68A' })
    );
    beachStrip.rotation.x = -Math.PI / 2;
    beachStrip.position.set(84.0, 0.025, 10);
    beachStrip.receiveShadow = true;
    eastCoastGroup.add(beachStrip);

    const surfFoam = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.04, 440),
      new THREE.MeshBasicMaterial({ color: '#E0F2FE' })
    );
    surfFoam.position.set(91.5, 0.055, 0);
    eastCoastGroup.add(surfFoam);

    // Walkable Sunset Timber Pier (x: 90..113.5, z: 10.5..17.5, deck y: 0.35)
    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(23.5, 0.35, 7.0), sharedWoodMat);
    pierDeck.position.set(101.75, 0.175, 14.0);
    pierDeck.castShadow = true;
    pierDeck.receiveShadow = true;
    eastCoastGroup.add(pierDeck);

    const pilingGeo = new THREE.CylinderGeometry(0.24, 0.28, 1.4, 8);
    const lanternPostGeo = new THREE.CylinderGeometry(0.1, 0.12, 2.2, 6);
    const lanternOrbGeo = new THREE.SphereGeometry(0.28, 10, 8);
    for (let px = 92; px <= 112; px += 5) {
      for (const pz of [10.8, 17.2]) {
        const piling = new THREE.Mesh(pilingGeo, sharedWoodMat);
        piling.position.set(px, 0.0, pz);
        eastCoastGroup.add(piling);
        if (px % 10 === 2) {
          const post = new THREE.Mesh(lanternPostGeo, sharedWoodMat);
          post.position.set(px, 1.4, pz);
          const orb = new THREE.Mesh(lanternOrbGeo, lanternGlowMat);
          orb.position.set(px, 2.55, pz);
          eastCoastGroup.add(post, orb);
        }
      }
    }

    // Poyalo Karak Beach Shack (x: 78.5, z: 13.5)
    const shackBody = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 3.2, 4.2),
      new THREE.MeshLambertMaterial({ color: '#FDBA74' })
    );
    shackBody.position.set(78.5, 1.6, 13.5);
    shackBody.castShadow = true;
    shackBody.receiveShadow = true;
    const shackRoof = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.35, 5.0),
      new THREE.MeshLambertMaterial({ color: '#EF4444' })
    );
    shackRoof.position.set(79.0, 3.35, 13.5);
    shackRoof.castShadow = true;
    const shackAwning = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.15, 4.4),
      new THREE.MeshLambertMaterial({ color: '#FEF3C7' })
    );
    shackAwning.position.set(81.5, 2.35, 13.5);
    shackAwning.rotation.z = -0.25;
    eastCoastGroup.add(shackBody, shackRoof, shackAwning);

    // Beach Parasols beside Karak Shack
    const createParasol = (px: number, pz: number, color: string) => {
      const pg = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 6), sharedWoodMat);
      pole.position.y = 1.3;
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(1.7, 0.7, 8),
        new THREE.MeshLambertMaterial({ color })
      );
      canopy.position.y = 2.65;
      canopy.castShadow = true;
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.12, 10), sharedWoodMat);
      table.position.y = 0.72;
      pg.add(pole, canopy, table);
      pg.position.set(px, 0, pz);
      return pg;
    };
    eastCoastGroup.add(createParasol(84.2, 15.0, '#EF4444'), createParasol(85.2, 8.2, '#0EA5E9'));

    // Offshore Animated Sailboats
    const createSailboat = (sx: number, sz: number, sailColor: string) => {
      const bg = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 5.4), sharedWoodMat);
      hull.position.y = 0.3;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.0, 6), sharedSilverMat);
      mast.position.set(0, 2.8, 0);
      const sail = new THREE.Mesh(
        new THREE.ConeGeometry(1.9, 4.2, 3),
        new THREE.MeshLambertMaterial({ color: sailColor })
      );
      sail.position.set(0, 3.0, 0.4);
      sail.rotation.y = Math.PI / 2;
      bg.add(hull, mast, sail);
      bg.position.set(sx, 0.22, sz);
      return bg;
    };
    const sailBoat1 = createSailboat(104, -18, '#FFFFFF');
    const sailBoat2 = createSailboat(107, 40, '#FEF08A');
    eastCoastGroup.add(sailBoat1, sailBoat2);
    scene.add(eastCoastGroup);

    // 13c. NORTH CYBER HOLO-ARCH & SKY DECK (x: 0, z: -92..-112)
    const futureSkyGroup = new THREE.Group();
    const cyberWhiteMat = new THREE.MeshLambertMaterial({ color: '#F8FAFC' });
    const cyberNeonMat = new THREE.MeshBasicMaterial({ color: '#22D3EE' });
    const cyberDeckMat = new THREE.MeshLambertMaterial({ color: '#1E293B' });

    for (const ax of [-8.0, 8.0]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(3.0, 11.5, 3.0), cyberWhiteMat);
      pillar.position.set(ax, 5.75, -92);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 10.8, 3.1), cyberNeonMat);
      strip.position.set(ax + (ax < 0 ? 1.45 : -1.45), 5.75, -92);
      futureSkyGroup.add(pillar, strip);
    }
    const archBeam = new THREE.Mesh(new THREE.BoxGeometry(20.0, 1.2, 2.8), cyberWhiteMat);
    archBeam.position.set(0, 11.6, -92);
    archBeam.castShadow = true;
    const holoRing = new THREE.Mesh(new THREE.TorusGeometry(4.0, 0.24, 10, 32), cyberNeonMat);
    holoRing.position.set(0, 14.0, -92);
    futureSkyGroup.add(archBeam, holoRing);

    // Sky Deck (y top = 4.6) + Support Columns + Ramp (z: -92 to -100)
    const skyDeck = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.36, 12.0), cyberDeckMat);
    skyDeck.position.set(0, 4.42, -106.0);
    skyDeck.castShadow = true;
    skyDeck.receiveShadow = true;
    const skyDeckRim = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.16, 12.2), cyberNeonMat);
    skyDeckRim.position.set(0, 4.54, -106.0);
    const deckRail = new THREE.Mesh(
      new THREE.BoxGeometry(15.0, 0.75, 0.2),
      new THREE.MeshLambertMaterial({ color: '#38BDF8', transparent: true, opacity: 0.45 })
    );
    deckRail.position.set(0, 4.98, -111.8);
    futureSkyGroup.add(skyDeck, skyDeckRim, deckRail);

    for (const sx of [-5.5, 5.5]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.8, 4.4, 1.8), cyberWhiteMat);
      col.position.set(sx, 2.2, -109.5);
      col.castShadow = true;
      futureSkyGroup.add(col);
    }
    const skyRampLen = Math.hypot(8.0, 4.6);
    const skyRamp = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.32, skyRampLen), cyberDeckMat);
    skyRamp.position.set(0, 2.22, -96.0);
    skyRamp.rotation.x = Math.atan2(4.6, 8.0);
    skyRamp.castShadow = true;
    skyRamp.receiveShadow = true;
    futureSkyGroup.add(skyRamp);
    scene.add(futureSkyGroup);

    // 13d. AL REEF HERITAGE AMPHITHEATER (West Oasis Quarter, x: -88, z: 32)
    const amphiGroup = new THREE.Group();
    const amphiCourt = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.8, 0.3, 32), sharedBuildingMat);
    amphiCourt.position.set(-88, 0.0, 32);
    amphiCourt.receiveShadow = true;
    const amphiPoolRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 4.2, 28),
      new THREE.MeshLambertMaterial({ color: '#38BDF8' })
    );
    amphiPoolRing.rotation.x = -Math.PI / 2;
    amphiPoolRing.position.set(-88, 0.16, 32);
    const amphiCenterMedallion = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 0.08, 16), sharedGoldMat);
    amphiCenterMedallion.position.set(-88, 0.16, 32);
    amphiGroup.add(amphiCourt, amphiPoolRing, amphiCenterMedallion);

    // Stepped Amphitheater Sandstone Tiers (leaving East archway corridor open)
    for (let s = 0; s < 14; s++) {
      const angle = (s / 14) * Math.PI * 2;
      if (Math.cos(angle) > 0.72) continue; // Keep East entrance flat
      const tier1 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.45, 3.2), sharedBuildingMat);
      tier1.position.set(-88 + Math.cos(angle) * 8.0, 0.225, 32 + Math.sin(angle) * 8.0);
      tier1.rotation.y = -angle;
      tier1.castShadow = true;
      tier1.receiveShadow = true;
      const tier2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.9, 3.6), sharedBuildingMat);
      tier2.position.set(-88 + Math.cos(angle) * 11.2, 0.45, 32 + Math.sin(angle) * 11.2);
      tier2.rotation.y = -angle;
      tier2.castShadow = true;
      tier2.receiveShadow = true;
      amphiGroup.add(tier1, tier2);
    }

    // 6 Colonnade Lantern Pillars around r = 13.5
    const amphiColAngles = [0.65, 1.45, 2.35, -2.35, -1.45, -0.65];
    const amphiColCoords: { cx: number; cz: number }[] = [];
    amphiColAngles.forEach(ang => {
      const cx = -88 + Math.cos(ang) * 13.5;
      const cz = 32 + Math.sin(ang) * 13.5;
      amphiColCoords.push({ cx, cz });
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 4.8, 8), sharedBuildingMat);
      col.position.set(cx, 2.4, cz);
      col.castShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.7, 0.4, 8), sharedGoldMat);
      cap.position.set(cx, 4.95, cz);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), lanternGlowMat);
      lantern.position.set(cx, 5.4, cz);
      amphiGroup.add(col, cap, lantern);
    });
    scene.add(amphiGroup);

    // 13e. MIDDLESEX UNIVERSITY DUBAI CAMPUS (Knowledge Park Block 16 at x: 66, z: -64)
    const mdxGroup = new THREE.Group();
    const mdxCrimsonMat = new THREE.MeshLambertMaterial({ color: '#C8102E' });
    const mdxStoneMat   = new THREE.MeshLambertMaterial({ color: '#E2D4C0' });
    const mdxGlassMat   = new THREE.MeshLambertMaterial({ color: '#0284C7', emissive: '#0369A1', emissiveIntensity: 0.25 });
    const mdxDarkMat    = new THREE.MeshLambertMaterial({ color: '#1E293B' });

    // Paved University Plaza & Campus Green Strips
    const mdxPlaza = new THREE.Mesh(new THREE.BoxGeometry(22, 0.1, 16), sharedWalkwayMat);
    mdxPlaza.position.set(66, 0.05, -61);
    mdxPlaza.receiveShadow = true;
    const mdxLawnL = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.08, 12), sharedParkMat);
    mdxLawnL.position.set(53.25, 0.04, -61);
    const mdxLawnR = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.08, 12), sharedParkMat);
    mdxLawnR.position.set(78.75, 0.04, -61);
    mdxGroup.add(mdxPlaza, mdxLawnL, mdxLawnR);

    // Main Block 16 Building (x: 57..75, z: -72.5..-63.5)
    const mdxBody = new THREE.Mesh(new THREE.BoxGeometry(18, 8.4, 9), mdxStoneMat);
    mdxBody.position.set(66, 4.2, -68);
    mdxBody.castShadow = true;
    mdxBody.receiveShadow = true;
    const mdxCornice = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.65, 9.6), mdxCrimsonMat);
    mdxCornice.position.set(66, 8.55, -68);
    mdxCornice.castShadow = true;
    mdxGroup.add(mdxBody, mdxCornice);

    // Panoramic Modern Glass Window Bays & Crimson Architectural Fins
    for (const bx of [59.8, 63.0, 69.0, 72.2]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 8.4, 0.7), mdxCrimsonMat);
      fin.position.set(bx, 4.2, -63.3);
      fin.castShadow = true;
      mdxGroup.add(fin);
    }
    for (const wy of [2.4, 5.6]) {
      for (const wx of [60.2, 71.8]) {
        const winBay = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.8, 0.25), mdxGlassMat);
        winBay.position.set(wx, wy, -63.45);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(5.1, 2.0, 0.16), mdxDarkMat);
        frame.position.set(wx, wy, -63.48);
        mdxGroup.add(frame, winBay);
      }
    }

    // Covered Crimson Glass Entrance Portico & Welcome Steps
    const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 3.4), mdxCrimsonMat);
    porticoRoof.position.set(66, 4.15, -62.1);
    porticoRoof.castShadow = true;
    const porticoGlass = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.6, 0.25), mdxGlassMat);
    porticoGlass.position.set(66, 1.9, -63.45);
    const doorSplit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.6, 0.32), mdxDarkMat);
    doorSplit.position.set(66, 1.9, -63.42);
    const stepBase = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.22, 2.8), mdxStoneMat);
    stepBase.position.set(66, 0.11, -62.3);
    mdxGroup.add(porticoRoof, porticoGlass, doorSplit, stepBase);
    for (const px of [62.8, 69.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 4.0, 8), mdxCrimsonMat);
      col.position.set(px, 2.0, -60.7);
      col.castShadow = true;
      mdxGroup.add(col);
    }

    // Crisp Campus Marquee Signboard ("MIDDLESEX UNIVERSITY DUBAI")
    const mdxSignCanvas = document.createElement('canvas');
    mdxSignCanvas.width = 512;
    mdxSignCanvas.height = 128;
    const mctx = mdxSignCanvas.getContext('2d');
    if (mctx) {
      mctx.fillStyle = '#FFFFFF';
      mctx.fillRect(0, 0, 512, 128);
      mctx.fillStyle = '#C8102E';
      mctx.fillRect(0, 0, 512, 22);
      mctx.fillRect(0, 114, 512, 14);
      mctx.fillStyle = '#111827';
      mctx.font = 'bold 31px sans-serif';
      mctx.textAlign = 'center';
      mctx.fillText('MIDDLESEX UNIVERSITY DUBAI', 256, 62);
      mctx.fillStyle = '#C8102E';
      mctx.font = 'bold 18px monospace';
      mctx.fillText('KNOWLEDGE PARK · BLOCK 16', 256, 95);
    }
    const mdxSignTex = new THREE.CanvasTexture(mdxSignCanvas);
    mdxSignTex.colorSpace = THREE.SRGBColorSpace;
    const mdxSignMesh = new THREE.Mesh(
      new THREE.BoxGeometry(7.8, 1.65, 0.3),
      new THREE.MeshBasicMaterial({ map: mdxSignTex })
    );
    mdxSignMesh.position.set(66, 6.4, -63.35);
    mdxGroup.add(mdxSignMesh);

    // Outdoor Student Courtyard Benches & Twin Crimson Flagpoles
    for (const fx of [59.2, 72.8]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.2, 8), sharedSilverMat);
      pole.position.set(fx, 3.1, -56.5);
      const banner = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.7, 0.06), mdxCrimsonMat);
      banner.position.set(fx + 0.6, 5.0, -56.5);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.45, 0.9), sharedWoodMat);
      bench.position.set(fx, 0.3, -59.0);
      bench.castShadow = true;
      mdxGroup.add(pole, banner, bench);
    }
    scene.add(mdxGroup);

    // 13f. GLOBAL VILLAGE DUBAI & CARNAVAL ARCADE GROUNDS (South Festival Zone at x: 11, z: 96)
    const gvGroup = new THREE.Group();
    const gvTerraMat   = new THREE.MeshLambertMaterial({ color: '#B45309' });
    const gvCreamMat   = new THREE.MeshLambertMaterial({ color: '#FEF3C7' });
    const gvMagentaMat = new THREE.MeshLambertMaterial({ color: '#EC4899', emissive: '#BE185D', emissiveIntensity: 0.25 });
    const gvCyanMat    = new THREE.MeshLambertMaterial({ color: '#06B6D4', emissive: '#0891B2', emissiveIntensity: 0.3 });
    const gvCrimsonMat = new THREE.MeshLambertMaterial({ color: '#DC2626' });

    // Festival Plaza Floor (x: -5..27, z: 84..110)
    const gvPlaza = new THREE.Mesh(new THREE.BoxGeometry(32, 0.12, 26), sharedWalkwayMat);
    gvPlaza.position.set(11, 0.06, 97);
    gvPlaza.receiveShadow = true;
    const gvCarpetStrip = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.03, 21), gvMagentaMat);
    gvCarpetStrip.position.set(11, 0.125, 95);
    gvGroup.add(gvPlaza, gvCarpetStrip);

    // Grand "Gate of the World" Entrance Arch (z: 84.5 — open 8.4m central walkthrough)
    for (const gx of [5.5, 16.5]) {
      const gTower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7.2, 2.6), gvTerraMat);
      gTower.position.set(gx, 3.6, 84.5);
      gTower.castShadow = true;
      const gDome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 10), gvCreamMat);
      gDome.position.set(gx, 7.5, 84.5);
      const gSpire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.5, 8), sharedGoldMat);
      gSpire.position.set(gx, 9.4, 84.5);
      const gLantern = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), lanternGlowMat);
      gLantern.position.set(gx, 4.8, 83.0);
      gvGroup.add(gTower, gDome, gSpire, gLantern);
    }
    const gBridge = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.4, 2.0), gvTerraMat);
    gBridge.position.set(11, 6.2, 84.5);
    gBridge.castShadow = true;
    gvGroup.add(gBridge);

    // Gate of the World Illuminated Signboard
    const gvSignCanvas = document.createElement('canvas');
    gvSignCanvas.width = 512;
    gvSignCanvas.height = 128;
    const gctx = gvSignCanvas.getContext('2d');
    if (gctx) {
      gctx.fillStyle = '#111827';
      gctx.fillRect(0, 0, 512, 128);
      gctx.strokeStyle = '#FBBF24';
      gctx.lineWidth = 8;
      gctx.strokeRect(6, 6, 500, 116);
      gctx.fillStyle = '#FDE047';
      gctx.font = 'bold 34px sans-serif';
      gctx.textAlign = 'center';
      gctx.fillText('GLOBAL VILLAGE DUBAI', 256, 56);
      gctx.fillStyle = '#F472B6';
      gctx.font = 'bold 20px monospace';
      gctx.fillText('1P · 2P · 3P CARNAVAL MINIGAMES', 256, 94);
    }
    const gvSignTex = new THREE.CanvasTexture(gvSignCanvas);
    gvSignTex.colorSpace = THREE.SRGBColorSpace;
    const gvSignMesh = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 2.0, 2.15),
      new THREE.MeshBasicMaterial({ map: gvSignTex })
    );
    gvSignMesh.position.set(11, 6.3, 84.5);
    gvGroup.add(gvSignMesh);

    // Central Wishing Fountain (11, 98.5)
    const gvFBase = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.1, 0.55, 24), gvCreamMat);
    gvFBase.position.set(11, 0.28, 98.5);
    const gvFWater = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.12, 24), gvCyanMat);
    gvFWater.position.set(11, 0.55, 98.5);
    const gvFSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.65, 2.2, 10), sharedGoldMat);
    gvFSpire.position.set(11, 1.35, 98.5);
    const gvFTop = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), lanternGlowMat);
    gvFTop.position.set(11, 2.75, 98.5);
    gvGroup.add(gvFBase, gvFWater, gvFSpire, gvFTop);

    // Three Cultural Pavilions framing West (India), South (Emirates), East (Tokyo Neon)
    // 1. India Gate Pavilion (West: -2.2, 98.5)
    const indBody = new THREE.Mesh(new THREE.BoxGeometry(4.6, 5.8, 9.0), gvTerraMat);
    indBody.position.set(-2.2, 2.9, 98.5);
    indBody.castShadow = true;
    const indDome = new THREE.Mesh(new THREE.SphereGeometry(1.9, 14, 10), sharedGoldMat);
    indDome.position.set(-2.2, 6.3, 98.5);
    const indArch = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 3.6), mdxDarkMat);
    indArch.position.set(0.15, 1.8, 98.5);
    gvGroup.add(indBody, indDome, indArch);

    // 2. Emirates Pavilion (South: 11.0, 108.5)
    const uaeBody = new THREE.Mesh(new THREE.BoxGeometry(11.0, 5.6, 4.2), gvCreamMat);
    uaeBody.position.set(11, 2.8, 108.5);
    uaeBody.castShadow = true;
    const uaeDome = new THREE.Mesh(new THREE.SphereGeometry(2.1, 14, 10), gvCyanMat);
    uaeDome.position.set(11, 6.1, 108.5);
    const uaeTrim = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.45, 4.6), sharedGoldMat);
    uaeTrim.position.set(11, 5.7, 108.5);
    gvGroup.add(uaeBody, uaeDome, uaeTrim);

    // 3. Tokyo Neon Pavilion (East: 24.2, 98.5)
    const tokBody = new THREE.Mesh(new THREE.BoxGeometry(4.6, 5.4, 9.0), mdxDarkMat);
    tokBody.position.set(24.2, 2.7, 98.5);
    tokBody.castShadow = true;
    const tokRoof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.45, 9.8), gvCrimsonMat);
    tokRoof.position.set(24.2, 5.6, 98.5);
    const tokNeon = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, 8.6), gvCyanMat);
    tokNeon.position.set(21.85, 4.4, 98.5);
    gvGroup.add(tokBody, tokRoof, tokNeon);

    // Spinning Mini-Carnaval Wheel behind South-East Pavilion
    const gvWheelGroup = new THREE.Group();
    const gvWheelRim = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.25, 8, 24), gvMagentaMat);
    gvWheelGroup.add(gvWheelRim);
    for (let s = 0; s < 6; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.14, 8.2, 0.14), sharedGoldMat);
      spoke.rotation.z = (s * Math.PI) / 6;
      gvWheelGroup.add(spoke);
    }
    gvWheelGroup.position.set(22.5, 6.8, 108.2);
    gvGroup.add(gvWheelGroup);

    // 3 Interactive Minigame Booths (1P Solo, 2P Duel, 3P Triple Crown at z: 90.5)
    const createGvBooth = (bx: number, bz: number, padColor: string, title: string, sub: string) => {
      const bg = new THREE.Group();
      const padMat = new THREE.MeshLambertMaterial({
        color: padColor,
        emissive: padColor,
        emissiveIntensity: 0.45,
      });
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.75, 0.12, 24), padMat);
      ring.position.y = 0.08;
      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.4, 0.65), sharedWoodMat);
      kiosk.position.set(0, 1.2, 2.1);
      kiosk.castShadow = true;
      const awning = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 1.3), padMat);
      awning.position.set(0, 2.5, 1.85);
      awning.rotation.x = 0.2;

      const bc = document.createElement('canvas');
      bc.width = 256;
      bc.height = 128;
      const bctx = bc.getContext('2d');
      if (bctx) {
        bctx.fillStyle = '#111827';
        bctx.fillRect(0, 0, 256, 128);
        bctx.fillStyle = padColor;
        bctx.fillRect(0, 0, 256, 22);
        bctx.fillStyle = '#FFFFFF';
        bctx.font = 'bold 34px sans-serif';
        bctx.textAlign = 'center';
        bctx.fillText(title, 128, 72);
        bctx.fillStyle = '#FDE047';
        bctx.font = 'bold 20px monospace';
        bctx.fillText(sub, 128, 108);
      }
      const bTex = new THREE.CanvasTexture(bc);
      bTex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 1.05, 0.16),
        new THREE.MeshBasicMaterial({ map: bTex })
      );
      sign.position.set(0, 3.25, 2.0);
      bg.add(ring, kiosk, awning, sign);
      bg.position.set(bx, 0.1, bz);
      return bg;
    };
    gvGroup.add(
      createGvBooth(4.5, 90.2, '#FBBF24', '1P · CARPET', 'SKY DASH [G]'),
      createGvBooth(11.0, 90.2, '#06B6D4', '2P · HOCKEY', 'AIR STRIKER [G]'),
      createGvBooth(17.5, 90.2, '#EC4899', '3P · ARENA', 'BUMPER CROWN [G]')
    );

    scene.add(gvGroup);

    // 14. SPEED BOOST PADS (cyan)
    const boostPadDefs = [
      { id: 'bp0', x: -10, z:   0 },
      { id: 'bp1', x:  26, z:   0 },
      { id: 'bp2', x:  32, z: -30 },
      { id: 'bp3', x:  32, z:  35 },
      { id: 'bp4', x:   0, z: -72 },
      { id: 'bp5', x:  64, z:   6 },
    ];
    const boostPadMat = new THREE.MeshLambertMaterial({ color: '#06B6D4', emissive: '#0891B2', emissiveIntensity: 0.8 });
    boostPadDefs.forEach(pad => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 4.5), boostPadMat);
      m.position.set(pad.x, 0.08, pad.z); scene.add(m);
    });

    // 15. TRAMPOLINE BOUNCE PADS (amber)
    const bouncePadDefs = [
      { x: -8,  z:  12 },
      { x: 32,  z: -15 },
      { x: 50,  z: -20 },
      { x:  0,  z: -86 },
      { x: -74, z:  32 },
    ];
    const bouncePadMat = new THREE.MeshLambertMaterial({ color: '#F59E0B', emissive: '#D97706', emissiveIntensity: 0.7 });
    bouncePadDefs.forEach(pad => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.25, 20), bouncePadMat);
      m.position.set(pad.x, 0.15, pad.z); scene.add(m);
    });

    // 16. SECRET MYSTERY CHESTS
    const chestDefs = [
      { id: 'chest-rooftop', x: -16,  y: 5.8, z:  -16,   opened: false },
      { id: 'chest-burj',    x:  34,  y: 0.3, z:  -62,   opened: false },
      { id: 'chest-oasis',   x:  53,  y: 0.3, z:  -38,   opened: false },
      { id: 'chest-skydeck', x:  4.5, y: 4.6, z: -108.5, opened: false },
    ];
    const chestMeshes: { [id: string]: { group: THREE.Group; lid: THREE.Mesh } } = {};
    chestDefs.forEach(ch => {
      const cg   = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 1.0), sharedWoodMat); trunk.position.y = 0.4; trunk.castShadow = true; cg.add(trunk);
      const lid   = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.3, 1.05), new THREE.MeshLambertMaterial({ color: '#FBBF24', emissive: '#F59E0B', emissiveIntensity: 0.4 }));
      lid.position.set(0, 0.95, -0.45); lid.castShadow = true; cg.add(lid);
      cg.position.set(ch.x, ch.y, ch.z);
      scene.add(cg);
      chestMeshes[ch.id] = { group: cg, lid };
    });

    // 17. PALM TREES (Optimized — zero shadow overhead)
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.35, 4.5, 6);
    const leafGeo  = new THREE.ConeGeometry(0.9, 2.2, 4);
    const createPalm = (x: number, z: number) => {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, sharedWoodMat); trunk.position.y = 2.25; g.add(trunk);
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 3) {
        const leaf = new THREE.Mesh(leafGeo, sharedFoliageMat);
        leaf.position.set(Math.cos(angle) * 0.9, 4.3, Math.sin(angle) * 0.9);
        leaf.rotation.x = Math.PI / 3; leaf.rotation.y = angle;
        g.add(leaf);
      }
      g.position.set(x, 0, z);
      return g;
    };
    const palmPositions = [
      [6, -8], [5, 12], [-8, -10], [-10, 16], [-4, -14],
      [45, -15], [45, 10], [38, -35], [38, 30], [48, -45], [54, -42], [-54, -48], [-44, -62],
      // Al Qasba Seaside Boulevard & Promenade Greenery
      [-20, 48], [-32, 48], [-44, 48], [-14, 34], [-15, 24],
      [-18, 52], [-42, 52], [-48, 53], [-18, 78], [-42, 78], [-48, 77],
      // Jumeirah Beachfront, North Future Blvd & West Oasis Amphitheater Palms
      [74, -4], [74, 22], [86, -8], [86, 26], [88, 40],
      [-8, -76], [8, -76],
      [57, -56], [75, -56],
      [-76, 22], [-76, 42], [-96, 20], [-96, 44]
    ];
    palmPositions.forEach(([px, pz]) => scene.add(createPalm(px, pz)));

    // 18. GPS WAYPOINT BEACON
    const wpGroup = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    const beamMesh   = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 70, 12), beamMat);
    beamMesh.position.y = 35; wpGroup.add(beamMesh);
    const diamondMesh = new THREE.Mesh(new THREE.OctahedronGeometry(1.6), new THREE.MeshBasicMaterial({ color: '#FBBF24' }));
    diamondMesh.position.y = 12; wpGroup.add(diamondMesh);
    wpGroup.visible = false;
    scene.add(wpGroup);

    // 19. PLAYER CHARACTER RIG & DYNAMIC MULTIPLAYER AVATAR POOL
    const playerGroup = new THREE.Group();
    const pChar = createCharacterRig(localProfileRef.current.avatarColor, true);
    playerGroup.add(pChar.rg);
    playerGroup.position.set(0, 0, 0);
    scene.add(playerGroup);
    updateLocalJacketRef.current = (hex: string) => {
      pChar.jacketMat.color.set(hex);
    };

    interface RemoteAvatarEntry {
      group: THREE.Group;
      rig: CharacterRig;
      bb: CharacterBillboard;
      color: string;
      scale: number;
      targetPos: THREE.Vector3;
      targetRotY: number;
    }
    const remoteAvatars = new Map<string, RemoteAvatarEntry>();
    const activeRemoteList: RemotePlayer[] = [];
    const activeRemoteIds = new Set<string>();
    let lastNetSync = 0;
    let lastNetPosX = 0;
    let lastNetPosY = 0;
    let lastNetPosZ = 0;
    let lastNetRotY = 0;
    let lastNetAction: RoleplayAction = 'idle';

    const lerpAngle = (cur: number, target: number, alpha: number) => {
      const diff = ((target - cur + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      return cur + diff * alpha;
    };

    // 19b. COMIC DUST PUFF PARTICLES (POOLED MESHES)
    const maxPuffs = 12;
    const dustGeo = new THREE.RingGeometry(0.08, 0.25, 8);
    const dustMat = new THREE.MeshBasicMaterial({ color: '#E8D2A6', transparent: true, opacity: 0.65, side: THREE.DoubleSide });
    const dustPool: { mesh: THREE.Mesh; life: number; maxLife: number; scale: number }[] = [];
    for (let i = 0; i < maxPuffs; i++) {
      const dm = new THREE.Mesh(dustGeo, dustMat.clone());
      dm.rotation.x = -Math.PI / 2;
      dm.visible = false;
      scene.add(dm);
      dustPool.push({ mesh: dm, life: 0, maxLife: 0.45, scale: 1 });
    }
    let lastPuffSpawn = 0;

    // 20. COLLECTIBLE 3D MESHES
    const collectibleMeshes: { [id: string]: THREE.Group } = {};
    const sharedRingMat = new THREE.MeshLambertMaterial({
      color: '#FBBF24',
      emissive: '#F59E0B',
      emissiveIntensity: 0.5
    });
    const ringGeo = new THREE.CylinderGeometry(0.6, 0.6, 0.05, 12);

    INITIAL_VG_WORLD_COLLECTIBLES.forEach(item => {
      const cg = new THREE.Group();
      let mesh: THREE.Mesh;
      if (item.type === 'pearl') {
        mesh = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 12), new THREE.MeshLambertMaterial({ color: '#E0F2FE', emissive: '#38BDF8', emissiveIntensity: 0.25 }));
      } else if (item.type === 'coin') {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 12), new THREE.MeshLambertMaterial({ color: '#FBBF24', emissive: '#D97706', emissiveIntensity: 0.35 }));
        mesh.rotation.x = Math.PI / 2;
      } else {
        mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38), new THREE.MeshLambertMaterial({ color: item.color, emissive: item.color, emissiveIntensity: 0.2 }));
      }
      mesh.castShadow = true; cg.add(mesh);
      const ringMesh = new THREE.Mesh(ringGeo, sharedRingMat);
      ringMesh.position.y = 0.03; cg.add(ringMesh);
      cg.position.set(item.x, item.y, item.z);
      scene.add(cg);
      collectibleMeshes[item.id] = cg;
    });

    // 21. CAMERA DRAG, WHEEL ZOOM, POINTER LOCK & DESKTOP HOTKEYS
    let cameraAngle = Math.PI * 0.75;
    let cameraPitch = isMobile ? 0.32 : 0.42;
    let camDist     = isMobile ? 8.6 : 8.0;
    let targetCamDist = camDist;
    let activeCamPointerId: number | null = null;
    let prevPtrX = 0;
    let prevPtrY = 0;
    const canvas = renderer.domElement;

    const exitPointerLock = () => {
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock?.();
      }
    };
    const togglePointerLock = () => {
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock?.();
      } else {
        canvas.requestPointerLock?.();
      }
    };
    exitPointerLockRef.current = exitPointerLock;
    togglePointerLockRef.current = togglePointerLock;

    const onPointerLockChange = () => {
      setIsPointerLocked(document.pointerLockElement === canvas);
    };
    document.addEventListener('pointerlockchange', onPointerLockChange);

    const onPtrDown = (e: PointerEvent) => {
      if (document.pointerLockElement === canvas) return;
      if (activeCamPointerId !== null) return;
      // On mobile/touch screens, exclude bottom-left joystick and bottom-right action zones
      if (showTouchJoystickRef.current) {
        const rect = canvas.getBoundingClientRect();
        const localX = e.clientX - rect.left;
        const localY = e.clientY - rect.top;
        if (localX < 200 && localY > rect.height - 200) return;
        if (localX > rect.width - 160 && localY > rect.height - 180) return;
      }
      activeCamPointerId = e.pointerId;
      prevPtrX = e.clientX; prevPtrY = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch {}
    };
    const onPtrMove = (e: PointerEvent) => {
      if (document.pointerLockElement === canvas) {
        cameraAngle -= (e.movementX || 0) * 0.0032;
        cameraPitch  = Math.max(0.15, Math.min(1.22, cameraPitch + (e.movementY || 0) * 0.0025));
        return;
      }
      if (e.pointerId !== activeCamPointerId) return;
      cameraAngle -= (e.clientX - prevPtrX) * 0.007;
      cameraPitch  = Math.max(0.16, Math.min(1.2, cameraPitch + (e.clientY - prevPtrY) * 0.005));
      prevPtrX = e.clientX; prevPtrY = e.clientY;
    };
    const onPtrUp = (e: PointerEvent) => {
      if (e.pointerId !== activeCamPointerId) return;
      try { canvas.releasePointerCapture(e.pointerId); } catch {}
      activeCamPointerId = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetCamDist = Math.max(3.8, Math.min(18.0, targetCamDist + e.deltaY * 0.008));
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    canvas.addEventListener('pointerdown',   onPtrDown);
    canvas.addEventListener('pointermove',   onPtrMove);
    canvas.addEventListener('pointerup',     onPtrUp);
    canvas.addEventListener('pointercancel', onPtrUp);
    canvas.addEventListener('wheel',         onWheel, { passive: false });
    canvas.addEventListener('contextmenu',   onContextMenu);

    // Keyboard controls + desktop hotkeys (ignored when typing into chat or profile inputs)
    const isTypingTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const lower = e.key.toLowerCase();
      keysPressed.current[lower] = true;

      if (e.code === 'Space') {
        e.preventDefault();
        jumpRequestedAtRef.current = Date.now();
        return;
      }
      if (e.key === 'Shift' && !e.repeat) {
        speedBoostExpiresRef.current = Date.now() + 3500;
        playSoundEffect('boost');
        showBadge('TURBO SPRINT!', '⚡');
        return;
      }
      if (e.repeat) return;

      if (e.key === 'Escape') {
        setShowPlaceSearch(false);
        setShowRoleplayDrawer(false);
        setShowGlobalVillageModal(false);
        return;
      }
      if (lower === 'f') {
        onToggleFullscreenRef.current?.();
      } else if (lower === 'm') {
        exitPointerLock();
        setShowPlaceSearch(prev => !prev);
      } else if (lower === 'g') {
        exitPointerLock();
        openArcadeModalRef.current?.(lastGvZoneRef.current && lastGvZoneRef.current !== 'hub' ? lastGvZoneRef.current : '1p');
      } else if (lower === 'p') {
        exitPointerLock();
        setShowRoleplayDrawer(prev => !prev);
      } else if (lower === 'v') {
        handleToggleTimeOfDayRef.current?.();
      } else if (lower === 'l') {
        togglePointerLock();
      } else if (lower === 'h') {
        setShowDesktopControls(prev => !prev);
      } else if ((lower === 't' || e.key === '/' || e.key === 'Enter') && !modalOpenRef.current && !composerOpenRef.current) {
        e.preventDefault();
        keysPressed.current = {};
        exitPointerLock();
        setOpenChatSignal(n => n + 1);
      } else if (e.key === '1') {
        handleSelectActionRef.current?.(currentActionRef.current === 'wave' ? 'idle' : 'wave');
      } else if (e.key === '2') {
        handleSelectActionRef.current?.(currentActionRef.current === 'sit' ? 'idle' : 'sit');
      } else if (e.key === '3') {
        handleSelectActionRef.current?.(currentActionRef.current === 'dance' ? 'idle' : 'dance');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) {
        keysPressed.current = {};
        return;
      }
      keysPressed.current[e.key.toLowerCase()] = false;
    };
    const clearKeys = () => {
      keysPressed.current = {};
    };
    const onVisibilityChange = () => {
      if (document.hidden) clearKeys();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup',   onKeyUp);
    window.addEventListener('blur',    clearKeys);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || (window.innerHeight - 130);
      const asp = w / h;
      camera.aspect = asp;
      camera.fov = asp < 1.0 ? 66 : 50;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      setIsCompactViewport(window.innerWidth < 640);
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      const nextTouch = window.innerWidth < 768 || coarse;
      showTouchJoystickRef.current = nextTouch;
      setShowTouchJoystick(nextTouch);
    };
    window.addEventListener('resize', onResize);
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    if (resizeObserver) resizeObserver.observe(container);

    // 22. HEIGHT COLLISION MAP (Static data outside loop to eliminate GC allocations)
    const WORLD_DUNES = [
      { cx: -62, cz: -78, rx: 22, rz: 16, h: 5.5 },
      { cx: -67, cz: -46, rx: 16, rz: 24, h: 5.0 },
      { cx: -38, cz: -84, rx: 18, rz: 14, h: 4.6 },
      { cx: -66, cz: -18, rx: 15, rz: 20, h: 4.2 },
      { cx: -72, cz: -88, rx: 20, rz: 20, h: 6.2 },
      { cx: -88, cz: -104, rx: 22, rz: 18, h: 6.2 },
      { cx: -102, cz: -8, rx: 16, rz: 20, h: 4.8 },
      { cx: -76, cz: 102, rx: 20, rz: 16, h: 5.0 },
    ];
    const getGroundHeight = (px: number, pz: number): number => {
      // Downtown Spire Promenade Plaza
      if (px >= 5 && px <= 51 && pz >= -77 && pz <= -36) {
        return 0.2;
      }
      // Grand Arch Bridge
      if (px >= 7.5 && px <= 44.5 && Math.abs(pz) <= 4.2) {
        const t = (px - 7.5) / 37.0;
        return 0.4 + Math.sin(t * Math.PI) * 3.2;
      }
      // Al Qasba West Venetian Arch Footbridge (x: -40, z in [58, 72])
      if (Math.abs(px - (-40)) <= 2.2 && pz >= 58 && pz <= 72) {
        const t = (pz - 58) / 14.0;
        return 0.25 + Math.sin(t * Math.PI) * 2.0;
      }
      // Al Qasba East Venetian Arch Footbridge (x: -20, z in [58, 72])
      if (Math.abs(px - (-20)) <= 2.2 && pz >= 58 && pz <= 72) {
        const t = (pz - 58) / 14.0;
        return 0.25 + Math.sin(t * Math.PI) * 2.0;
      }
      // Al Qasba Waterfront Promenades (North & South)
      if (px >= -52 && px <= -8 && ((pz >= 50 && pz <= 58.5) || (pz >= 71.5 && pz <= 84))) {
        return 0.2;
      }
      // Global Village Dubai Festival Grounds (x: -5..27, z: 84..110)
      if (px >= -5 && px <= 27 && pz >= 84 && pz <= 110) {
        return 0.12;
      }
      // Jumeirah Sunset Timber Ocean Pier (x: 90..113.5, z: 10.5..17.5)
      if (px >= 90 && px <= 113.5 && pz >= 10.5 && pz <= 17.5) {
        return 0.35;
      }
      // North Cyber Future Sky Deck (x: -7.5..7.5, z: -112..-100) & Climbable Sky Ramp (z: -92..-100)
      if (px >= -7.5 && px <= 7.5 && pz >= -112 && pz <= -100) {
        return 4.6;
      }
      if (Math.abs(px) <= 1.8 && pz <= -92 && pz >= -100) {
        const prog = (-92 - pz) / 8.0;
        return Math.max(0, Math.min(4.6, prog * 4.6));
      }
      // Al Reef Heritage Amphitheater Stepped Courtyard (center -88, 32)
      const amphiR = Math.hypot(px - (-88), pz - 32);
      if (amphiR <= 14.5) {
        if (px > -88 && Math.abs(pz - 32) <= 2.6) return 0.15;
        if (amphiR <= 6.5) return 0.15;
        if (amphiR <= 9.5) return 0.45;
        if (amphiR <= 13.0) return 0.9;
        return 0.15;
      }
      // Wind-Tower Rooftop Observatory deck
      if (px >= -21 && px <= -11 && pz >= -24 && pz <= -12) return 5.65;
      // Observatory ramp
      if (px >= -16 && px <= -9 && Math.abs(pz - (-18)) <= 1.4) {
        const prog = (-9 - px) / 7.0;
        return Math.max(0, Math.min(5.65, prog * 5.65));
      }
      // Western & Northern Horizon Sand Dunes climbing physics (smooth cone slope matching visual meshes)
      for (let i = 0; i < WORLD_DUNES.length; i++) {
        const d = WORLD_DUNES[i];
        const nx = (px - d.cx) / d.rx;
        const nz = (pz - d.cz) / d.rz;
        const distSq = nx * nx + nz * nz;
        if (distSq < 1.0) {
          const duneH = (1 - Math.sqrt(distSq)) * d.h;
          if (duneH > 0.05) return duneH;
        }
      }
      return 0;
    };

    // 23. GAME LOOP
    let animFrameId: number;
    const clock = new THREE.Clock();

    const velocity = new THREE.Vector3();
    let playerY    = 0;
    let playerVelY = 0;
    let isGrounded = true;
    const gravity     = -28.0;
    const baseSpeed   = 10.5;
    const accelRate   = baseSpeed / 0.12;
    const decelRate   = baseSpeed / 0.08;

    // Place initial camera
    camera.position.set(
      Math.sin(cameraAngle) * camDist,
      Math.sin(cameraPitch) * camDist + 1.0,
      Math.cos(cameraAngle) * camDist
    );

    // Track discovered landmarks locally to avoid stale closure issues
    const discoveredSet = new Set<string>();
    let lastCoordsUpdate = 0;
    let lastWpUpdate = 0;

    const targetVel = new THREE.Vector3();
    const velDiff   = new THREE.Vector3();

    // SOLID OBSTACLES (Exact Coordinates for all landmarks, buildings, houses, and market stalls)
    const SOLID_CYLINDERS = [
      { cx: 28,  cz: -55, r: 6.2 }, // Burj Khalifa Downtown Base
      { cx: 40,  cz:  25, r: 5.8 }, // Burj Al Arab Tower & Spinnaker Sail
      { cx: -35, cz:  15, r: 8.0 }, // Museum of the Future Torus Ring
      { cx: 55,  cz:  50, r: 5.2 }, // Ain Dubai Base & Support Legs
      { cx: -48, cz: -51.8, r: 1.1 }, // Bedouin Desert Camp Campfire Stone Ring
      { cx: 50,  cz: -35, r: 5.0 }, // Miracle Oasis Fountain Basin
      { cx: 11,  cz: 98.5, r: 3.1 }, // Global Village Wishing Fountain
      ...amphiColCoords.map(c => ({ cx: c.cx, cz: c.cz, r: 0.72 })),
    ];

    const SOLID_BOXES: { minX: number; maxX: number; minZ: number; maxZ: number; maxY?: number }[] = [
      // Dubai Frame: West Pillar & East Pillar (open passage in between!)
      { minX: -33.5, maxX: -30.5, minZ: -36.5, maxZ: -33.5, maxY: 16.0 },
      { minX: -19.5, maxX: -16.5, minZ: -36.5, maxZ: -33.5, maxY: 16.0 },

      // Al Fahidi 4 Historic Houses
      { minX: -24.0, maxX: -12.0, minZ:   0.5, maxZ:  15.5 }, // House 1 (-18, 8)
      { minX: -10.5, maxX:  -1.5, minZ: -31.0, maxZ: -21.0 }, // House 2 (-6, -26)
      { minX: -28.0, maxX: -18.0, minZ:  28.5, maxZ:  39.5 }, // House 3 (-23, 34)
      { minX: -34.5, maxX: -21.5, minZ: -12.5, maxZ:   0.5 }, // House 4 (-28, -6)

      // Al Fahidi Observatory Base Walls (leaves ramp corridor open at z: -19.5 to -16.5)
      { minX: -21.5, maxX: -16.0, minZ: -24.5, maxZ: -11.5 }, // West section
      { minX: -16.0, maxX: -10.5, minZ: -24.5, maxZ: -19.5 }, // North-East wall
      { minX: -16.0, maxX: -10.5, minZ: -16.5, maxZ: -11.5 }, // South-East wall

      // Spice & Gold Souk Bazaar Stalls
      { minX: -12.5, maxX:  -1.5, minZ:  22.5, maxZ:  25.5 }, // North stall row
      { minX: -12.5, maxX:  -1.5, minZ:  30.5, maxZ:  33.5 }, // South stall row

      // Al Qasba Moorish Cultural Pavilion
      { minX: -37.0, maxX: -23.0, minZ:  78.0, maxZ:  85.0 },

      // Bedouin Desert Camp Tent Walls (rear & west windbreak — front majlis entrance open!)
      { minX: -51.5, maxX: -44.5, minZ: -59.8, maxZ: -58.8 }, // Rear wall
      { minX: -51.6, maxX: -50.6, minZ: -59.5, maxZ: -54.0 }, // West wall

      // Poyalo Karak Beach Shack (East Beachfront)
      { minX:  76.2, maxX:  80.8, minZ:  11.4, maxZ:  15.6 },

      // North Cyber Holo-Arch Twin Pillars (center corridor open!) & Sky Deck Under-Columns
      { minX:  -9.6, maxX:  -6.4, minZ: -93.6, maxZ: -90.4, maxY: 12.0 },
      { minX:   6.4, maxX:   9.6, minZ: -93.6, maxZ: -90.4, maxY: 12.0 },
      { minX:  -6.5, maxX:  -4.5, minZ: -110.5, maxZ: -108.5, maxY: 4.3 },
      { minX:   4.5, maxX:   6.5, minZ: -110.5, maxZ: -108.5, maxY: 4.3 },

      // Middlesex University Dubai Campus Main Building (Portico Courtyard open at z > -63)
      { minX:  56.5, maxX:  75.5, minZ: -73.0, maxZ: -63.0 },

      // Global Village Dubai: Twin Gate Towers + 3 Pavilions (Center Gate & Plaza open!)
      { minX:   4.1, maxX:   6.9, minZ:  83.1, maxZ:  85.9 },
      { minX:  15.1, maxX:  17.9, minZ:  83.1, maxZ:  85.9 },
      { minX:  -4.8, maxX:   0.4, minZ:  93.8, maxZ: 103.2 }, // India Pavilion
      { minX:   5.2, maxX:  16.8, minZ: 106.2, maxZ: 110.8 }, // Emirates Pavilion
      { minX:  21.6, maxX:  26.8, minZ:  93.8, maxZ: 103.2 }, // Tokyo Neon Pavilion
    ];

    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.033);
      const time  = clock.getElapsedTime();
      const now   = Date.now();

      // TELEPORT — consume queue atomically & snap camera cleanly toward landmark/target
      if (teleportTargetRef.current) {
        const tgt = teleportTargetRef.current;
        teleportTargetRef.current = null;
        playerGroup.position.set(tgt.x, tgt.y + 0.8, tgt.z);
        velocity.set(0, 0, 0);
        playerY = tgt.y; playerVelY = 0; isGrounded = true;
        if (typeof tgt.cameraAngle === 'number') {
          cameraAngle = tgt.cameraAngle;
          camera.position.set(
            tgt.x + Math.sin(cameraAngle) * Math.cos(cameraPitch) * camDist,
            tgt.y + Math.sin(cameraPitch) * camDist + 1.0,
            tgt.z + Math.cos(cameraAngle) * Math.cos(cameraPitch) * camDist
          );
          camera.lookAt(tgt.x, tgt.y + 1.0, tgt.z);
        }
        playSoundEffect('teleport');
        showBadge(`TELEPORTED TO ${tgt.landmarkName.toUpperCase()}!`, '🚀');
      }

      // SPEED BOOST — continuous while holding Shift or within turbo pad/button burst window
      const isBoosting = !!keysPressed.current['shift'] || now < speedBoostExpiresRef.current;
      if (isBoosting !== speedBoostActiveRef.current) {
        speedBoostActiveRef.current = isBoosting;
        setSpeedBoostActive(isBoosting);
      }
      const currentMaxSpeed = isBoosting ? 18.0 : baseSpeed;

      // MOVEMENT INPUT
      const joyX = moveVectorRef.current.x;
      const joyY = moveVectorRef.current.y;
      let keyX = 0, keyY = 0;
      if (keysPressed.current['w'] || keysPressed.current['arrowup'])    keyY += 1;
      if (keysPressed.current['s'] || keysPressed.current['arrowdown'])  keyY -= 1;
      if (keysPressed.current['a'] || keysPressed.current['arrowleft'])  keyX -= 1;
      if (keysPressed.current['d'] || keysPressed.current['arrowright']) keyX += 1;

      let inputX = joyX + keyX;
      let inputY = joyY + keyY;
      const inputLen = Math.hypot(inputX, inputY);

      if (inputLen > 0.05) {
        const normX = inputX / Math.max(1, inputLen);
        const normY = inputY / Math.max(1, inputLen);
        const fwdX =  -Math.sin(cameraAngle); const fwdZ  = -Math.cos(cameraAngle);
        const rgtX =   Math.cos(cameraAngle); const rgtZ  = -Math.sin(cameraAngle);
        const worldX = normX * rgtX + normY * fwdX;
        const worldZ = normX * rgtZ + normY * fwdZ;
        targetVel.set(worldX, 0, worldZ).multiplyScalar(currentMaxSpeed * Math.min(1, inputLen));
      } else {
        targetVel.set(0, 0, 0);
      }

      // Smooth horizontal velocity (reusing vectors to avoid GC pressure)
      const rate = targetVel.lengthSq() > 0 ? accelRate : decelRate;
      velDiff.copy(targetVel).sub(velocity);
      const diffLen = velDiff.length();
      if (diffLen <= rate * delta) {
        velocity.copy(targetVel);
      } else {
        velocity.addScaledVector(velDiff.divideScalar(diffLen), rate * delta);
      }
      playerGroup.position.addScaledVector(velocity, delta);

      // Map boundaries (expanded 230×250m playable desert, skybridge & coastal horizon)
      playerGroup.position.x = Math.max(-115, Math.min(115, playerGroup.position.x));
      playerGroup.position.z = Math.max(-125, Math.min(125, playerGroup.position.z));

      // Water boundaries:
      // 1. Khor Dubai canal waterway (z: -35.5 to 40.5)
      const inCreekWater = playerGroup.position.x > 8.8 && playerGroup.position.x < 43.2 && playerGroup.position.z >= -35.5 && playerGroup.position.z <= 40.5;
      const onBridge     = Math.abs(playerGroup.position.z) <= 4.8;
      const onBaaIsland  = playerGroup.position.x >= 28 && playerGroup.position.z >= 12 && playerGroup.position.z <= 38;
      if (inCreekWater && !onBridge && !onBaaIsland) {
        if (playerGroup.position.x < 26) {
          playerGroup.position.x = 8.6;
          velocity.x = 0;
        } else {
          playerGroup.position.x = 43.4;
          velocity.x = 0;
        }
      }

      // 2. Al Qasba Waterfront Canal (z: 59.2 to 70.8, x: -52 to -8)
      const inQasbaWater = playerGroup.position.x >= -52 && playerGroup.position.x <= -8 && playerGroup.position.z > 59.2 && playerGroup.position.z < 70.8;
      const onQasbaBridge = (Math.abs(playerGroup.position.x - (-40)) <= 2.2 || Math.abs(playerGroup.position.x - (-20)) <= 2.2) && playerGroup.position.z >= 58 && playerGroup.position.z <= 72;
      if (inQasbaWater && !onQasbaBridge) {
        if (playerGroup.position.z < 65) {
          playerGroup.position.z = 58.8;
          velocity.z = 0;
        } else {
          playerGroup.position.z = 71.2;
          velocity.z = 0;
        }
      }

      // 3. Jumeirah East Ocean & Walkable Sunset Pier (shoreline x > 91.0; pier x: 90..113.2, z: 10.8..17.2)
      const onSunsetPierX = playerGroup.position.x >= 90.0 && playerGroup.position.x <= 113.2;
      const onSunsetPierZ = playerGroup.position.z >= 10.8 && playerGroup.position.z <= 17.2;
      if (playerGroup.position.x > 91.0) {
        if (onSunsetPierX && onSunsetPierZ) {
          // Walkable pier deck
        } else if (playerGroup.position.x > 92.2 && onSunsetPierX) {
          playerGroup.position.z = playerGroup.position.z < 14.0 ? 10.9 : 17.1;
          velocity.z = 0;
        } else {
          playerGroup.position.x = 90.8;
          velocity.x = 0;
        }
      }

      // SOLID OBSTACLES COLLISION RESOLVER (2-iteration solver guarantees zero building phasing)
      const pRadius = 0.6;
      for (let iter = 0; iter < 2; iter++) {
        // Cylinders (Burj Khalifa, Burj Al Arab, MOTF, Ain Dubai, Desert Camp, Oasis)
        for (let i = 0; i < SOLID_CYLINDERS.length; i++) {
          const obs = SOLID_CYLINDERS[i];
          const dx = playerGroup.position.x - obs.cx;
          const dz = playerGroup.position.z - obs.cz;
          const distSq = dx * dx + dz * dz;
          const minDist = obs.r + pRadius;
          if (distSq < minDist * minDist && distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const overlap = minDist - dist;
            const nx = dx / dist;
            const nz = dz / dist;
            playerGroup.position.x += nx * overlap;
            playerGroup.position.z += nz * overlap;
            const dot = velocity.x * nx + velocity.z * nz;
            if (dot < 0) {
              velocity.x -= dot * nx;
              velocity.z -= dot * nz;
            }
          }
        }

        // Box Colliders (Dubai Frame & Holo-Arch pillars, Al Fahidi houses, Souk, Karak Shack, Sky Deck)
        for (let i = 0; i < SOLID_BOXES.length; i++) {
          const b = SOLID_BOXES[i];
          if (playerY >= (b.maxY ?? 4.5)) continue;
          const px = playerGroup.position.x;
          const pz = playerGroup.position.z;
          if (
            px > b.minX - pRadius &&
            px < b.maxX + pRadius &&
            pz > b.minZ - pRadius &&
            pz < b.maxZ + pRadius
          ) {
            const dLeft   = px - (b.minX - pRadius);
            const dRight  = (b.maxX + pRadius) - px;
            const dTop    = pz - (b.minZ - pRadius);
            const dBottom = (b.maxZ + pRadius) - pz;
            const minPen = Math.min(dLeft, dRight, dTop, dBottom);
            if (minPen === dLeft) {
              playerGroup.position.x = b.minX - pRadius;
              if (velocity.x > 0) velocity.x = 0;
            } else if (minPen === dRight) {
              playerGroup.position.x = b.maxX + pRadius;
              if (velocity.x < 0) velocity.x = 0;
            } else if (minPen === dTop) {
              playerGroup.position.z = b.minZ - pRadius;
              if (velocity.z > 0) velocity.z = 0;
            } else {
              playerGroup.position.z = b.maxZ + pRadius;
              if (velocity.z < 0) velocity.z = 0;
            }
          }
        }
      }

      // VERTICAL PHYSICS
      const groundY = getGroundHeight(playerGroup.position.x, playerGroup.position.z);

      // Jump — 240ms buffer window
      const wantsJump = (now - jumpRequestedAtRef.current) < 240;
      if (wantsJump && (isGrounded || Math.abs(playerY - groundY) < 0.55)) {
        jumpRequestedAtRef.current = 0;
        playerVelY = 12.8;
        isGrounded = false;
        playSoundEffect('jump');
      }

      if (!isGrounded) {
        playerVelY += gravity * delta;
        playerY    += playerVelY * delta;
        if (playerY <= groundY) {
          playerY = groundY;
          playerVelY = 0;
          isGrounded = true;
        }
      } else {
        // Smooth ground tracking — transition into falling if walked off elevated bridge/roof
        if (playerY > groundY + 0.35) {
          isGrounded = false;
        } else {
          playerY = THREE.MathUtils.lerp(playerY, groundY, 0.38);
        }
      }
      if (playerY < groundY - 0.2) {
        playerY = groundY;
        playerVelY = 0;
        isGrounded = true;
      }
      playerGroup.position.y = playerY;

      // CHARACTER ANIMATION & AUTO STAND-UP ON MOVE
      const spd = velocity.length();
      if ((spd > 0.3 || !isGrounded) && currentActionRef.current !== 'idle') {
        currentActionRef.current = 'idle';
        setCurrentAction('idle');
      }
      if (spd > 0.1) {
        playerGroup.rotation.y = Math.atan2(velocity.x, velocity.z);

        // Spawn comic dust puffs when running or turbo sprinting
        if (spd > 2.0 && isGrounded && (now - lastPuffSpawn > (isBoosting ? 85 : 150))) {
          lastPuffSpawn = now;
          let puff: typeof dustPool[0] | undefined;
          for (let i = 0; i < maxPuffs; i++) {
            if (dustPool[i].life <= 0) { puff = dustPool[i]; break; }
          }
          if (puff) {
            puff.mesh.position.set(
              playerGroup.position.x - velocity.x * 0.08 + (Math.random() - 0.5) * 0.25,
              playerY + 0.04,
              playerGroup.position.z - velocity.z * 0.08 + (Math.random() - 0.5) * 0.25
            );
            puff.scale = 1;
            puff.mesh.scale.set(1, 1, 1);
            (puff.mesh.material as THREE.MeshBasicMaterial).opacity = 0.65;
            puff.mesh.visible = true;
            puff.life = puff.maxLife;
          }
        }
      }
      applyCharacterPose(pChar, spd, currentMaxSpeed, time, currentActionRef.current, isBoosting);

      localTransformRef.current.x = playerGroup.position.x;
      localTransformRef.current.y = playerGroup.position.y;
      localTransformRef.current.z = playerGroup.position.z;
      localTransformRef.current.rotationY = playerGroup.rotation.y;

      // NETWORK STATE SYNC (12.5 Hz when moving/posing + 3s idle heartbeat)
      const netMoved =
        Math.hypot(
          playerGroup.position.x - lastNetPosX,
          playerGroup.position.y - lastNetPosY,
          playerGroup.position.z - lastNetPosZ
        ) > 0.08 ||
        Math.abs(playerGroup.rotation.y - lastNetRotY) > 0.08 ||
        currentActionRef.current !== lastNetAction;
      if ((netMoved && now - lastNetSync >= 80) || now - lastNetSync >= 3000) {
        lastNetSync = now;
        lastNetPosX = playerGroup.position.x;
        lastNetPosY = playerGroup.position.y;
        lastNetPosZ = playerGroup.position.z;
        lastNetRotY = playerGroup.rotation.y;
        lastNetAction = currentActionRef.current;
        multiplayerClientRef.current?.sendState({
          x: Number(lastNetPosX.toFixed(2)),
          y: Number(lastNetPosY.toFixed(2)),
          z: Number(lastNetPosZ.toFixed(2)),
          rotationY: Number(lastNetRotY.toFixed(2)),
          action: lastNetAction,
        });
      }

      // Update dust puff particle physics (indexed loop — zero garbage collection)
      for (let i = 0; i < maxPuffs; i++) {
        const p = dustPool[i];
        if (p.life > 0) {
          p.life -= delta;
          p.scale += delta * 2.6;
          p.mesh.scale.set(p.scale, p.scale, 1);
          (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (p.life / p.maxLife) * 0.65);
          if (p.life <= 0) p.mesh.visible = false;
        }
      }

      // DESKTOP KEYBOARD CAMERA ORBIT (Q / E) & SMOOTH ZOOM (Scroll / = / -)
      if (keysPressed.current['q']) cameraAngle += 2.1 * delta;
      if (keysPressed.current['e']) cameraAngle -= 2.1 * delta;
      if (keysPressed.current['='] || keysPressed.current['+'] || keysPressed.current[']']) {
        targetCamDist = Math.max(3.8, targetCamDist - 9.0 * delta);
      }
      if (keysPressed.current['-'] || keysPressed.current['[']) {
        targetCamDist = Math.min(18.0, targetCamDist + 9.0 * delta);
      }
      camDist += (targetCamDist - camDist) * Math.min(1, 10 * delta);

      // SMOOTH CAMERA (Framed in lower third to showcase panoramic city & skyline)
      targetCameraPos.x = playerGroup.position.x + Math.sin(cameraAngle) * Math.cos(cameraPitch) * camDist;
      targetCameraPos.y = playerGroup.position.y + Math.sin(cameraPitch) * camDist + 1.0;
      targetCameraPos.z = playerGroup.position.z + Math.cos(cameraAngle) * Math.cos(cameraPitch) * camDist;
      camera.position.lerp(targetCameraPos, 0.12);
      camera.lookAt(playerGroup.position.x, playerGroup.position.y + 1.0, playerGroup.position.z);

      // DIRECTIONAL LIGHT SHADOW TRACKING (Crystal-clear shadows anywhere on map)
      sunLight.position.set(playerGroup.position.x + 35, playerGroup.position.y + 50, playerGroup.position.z + 25);
      sunLight.target.position.set(playerGroup.position.x, playerGroup.position.y, playerGroup.position.z);
      sunLight.target.updateMatrixWorld();

      // DRIFT PROCEDURAL SKY CLOUDS
      if (cloudsGroup.visible) {
        cloudsGroup.children.forEach(c => {
          c.position.x += 1.2 * delta;
          if (c.position.x > 180) c.position.x = -180;
        });
      }

      // WORLD ANIMATIONS
      wheelGroup.rotation.z += 0.22 * delta;
      gvWheelGroup.rotation.z -= 0.35 * delta;
      holoRing.rotation.y += 1.4 * delta;
      holoRing.rotation.x = Math.sin(time * 0.9) * 0.25;
      (bkBeacon.material as THREE.MeshBasicMaterial).color.set(Math.sin(time * 5) > 0 ? '#EF4444' : '#1E1B4B');
      creekMat.opacity = 0.86 + Math.sin(time * 2) * 0.05;
      oceanMat.opacity = 0.87 + Math.sin(time * 1.6) * 0.04;
      abra1.position.y = Math.sin(time * 2) * 0.08;     abra1.rotation.z = Math.sin(time * 1.5) * 0.04;
      abra2.position.y = Math.sin(time * 2 + 1) * 0.08; abra2.rotation.z = Math.sin(time * 1.5 + 1) * 0.04;
      sailBoat1.position.y = 0.22 + Math.sin(time * 1.7) * 0.1; sailBoat1.rotation.z = Math.sin(time * 1.3) * 0.05;
      sailBoat2.position.y = 0.22 + Math.sin(time * 1.5 + 1.2) * 0.1; sailBoat2.rotation.z = Math.sin(time * 1.2 + 0.8) * 0.05;
      flameMesh.position.y = 0.58 + Math.sin(time * 12) * 0.06; // campfire flicker grounded on coals

      // Star twinkling at night
      if (starMat.opacity > 0) {
        starMat.size = 0.6 + Math.sin(time * 3) * 0.15;
      }

      // GPS WAYPOINT BEACON
      if (activeWaypointRef.current) {
        const wp = activeWaypointRef.current;
        wpGroup.visible = true;
        wpGroup.position.set(wp.coords.x, 0, wp.coords.z);
        diamondMesh.rotation.y += 2.8 * delta;
        diamondMesh.position.y = 12 + Math.sin(time * 3) * 1.5;
        beamMat.opacity = 0.35 + Math.sin(time * 4) * 0.15;
        const distToWp = Math.round(Math.hypot(playerGroup.position.x - wp.coords.x, playerGroup.position.z - wp.coords.z));
        if (Math.abs(distToWp - lastWaypointDistRef.current) >= 2 && (now - lastWpUpdate > 350)) {
          lastWpUpdate = now;
          lastWaypointDistRef.current = distToWp;
          setWaypointDistance(distToWp);
        }
      } else {
        wpGroup.visible = false;
      }

      // LANDMARK DISCOVERY (+150 XP each, once) — skip loop if all discovered
      if (discoveredSet.size < WORLD_LANDMARKS.length) {
        for (let i = 0; i < WORLD_LANDMARKS.length; i++) {
          const lm = WORLD_LANDMARKS[i];
          if (discoveredSet.has(lm.id)) continue;
          const d = Math.hypot(playerGroup.position.x - lm.coords.x, playerGroup.position.z - lm.coords.z);
          if (d <= 9.5) {
            discoveredSet.add(lm.id);
            playSoundEffect('chest');
            showBadge(`DISCOVERED: ${lm.name.toUpperCase()}!`, lm.emoji || '📍');
            scoreRef.current += 150;
            setScore(scoreRef.current);
            setDiscoveredLandmarks(prev => [...prev, lm.id]);
            if (onScoreUpdateRef.current) onScoreUpdateRef.current(scoreRef.current, collectedIdsRef.current.size);
          }
        }
      }

      // SPEED BOOST PADS — indexed loop with per-pad cooldown (zero GC)
      for (let i = 0; i < boostPadDefs.length; i++) {
        const pad = boostPadDefs[i];
        const d = Math.hypot(playerGroup.position.x - pad.x, playerGroup.position.z - pad.z);
        if (d <= 2.2 && !isBoosting && (now - (boostPadCooldownRef.current[pad.id] || 0)) > 3000) {
          boostPadCooldownRef.current[pad.id] = now;
          speedBoostExpiresRef.current = now + 3200;
          playSoundEffect('boost');
          showBadge('⚡ SPEED SURGE!', '⚡');
        }
      }

      // BOUNCE PADS (zero GC)
      for (let i = 0; i < bouncePadDefs.length; i++) {
        const pad = bouncePadDefs[i];
        const d = Math.hypot(playerGroup.position.x - pad.x, playerGroup.position.z - pad.z);
        if (d <= 2.0 && isGrounded) {
          playerVelY = 17.5; isGrounded = false;
          playSoundEffect('bounce');
          showBadge('SUPER BOUNCE!', '🦘');
        }
      }

      // MYSTERY CHESTS (zero GC)
      for (let i = 0; i < chestDefs.length; i++) {
        const ch = chestDefs[i];
        if (!ch.opened) {
          const d = Math.hypot(playerGroup.position.x - ch.x, playerGroup.position.z - ch.z);
          if (d <= 2.2 && Math.abs(playerY - ch.y) < 2.2) {
            ch.opened = true;
            const entry = chestMeshes[ch.id];
            if (entry) entry.lid.rotation.x = -Math.PI / 3;
            playSoundEffect('chest');
            scoreRef.current += 250;
            setScore(scoreRef.current);
            showBadge('SECRET CHEST +250 PTS!', '🎁');
            if (onScoreUpdateRef.current) onScoreUpdateRef.current(scoreRef.current, collectedIdsRef.current.size);
          }
        }
      }

      // RESPOND TO 45s SECRET LOOT RESPAWN (keeps open world alive)
      for (let i = 0; i < INITIAL_VG_WORLD_COLLECTIBLES.length; i++) {
        const item = INITIAL_VG_WORLD_COLLECTIBLES[i];
        if (item.type !== 'pearl' && collectedIdsRef.current.has(item.id)) {
          const respawnAt = respawnTimersRef.current[item.id];
          if (respawnAt && now >= respawnAt) {
            collectedIdsRef.current.delete(item.id);
            delete respawnTimersRef.current[item.id];
            const cMesh = collectibleMeshes[item.id];
            if (cMesh) {
              cMesh.visible = true;
              cMesh.position.y = item.y;
            }
          }
        }
      }

      // COLLECTIBLES — single material uniform pulse and fast loop
      sharedRingMat.emissiveIntensity = 0.5 + Math.sin(time * 3) * 0.3;
      for (let i = 0; i < INITIAL_VG_WORLD_COLLECTIBLES.length; i++) {
        const item = INITIAL_VG_WORLD_COLLECTIBLES[i];
        const cMesh = collectibleMeshes[item.id];
        if (!cMesh) continue;

        if (!collectedIdsRef.current.has(item.id)) {
          cMesh.visible = true;
          cMesh.rotation.y += 2.2 * delta;
          cMesh.position.y = item.y + Math.sin(time * 3 + item.x) * 0.16;

          const dist = Math.hypot(playerGroup.position.x - item.x, playerGroup.position.z - item.z);
          if (dist <= 1.4) {
            collectedIdsRef.current.add(item.id);
            if (item.type !== 'pearl') {
              respawnTimersRef.current[item.id] = now + 45000;
            }
            cMesh.visible = false;
            playSoundEffect('pickup');
            setCollectibles(prev => {
              const updated = prev.map(c => c.id === item.id ? { ...c, collected: true } : c);
              const totalScore = scoreRef.current + item.points;
              scoreRef.current = totalScore;
              setScore(totalScore);
              setUnlockedItem(item);
              if (onScoreUpdateRef.current) onScoreUpdateRef.current(totalScore, collectedIdsRef.current.size);
              return updated;
            });
          }
        } else {
          cMesh.visible = false;
        }
      }

      // LIVE MULTIPLAYER + OPTIONAL NPC AVATAR SYNC & INTERPOLATION (zero per-frame GC)
      activeRemoteList.length = 0;
      activeRemoteIds.clear();
      const liveArr = livePlayersRef.current;
      for (let i = 0; i < liveArr.length; i++) {
        activeRemoteList.push(liveArr[i]);
        activeRemoteIds.add(liveArr[i].id);
      }
      if (showNpcsRef.current) {
        const npcArr = npcPlayersRef.current;
        for (let i = 0; i < npcArr.length; i++) {
          activeRemoteList.push(npcArr[i]);
          activeRemoteIds.add(npcArr[i].id);
        }
      }

      // Cleanly dispose departing players or toggled NPCs (zero VRAM leak)
      for (const [id, entry] of remoteAvatars.entries()) {
        if (!activeRemoteIds.has(id)) {
          scene.remove(entry.group);
          disposeObjectTree(entry.group);
          remoteAvatars.delete(id);
        }
      }

      let nearbyName: string | undefined;
      let nearbyEmote: string | undefined;
      let closestDist = 3.8;

      for (let i = 0; i < activeRemoteList.length; i++) {
        const rp = activeRemoteList[i];
        let entry = remoteAvatars.get(rp.id);

        if (!entry) {
          const group = new THREE.Group();
          const rig = createCharacterRig(rp.avatarColor, false, rp.customVariant);
          group.add(rig.rg);
          const scale = rp.scale || 1.0;
          group.scale.set(scale, scale, scale);
          group.position.set(rp.x, rp.y || 0, rp.z);
          group.rotation.y = rp.rotationY || 0;

          const bb = createCharacterBillboard(rp.customVariant === 'aadhu' ? 4.05 : 3.1);
          group.add(bb.sprite);
          scene.add(group);

          entry = {
            group,
            rig,
            bb,
            color: rp.avatarColor,
            scale,
            targetPos: new THREE.Vector3(rp.x, rp.y || 0, rp.z),
            targetRotY: rp.rotationY || 0,
          };
          remoteAvatars.set(rp.id, entry);
        }

        if (entry.color !== rp.avatarColor) {
          entry.color = rp.avatarColor;
          entry.rig.jacketMat.color.set(rp.avatarColor);
        }

        entry.targetPos.set(rp.x, rp.y || 0, rp.z);
        entry.targetRotY = rp.rotationY || 0;

        const moveDist = entry.group.position.distanceTo(entry.targetPos);
        if (moveDist > 22) {
          // Snap instantly on teleports instead of sliding across the map
          entry.group.position.copy(entry.targetPos);
          entry.group.rotation.y = entry.targetRotY;
        } else {
          const alpha = Math.min(1, 14 * delta);
          entry.group.position.lerp(entry.targetPos, alpha);
          entry.group.rotation.y = lerpAngle(entry.group.rotation.y, entry.targetRotY, alpha);
        }

        const distToLocal = Math.hypot(
          playerGroup.position.x - entry.group.position.x,
          playerGroup.position.z - entry.group.position.z
        );

        // Keep nearby NPC reaction poses synced while timer runs or player holds matching pose
        if (rp.isNpc && rp.action && rp.action !== 'idle') {
          const until = npcReactionUntilRef.current[rp.id] || 0;
          const matchingPlayerPose =
            distToLocal <= 9.0 && currentActionRef.current === rp.action;
          if (!matchingPlayerPose && (now > until || distToLocal > 12.0)) {
            rp.action = 'idle';
          }
        }

        const estSpeed = rp.isNpc ? 0 : Math.min(18, moveDist / Math.max(delta, 0.016));
        applyCharacterPose(
          entry.rig,
          estSpeed > 0.35 ? estSpeed : 0,
          baseSpeed,
          time,
          rp.action || 'idle',
          estSpeed > baseSpeed + 2
        );

        const hasValidEmote = Boolean(rp.currentEmote && (!rp.emoteExpiresAt || rp.emoteExpiresAt > now));
        const activeSpeech =
          hasValidEmote && (!rp.isNpc || distToLocal <= 7.5)
            ? rp.currentEmote
            : undefined;
        updateCharacterBillboard(entry.bb, rp.displayName, rp.role, !rp.isNpc, activeSpeech);
        const distToCam = camera.position.distanceTo(entry.group.position);
        entry.bb.sprite.visible = distToCam > 3.6 && distToCam < 65;

        if (distToLocal <= closestDist) {
          closestDist = distToLocal;
          nearbyName = rp.displayName;
          nearbyEmote =
            rp.currentEmote && (!rp.emoteExpiresAt || rp.emoteExpiresAt > now)
              ? rp.currentEmote
              : undefined;
        }
      }

      if (nearbyName !== lastNearbyRef.current) {
        lastNearbyRef.current = nearbyName;
        setNearbyPlayerName(nearbyName);
        setNearbyPlayerEmote(nearbyEmote);
      }

      // GLOBAL VILLAGE ARCADE BOOTH PROXIMITY TRACKER
      let detectedGvZone: MinigameMode | 'hub' | null = null;
      const dist1p = Math.hypot(playerGroup.position.x - 4.5, playerGroup.position.z - 90.2);
      const dist2p = Math.hypot(playerGroup.position.x - 11.0, playerGroup.position.z - 90.2);
      const dist3p = Math.hypot(playerGroup.position.x - 17.5, playerGroup.position.z - 90.2);
      if (dist1p <= 2.4) detectedGvZone = '1p';
      else if (dist2p <= 2.4) detectedGvZone = '2p';
      else if (dist3p <= 2.4) detectedGvZone = '3p';
      else if (
        playerGroup.position.x >= -4 &&
        playerGroup.position.x <= 26 &&
        playerGroup.position.z >= 84 &&
        playerGroup.position.z <= 107
      ) {
        detectedGvZone = 'hub';
      }
      if (detectedGvZone !== lastGvZoneRef.current) {
        lastGvZoneRef.current = detectedGvZone;
        setNearGvZone(detectedGvZone);
      }

      // COORDINATE UPDATE (throttled 350ms & 2m delta to eliminate micro-jitter and rerender lag)
      if (now - lastCoordsUpdate > 350) {
        lastCoordsUpdate = now;
        const rx = Math.round(playerGroup.position.x);
        const rz = Math.round(playerGroup.position.z);
        if (Math.abs(rx - lastCoordsRef.current.x) >= 2 || Math.abs(rz - lastCoordsRef.current.z) >= 2) {
          lastCoordsRef.current.x = rx;
          lastCoordsRef.current.z = rz;
          setPlayerCoords({ x: rx, z: rz });
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    // 24. DISPOSAL — zero VRAM leaks on unmount
    return () => {
      cancelAnimationFrame(animFrameId);
      canvas.removeEventListener('pointerdown',   onPtrDown);
      canvas.removeEventListener('pointermove',   onPtrMove);
      canvas.removeEventListener('pointerup',     onPtrUp);
      canvas.removeEventListener('pointercancel', onPtrUp);
      canvas.removeEventListener('wheel',         onWheel);
      canvas.removeEventListener('contextmenu',   onContextMenu);
      window.removeEventListener('keydown',  onKeyDown);
      window.removeEventListener('keyup',    onKeyUp);
      window.removeEventListener('blur',     clearKeys);
      window.removeEventListener('resize',   onResize);
      document.removeEventListener('visibilitychange',  onVisibilityChange);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      togglePointerLockRef.current = null;
      exitPointerLockRef.current = null;
      if (resizeObserver) resizeObserver.disconnect();
      remoteAvatars.clear();
      disposeObjectTree(scene);
      starGeo.dispose(); starMat.dispose();
      dustGeo.dispose(); dustMat.dispose();
      dustPool.forEach(p => disposeObjectTree(p.mesh));
      renderer.dispose();
      if (container.contains(canvas)) container.removeChild(canvas);
      updateAtmosphereRef.current = null;
      updateLocalJacketRef.current = null;
      if (activeBadgeTimeoutRef.current) clearTimeout(activeBadgeTimeoutRef.current);
      if (activeVoiceAudioRef.current) {
        activeVoiceAudioRef.current.pause();
        activeVoiceAudioRef.current = null;
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pearlsCollected = useMemo(() => collectibles.filter(c => c.type === 'pearl' && c.collected).length, [collectibles]);
  const totalPearls     = useMemo(() => collectibles.filter(c => c.type === 'pearl').length, [collectibles]);

  return (
    <div
      className={`relative w-full flex-1 h-full min-h-0 overflow-hidden transition-colors duration-500 ${
        isFullscreen
          ? 'rounded-none border-0 shadow-none'
          : 'rounded-2xl border-[2.5px] border-[#111827] dark:border-[#CBD5E1] shadow-[4px_4px_0px_#111827] dark:shadow-[4px_4px_0px_#334155]'
      } ${
        timeOfDay === 'night' ? 'bg-[#0F172A]' : timeOfDay === 'sunset' ? 'bg-[#F97316]' : 'bg-[#87CEEB]'
      }`}
    >

      {/* 3D WebGL Canvas */}
      <div
        ref={mountRef}
        className={`w-full h-full ${isPointerLocked ? 'cursor-none' : 'cursor-grab active:cursor-grabbing'}`}
      />

      {/* HUD */}
      <GameHUD
        score={score}
        pearlsCollected={pearlsCollected}
        totalPearls={totalPearls}
        discoveredLandmarksCount={discoveredLandmarks.length}
        onSendEmote={handleSendEmote}
        unlockedItem={unlockedItem}
        onDismissUnlock={() => setUnlockedItem(null)}
        timeOfDay={timeOfDay}
        onToggleTimeOfDay={handleToggleTimeOfDay}
        speedBoostActive={speedBoostActive}
        onJump={handleJump}
        onSprint={handleSprint}
        activeBadge={activeBadge}
        onOpenPlaceSearch={() => setShowPlaceSearch(true)}
        activeWaypoint={activeWaypoint}
        waypointDistance={waypointDistance}
        onClearWaypoint={() => setActiveWaypoint(null)}
        playerCoords={playerCoords}
        livePlayers={livePlayers}
        connectionMode={connectionMode}
        onOpenRoleplayDrawer={() => setShowRoleplayDrawer(true)}
        isFullscreen={isFullscreen}
        onToggleFullscreen={onToggleFullscreen}
        onShowNavigationBars={onShowNavigationBars}
        isPointerLocked={isPointerLocked}
        onTogglePointerLock={() => togglePointerLockRef.current?.()}
      />

      {/* Live Roleplay Chat & Poses */}
      <MultiplayerChatOverlay
        messages={chatMessages}
        currentAction={currentAction}
        onSelectAction={handleSelectAction}
        onSendChat={handleSendChat}
        openChatSignal={openChatSignal}
        onComposerVisibilityChange={(open) => {
          composerOpenRef.current = open;
          if (open) {
            keysPressed.current = {};
            exitPointerLockRef.current?.();
          }
        }}
      />

      {/* Player speech bubble emote */}
      {playerEmote && playerEmote.expires > Date.now() && (
        <div className="absolute top-24 sm:top-28 left-1/2 -translate-x-1/2 z-30 px-4 py-2 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-2xl shadow-[4px_4px_0px_#111827] dark:shadow-[4px_4px_0px_#334155] font-comic text-xl text-[#111827] dark:text-[#F8FAFC] animate-bounce pointer-events-none">
          {playerEmote.text}
        </div>
      )}

      {/* Nearby player name tag & comic speech bubble */}
      {nearbyPlayerName && (
        <div className="absolute bottom-24 sm:bottom-36 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 pointer-events-none">
          {nearbyPlayerEmote && (
            <div className="px-3 py-1.5 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] font-comic text-xs sm:text-sm text-[#111827] dark:text-[#F8FAFC] animate-bounce max-w-[280px] text-center">
              "{nearbyPlayerEmote}"
            </div>
          )}
          <div className="px-3 py-1 bg-[#111827] text-white text-[10px] font-mono rounded-full border border-white/30 shadow-[2px_2px_0px_#111827]">
            👤 {nearbyPlayerName} is nearby
          </div>
        </div>
      )}

      {/* Global Village Carnaval Minigames Dock & Live Invite Banner */}
      {(nearGvZone || pendingMinigameInvite) && !showGlobalVillageModal && (
        <div className="absolute bottom-20 sm:bottom-24 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 pointer-events-auto max-w-[95vw]">
          {pendingMinigameInvite && (
            <button
              type="button"
              onClick={() => handleOpenGlobalVillageArcade(pendingMinigameInvite.gameMode)}
              className="px-3.5 py-2 bg-[#EC4899] hover:bg-pink-400 text-white border-2 border-[#111827] rounded-full shadow-[3px_3px_0px_#111827] font-display font-black text-xs uppercase animate-bounce flex items-center gap-1.5"
            >
              <span>🎡 {pendingMinigameInvite.hostName} invited you to {pendingMinigameInvite.gameMode.toUpperCase()} — JOIN!</span>
            </button>
          )}
          {nearGvZone && (
            <div className="bg-[#FDFBF7]/95 dark:bg-[#162033]/95 border-2 border-[#111827] dark:border-[#CBD5E1] rounded-2xl shadow-[4px_4px_0px_#111827] p-1.5 flex items-center gap-1.5">
              <span className="hidden sm:inline px-2 font-display font-black text-[11px] text-[#111827] dark:text-white">
                🎡 GLOBAL VILLAGE:
              </span>
              {(['1p', '2p', '3p'] as const).map(mode => {
                const activePad = nearGvZone === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleOpenGlobalVillageArcade(mode)}
                    className={`px-3 py-1.5 border-2 border-[#111827] rounded-xl font-display font-black text-xs uppercase transition-transform active:translate-y-0.5 min-h-[40px] ${
                      mode === '1p'
                        ? 'bg-[#FBBF24] text-[#111827]'
                        : mode === '2p'
                        ? 'bg-[#06B6D4] text-[#111827]'
                        : 'bg-[#EC4899] text-white'
                    } ${activePad ? 'ring-2 ring-white scale-105' : ''}`}
                  >
                    {mode === '1p' ? '1P Carpet 🧞' : mode === '2p' ? '2P Hockey 🏒' : '3P Arena 👑'}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Bottom Left: Virtual Touch Joystick on mobile/tablet OR Compact Keyboard Strip on Desktop */}
      {showTouchJoystick ? (
        <div className="absolute bottom-4 left-3 sm:bottom-6 sm:left-4 z-30 pointer-events-auto">
          <VirtualJoystick onMove={handleJoystickMove} maxRadius={isCompactViewport ? 44 : 56} />
        </div>
      ) : (
        <div className="hidden md:flex absolute bottom-5 left-4 z-30 flex-col items-start gap-1.5 pointer-events-auto">
          {showDesktopControls ? (
            <div className="bg-[#FDFBF7]/95 dark:bg-[#162033]/95 border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] px-2.5 py-2 backdrop-blur-sm max-w-[270px]">
              <div className="flex items-center justify-between gap-2 border-b border-[#111827]/15 dark:border-slate-700 pb-1 mb-1.5">
                <span className="font-display font-black text-[10px] uppercase tracking-wide text-[#111827] dark:text-[#F8FAFC] flex items-center gap-1">
                  <Keyboard className="w-3 h-3 text-[#1B3FFF] dark:text-[#60A5FA]" />
                  PC Controls
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      showTouchJoystickRef.current = true;
                      setShowTouchJoystick(true);
                    }}
                    className="px-1.5 py-0.5 bg-white dark:bg-[#0F172A] hover:bg-amber-100 dark:hover:bg-slate-800 border border-[#111827] dark:border-[#CBD5E1] rounded text-[9px] font-mono font-bold text-[#111827] dark:text-[#F8FAFC]"
                    title="Switch to Touch Joystick overlay"
                  >
                    Stick
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDesktopControls(false)}
                    className="px-1.5 py-0.5 bg-[#111827] dark:bg-[#1B3FFF] text-white rounded text-[9px] font-mono font-bold hover:bg-gray-800 dark:hover:bg-[#1532CC]"
                    title="Hide keybind strip (H)"
                  >
                    Hide [H]
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 text-[9.5px] font-mono text-[#111827] dark:text-[#F8FAFC]">
                <div><kbd className="px-1 py-0.2 bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded font-black">WASD</kbd> Move</div>
                <div><kbd className="px-1 py-0.2 bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded font-black">Q/E</kbd> Orbit</div>
                <div><kbd className="px-1 py-0.2 bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded font-black">Shift</kbd> Sprint</div>
                <div><kbd className="px-1 py-0.2 bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded font-black">Scroll</kbd> Zoom</div>
                <div><kbd className="px-1 py-0.2 bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded font-black">Space</kbd> Jump</div>
                <div><kbd className="px-1 py-0.2 bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded font-black">L</kbd> Free-Look</div>
                <div><kbd className="px-1 py-0.2 bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded font-black">T</kbd> Chat · <kbd className="px-1 py-0.2 bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded font-black">1-3</kbd> Pose</div>
                <div><kbd className="px-1 py-0.2 bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded font-black">F</kbd> Full · <kbd className="px-1 py-0.2 bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded font-black">M</kbd> Map · <kbd className="px-1 py-0.2 bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded font-black">G</kbd> Arcade</div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowDesktopControls(true)}
              title="Show PC Keyboard Controls (H)"
              className="px-2.5 py-1.5 bg-[#FDFBF7]/95 dark:bg-[#162033]/95 hover:bg-[#FBBF24] dark:hover:bg-[#FBBF24] hover:text-[#111827] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] flex items-center gap-1.5 font-mono font-black text-[10px] text-[#111827] dark:text-[#F8FAFC]"
            >
              <Keyboard className="w-3.5 h-3.5 text-[#1B3FFF] dark:text-[#60A5FA]" />
              <span>KEYS [H]</span>
            </button>
          )}
        </div>
      )}

      {/* Place Search Modal */}
      <PlaceSearchModal
        isOpen={showPlaceSearch}
        onClose={() => setShowPlaceSearch(false)}
        playerCoords={{ x: playerCoords.x, y: 0, z: playerCoords.z }}
        activeWaypoint={activeWaypoint}
        onSelectWaypoint={lm => setActiveWaypoint(lm)}
        onTeleportTo={handleTeleportTo}
      />

      {/* Roleplay Identity, Room & Online Explorer Plaza */}
      <RoleplayDrawer
        isOpen={showRoleplayDrawer}
        onClose={() => setShowRoleplayDrawer(false)}
        profile={rpProfile}
        onUpdateProfile={handleUpdateProfile}
        roomCode={roomCode}
        onChangeRoom={handleChangeRoom}
        wsUrl={wsUrl}
        onSaveWsUrl={handleSaveWsUrl}
        connectionMode={connectionMode}
        statusDetail={statusDetail}
        livePlayers={livePlayers}
        npcPlayers={npcPlayersRef.current}
        showNpcs={showNpcs}
        onToggleNpcs={setShowNpcs}
        onLocatePlayer={handleLocatePlayer}
      />

      {/* Global Village 1P / 2P / 3P Carnaval Arcade Modal */}
      <GlobalVillageArcadeModal
        isOpen={showGlobalVillageModal}
        onClose={() => setShowGlobalVillageModal(false)}
        initialMode={gvInitialMode}
        localProfile={rpProfile}
        livePlayers={livePlayers}
        multiplayerClient={multiplayerClientRef.current}
        incomingEvent={incomingMinigameEvent}
        pendingInvite={pendingMinigameInvite}
        onClearPendingInvite={() => setPendingMinigameInvite(null)}
        onAwardPoints={handleAwardMinigamePoints}
        onPlaySfx={kind =>
          playSoundEffect(kind === 'pearl' ? 'chest' : kind === 'unlock' ? 'teleport' : kind === 'collect' ? 'pickup' : 'boost')
        }
      />
    </div>
  );
};
