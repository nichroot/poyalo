import React, { useState } from 'react';
import {
  X,
  Sun,
  Sunset,
  Moon,
  Zap,
  ArrowUp,
  Search,
  Compass,
  Smile,
  Users,
  Maximize2,
  Minimize2,
  Menu,
  Crosshair
} from 'lucide-react';
import {
  CollectibleItem,
  MultiplayerConnectionMode,
  RemotePlayer,
  TravelEmote
} from '../../types/game';
import { WorldLandmark, WORLD_LANDMARKS } from '../../data/worldLandmarks';

interface GameHUDProps {
  score: number;
  pearlsCollected: number;
  totalPearls: number;
  discoveredLandmarksCount?: number;
  onSendEmote: (emote: TravelEmote) => void;
  unlockedItem: CollectibleItem | null;
  onDismissUnlock: () => void;
  timeOfDay?: 'day' | 'sunset' | 'night';
  onToggleTimeOfDay?: () => void;
  speedBoostActive?: boolean;
  onJump?: () => void;
  onSprint?: () => void;
  activeBadge?: { text: string; icon: string } | null;
  onOpenPlaceSearch?: () => void;
  activeWaypoint?: WorldLandmark | null;
  waypointDistance?: number;
  onClearWaypoint?: () => void;
  playerCoords?: { x: number; z: number };
  livePlayers?: RemotePlayer[];
  connectionMode?: MultiplayerConnectionMode;
  onOpenRoleplayDrawer?: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onShowNavigationBars?: () => void;
  isPointerLocked?: boolean;
  onTogglePointerLock?: () => void;
}

const GameHUDComponent: React.FC<GameHUDProps> = ({
  score,
  pearlsCollected,
  totalPearls,
  discoveredLandmarksCount = 0,
  onSendEmote,
  unlockedItem,
  onDismissUnlock,
  timeOfDay = 'day',
  onToggleTimeOfDay,
  speedBoostActive = false,
  onJump,
  onSprint,
  activeBadge,
  onOpenPlaceSearch,
  activeWaypoint,
  waypointDistance,
  onClearWaypoint,
  playerCoords = { x: 0, z: 0 },
  livePlayers = [],
  connectionMode = 'local-tabs',
  onOpenRoleplayDrawer,
  isFullscreen = false,
  onToggleFullscreen,
  onShowNavigationBars,
  isPointerLocked = false,
  onTogglePointerLock
}) => {
  const [showEmotePicker, setShowEmotePicker] = useState(false);

  // Auto-dismiss unlocked item fact notification after 2.8s
  React.useEffect(() => {
    if (unlockedItem) {
      const timer = setTimeout(() => {
        onDismissUnlock();
      }, 2800);
      return () => clearTimeout(timer);
    }
  }, [unlockedItem, onDismissUnlock]);

  const emotes: TravelEmote[] = [
    'Hello! 👋',
    'Let\'s Go! 🚀',
    'Photo Spot! 📸',
    'Follow Me! 🗺️'
  ];

  // Radar mini-map coordinates projection:
  // Expanded map bounds: x in [-115, 115] (range 230), z in [-125, 125] (range 250)
  const getRadarX = (x: number) => Math.max(5, Math.min(95, ((x - (-115)) / 230) * 100));
  const getRadarY = (z: number) => Math.max(5, Math.min(95, ((z - (-125)) / 250) * 100));

  const playerRadarX = getRadarX(playerCoords.x);
  const playerRadarY = getRadarY(playerCoords.z);

  return (
    <>
      {/* Top Left: Clean Consolidated Status Bar (Zero Overlap on 375px Mobile Fullscreen) */}
      <div className="absolute top-2 left-1.5 sm:top-3 sm:left-3 z-30 flex items-center gap-1 sm:gap-1.5 pointer-events-auto">
        {isFullscreen && onShowNavigationBars && (
          <button
            type="button"
            onClick={onShowNavigationBars}
            title="Show App Navigation Bars"
            aria-label="Show App Navigation Bars"
            className="w-7 h-7 sm:w-8 sm:h-8 bg-[#FBBF24] hover:bg-amber-300 text-[#111827] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] flex items-center justify-center active:translate-x-0.5 active:translate-y-0.5 transition-transform flex-shrink-0"
          >
            <Menu className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        )}

        <div className="bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#CBD5E1] px-1.5 sm:px-3 py-1 sm:py-1.5 rounded-xl shadow-[2.5px_2.5px_0px_#111827] dark:shadow-[2.5px_2.5px_0px_#334155] flex items-center space-x-1 sm:space-x-2">
          {/* Score */}
          <div className="flex items-center space-x-0.5 sm:space-x-1" title="Adventure Points">
            <span className="text-[10px] sm:text-xs">🪙</span>
            <span className="font-mono font-black text-[10px] sm:text-xs text-[#111827] dark:text-[#F8FAFC]">{score}</span>
          </div>

          <div className="hidden sm:block w-[1.5px] h-3 bg-gray-300 dark:bg-slate-600" />

          {/* Pearls */}
          <div className="flex items-center space-x-0.5 sm:space-x-1" title="Pearls Collected">
            <span className="text-[10px] sm:text-xs">🦪</span>
            <span className="font-mono font-black text-[10px] sm:text-xs text-[#1B3FFF] dark:text-[#60A5FA]">
              {pearlsCollected}/{totalPearls}
            </span>
          </div>

          {/* Discovered Landmarks */}
          <div className="hidden sm:block w-[1.5px] h-3 bg-gray-300 dark:bg-slate-600" />
          <div className="flex items-center space-x-0.5 sm:space-x-1" title="Landmarks Discovered">
            <span className="text-[10px] sm:text-xs">📍</span>
            <span className="font-mono font-black text-[10px] sm:text-xs text-[#10B981]">
              {discoveredLandmarksCount}/{WORLD_LANDMARKS.filter(l => l.category !== 'interactive').length}
            </span>
          </div>
        </div>

        {/* Emote Trigger Button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowEmotePicker(!showEmotePicker)}
            title="Express Yourself"
            className="w-7 h-7 sm:w-8 sm:h-8 bg-white dark:bg-[#162033] hover:bg-amber-100 dark:hover:bg-slate-800 border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] flex items-center justify-center text-xs active:translate-x-0.5 active:translate-y-0.5 transition-transform"
          >
            <Smile className="w-3.5 h-3.5 text-[#FF5722]" />
          </button>

          {/* Discrete Emote Popup */}
          {showEmotePicker && (
            <div className="absolute top-9 left-0 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#CBD5E1] p-1.5 rounded-xl shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] flex flex-col gap-1 z-40 w-32 sm:w-36">
              {emotes.map((em) => (
                <button
                  key={em}
                  onClick={() => {
                    onSendEmote(em);
                    setShowEmotePicker(false);
                  }}
                  className="px-2 py-1 text-left bg-[#FDFBF7] dark:bg-[#0F172A] hover:bg-[#FBBF24] hover:text-[#111827] rounded-lg text-[10px] sm:text-[11px] font-mono font-bold text-[#111827] dark:text-[#F8FAFC] transition-colors"
                >
                  {em}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Live Multiplayer & Roleplay Plaza Trigger */}
        {onOpenRoleplayDrawer && (
          <button
            type="button"
            onClick={onOpenRoleplayDrawer}
            title="Roleplay Plaza, Room Invite & Online Players (P)"
            className="h-7 sm:h-8 px-1.5 sm:px-2 bg-white dark:bg-[#162033] hover:bg-emerald-50 dark:hover:bg-slate-800 border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] flex items-center gap-1 font-mono font-black text-[10px] sm:text-[11px] text-[#111827] dark:text-[#F8FAFC] active:translate-x-0.5 active:translate-y-0.5 transition-transform"
          >
            <span
              className={`w-2 h-2 rounded-full border border-[#111827] dark:border-[#CBD5E1] ${
                connectionMode === 'live-ws'
                  ? 'bg-[#10B981] animate-pulse'
                  : connectionMode === 'connecting'
                  ? 'bg-[#FBBF24] animate-pulse'
                  : connectionMode === 'solo-offline'
                  ? 'bg-gray-400'
                  : 'bg-[#38BDF8]'
              }`}
            />
            <Users className="hidden sm:block w-3 h-3 text-[#1B3FFF] dark:text-[#60A5FA]" />
            <span>{livePlayers.length + 1}</span>
          </button>
        )}
      </div>

      {/* Top Right: Places Search, Free-Look & Atmosphere Switcher */}
      <div className="absolute top-2 right-1.5 sm:top-3 sm:right-3 z-30 flex items-center space-x-1 sm:space-x-1.5 pointer-events-auto">
        {/* Search Places Button */}
        {onOpenPlaceSearch && (
          <button
            onClick={onOpenPlaceSearch}
            title="Search Places, Landmarks & GPS Teleports (M)"
            className="w-7 h-7 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5 bg-[#FF5722] hover:bg-[#E64A19] text-white border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-display font-black text-[11px] sm:text-xs uppercase shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] active:translate-x-0.5 active:translate-y-0.5 flex items-center justify-center sm:space-x-1 transition-all"
          >
            <Search className="w-3.5 h-3.5 sm:w-3 sm:h-3 stroke-[2.5]" />
            <span className="hidden sm:inline">PLACES</span>
            <span className="hidden lg:inline font-mono text-[10px] opacity-85">[M]</span>
          </button>
        )}

        {/* Atmosphere Mode Switcher */}
        {onToggleTimeOfDay && (
          <button
            onClick={onToggleTimeOfDay}
            title="Toggle Day / Sunset / Night (V)"
            className="w-7 h-7 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5 bg-white dark:bg-[#162033] hover:bg-amber-50 dark:hover:bg-slate-800 border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-mono font-black text-[10px] sm:text-[11px] shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] active:translate-x-0.5 active:translate-y-0.5 flex items-center justify-center sm:space-x-1 transition-all"
          >
            {timeOfDay === 'day' && (
              <>
                <Sun className="w-3 h-3 text-amber-500 fill-amber-400" />
                <span className="text-gray-900 dark:text-[#F8FAFC] hidden sm:inline">DAY</span>
              </>
            )}
            {timeOfDay === 'sunset' && (
              <>
                <Sunset className="w-3 h-3 text-orange-500 fill-orange-400" />
                <span className="text-orange-950 dark:text-orange-200 hidden sm:inline">SUNSET</span>
              </>
            )}
            {timeOfDay === 'night' && (
              <>
                <Moon className="w-3 h-3 text-indigo-500 dark:text-indigo-300 fill-indigo-400" />
                <span className="text-indigo-950 dark:text-indigo-200 hidden sm:inline">NIGHT</span>
              </>
            )}
          </button>
        )}

        {/* Desktop Free Mouse Look (Pointer Lock) Toggle */}
        {onTogglePointerLock && (
          <button
            type="button"
            onClick={onTogglePointerLock}
            title={isPointerLocked ? 'Release Mouse Look (ESC / L)' : '360° Mouse Free-Look Mode (L)'}
            aria-label="Toggle 360 Free-Look Camera"
            className={`hidden md:flex items-center gap-1 h-8 px-2 border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] font-mono font-black text-[10px] active:translate-x-0.5 active:translate-y-0.5 transition-all ${
              isPointerLocked
                ? 'bg-[#10B981] text-white'
                : 'bg-white dark:bg-[#162033] hover:bg-emerald-50 dark:hover:bg-slate-800 text-[#111827] dark:text-[#F8FAFC]'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{isPointerLocked ? 'LOOK ON' : 'LOOK [L]'}</span>
          </button>
        )}

        {/* Immersive Fullscreen / Hide-Bars Toggle */}
        {onToggleFullscreen && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen Immersive Mode (F)'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="w-7 h-7 sm:w-8 sm:h-8 bg-white dark:bg-[#162033] hover:bg-blue-50 dark:hover:bg-slate-800 text-[#111827] dark:text-[#F8FAFC] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] flex items-center justify-center active:translate-x-0.5 active:translate-y-0.5 transition-transform"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5 text-[#1B3FFF] dark:text-[#60A5FA]" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 text-[#1B3FFF] dark:text-[#60A5FA]" />
            )}
          </button>
        )}
      </div>

      {/* Desktop Pointer-Lock Reticle & Escape Hint */}
      {isPointerLocked && (
        <>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none">
            <div className="w-2.5 h-2.5 rounded-full bg-white/90 border-2 border-[#111827] shadow-[1px_1px_0px_#111827]" />
          </div>
          <div className="hidden md:flex absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3 py-1 bg-[#111827]/90 text-white border-2 border-[#10B981] rounded-full shadow-[2px_2px_0px_#111827] font-mono font-bold text-[10px] items-center gap-1.5 pointer-events-none">
            <Crosshair className="w-3 h-3 text-[#10B981]" />
            <span>FREE-LOOK ACTIVE · ESC OR L TO RELEASE · SCROLL TO ZOOM</span>
          </div>
        </>
      )}

      {/* Top Right: Compact Radar Mini-Map (Expanded neatly on Desktop monitors) */}
      <div 
        onClick={onOpenPlaceSearch}
        title="Tactical Radar (Click or press M to open Place Search)"
        className="absolute top-11 right-2 sm:top-14 sm:right-3 z-20 w-14 h-14 sm:w-24 sm:h-24 lg:w-28 lg:h-28 bg-[#FDFBF7]/95 dark:bg-[#0F172A]/95 border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl sm:rounded-2xl shadow-[2.5px_2.5px_0px_#111827] dark:shadow-[2.5px_2.5px_0px_#334155] overflow-hidden backdrop-blur-sm cursor-pointer pointer-events-auto hover:scale-105 active:scale-95 transition-transform"
      >
        {/* North Indicator */}
        <div className="absolute top-0.5 left-1 text-[6px] sm:text-[7px] font-mono font-black text-[#111827]/70 dark:text-slate-300 select-none pointer-events-none">
          N▲
        </div>

        {/* Creek Waterway strip (confined to z: -35.5 to 40.5, leaving Downtown Promenade dry) */}
        <div 
          className="absolute bg-[#38BDF8]/40 border border-[#38BDF8]/60 rounded pointer-events-none"
          style={{
            left: `${getRadarX(8.5)}%`,
            width: `${getRadarX(43.5) - getRadarX(8.5)}%`,
            top: `${getRadarY(-35.5)}%`,
            height: `${getRadarY(40.5) - getRadarY(-35.5)}%`
          }}
        />

        {/* Al Qasba Waterfront Canal strip */}
        <div 
          className="absolute bg-[#06B6D4]/50 border border-[#0891B2]/70 rounded pointer-events-none"
          style={{
            left: `${getRadarX(-52)}%`,
            width: `${getRadarX(-8) - getRadarX(-52)}%`,
            top: `${getRadarY(59)}%`,
            height: `${getRadarY(71) - getRadarY(59)}%`
          }}
        />

        {/* Downtown Burj Khalifa Plaza indicator (Dry land) */}
        <div
          className="absolute bg-amber-400/20 border border-dashed border-amber-500/40 rounded pointer-events-none"
          style={{
            left: `${getRadarX(5)}%`,
            width: `${getRadarX(51) - getRadarX(5)}%`,
            top: `${getRadarY(-77)}%`,
            height: `${getRadarY(-36) - getRadarY(-77)}%`
          }}
        />

        {/* Grand Bridge indicator */}
        <div 
          className="absolute h-[2px] sm:h-[3px] bg-[#78350F] rounded-full pointer-events-none"
          style={{
            left: `${getRadarX(7.5)}%`,
            width: `${getRadarX(44.5) - getRadarX(7.5)}%`,
            top: `${getRadarY(0)}%`
          }}
        />

        {/* Jumeirah East Gulf Coast Ocean strip */}
        <div
          className="absolute bg-[#0284C7]/45 border-l border-[#0284C7]/70 pointer-events-none"
          style={{
            left: `${getRadarX(92)}%`,
            right: '0%',
            top: '0%',
            bottom: '0%'
          }}
        />

        {/* Landmarks dots */}
        {WORLD_LANDMARKS.filter(lm => lm.category !== 'interactive').map(lm => {
          const lx = getRadarX(lm.coords.x);
          const ly = getRadarY(lm.coords.z);
          return (
            <div 
              key={lm.id}
              className="absolute w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full border-[0.5px] border-[#111827] pointer-events-none"
              style={{
                left: `${lx}%`,
                top: `${ly}%`,
                backgroundColor: lm.color,
                transform: 'translate(-50%, -50%)'
              }}
            />
          );
        })}

        {/* Active Waypoint Target */}
        {activeWaypoint && (
          <div 
            className="absolute w-2 h-2 sm:w-2.5 sm:h-2.5 bg-[#FBBF24] border border-[#111827] rotate-45 animate-ping pointer-events-none"
            style={{
              left: `${getRadarX(activeWaypoint.coords.x)}%`,
              top: `${getRadarY(activeWaypoint.coords.z)}%`,
              transform: 'translate(-50%, -50%) rotate(45deg)'
            }}
          />
        )}

        {/* Live Remote Players on Radar */}
        {livePlayers.map((rp) => (
          <div
            key={rp.id}
            className="absolute w-2 h-2 rounded-full border border-[#111827] pointer-events-none"
            style={{
              left: `${getRadarX(rp.x)}%`,
              top: `${getRadarY(rp.z)}%`,
              backgroundColor: rp.avatarColor || '#10B981',
              transform: 'translate(-50%, -50%)'
            }}
          />
        ))}

        {/* Player Position Dot */}
        <div 
          className="absolute w-2 h-2 sm:w-2.5 sm:h-2.5 bg-[#1B3FFF] rounded-full border border-white shadow-sm ring-1 sm:ring-2 ring-[#1B3FFF]/40 pointer-events-none"
          style={{
            left: `${playerRadarX}%`,
            top: `${playerRadarY}%`,
            transform: 'translate(-50%, -50%)'
          }}
        />
      </div>

      {/* DEDICATED NOTIFICATION DECK (Anchored with left-3 right-20 on mobile to PREVENT ANY CUTOFFS!) */}
      <div className="absolute top-12 sm:top-14 left-3 right-20 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:max-w-md pointer-events-none z-30 flex flex-col items-center gap-1.5 px-1">

        {/* 1. Active GPS Waypoint Banner */}
        {activeWaypoint && (
          <div className="px-3 py-1 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-full shadow-[2.5px_2.5px_0px_#111827] dark:shadow-[2.5px_2.5px_0px_#334155] font-mono font-black text-xs flex items-center space-x-1.5 text-[#111827] dark:text-[#F8FAFC] pointer-events-auto max-w-full">
            <Compass className="w-3 h-3 text-[#1B3FFF] dark:text-[#60A5FA] animate-spin flex-shrink-0" />
            <span className="truncate max-w-[110px] sm:max-w-xs text-[10px] sm:text-[11px]">
              {activeWaypoint.emoji} {activeWaypoint.name.toUpperCase()}
            </span>
            <span className="bg-[#10B981] text-white text-[9px] sm:text-[10px] px-1.5 py-0.2 rounded-full border border-[#111827] flex-shrink-0">
              {waypointDistance ?? 0}M
            </span>
            {onClearWaypoint && (
              <button
                onClick={onClearWaypoint}
                className="text-gray-400 hover:text-red-600 dark:hover:text-red-400 p-0.5 ml-0.5 flex-shrink-0"
                title="Clear GPS Waypoint"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {/* 2. Comic Discovery / Reward Badge (NO MORE CUTOFFS — wraps cleanly & scales to fit 375px!) */}
        {activeBadge && (
          <div className="px-3 py-1 bg-[#FF5722] text-white border-2 border-[#111827] dark:border-[#CBD5E1] rounded-2xl shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] font-comic text-xs sm:text-sm flex items-center justify-center space-x-1.5 animate-bounce pointer-events-none max-w-full text-center">
            <span className="text-sm flex-shrink-0">{activeBadge.icon}</span>
            <span className="tracking-wide break-words line-clamp-1">{activeBadge.text}</span>
          </div>
        )}

        {/* 3. Non-intrusive Cultural Fact Card (Fits 100% within mobile viewport) */}
        {unlockedItem && (
          <div className="w-full max-w-sm bg-[#FEF3C7] dark:bg-amber-950/90 border-2 border-[#111827] dark:border-amber-400 rounded-xl p-2 sm:p-2.5 shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] flex items-center space-x-2 pointer-events-auto animate-bounce transition-all">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] flex items-center justify-center text-sm sm:text-base flex-shrink-0">
              {unlockedItem.emoji}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center space-x-1.5">
                <span className="bg-[#10B981] text-white text-[9px] font-mono font-black px-1.5 py-0.2 rounded border border-[#111827]">
                  +{unlockedItem.points} PTS
                </span>
                <h4 className="font-display font-black text-xs text-[#111827] dark:text-amber-100 truncate">
                  {unlockedItem.name}
                </h4>
              </div>
              <p className="text-[10px] font-mono text-gray-800 dark:text-amber-200 line-clamp-1 mt-0.5">
                {unlockedItem.culturalFact}
              </p>
            </div>
            <button 
              type="button"
              onClick={onDismissUnlock}
              className="text-gray-500 dark:text-amber-200 hover:text-black dark:hover:text-white p-1 flex-shrink-0"
              title="Dismiss fact"
            >
              <X className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          </div>
        )}

        {/* 4. Speed Boost Active Pill */}
        {speedBoostActive && (
          <div className="px-2.5 py-0.5 bg-[#FBBF24] text-[#111827] border-2 border-[#111827] rounded-full shadow-[2px_2px_0px_#111827] font-mono font-black text-[9px] sm:text-[10px] flex items-center space-x-1 animate-pulse pointer-events-none">
            <Zap className="w-3 h-3 text-[#1B3FFF] fill-[#1B3FFF]" />
            <span>TURBO SPRINT!</span>
          </div>
        )}

      </div>

      {/* Mobile Turbo Dash Button (Right Side, Above Jump) */}
      {onSprint && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onSprint();
          }}
          title="Turbo Dash / Sprint (Shift)"
          className={`absolute bottom-20 right-3 sm:bottom-24 sm:right-5 z-30 w-10 h-10 sm:w-12 sm:h-12 rounded-full border-[2.5px] border-[#111827] dark:border-[#CBD5E1] shadow-[2.5px_2.5px_0px_#111827] dark:shadow-[2.5px_2.5px_0px_#334155] flex flex-col items-center justify-center font-display font-black text-[9px] uppercase transition-all pointer-events-auto select-none touch-none active:scale-95 ${
            speedBoostActive 
              ? 'bg-[#06B6D4] text-white animate-pulse' 
              : 'bg-white dark:bg-[#162033] hover:bg-cyan-50 dark:hover:bg-slate-800 text-[#111827] dark:text-[#F8FAFC]'
          }`}
        >
          <Zap className="w-3.5 h-3.5 fill-current" />
          <span className="text-[7px] sm:text-[7.5px] -mt-0.5 font-mono font-black">DASH</span>
          <span className="hidden md:block text-[6.5px] font-mono opacity-65 -mt-0.5">SHIFT</span>
        </button>
      )}

      {/* Mobile Jump Button (Bottom Right) */}
      {onJump && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onJump();
          }}
          title="Jump / Leap (Spacebar)"
          className="absolute bottom-4 right-3 sm:bottom-6 sm:right-5 z-30 w-14 h-14 sm:w-16 sm:h-16 bg-[#FBBF24] hover:bg-amber-300 active:bg-amber-400 active:scale-95 text-[#111827] rounded-full border-[2.5px] border-[#111827] shadow-[3.5px_3.5px_0px_#111827] flex flex-col items-center justify-center font-display font-black text-xs uppercase transition-transform pointer-events-auto select-none touch-none"
        >
          <ArrowUp className="w-5 h-5 sm:w-6 sm:h-6 stroke-[3]" />
          <span className="text-[8px] sm:text-[9px] -mt-0.5 tracking-tight font-black">JUMP</span>
          <span className="hidden md:block text-[6.5px] font-mono opacity-70 -mt-0.5">SPACE</span>
        </button>
      )}
    </>
  );
};

export const GameHUD = React.memo(GameHUDComponent);
