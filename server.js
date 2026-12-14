import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

const SPAWN_POINTS = [
  { x: 60, z: 30 },
  { x: 60, z: -135 },
  { x: 96, z: -58 },
  { x: 24, z: -58 },
  { x: 110, z: 70 },
  { x: 18, z: 68 },
  { x: 132, z: -115 },
  { x: -10, z: -110 }
];

const rooms = new Map();
let nextClientId = 1;

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? makeRoomCode() : code;
}

function send(ws, payload) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room, payload, excludeId = null) {
  const raw = JSON.stringify(payload);
  for (const member of room.players.values()) {
    if (member.id !== excludeId && member.ws.readyState === 1) {
      member.ws.send(raw);
    }
  }
}

function serializeRoom(room) {
  return {
    roomCode: room.code,
    inMatch: room.inMatch,
    fillBots: room.fillBots,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      charId: p.charId,
      isHost: p.id === room.hostId,
      alive: p.alive,
      hp: p.hp
    }))
  };
}

function removeClientFromRoom(client) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.players.delete(client.id);
  if (room.players.size === 0) {
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === client.id) {
    const nextHost = room.players.values().next().value;
    if (nextHost) room.hostId = nextHost.id;
  }

  broadcastRoom(room, { type: 'room_update', ...serializeRoom(room) });
  if (room.inMatch) {
    broadcastRoom(room, { type: 'player_left', id: client.id, name: client.name });
  }
}

// HTTP Server (serves built dist/ in production + /health check)
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        ok: true,
        rooms: rooms.size,
        onlinePlayers: Array.from(rooms.values()).reduce((sum, r) => sum + r.players.size, 0)
      })
    );
    return;
  }

  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('KONKAN FRONTLINE WebSocket Server is running. Run "npm run build" to serve production UI, or open Vite dev server.');
    return;
  }

  const safeRel = path.normalize(urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
  let filePath = path.join(DIST_DIR, safeRel);
  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const client = {
    id: `P${nextClientId++}`,
    ws,
    name: 'Soldier',
    charId: 'veer',
    roomCode: null,
    hp: 100,
    alive: true,
    x: 60,
    y: 2,
    z: 28,
    yaw: 0,
    pitch: 0,
    stance: 'stand',
    weaponId: 'vayu'
  };

  send(ws, { type: 'welcome', id: client.id });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'ping') {
      send(ws, { type: 'pong', t: msg.t });
      return;
    }

    if (msg.type === 'create_room') {
      removeClientFromRoom(client);
      client.name = (msg.name || 'Soldier').toString().slice(0, 16);
      client.charId = msg.charId || 'veer';
      const code = makeRoomCode();
      const room = {
        code,
        hostId: client.id,
        inMatch: false,
        fillBots: msg.fillBots !== false,
        isPublic: !!msg.isPublic,
        players: new Map([[client.id, client]])
      };
      rooms.set(code, room);
      client.roomCode = code;
      send(ws, { type: 'room_joined', ...serializeRoom(room) });
      return;
    }

    if (msg.type === 'join_room' || msg.type === 'quick_join') {
      removeClientFromRoom(client);
      client.name = (msg.name || 'Soldier').toString().slice(0, 16);
      client.charId = msg.charId || 'veer';

      let room = null;
      if (msg.type === 'quick_join') {
        for (const r of rooms.values()) {
          if (r.isPublic && !r.inMatch && r.players.size < 16) {
            room = r;
            break;
          }
        }
        if (!room) {
          const code = makeRoomCode();
          room = {
            code,
            hostId: client.id,
            inMatch: false,
            fillBots: true,
            isPublic: true,
            players: new Map()
          };
          rooms.set(code, room);
        }
      } else {
        const code = (msg.roomCode || '').toString().trim().toUpperCase();
        room = rooms.get(code);
        if (!room) {
          send(ws, { type: 'error', message: `Room "${code}" not found.` });
          return;
        }
        if (room.inMatch) {
          send(ws, { type: 'error', message: `Room "${code}" is already in a match.` });
          return;
        }
        if (room.players.size >= 16) {
          send(ws, { type: 'error', message: `Room "${code}" is full.` });
          return;
        }
      }

      room.players.set(client.id, client);
      client.roomCode = room.code;
      send(ws, { type: 'room_joined', ...serializeRoom(room) });
      broadcastRoom(room, { type: 'room_update', ...serializeRoom(room) }, client.id);
      return;
    }

    if (msg.type === 'leave_room') {
      removeClientFromRoom(client);
      send(ws, { type: 'room_left' });
      return;
    }

    const room = client.roomCode ? rooms.get(client.roomCode) : null;
    if (!room) return;

    if (msg.type === 'update_profile') {
      if (msg.name) client.name = msg.name.toString().slice(0, 16);
      if (msg.charId) client.charId = msg.charId;
      if (typeof msg.fillBots === 'boolean' && room.hostId === client.id) {
        room.fillBots = msg.fillBots;
      }
      broadcastRoom(room, { type: 'room_update', ...serializeRoom(room) });
      return;
    }

    if (msg.type === 'start_match') {
      if (room.hostId !== client.id) return;
      room.inMatch = true;
      let idx = 0;
      const spawns = {};
      for (const p of room.players.values()) {
        p.hp = 100;
        p.alive = true;
        const sp = SPAWN_POINTS[idx % SPAWN_POINTS.length];
        spawns[p.id] = { x: sp.x + (idx > 7 ? (idx % 4) * 3 : 0), z: sp.z };
        idx++;
      }
      broadcastRoom(room, {
        type: 'match_start',
        roomCode: room.code,
        hostId: room.hostId,
        fillBots: room.fillBots,
        spawns,
        ...serializeRoom(room)
      });
      return;
    }

    if (msg.type === 'state') {
      client.x = msg.x;
      client.y = msg.y;
      client.z = msg.z;
      client.yaw = msg.yaw;
      client.pitch = msg.pitch;
      client.stance = msg.stance;
      client.weaponId = msg.weaponId;
      client.hp = msg.hp;
      client.alive = msg.alive;
      broadcastRoom(
        room,
        {
          type: 'player_state',
          id: client.id,
          x: msg.x,
          y: msg.y,
          z: msg.z,
          yaw: msg.yaw,
          pitch: msg.pitch,
          stance: msg.stance,
          weaponId: msg.weaponId,
          hp: msg.hp,
          alive: msg.alive
        },
        client.id
      );
      return;
    }

    if (msg.type === 'shoot') {
      broadcastRoom(
        room,
        {
          type: 'remote_shoot',
          id: client.id,
          muzzle: msg.muzzle,
          end: msg.end,
          weaponId: msg.weaponId
        },
        client.id
      );
      return;
    }

    if (msg.type === 'hit') {
      const target = room.players.get(msg.targetId);
      if (!target || !target.alive) return;
      const dmg = Math.max(1, Math.min(180, Number(msg.dmg) || 0));
      send(target.ws, {
        type: 'take_damage',
        dmg,
        attackerId: client.id,
        attackerName: client.name,
        weaponName: msg.weaponName || 'Weapon',
        headshot: !!msg.headshot
      });
      return;
    }

    if (msg.type === 'player_died') {
      client.alive = false;
      client.hp = 0;
      broadcastRoom(room, {
        type: 'player_eliminated',
        victimId: client.id,
        victimName: client.name,
        killerName: msg.killerName || 'Enemy',
        weaponName: msg.weaponName || 'Eliminated'
      });

      const alivePlayers = Array.from(room.players.values()).filter((p) => p.alive);
      if (alivePlayers.length <= 1 && !room.fillBots) {
        room.inMatch = false;
        const winner = alivePlayers[0];
        if (winner) {
          send(winner.ws, { type: 'match_victory' });
        }
      }
      return;
    }

    if (msg.type === 'bot_sync' && room.hostId === client.id) {
      broadcastRoom(room, { type: 'bot_sync', bots: msg.bots }, client.id);
      return;
    }

    if (msg.type === 'bot_damage') {
      const host = room.players.get(room.hostId);
      if (host) {
        send(host.ws, {
          type: 'bot_damage',
          botId: msg.botId,
          dmg: msg.dmg,
          killerName: client.name,
          weaponName: msg.weaponName
        });
      }
      return;
    }

    if (msg.type === 'end_match_reset' && room.hostId === client.id) {
      room.inMatch = false;
      broadcastRoom(room, { type: 'room_update', ...serializeRoom(room) });
    }
  });

  ws.on('close', () => {
    removeClientFromRoom(client);
  });
});

server.listen(PORT, () => {
  console.log(`KONKAN FRONTLINE server listening on http://localhost:${PORT} (WS: /ws)`);
});
