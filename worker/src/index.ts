import { DurableObject } from 'cloudflare:workers';

export interface Env {
  WORLD_ROOM: DurableObjectNamespace<WorldRoom>;
}

interface PlayerAttachment {
  id: string;
  room: string;
  displayName: string;
  role: string;
  avatarColor: string;
  action: 'idle' | 'wave' | 'sit' | 'dance';
  x: number;
  y: number;
  z: number;
  rotationY: number;
  currentEmote?: string;
  emoteExpiresAt?: number;
}

const MAX_ROOM_PLAYERS = 40;

function cleanStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen) || fallback;
}

function cleanColor(val: unknown): string {
  return typeof val === 'string' && /^#[0-9A-Fa-f]{6}$/.test(val) ? val : '#1B3FFF';
}

function cleanAction(val: unknown): PlayerAttachment['action'] {
  return val === 'wave' || val === 'sit' || val === 'dance' ? val : 'idle';
}

function cleanRoom(val: string | null): string {
  const cleaned = cleanStr(val, 24, 'plaza').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return cleaned || 'plaza';
}

function num(val: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function serializePlayer(p: PlayerAttachment) {
  return {
    id: p.id,
    displayName: p.displayName,
    role: p.role,
    avatarColor: p.avatarColor,
    action: p.action,
    x: p.x,
    y: p.y,
    z: p.z,
    rotationY: p.rotationY,
    currentEmote: p.emoteExpiresAt && p.emoteExpiresAt > Date.now() ? p.currentEmote : undefined,
    emoteExpiresAt: p.emoteExpiresAt,
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const roomId = cleanRoom(url.searchParams.get('room'));
      const id = env.WORLD_ROOM.idFromName(roomId);
      const stub = env.WORLD_ROOM.get(id);
      return stub.fetch(request);
    }

    if (url.pathname === '/health' || url.pathname === '/') {
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'poyalo-vg-worker',
          runtime: 'cloudflare-durable-objects',
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
        }
      );
    }

    return new Response('Not found', { status: 404 });
  },
};

export class WorldRoom extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  private getAttachment(ws: WebSocket): PlayerAttachment | null {
    try {
      const att = ws.deserializeAttachment();
      if (att && typeof att === 'object' && typeof (att as PlayerAttachment).id === 'string') {
        return att as PlayerAttachment;
      }
    } catch {
      // ignore uninitialized socket
    }
    return null;
  }

  private broadcast(payload: unknown, exceptWs?: WebSocket): void {
    const raw = JSON.stringify(payload);
    for (const sock of this.ctx.getWebSockets()) {
      if (sock !== exceptWs) {
        try {
          sock.send(raw);
        } catch {
          // stale socket ignored
        }
      }
    }
  }

  async webSocketMessage(ws: WebSocket, rawMessage: string | ArrayBuffer): Promise<void> {
    const textMsg = typeof rawMessage === 'string' ? rawMessage : new TextDecoder().decode(rawMessage);
    if (textMsg.length > 2048) return;

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(textMsg);
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'join') {
      const id = cleanStr(msg.id, 40, '');
      if (!id) return;

      const sockets = this.ctx.getWebSockets();
      if (sockets.length > MAX_ROOM_PLAYERS) {
        ws.send(JSON.stringify({ type: 'error', message: 'Room is full, try another room code!' }));
        ws.close(1008, 'Room full');
        return;
      }

      const player: PlayerAttachment = {
        id,
        room: 'room',
        displayName: cleanStr(msg.displayName, 20, 'Traveler'),
        role: cleanStr(msg.role, 22, 'Explorer'),
        avatarColor: cleanColor(msg.avatarColor),
        action: cleanAction(msg.action),
        x: num(msg.x, -130, 130, 0),
        y: num(msg.y, -5, 120, 0),
        z: num(msg.z, -140, 140, 0),
        rotationY: num(msg.rotationY, -Math.PI * 4, Math.PI * 4, 0),
      };

      ws.serializeAttachment(player);

      const snapshot: ReturnType<typeof serializePlayer>[] = [];
      for (const other of sockets) {
        if (other === ws) continue;
        const att = this.getAttachment(other);
        if (att && att.id !== id) snapshot.push(serializePlayer(att));
      }

      ws.send(JSON.stringify({ type: 'snapshot', players: snapshot }));
      this.broadcast({ type: 'player_joined', player: serializePlayer(player) }, ws);
      return;
    }

    const current = this.getAttachment(ws);
    if (!current) return;

    if (msg.type === 'state') {
      current.x = num(msg.x, -130, 130, current.x);
      current.y = num(msg.y, -5, 120, current.y);
      current.z = num(msg.z, -140, 140, current.z);
      current.rotationY = num(msg.rotationY, -Math.PI * 4, Math.PI * 4, current.rotationY);
      if (msg.action) current.action = cleanAction(msg.action);
      if (msg.displayName) current.displayName = cleanStr(msg.displayName, 20, current.displayName);
      if (msg.role) current.role = cleanStr(msg.role, 22, current.role);
      if (msg.avatarColor) current.avatarColor = cleanColor(msg.avatarColor);
      if (typeof msg.currentEmote === 'string' && msg.currentEmote.trim()) {
        current.currentEmote = cleanStr(msg.currentEmote, 90);
        current.emoteExpiresAt = Date.now() + 5500;
      }

      ws.serializeAttachment(current);
      this.broadcast({ type: 'player_state', player: serializePlayer(current) }, ws);
      return;
    }

    if (msg.type === 'chat') {
      const text = cleanStr(msg.text, 120);
      if (!text) return;
      current.currentEmote = text;
      current.emoteExpiresAt = Date.now() + 5500;
      ws.serializeAttachment(current);

      this.broadcast({
        type: 'chat',
        message: {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          senderId: current.id,
          senderName: current.displayName,
          role: current.role,
          avatarColor: current.avatarColor,
          text,
          timestamp: Date.now(),
        },
      });
      return;
    }

    if (msg.type === 'minigame' && msg.event && typeof msg.event === 'object') {
      const ev = msg.event as Record<string, unknown>;
      const evType = cleanStr(ev.type, 24, '');
      const gameMode = ev.gameMode === '2p' || ev.gameMode === '3p' ? ev.gameMode : '';
      const matchId = cleanStr(ev.matchId, 40, '');
      if (!evType || !gameMode || !matchId) return;

      const safePayload =
        ev.payload && typeof ev.payload === 'object' && !Array.isArray(ev.payload)
          ? ev.payload
          : {};

      this.broadcast(
        {
          type: 'minigame',
          event: {
            type: evType,
            gameMode,
            matchId,
            senderId: current.id,
            senderName: current.displayName,
            avatarColor: current.avatarColor,
            payload: safePayload,
            timestamp: Date.now(),
          },
        },
        ws
      );
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    const current = this.getAttachment(ws);
    if (current) {
      this.broadcast({ type: 'player_left', id: current.id }, ws);
    }
    try {
      ws.close(code, reason);
    } catch {
      // socket already closing
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    const current = this.getAttachment(ws);
    if (current) {
      this.broadcast({ type: 'player_left', id: current.id }, ws);
    }
  }
}
