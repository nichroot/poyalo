import React, { useState, useEffect } from 'react';
import { X, Sparkles } from 'lucide-react';
import {
  MinigameMode,
  MinigameNetworkEvent,
  RemotePlayer,
  RoleplayProfile,
} from '../../types/game';
import { MultiplayerClient } from '../../services/multiplayerClient';
import { SoloArcadeGames } from './arcade/SoloArcadeGames';
import { TwoPlayerArcadeGames, TwoPGameKind, TwoPSubMode } from './arcade/TwoPlayerArcadeGames';
import { ThreePlayerArcadeGames, ThreePGameKind, ThreePSeat } from './arcade/ThreePlayerArcadeGames';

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
  const [soloKind, setSoloKind] = useState<'bricks' | 'catch'>('bricks');
  const [twoPKind, setTwoPKind] = useState<TwoPGameKind>('hockey');
  const [threePKind, setThreePKind] = useState<ThreePGameKind>('trigoal');

  // Shared 2P lobby coordination
  const [twoPMatchId, setTwoPMatchId] = useState<string>(() => `gv2_${Math.random().toString(36).slice(2, 7)}`);
  const [twoPHostId, setTwoPHostId] = useState<string>(localProfile.id);
  const [twoPSubMode, setTwoPSubMode] = useState<TwoPSubMode>('bot');
  const [twoPRemote, setTwoPRemote] = useState<{ id: string; name: string; color: string } | null>(null);

  // Shared 3P lobby coordination
  const [threePMatchId, setThreePMatchId] = useState<string>(() => `gv3_${Math.random().toString(36).slice(2, 7)}`);
  const [threePHostId, setThreePHostId] = useState<string>(localProfile.id);
  const [threePSeats, setThreePSeats] = useState<ThreePSeat[]>([
    { id: localProfile.id, name: localProfile.displayName, color: localProfile.avatarColor, isBot: false, isLocal: true },
  ]);

  useEffect(() => {
    if (isOpen) setActiveTab(initialMode);
  }, [isOpen, initialMode]);

  // Accept incoming invite notification cleanly
  useEffect(() => {
    if (!isOpen || !pendingInvite) return;
    if (pendingInvite.gameMode === '2p') {
      setActiveTab('2p');
      setTwoPSubMode('online');
      setTwoPMatchId(pendingInvite.matchId);
      setTwoPHostId('');
      setTwoPRemote({ id: 'host', name: pendingInvite.hostName, color: '#EC4899' });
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
      multiplayerClient?.sendMinigameEvent({
        type: 'mg_lobby',
        gameMode: '3p',
        matchId: pendingInvite.matchId,
        payload: { action: 'join', name: localProfile.displayName, color: localProfile.avatarColor },
      });
    }
    onClearPendingInvite?.();
  }, [isOpen, pendingInvite, multiplayerClient, localProfile, onClearPendingInvite]);

  // Route 2P & 3P lobby join/roster events cleanly
  useEffect(() => {
    if (!incomingEvent || !isOpen || incomingEvent.senderId === localProfile.id) return;

    if (incomingEvent.gameMode === '2p' && incomingEvent.matchId === twoPMatchId && incomingEvent.type === 'mg_lobby') {
      const action = incomingEvent.payload?.action;
      if (action === 'join') {
        setTwoPSubMode('online');
        setTwoPRemote({
          id: incomingEvent.senderId,
          name: incomingEvent.senderName,
          color: incomingEvent.avatarColor,
        });
        multiplayerClient?.sendMinigameEvent({
          type: 'mg_lobby',
          gameMode: '2p',
          matchId: twoPMatchId,
          payload: { action: 'ack', hostId: localProfile.id },
        });
      } else if (action === 'ack') {
        setTwoPHostId(incomingEvent.senderId);
        setTwoPRemote({
          id: incomingEvent.senderId,
          name: incomingEvent.senderName,
          color: incomingEvent.avatarColor,
        });
      }
    }

    if (incomingEvent.gameMode === '3p' && incomingEvent.matchId === threePMatchId && incomingEvent.type === 'mg_lobby') {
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
        const raw = incomingEvent.payload.seats as ThreePSeat[];
        setThreePHostId(String(incomingEvent.payload?.hostId || incomingEvent.senderId));
        setThreePSeats(raw.map(s => ({ ...s, isLocal: s.id === localProfile.id })));
      }
    }
  }, [incomingEvent, isOpen, localProfile, multiplayerClient, twoPMatchId, threePMatchId, threePHostId]);

  const broadcastTwoPInvite = () => {
    const id = `gv2_${Math.random().toString(36).slice(2, 7)}`;
    setTwoPSubMode('online');
    setTwoPMatchId(id);
    setTwoPHostId(localProfile.id);
    setTwoPRemote(null);
    multiplayerClient?.sendMinigameEvent({
      type: 'mg_lobby',
      gameMode: '2p',
      matchId: id,
      payload: { action: 'invite', hostName: localProfile.displayName },
    });
  };

  const broadcastThreePInvite = () => {
    const id = `gv3_${Math.random().toString(36).slice(2, 7)}`;
    setThreePMatchId(id);
    setThreePHostId(localProfile.id);
    setThreePSeats([
      { id: localProfile.id, name: localProfile.displayName, color: localProfile.avatarColor, isBot: false, isLocal: true },
    ]);
    multiplayerClient?.sendMinigameEvent({
      type: 'mg_lobby',
      gameMode: '3p',
      matchId: id,
      payload: { action: 'invite', hostName: localProfile.displayName },
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#111827]/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-xl max-h-[94vh] overflow-y-auto bg-[#FDFBF7] dark:bg-[#0F172A] border-[3px] border-[#111827] dark:border-[#CBD5E1] rounded-2xl shadow-[6px_6px_0px_#111827] dark:shadow-[6px_6px_0px_#334155] flex flex-col">
        {/* Marquee Header */}
        <div className="bg-gradient-to-r from-[#EC4899] via-[#F59E0B] to-[#06B6D4] p-3 border-b-[3px] border-[#111827] dark:border-[#CBD5E1] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#111827] text-[#FDE047] rounded-full text-[9px] font-mono font-black uppercase">
              <Sparkles className="w-3 h-3" />
              <span>6 Games · 1P / 2P / 3P Arcade</span>
            </div>
            <h2 className="font-display font-black text-base sm:text-xl text-white drop-shadow-[2px_2px_0px_#111827] truncate mt-0.5">
              🎡 GLOBAL VILLAGE CARNAVAL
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

        {/* Top Player-Count Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-2 bg-white dark:bg-[#162033] border-b-2 border-[#111827] dark:border-[#334155]">
          {[
            { id: '1p' as const, label: '1P · SOLO', sub: '2 Games', color: 'bg-[#FBBF24] text-[#111827]' },
            { id: '2p' as const, label: '2P · DUEL', sub: '2 Games', color: 'bg-[#06B6D4] text-[#111827]' },
            { id: '3p' as const, label: '3P · CROWN', sub: '2 Games', color: 'bg-[#EC4899] text-white' },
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
                <span className="font-mono text-[9px] font-bold opacity-85 mt-0.5">{tab.sub}</span>
              </button>
            );
          })}
        </div>

        {/* Sub-Game Picker Pills + Active Game Cabinet */}
        <div className="p-3 space-y-2.5">
          {activeTab === '1p' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSoloKind('bricks')}
                  className={`py-2 px-3 rounded-xl border-2 border-[#111827] font-display font-black text-xs min-h-[42px] transition-all ${
                    soloKind === 'bricks'
                      ? 'bg-[#111827] text-[#FDE047] shadow-[2px_2px_0px_#F59E0B]'
                      : 'bg-white dark:bg-[#162033] text-[#111827] dark:text-white'
                  }`}
                >
                  🧱 Brick Blaster
                </button>
                <button
                  type="button"
                  onClick={() => setSoloKind('catch')}
                  className={`py-2 px-3 rounded-xl border-2 border-[#111827] font-display font-black text-xs min-h-[42px] transition-all ${
                    soloKind === 'catch'
                      ? 'bg-[#111827] text-[#FDE047] shadow-[2px_2px_0px_#F59E0B]'
                      : 'bg-white dark:bg-[#162033] text-[#111827] dark:text-white'
                  }`}
                >
                  🌯 Shawarma Rush
                </button>
              </div>
              <SoloArcadeGames
                gameKind={soloKind}
                accentColor="#FBBF24"
                onAwardPoints={onAwardPoints}
                onPlaySfx={onPlaySfx}
              />
            </>
          )}

          {activeTab === '2p' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTwoPKind('hockey')}
                  className={`py-2 px-3 rounded-xl border-2 border-[#111827] font-display font-black text-xs min-h-[42px] transition-all ${
                    twoPKind === 'hockey'
                      ? 'bg-[#111827] text-[#38BDF8] shadow-[2px_2px_0px_#06B6D4]'
                      : 'bg-white dark:bg-[#162033] text-[#111827] dark:text-white'
                  }`}
                >
                  🏒 Neon Air Hockey
                </button>
                <button
                  type="button"
                  onClick={() => setTwoPKind('pong')}
                  className={`py-2 px-3 rounded-xl border-2 border-[#111827] font-display font-black text-xs min-h-[42px] transition-all ${
                    twoPKind === 'pong'
                      ? 'bg-[#111827] text-[#38BDF8] shadow-[2px_2px_0px_#06B6D4]'
                      : 'bg-white dark:bg-[#162033] text-[#111827] dark:text-white'
                  }`}
                >
                  🏓 Turbo Curve Pong
                </button>
              </div>
              <TwoPlayerArcadeGames
                gameKind={twoPKind}
                localProfile={localProfile}
                livePlayers={livePlayers}
                multiplayerClient={multiplayerClient}
                incomingEvent={incomingEvent}
                matchId={twoPMatchId}
                hostId={twoPHostId}
                remotePlayer={twoPRemote}
                subMode={twoPSubMode}
                onSubModeChange={setTwoPSubMode}
                onBroadcastInvite={broadcastTwoPInvite}
                onAwardPoints={onAwardPoints}
                onPlaySfx={onPlaySfx}
              />
            </>
          )}

          {activeTab === '3p' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setThreePKind('trigoal')}
                  className={`py-2 px-3 rounded-xl border-2 border-[#111827] font-display font-black text-xs min-h-[42px] transition-all ${
                    threePKind === 'trigoal'
                      ? 'bg-[#111827] text-[#F472B6] shadow-[2px_2px_0px_#EC4899]'
                      : 'bg-white dark:bg-[#162033] text-[#111827] dark:text-white'
                  }`}
                >
                  ⚽ 3-Way Air Striker
                </button>
                <button
                  type="button"
                  onClick={() => setThreePKind('jumpclub')}
                  className={`py-2 px-3 rounded-xl border-2 border-[#111827] font-display font-black text-xs min-h-[42px] transition-all ${
                    threePKind === 'jumpclub'
                      ? 'bg-[#111827] text-[#F472B6] shadow-[2px_2px_0px_#EC4899]'
                      : 'bg-white dark:bg-[#162033] text-[#111827] dark:text-white'
                  }`}
                >
                  🚧 Neon Jump Club
                </button>
              </div>
              <ThreePlayerArcadeGames
                gameKind={threePKind}
                localProfile={localProfile}
                multiplayerClient={multiplayerClient}
                incomingEvent={incomingEvent}
                matchId={threePMatchId}
                hostId={threePHostId}
                seats={threePSeats}
                onSeatsChange={setThreePSeats}
                onHostChange={setThreePHostId}
                onBroadcastInvite={broadcastThreePInvite}
                onAwardPoints={onAwardPoints}
                onPlaySfx={onPlaySfx}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
};
