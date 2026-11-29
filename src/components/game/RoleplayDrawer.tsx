import React, { useState, useEffect } from 'react';
import {
  X,
  Users,
  Copy,
  Check,
  Navigation,
  Wifi,
  Globe,
  Bot,
  Server,
} from 'lucide-react';
import {
  MultiplayerConnectionMode,
  RemotePlayer,
  RoleplayProfile,
} from '../../types/game';
import {
  DEFAULT_MULTIPLAYER_WS_URL,
  JACKET_PALETTE,
  ROLEPLAY_ROLES,
  sanitizeRoomCode,
} from '../../services/multiplayerClient';

interface RoleplayDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  profile: RoleplayProfile;
  onUpdateProfile: (next: RoleplayProfile) => void;
  roomCode: string;
  onChangeRoom: (nextRoom: string) => void;
  wsUrl: string;
  onSaveWsUrl: (nextUrl: string) => void;
  connectionMode: MultiplayerConnectionMode;
  statusDetail?: string;
  livePlayers: RemotePlayer[];
  npcPlayers: RemotePlayer[];
  showNpcs: boolean;
  onToggleNpcs: (show: boolean) => void;
  onLocatePlayer: (player: RemotePlayer) => void;
}

const PRESET_ROOMS = [
  { id: 'plaza', label: '🏙️ Plaza' },
  { id: 'al-qasba', label: '🌊 Al Qasba' },
  { id: 'desert-camp', label: '🐪 Bedouin' },
];

export const RoleplayDrawer: React.FC<RoleplayDrawerProps> = ({
  isOpen,
  onClose,
  profile,
  onUpdateProfile,
  roomCode,
  onChangeRoom,
  wsUrl,
  onSaveWsUrl,
  connectionMode,
  statusDetail,
  livePlayers,
  npcPlayers,
  showNpcs,
  onToggleNpcs,
  onLocatePlayer,
}) => {
  const [draftName, setDraftName] = useState(profile.displayName);
  const [draftRole, setDraftRole] = useState(profile.role);
  const [draftColor, setDraftColor] = useState(profile.avatarColor);
  const [draftRoom, setDraftRoom] = useState(roomCode);
  const [draftWsUrl, setDraftWsUrl] = useState(wsUrl);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [showServerBox, setShowServerBox] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraftName(profile.displayName);
      setDraftRole(profile.role);
      setDraftColor(profile.avatarColor);
      setDraftRoom(roomCode);
      setDraftWsUrl(wsUrl);
    }
  }, [isOpen, profile, roomCode, wsUrl]);

  if (!isOpen) return null;

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim().slice(0, 20) || profile.displayName;
    onUpdateProfile({
      ...profile,
      displayName: cleanName,
      role: draftRole,
      avatarColor: draftColor,
    });
    const cleanRoom = sanitizeRoomCode(draftRoom);
    if (cleanRoom !== roomCode) {
      onChangeRoom(cleanRoom);
    }
    onClose();
  };

  const handleCopyInvite = async () => {
    const clean = sanitizeRoomCode(draftRoom || roomCode);
    const url = new URL(window.location.href);
    url.searchParams.set('room', clean);
    if (wsUrl && wsUrl !== DEFAULT_MULTIPLAYER_WS_URL) {
      url.searchParams.set('ws', wsUrl);
    }
    url.hash = 'explore';
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // ignore clipboard errors on restricted contexts
    }
  };

  const modeBadge =
    connectionMode === 'live-ws'
      ? { label: 'LIVE CLOUD', bg: 'bg-[#10B981] text-white' }
      : connectionMode === 'connecting'
      ? { label: 'CONNECTING...', bg: 'bg-[#FBBF24] text-[#111827]' }
      : connectionMode === 'solo-offline'
      ? { label: 'OFFLINE SOLO', bg: 'bg-gray-600 text-white' }
      : { label: 'LOCAL TABS', bg: 'bg-[#38BDF8] text-[#111827]' };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111827]/70 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[86vh] overflow-y-auto bg-[#FDFBF7] dark:bg-[#162033] border-[2.5px] border-[#111827] dark:border-[#CBD5E1] rounded-2xl shadow-[6px_6px_0px_#111827] dark:shadow-[6px_6px_0px_#334155] p-4 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#111827] dark:border-[#CBD5E1] pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#1B3FFF] text-white border-2 border-[#111827] dark:border-[#CBD5E1] shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] flex items-center justify-center flex-shrink-0">
              <Users className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-black text-base text-[#111827] dark:text-[#F8FAFC] uppercase leading-tight truncate">
                VG Roleplay Plaza
              </h2>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className={`px-1.5 py-0.2 text-[9px] font-mono font-black rounded border border-[#111827] dark:border-[#CBD5E1] ${modeBadge.bg}`}>
                  {modeBadge.label}
                </span>
                <span className="text-[10px] font-mono text-gray-600 dark:text-slate-300 truncate">
                  #{roomCode} • {livePlayers.length + 1} online
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Roleplay Drawer"
            className="w-9 h-9 bg-white dark:bg-[#0F172A] hover:bg-red-50 dark:hover:bg-slate-800 text-[#111827] dark:text-[#F8FAFC] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] flex items-center justify-center active:translate-x-0.5 active:translate-y-0.5"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {statusDetail && (
          <div className="px-3 py-2 bg-amber-100 dark:bg-amber-950/70 border-2 border-[#111827] dark:border-amber-400 rounded-xl text-[11px] font-mono font-bold text-[#111827] dark:text-amber-100">
            {statusDetail}
          </div>
        )}

        {/* Identity & Roleplay Form */}
        <form onSubmit={handleSaveIdentity} className="flex flex-col gap-3">
          <div>
            <label className="block text-[10px] font-mono font-black uppercase text-gray-700 dark:text-slate-300 mb-1">
              Your Character Name
            </label>
            <input
              type="text"
              maxLength={20}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Enter nickname..."
              className="w-full px-3 py-2 bg-white dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-mono font-bold text-sm text-[#111827] dark:text-[#F8FAFC] dark:placeholder-slate-500 shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] focus:outline-none focus:ring-2 focus:ring-[#1B3FFF]"
            />
          </div>

          <div>
            <label className="block text-[10px] font-mono font-black uppercase text-gray-700 dark:text-slate-300 mb-1">
              Roleplay Persona
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {ROLEPLAY_ROLES.map((role) => {
                const active = draftRole === role;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setDraftRole(role)}
                    className={`px-2.5 py-2 text-left rounded-xl border-2 border-[#111827] dark:border-[#CBD5E1] font-mono font-bold text-[11px] transition-all ${
                      active
                        ? 'bg-[#FBBF24] text-[#111827] shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155]'
                        : 'bg-white dark:bg-[#0F172A] text-gray-800 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {role}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-mono font-black uppercase text-gray-700 dark:text-slate-300 mb-1">
              Jacket Color
            </label>
            <div className="flex items-center gap-2">
              {JACKET_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setDraftColor(hex)}
                  aria-label={`Select color ${hex}`}
                  className={`w-9 h-9 rounded-full border-[2.5px] border-[#111827] dark:border-[#CBD5E1] transition-transform ${
                    draftColor === hex
                      ? 'scale-110 ring-2 ring-[#111827] dark:ring-[#FBBF24] shadow-[2px_2px_0px_#111827]'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          {/* Room Selector */}
          <div className="bg-white dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-2.5 shadow-[2.5px_2.5px_0px_#111827] dark:shadow-[2.5px_2.5px_0px_#334155]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-mono font-black uppercase text-gray-700 dark:text-slate-300 flex items-center gap-1">
                <Globe className="w-3 h-3 text-[#1B3FFF] dark:text-[#60A5FA]" /> Room Code
              </span>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="px-2 py-1 bg-[#EBF2FF] dark:bg-blue-950/80 hover:bg-blue-100 dark:hover:bg-blue-900 border border-[#111827] dark:border-blue-400 rounded-lg font-mono font-black text-[10px] text-[#1B3FFF] dark:text-blue-200 flex items-center gap-1"
              >
                {copiedInvite ? <Check className="w-3 h-3 text-[#10B981]" /> : <Copy className="w-3 h-3" />}
                <span>{copiedInvite ? 'COPIED!' : 'INVITE LINK'}</span>
              </button>
            </div>
            <div className="flex gap-1.5 mb-2 flex-wrap">
              {PRESET_ROOMS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setDraftRoom(r.id)}
                  className={`px-2 py-1 rounded-lg border border-[#111827] dark:border-[#CBD5E1] font-mono font-bold text-[10px] ${
                    draftRoom === r.id
                      ? 'bg-[#111827] dark:bg-[#1B3FFF] text-white'
                      : 'bg-[#FDFBF7] dark:bg-[#162033] text-[#111827] dark:text-[#F8FAFC]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              maxLength={24}
              value={draftRoom}
              onChange={(e) => setDraftRoom(e.target.value)}
              placeholder="Custom room e.g. karak-night"
              className="w-full px-2.5 py-1.5 bg-[#FDFBF7] dark:bg-[#162033] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-lg font-mono font-bold text-xs text-[#111827] dark:text-[#F8FAFC] dark:placeholder-slate-500"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 bg-[#10B981] hover:bg-emerald-500 text-white border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-display font-black text-sm uppercase shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] active:translate-x-0.5 active:translate-y-0.5 transition-all"
          >
            Save & Join World 🚀
          </button>
        </form>

        {/* Online & NPC Players List */}
        <div className="border-t-2 border-[#111827] dark:border-slate-700 pt-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-display font-black text-xs uppercase text-[#111827] dark:text-[#F8FAFC]">
              Explorers in #{roomCode}
            </h3>
            <button
              type="button"
              onClick={() => onToggleNpcs(!showNpcs)}
              className={`px-2 py-1 rounded-lg border border-[#111827] dark:border-[#CBD5E1] font-mono font-bold text-[10px] flex items-center gap-1 ${
                showNpcs
                  ? 'bg-[#FEF3C7] dark:bg-amber-950/80 text-[#111827] dark:text-amber-100'
                  : 'bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-400'
              }`}
            >
              <Bot className="w-3 h-3" />
              <span>{showNpcs ? 'NPCs: ON' : 'NPCs: OFF'}</span>
            </button>
          </div>

          <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-0.5">
            {/* Local player */}
            <div className="px-2.5 py-1.5 bg-[#EBF2FF] dark:bg-blue-950/70 border-2 border-[#111827] dark:border-blue-400 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3.5 h-3.5 rounded-full border border-[#111827] dark:border-[#CBD5E1] flex-shrink-0"
                  style={{ backgroundColor: profile.avatarColor }}
                />
                <span className="font-mono font-black text-xs text-[#111827] dark:text-[#F8FAFC] truncate">
                  {profile.displayName} (You)
                </span>
              </div>
              <span className="text-[10px] font-mono font-bold text-[#1B3FFF] dark:text-blue-300 flex-shrink-0">
                {profile.role}
              </span>
            </div>

            {livePlayers.map((p) => (
              <div
                key={p.id}
                className="px-2.5 py-1.5 bg-white dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-[#111827] dark:border-[#CBD5E1] flex-shrink-0"
                    style={{ backgroundColor: p.avatarColor }}
                  />
                  <div className="min-w-0">
                    <div className="font-mono font-black text-xs text-[#111827] dark:text-[#F8FAFC] truncate">
                      {p.displayName}
                    </div>
                    <div className="text-[9px] font-mono text-[#10B981] font-bold">
                      LIVE • {p.role || 'Explorer'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onLocatePlayer(p);
                    onClose();
                  }}
                  className="px-2 py-1 bg-[#FBBF24] hover:bg-amber-300 text-[#111827] border border-[#111827] rounded-lg font-mono font-black text-[10px] flex items-center gap-1 flex-shrink-0"
                >
                  <Navigation className="w-2.5 h-2.5" />
                  <span>GO</span>
                </button>
              </div>
            ))}

            {showNpcs &&
              npcPlayers.map((n) => (
                <div
                  key={n.id}
                  className="px-2.5 py-1.5 bg-[#FDFBF7] dark:bg-[#0F172A] border border-[#111827]/60 dark:border-slate-600 rounded-xl flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full border border-[#111827] dark:border-[#CBD5E1] flex-shrink-0"
                      style={{ backgroundColor: n.avatarColor }}
                    />
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-[11px] text-[#111827] dark:text-[#F8FAFC] truncate">
                        {n.displayName}
                      </div>
                      <div className="text-[9px] font-mono text-gray-500 dark:text-slate-400">LOCAL NPC</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onLocatePlayer(n);
                      onClose();
                    }}
                    className="px-2 py-1 bg-white dark:bg-[#162033] hover:bg-amber-50 dark:hover:bg-slate-800 text-[#111827] dark:text-[#F8FAFC] border border-[#111827] dark:border-[#CBD5E1] rounded-lg font-mono font-bold text-[10px] flex-shrink-0"
                  >
                    GO
                  </button>
                </div>
              ))}

            {livePlayers.length === 0 && (
              <p className="text-[10px] font-mono text-gray-600 dark:text-slate-300 bg-white dark:bg-[#0F172A] border border-dashed border-gray-400 dark:border-slate-600 rounded-xl p-2 text-center">
                {connectionMode === 'live-ws'
                  ? 'Connected to live cloud room! Share the Invite Link to play together.'
                  : 'Local multi-tab sync active! Open another tab to walk around together, or connect a WebSocket server below for global play.'}
              </p>
            )}
          </div>
        </div>

        {/* Collapsible Cloud WebSocket Endpoint */}
        <div className="border-t-2 border-[#111827] dark:border-slate-700 pt-2.5">
          <button
            type="button"
            onClick={() => setShowServerBox((v) => !v)}
            className="w-full flex items-center justify-between text-[11px] font-mono font-black text-gray-700 dark:text-slate-200 hover:text-[#1B3FFF] dark:hover:text-[#60A5FA]"
          >
            <span className="flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5" />
              <span>Realtime Server (`wss://`) Settings</span>
            </span>
            <span>{showServerBox ? '▲' : '▼'}</span>
          </button>

          {showServerBox && (
            <div className="mt-2 p-2.5 bg-white dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl flex flex-col gap-2">
              <p className="text-[10px] font-mono text-gray-600 dark:text-slate-300 leading-relaxed">
                Deploy <code className="bg-gray-100 dark:bg-slate-800 px-1 rounded">worker/</code> on Cloudflare Workers (free, no card) or Azure for Students, then paste its <code className="bg-gray-100 dark:bg-slate-800 px-1 rounded">wss://</code> URL (or set <code className="bg-gray-100 dark:bg-slate-800 px-1 rounded">VITE_MULTIPLAYER_WS_URL</code>).
              </p>
              <div className="flex gap-1.5">
                <input
                  type="url"
                  value={draftWsUrl}
                  onChange={(e) => setDraftWsUrl(e.target.value)}
                  placeholder="wss://poyalo-multiplayer.yourname.workers.dev"
                  className="flex-1 min-w-0 px-2 py-1.5 bg-[#FDFBF7] dark:bg-[#162033] text-[#111827] dark:text-[#F8FAFC] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-lg font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => onSaveWsUrl(draftWsUrl)}
                  className="px-2.5 py-1.5 bg-[#1B3FFF] text-white border-2 border-[#111827] dark:border-[#CBD5E1] rounded-lg font-mono font-black text-[10px] flex items-center gap-1"
                >
                  <Wifi className="w-3 h-3" />
                  <span>LINK</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
