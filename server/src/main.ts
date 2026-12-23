import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { applyAction, GameError, type Action } from '@mm/game-core';
import { createRoom, joinRoom, startGame, scheduleBots, viewFor, rooms, type Room } from './rooms';

const PORT = Number(process.env.PORT ?? 8080);
// Resolve from this file's location, not process.cwd(): `npm run start
// --workspace server` runs with cwd = server/, which would look for
// server/client/dist. Relative STATIC_DIR values are also repo-relative.
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const STATIC_DIR = process.env.STATIC_DIR
  ? path.resolve(PROJECT_ROOT, process.env.STATIC_DIR)
  : path.resolve(PROJECT_ROOT, 'client/dist');
const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

// socketId -> { room, playerId }
const connections = new Map<WebSocket, { roomCode: string; playerId: string }>();

function send(ws: WebSocket, obj: unknown) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function sendError(ws: WebSocket, message: string) { send(ws, { type: 'error', message }); }
function broadcast(room: Room) {
  for (const [ws, conn] of connections) {
    if (conn.roomCode === room.code) send(ws, { type: 'state', view: viewFor(room, conn.playerId) });
  }
}
function lobbyBroadcast(room: Room) { broadcast(room); }

const server = http.createServer((req, res) => {
  if (req.url === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); return; }
  let urlPath: string;
  try { urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]); } catch { res.writeHead(400); res.end('Bad request'); return; }
  let file = path.join(STATIC_DIR, urlPath === '/' ? 'index.html' : urlPath);
  const rel = path.relative(STATIC_DIR, file);
  if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(STATIC_DIR, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const wss = new WebSocketServer({ server });
wss.on('connection', (ws) => {
  let playerId = ''; let name = '';
  ws.on('message', (raw) => {
    let msg: any;
    try { msg = JSON.parse(raw.toString()); } catch { return sendError(ws, 'Invalid JSON'); }
    try {
      if (msg.type === 'hello') { playerId = msg.playerId; name = msg.name ?? 'Player'; return; }
      if (msg.type === 'create') {
        if (!playerId) throw new GameError('Send hello first');
        const room = createRoom(playerId, name || 'Host', { rewards: !!msg.rewards, bots: Number(msg.bots ?? 0) });
        connections.set(ws, { roomCode: room.code, playerId });
        send(ws, { type: 'joined', room: room.code, playerId });
        lobbyBroadcast(room); return;
      }
      if (msg.type === 'join') {
        if (!playerId) throw new GameError('Send hello first');
        const room = joinRoom(msg.code, playerId, name || 'Player');
        connections.set(ws, { roomCode: room.code, playerId });
        send(ws, { type: 'joined', room: room.code, playerId });
        lobbyBroadcast(room); return;
      }
      const conn = connections.get(ws);
      if (!conn) throw new GameError('Join or create a room first');
      const room = rooms.get(conn.roomCode);
      if (!room) throw new GameError('Room no longer exists');
      if (msg.type === 'start') {
        if (conn.playerId !== room.hostId) throw new GameError('Only the host can start the game');
        startGame(room);
        broadcast(room); scheduleBots(room, broadcast); return;
      }
      if (msg.type === 'action') {
        if (!room.game) throw new GameError('Game has not started');
        applyAction(room.game, conn.playerId, msg.action as Action);
        broadcast(room); scheduleBots(room, broadcast); return;
      }
      if (msg.type === 'leave') {
        connections.delete(ws);
        if (!room.game) {
          room.seats = room.seats.filter(s => s.id !== conn.playerId);
          if (room.hostId === conn.playerId) room.hostId = room.seats[0]?.id ?? '';
          if (room.seats.length === 0) rooms.delete(room.code); else lobbyBroadcast(room);
        }
        return;
      }
      sendError(ws, `Unknown message type: ${msg.type}`);
    } catch (e) {
      sendError(ws, e instanceof Error ? e.message : String(e));
    }
  });
  ws.on('close', () => {
    const conn = connections.get(ws); connections.delete(ws);
    if (!conn) return;
    const room = rooms.get(conn.roomCode);
    if (room && !room.game) {
      room.seats = room.seats.filter(s => s.id !== conn.playerId);
      if (room.hostId === conn.playerId) room.hostId = room.seats[0]?.id ?? '';
      if (room.seats.length === 0) rooms.delete(room.code); else lobbyBroadcast(room);
    }
  });
});

server.listen(PORT, () => console.log(`Monster Maker listening on :${PORT} (static: ${STATIC_DIR})`));
