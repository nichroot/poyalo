import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';

const PORT = Number(process.env.PORT || 8080);
const MAX_ROOM_PLAYERS = Number(process.env.MAX_ROOM_PLAYERS || 40);

/** @typedef {{ id: string; room: string; displayName: string; role: string; avatarColor: string; action: string; x: number; y: number; z: number; rotationY: number; currentEmote?: string; emoteExpiresAt?: number; ws: WebSocket; isAlive: boolean }} PlayerConn */

/** @type {Map<string, Map<string, PlayerConn>>} */
const rooms = new Map();

function cleanStr(val, maxLen, fallback = '') {
  if (typeof val !== 'string') return fallback;
  return val.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen) || fallback;
}

function cleanColor(val) {
  return typeof val === 'string' && /^#[0-9A-Fa-f]{6}$/.test(val) ? val : '#1B3FFF';
}

function cleanAction(val) {
  return val === 'wave' || val === 'sit' || val === 'dance' ? val : 'idle';
}

function cleanRoom(val) {
  const cleaned = cleanStr(val, 24, 'plaza').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return cleaned || 'plaza';
}

function num(val, min, max, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function serializePlayer(p) {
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
    emoteExpiresAt: p.emoteExpiresAt
  };
}

function broadcastRoom(roomId, payload, exceptId) {
  const room = rooms.get(roomId);
  if (!room) return;
  const raw = JSON.stringify(payload);
  for (const [id, client] of room.entries()) {
    if (id !== exceptId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(raw);
    }
  }
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.url === '/health' || req.url === '/') {
    let totalPlayers = 0;
    for (const r of rooms.values()) totalPlayers += r.size;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'poyalo-vg-multiplayer', rooms: rooms.size, players: totalPlayers }));
    return;
  }
  res.writeHead(404);
  res.end('Not found');
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws, req) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const roomId = cleanRoom(url.searchParams.get('room'));
  /** @type {PlayerConn | null} */
  let current = null;

  ws.on('pong', () => {
    if (current) current.isAlive = true;
  });

  ws.on('message', (data) => {
    if (data.length > 2048) return; // guard oversized payloads
    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'join') {
      const id = cleanStr(msg.id, 40, '');
      if (!id) return;

      if (!rooms.has(roomId)) rooms.set(roomId, new Map());
      const room = rooms.get(roomId);

      if (room.size >= MAX_ROOM_PLAYERS && !room.has(id)) {
        ws.send(JSON.stringify({ type: 'error', message: 'Room is full, try another room code!' }));
        ws.close(1008, 'Room full');
        return;
      }

      current = {
        id,
        room: roomId,
        displayName: cleanStr(msg.displayName, 20, 'Traveler'),
        role: cleanStr(msg.role, 22, 'Explorer'),
        avatarColor: cleanColor(msg.avatarColor),
        action: cleanAction(msg.action),
        x: num(msg.x, -130, 130, 0),
        y: num(msg.y, -5, 120, 0),
        z: num(msg.z, -140, 140, 0),
        rotationY: num(msg.rotationY, -Math.PI * 4, Math.PI * 4, 0),
        ws,
        isAlive: true
      };

      room.set(id, current);

      // Send current snapshot of other players to joiner
      const snapshot = [];
      for (const [otherId, p] of room.entries()) {
        if (otherId !== id) snapshot.push(serializePlayer(p));
      }
      ws.send(JSON.stringify({ type: 'snapshot', room: roomId, players: snapshot }));

      // Announce arrival to room
      broadcastRoom(roomId, { type: 'player_joined', player: serializePlayer(current) }, id);
      return;
    }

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

      broadcastRoom(current.room, { type: 'player_state', player: serializePlayer(current) }, current.id);
      return;
    }

    if (msg.type === 'chat') {
      const text = cleanStr(msg.text, 120);
      if (!text) return;
      current.currentEmote = text;
      current.emoteExpiresAt = Date.now() + 5500;

      broadcastRoom(current.room, {
        type: 'chat',
        message: {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          senderId: current.id,
          senderName: current.displayName,
          role: current.role,
          avatarColor: current.avatarColor,
          text,
          timestamp: Date.now()
        }
      });
    }
  });

  ws.on('close', () => {
    if (!current) return;
    const room = rooms.get(current.room);
    if (room) {
      room.delete(current.id);
      if (room.size === 0) {
        rooms.delete(current.room);
      } else {
        broadcastRoom(current.room, { type: 'player_left', id: current.id }, current.id);
      }
    }
    current = null;
  });
});

// Ping heartbeat to purge silent mobile disconnects every 25s
const heartbeat = setInterval(() => {
  for (const [roomId, room] of rooms.entries()) {
    for (const [id, client] of room.entries()) {
      if (!client.isAlive) {
        client.ws.terminate();
        room.delete(id);
        broadcastRoom(roomId, { type: 'player_left', id }, id);
        continue;
      }
      client.isAlive = false;
      client.ws.ping();
    }
    if (room.size === 0) rooms.delete(roomId);
  }
}, 25000);

wss.on('close', () => clearInterval(heartbeat));

server.listen(PORT, () => {
  console.log(`[POYALO Multiplayer] Listening on port ${PORT}`);
});
