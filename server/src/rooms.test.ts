import { describe, expect, it } from 'vitest';
import { createRoom, joinRoom, startGame, viewFor } from './rooms';

describe('rooms', () => {
  it('creates, joins, fills with bots and hides other hands', () => {
    const room = createRoom('h1', 'Host', { bots: 2 });
    const joined = joinRoom(room.code, 'p2', 'Guest');
    expect(joined.seats).toHaveLength(2);
    const game = startGame(room);
    expect(game.players).toHaveLength(4); // 2 humans + 2 bots
    const view = viewFor(room, 'h1');
    const me = (view as any).players.find((p: any) => p.id === 'h1');
    const other = (view as any).players.find((p: any) => p.id === 'p2');
    expect(me.hand).toHaveLength(5);
    expect(other.hand).toHaveLength(0);
    expect(other.handCount).toBe(5);
  });
  it('requires 2+ players (bots fill the table)', () => {
    const room = createRoom('solo', 'Solo', { bots: 0 });
    expect(startGame(room).players).toHaveLength(2); // auto-filled with 1 bot
  });
});
