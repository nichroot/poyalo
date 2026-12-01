import {
  ChatMessage,
  MinigameNetworkEvent,
  MultiplayerConnectionMode,
  RemotePlayer,
  RoleplayAction,
  RoleplayProfile,
} from '../types/game';

const PROFILE_STORAGE_KEY = 'poyalo_rp_profile';
const ROOM_STORAGE_KEY = 'poyalo_rp_room';
const WS_URL_STORAGE_KEY = 'poyalo_ws_url';
const TAB_ID_SESSION_KEY = 'poyalo_tab_player_id';

export const DEFAULT_MULTIPLAYER_WS_URL = 'wss://poyalo-multiplayer.poyalo.workers.dev';

const JACKET_PALETTE = [
  '#1B3FFF',
  '#FF5722',
  '#10B981',
  '#EC4899',
  '#F59E0B',
  '#8B5CF6',
] as const;

export const ROLEPLAY_ROLES = [
  '🧭 Explorer',
  '📸 Street Photog',
  '☕ Karak Vendor',
  '🐪 Caravan Guide',
  '📖 Historian',
  '🎨 Comic Artist',
] as const;

export { JACKET_PALETTE };

export function sanitizeRoomCode(raw: string | null | undefined): string {
  const cleaned = (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 24);
  return cleaned || 'plaza';
}

export function sanitizeWsUrl(raw: string | null | undefined): string {
  const trimmed = (raw || '')
    .trim()
    .replace(/^https:\/\//i, 'wss://')
    .replace(/^http:\/\//i, 'ws://');
  if (!trimmed) return '';
  if (/^wss?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed)) {
    return trimmed.replace(/\/+$/, '');
  }
  return '';
}

export function getTabPlayerId(): string {
  try {
    const existing = sessionStorage.getItem(TAB_ID_SESSION_KEY);
    if (existing) return existing;
    const created = `plr_${Math.random().toString(36).slice(2, 9)}`;
    sessionStorage.setItem(TAB_ID_SESSION_KEY, created);
    return created;
  } catch {
    return `plr_${Math.random().toString(36).slice(2, 9)}`;
  }
}

export function loadRoleplayProfile(): RoleplayProfile {
  const tabId = getTabPlayerId();
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        id: tabId,
        displayName:
          typeof parsed.displayName === 'string' && parsed.displayName.trim()
            ? parsed.displayName.trim().slice(0, 20)
            : `Traveler-${tabId.slice(-3).toUpperCase()}`,
        role:
          typeof parsed.role === 'string' && parsed.role.trim()
            ? parsed.role.trim().slice(0, 22)
            : ROLEPLAY_ROLES[0],
        avatarColor:
          typeof parsed.avatarColor === 'string' &&
          /^#[0-9A-Fa-f]{6}$/.test(parsed.avatarColor)
            ? parsed.avatarColor
            : '#1B3FFF',
      };
    }
  } catch {
    // fallback below
  }
  return {
    id: tabId,
    displayName: `Traveler-${tabId.slice(-3).toUpperCase()}`,
    role: ROLEPLAY_ROLES[0],
    avatarColor: '#1B3FFF',
  };
}

export function saveRoleplayProfile(profile: RoleplayProfile): void {
  try {
    localStorage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({
        displayName: profile.displayName.slice(0, 20),
        role: profile.role.slice(0, 22),
        avatarColor: profile.avatarColor,
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function getInitialRoomCode(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('room');
    if (fromQuery) {
      const cleaned = sanitizeRoomCode(fromQuery);
      localStorage.setItem(ROOM_STORAGE_KEY, cleaned);
      return cleaned;
    }
    const saved = localStorage.getItem(ROOM_STORAGE_KEY);
    if (saved) return sanitizeRoomCode(saved);
  } catch {
    // ignore
  }
  return 'plaza';
}

export function saveRoomCode(room: string): string {
  const cleaned = sanitizeRoomCode(room);
  try {
    localStorage.setItem(ROOM_STORAGE_KEY, cleaned);
  } catch {
    // ignore
  }
  return cleaned;
}

export function getConfiguredWsUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = sanitizeWsUrl(params.get('ws'));
    if (fromQuery) {
      localStorage.setItem(WS_URL_STORAGE_KEY, fromQuery);
      return fromQuery;
    }
    const saved = sanitizeWsUrl(localStorage.getItem(WS_URL_STORAGE_KEY));
    if (saved) return saved;
  } catch {
    // ignore
  }
  const envUrl = (import.meta as any).env?.VITE_MULTIPLAYER_WS_URL as string | undefined;
  return sanitizeWsUrl(envUrl) || DEFAULT_MULTIPLAYER_WS_URL;
}

export function saveConfiguredWsUrl(url: string): string {
  const cleaned = sanitizeWsUrl(url);
  try {
    if (cleaned) localStorage.setItem(WS_URL_STORAGE_KEY, cleaned);
    else localStorage.removeItem(WS_URL_STORAGE_KEY);
  } catch {
    // ignore
  }
  return cleaned;
}

export interface MultiplayerCallbacks {
  onModeChange: (mode: MultiplayerConnectionMode, detail?: string) => void;
  onPlayersChange: (players: RemotePlayer[]) => void;
  onChatMessage: (message: ChatMessage) => void;
  onMinigameEvent?: (event: MinigameNetworkEvent) => void;
}

export interface OutgoingPlayerState {
  x: number;
  y: number;
  z: number;
  rotationY: number;
  action: RoleplayAction;
  currentEmote?: string;
  emoteExpiresAt?: number;
}

/**
 * Dual-transport multiplayer coordinator:
 * - Connects to a live WebSocket relay when a server URL is configured and online.
 * - Seamlessly falls back to BroadcastChannel for instant local multi-tab RP & testing.
 */
export class MultiplayerClient {
  private callbacks: MultiplayerCallbacks;
  private profile: RoleplayProfile;
  private room: string;
  private wsUrl: string;
  private ws: WebSocket | null = null;
  private bc: BroadcastChannel | null = null;
  private players = new Map<string, RemotePlayer>();
  private lastState: OutgoingPlayerState = {
    x: 0,
    y: 0,
    z: 0,
    rotationY: 0,
    action: 'idle',
  };
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pruneTimer: ReturnType<typeof setInterval> | null = null;
  private lastSeenMap = new Map<string, number>();
  private retryCount = 0;
  private disposed = false;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
    this.profile = loadRoleplayProfile();
    this.room = getInitialRoomCode();
    this.wsUrl = getConfiguredWsUrl();
  }

  public connect(
    profile: RoleplayProfile,
    room: string,
    wsUrl: string,
    initialState?: OutgoingPlayerState
  ): void {
    this.cleanupTransports();
    this.disposed = false;
    this.profile = profile;
    this.room = sanitizeRoomCode(room);
    this.wsUrl = sanitizeWsUrl(wsUrl);
    if (initialState) this.lastState = initialState;
    this.players.clear();
    this.lastSeenMap.clear();
    this.emitPlayers();

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.startBroadcastChannel('solo-offline');
      return;
    }

    if (this.wsUrl) {
      this.connectWebSocket();
    } else {
      this.startBroadcastChannel('local-tabs');
    }
  }

  private connectWebSocket(): void {
    if (this.disposed || !this.wsUrl) return;
    this.callbacks.onModeChange('connecting');

    // Warm up sleeping free-tier servers (Render/Azure) cleanly on first attempt
    if (this.retryCount === 0 && typeof fetch === 'function') {
      const httpBase = this.wsUrl.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
      fetch(`${httpBase}/health`, { mode: 'cors' }).catch(() => {});
    }

    try {
      const separator = this.wsUrl.includes('?') ? '&' : '?';
      const socket = new WebSocket(`${this.wsUrl}${separator}room=${encodeURIComponent(this.room)}`);
      this.ws = socket;

      socket.onopen = () => {
        if (this.disposed || this.ws !== socket) return;
        this.retryCount = 0;
        if (this.pruneTimer) {
          clearInterval(this.pruneTimer);
          this.pruneTimer = null;
        }
        if (this.bc) {
          this.postLocal({ type: 'leave', senderId: this.profile.id });
          try {
            this.bc.close();
          } catch {
            // ignore
          }
          this.bc = null;
        }
        this.callbacks.onModeChange('live-ws');
        socket.send(
          JSON.stringify({
            type: 'join',
            ...this.profile,
            ...this.lastState,
          })
        );
      };

      socket.onmessage = (evt) => {
        if (this.disposed) return;
        try {
          const msg = JSON.parse(evt.data);
          this.handleServerMessage(msg);
        } catch {
          // ignore malformed frames
        }
      };

      socket.onclose = () => {
        if (this.disposed || this.ws !== socket) return;
        this.ws = null;
        this.scheduleReconnect();
      };

      socket.onerror = () => {
        // onclose handles fallback & retry cleanly
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.callbacks.onModeChange('solo-offline');
      return;
    }

    this.retryCount += 1;
    // Start local tab sync immediately while server reconnects in the background
    if (!this.bc) {
      this.startBroadcastChannel(this.retryCount >= 3 ? 'local-tabs' : 'connecting');
    }

    const delay = Math.min(6000, 1500 * Math.pow(1.4, Math.min(this.retryCount, 4)));
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (!this.disposed && this.wsUrl) {
        this.connectWebSocket();
      }
    }, delay);
  }

  private startBroadcastChannel(mode: MultiplayerConnectionMode): void {
    this.callbacks.onModeChange(mode);
    if (typeof BroadcastChannel === 'undefined') return;

    try {
      const channel = new BroadcastChannel(`poyalo_vg_world_${this.room}`);
      this.bc = channel;

      channel.onmessage = (evt) => {
        const msg = evt.data;
        if (!msg || msg.senderId === this.profile.id) return;

        if (msg.type === 'hello' || msg.type === 'state') {
          this.upsertPlayer(msg.player);
          if (msg.type === 'hello') {
            this.postLocal({
              type: 'state',
              senderId: this.profile.id,
              player: this.buildLocalPlayerPayload(),
            });
          }
        } else if (msg.type === 'leave') {
          this.players.delete(msg.senderId);
          this.lastSeenMap.delete(msg.senderId);
          this.emitPlayers();
        } else if (msg.type === 'chat' && msg.message) {
          this.callbacks.onChatMessage(msg.message);
        } else if (msg.type === 'minigame' && msg.event) {
          this.callbacks.onMinigameEvent?.(msg.event as MinigameNetworkEvent);
        }
      };

      // Introduce ourselves to any open tabs in the same room
      this.postLocal({
        type: 'hello',
        senderId: this.profile.id,
        player: this.buildLocalPlayerPayload(),
      });

      // Prune stale closed tabs after 9s without updates
      this.pruneTimer = setInterval(() => {
        const cutoff = Date.now() - 9000;
        let changed = false;
        for (const [id, seenAt] of this.lastSeenMap.entries()) {
          if (seenAt < cutoff) {
            this.players.delete(id);
            this.lastSeenMap.delete(id);
            changed = true;
          }
        }
        if (changed) this.emitPlayers();
      }, 3000);
    } catch {
      // BroadcastChannel blocked or unsupported
    }
  }

  private handleServerMessage(msg: any): void {
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'snapshot' && Array.isArray(msg.players)) {
      this.players.clear();
      this.lastSeenMap.clear();
      for (const p of msg.players) {
        if (p && p.id && p.id !== this.profile.id) {
          this.players.set(p.id, { ...p, isNpc: false });
          this.lastSeenMap.set(p.id, Date.now());
        }
      }
      this.emitPlayers();
      return;
    }

    if ((msg.type === 'player_joined' || msg.type === 'player_state') && msg.player) {
      const p: RemotePlayer = msg.player;
      if (p.id && p.id !== this.profile.id) {
        const isNew = !this.players.has(p.id);
        this.upsertPlayer(p);
        if (msg.type === 'player_joined' && isNew) {
          this.callbacks.onChatMessage({
            id: `sys_${Date.now()}_${p.id}`,
            senderId: 'system',
            senderName: p.displayName,
            avatarColor: p.avatarColor,
            text: `${p.displayName} (${p.role || 'Explorer'}) joined #${this.room}!`,
            timestamp: Date.now(),
            isSystem: true,
          });
        }
      }
      return;
    }

    if (msg.type === 'player_left' && msg.id) {
      const leaving = this.players.get(msg.id);
      if (leaving) {
        this.players.delete(msg.id);
        this.lastSeenMap.delete(msg.id);
        this.emitPlayers();
      }
      return;
    }

    if (msg.type === 'chat' && msg.message) {
      const chat: ChatMessage = msg.message;
      const target = this.players.get(chat.senderId);
      if (target) {
        target.currentEmote = chat.text;
        target.emoteExpiresAt = Date.now() + 5500;
        this.emitPlayers();
      }
      this.callbacks.onChatMessage(chat);
      return;
    }

    if (msg.type === 'minigame' && msg.event) {
      this.callbacks.onMinigameEvent?.(msg.event as MinigameNetworkEvent);
      return;
    }

    if (msg.type === 'error' && msg.message) {
      this.callbacks.onModeChange('local-tabs', String(msg.message));
    }
  }

  private upsertPlayer(p: RemotePlayer): void {
    if (!p?.id || p.id === this.profile.id) return;
    this.players.set(p.id, { ...p, isNpc: false });
    this.lastSeenMap.set(p.id, Date.now());
    this.emitPlayers();
  }

  private buildLocalPlayerPayload(): RemotePlayer {
    return {
      id: this.profile.id,
      displayName: this.profile.displayName,
      role: this.profile.role,
      avatarColor: this.profile.avatarColor,
      ...this.lastState,
      isNpc: false,
    };
  }

  private postLocal(payload: unknown): void {
    if (!this.bc) return;
    try {
      this.bc.postMessage(payload);
    } catch {
      // channel closed
    }
  }

  private emitPlayers(): void {
    this.callbacks.onPlayersChange(Array.from(this.players.values()));
  }

  public updateProfile(profile: RoleplayProfile): void {
    this.profile = profile;
    saveRoleplayProfile(profile);
    this.sendState(this.lastState);
  }

  public sendState(state: OutgoingPlayerState): void {
    this.lastState = state;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'state',
          ...this.profile,
          ...state,
        })
      );
      return;
    }
    if (this.bc) {
      this.postLocal({
        type: 'state',
        senderId: this.profile.id,
        player: this.buildLocalPlayerPayload(),
      });
    }
  }

  public sendChat(text: string): void {
    const cleaned = text.trim().slice(0, 120);
    if (!cleaned) return;

    this.lastState = {
      ...this.lastState,
      currentEmote: cleaned,
      emoteExpiresAt: Date.now() + 5500,
    };

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'chat', text: cleaned }));
      return;
    }

    const message: ChatMessage = {
      id: `loc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: this.profile.id,
      senderName: this.profile.displayName,
      role: this.profile.role,
      avatarColor: this.profile.avatarColor,
      text: cleaned,
      timestamp: Date.now(),
    };
    this.callbacks.onChatMessage(message);
    if (this.bc) {
      this.postLocal({ type: 'chat', senderId: this.profile.id, message });
      this.postLocal({
        type: 'state',
        senderId: this.profile.id,
        player: this.buildLocalPlayerPayload(),
      });
    }
  }

  public sendMinigameEvent(
    ev: Omit<MinigameNetworkEvent, 'senderId' | 'senderName' | 'avatarColor' | 'timestamp'>
  ): void {
    const fullEvent: MinigameNetworkEvent = {
      ...ev,
      senderId: this.profile.id,
      senderName: this.profile.displayName,
      avatarColor: this.profile.avatarColor,
      timestamp: Date.now(),
    };

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'minigame', event: fullEvent }));
      return;
    }

    if (this.bc) {
      this.postLocal({ type: 'minigame', senderId: this.profile.id, event: fullEvent });
    }
  }

  private cleanupTransports(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pruneTimer) {
      clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    if (this.bc) {
      this.postLocal({ type: 'leave', senderId: this.profile.id });
      try {
        this.bc.close();
      } catch {
        // ignore
      }
      this.bc = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.cleanupTransports();
    this.players.clear();
  }
}
