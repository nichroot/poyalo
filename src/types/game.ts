export type CollectibleType = 'pearl' | 'dallah' | 'date' | 'falcon' | 'lantern' | 'coin';

export interface CollectibleItem {
  id: string;
  type: CollectibleType;
  name: string;
  points: number;
  x: number;
  y: number;
  z: number;
  emoji: string;
  color: string;
  culturalFact: string;
  collected: boolean;
}

export type RoleplayAction = 'idle' | 'wave' | 'sit' | 'dance';

export type MultiplayerConnectionMode =
  | 'connecting'
  | 'live-ws'
  | 'local-tabs'
  | 'solo-offline';

export interface RoleplayProfile {
  id: string;
  displayName: string;
  role: string;
  avatarColor: string;
}

export interface RemotePlayer {
  id: string;
  displayName: string;
  role?: string;
  avatarColor: string;
  customVariant?: 'aadhu' | 'momo' | 'senju';
  action?: RoleplayAction;
  scale?: number;
  isNpc?: boolean;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  currentEmote?: string;
  emoteExpiresAt?: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  role?: string;
  avatarColor: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface PlayerStats {
  score: number;
  pearlsCollected: number;
  totalPearls: number;
  itemsUnlocked: string[]; // ids
  districtRank: string;
}

export type TravelEmote = 'Hello! 👋' | 'Let\'s Go! 🚀' | 'Photo Spot! 📸' | 'Follow Me! 🗺️' | 'Marhaba! 👋' | 'Yalla! 🚀' | 'Karak Tea? ☕';

export type MinigameMode = '1p' | '2p' | '3p';

export interface MinigameNetworkEvent {
  type: 'mg_lobby' | 'mg_start' | 'mg_progress' | 'mg_round' | 'mg_answer' | 'mg_finish' | 'mg_leave';
  gameMode: '2p' | '3p';
  matchId: string;
  senderId: string;
  senderName: string;
  avatarColor: string;
  payload?: Record<string, unknown>;
  timestamp: number;
}
