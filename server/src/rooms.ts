import { createGame, applyAction, botAction, GameError, DEFS, TREASURE, type Action, type GameState } from '@mm/game-core';

export interface Seat { id: string; name: string; isBot: boolean; socketId: string | null }
export interface Room {
  code: string; hostId: string; seats: Seat[]; game: GameState | null;
  rewards: boolean; wantBots: number; botTimer: NodeJS.Timeout | null;
}

export const rooms = new Map<string, Room>();

function makeCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do { code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join(''); } while (rooms.has(code));
  return code;
}

export function createRoom(hostId: string, name: string, opts: { rewards?: boolean; bots?: number } = {}): Room {
  const room: Room = {
    code: makeCode(), hostId, seats: [{ id: hostId, name, isBot: false, socketId: hostId }],
    game: null, rewards: !!opts.rewards, wantBots: Math.max(0, Math.min(5, opts.bots ?? 0)), botTimer: null,
  };
  rooms.set(room.code, room);
  return room;
}

export function joinRoom(code: string, playerId: string, name: string): Room {
  const room = rooms.get(code.toUpperCase().trim());
  if (!room) throw new GameError('Room not found');
  if (room.game) throw new GameError('Game already started');
  if (room.seats.length >= 6) throw new GameError('Room is full (6 players max)');
  if (!room.seats.some(s => s.id === playerId)) room.seats.push({ id: playerId, name, isBot: false, socketId: playerId });
  return room;
}

// Fill empty seats with bots so the table reaches at least 2 players and
// the requested bot count, then create the authoritative game.
export function startGame(room: Room): GameState {
  if (room.game) throw new GameError('Game already started');
  if (room.seats.some(s => s.isBot)) throw new GameError('Bots already added');
  const humans = room.seats.filter(s => !s.isBot);
  const total = Math.max(2, humans.length + room.wantBots);
  for (let i = humans.length; i < total; i++) {
    room.seats.push({ id: `bot-${room.code}-${i}`, name: `Bot ${i + 1}`, isBot: true, socketId: null });
  }
  room.game = createGame(room.seats.map(s => ({ id: s.id, name: s.name, isBot: s.isBot })), { rewards: room.rewards });
  return room.game;
}

// Sanitized view for one player: only their hand is visible; other players'
// hands are hidden, unrevealed treasures are hidden (rulebook p16).
export function viewFor(room: Room, viewerId: string) {
  const g = room.game;
  if (!g) return { room: room.code, seats: room.seats, rewards: room.rewards, wantBots: room.wantBots, hostId: room.hostId, started: false };
  const me = g.players.find(p => p.id === viewerId);
  return {
    room: room.code, started: true, threshold: g.threshold, rewards: g.rewards,
    current: g.current, phase: g.phase, endPhase: g.endPhase, firstExiter: g.firstExiter,
    deckCount: g.deck.length, discardCount: g.discard.length, treasureDeckCount: g.treasureDeck.length,
    pending: g.pending?.type === 'heal'
      ? { ...g.pending, battleCharDefs: g.pending.battleCharDefs.map(c => ({ uid: c.uid, def: DEFS[c.defId] })) }
      : g.pending, log: g.log,
    scores: g.scores,
    players: g.players.map(p => ({
      id: p.id, name: p.name, isBot: p.isBot, isMe: p.id === viewerId,
      handCount: p.hand.length,
      hand: p.id === viewerId ? p.hand.map(c => ({ uid: c.uid, def: DEFS[c.defId] })) : [],
      labyrinth: p.labyrinth.map(c => ({ uid: c.uid, def: DEFS[c.defId] })),
      monster: p.monster ? { uid: p.monster.uid, def: DEFS[p.monster.defId], placedBy: p.monster.placedBy } : null,
      entryDist: p.entryDist, exitDist: p.exitDist, exiting: p.exiting, exited: p.exited,
      treasures: p.treasures.map(t => ({
        uid: t.uid, revealed: t.revealed,
        def: t.revealed ? TREASURE[t.defId] : null, // face-down treasures stay hidden
      })),
      stats: p.stats, exitBonus: p.exitBonus,
    })),
    me: me ? { id: me.id } : null,
  };
}

export function scheduleBots(room: Room, broadcast: (room: Room) => void): void {
  if (room.botTimer) clearTimeout(room.botTimer);
  room.botTimer = null;
  const g = room.game;
  if (!g || g.phase === 'finished') return;
  const pendingFor = g.pending ? g.players.find(p => p.id === g.pending!.playerId) : g.players[g.current];
  if (!pendingFor?.isBot) return;
  room.botTimer = setTimeout(() => {
    try { applyAction(g, pendingFor.id, botAction(g, pendingFor)); }
    catch (e) { console.error('bot error', e); }
    broadcast(room);
    scheduleBots(room, broadcast);
  }, 900);
}
