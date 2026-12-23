import { describe, expect, it } from 'vitest';
import { ADVENTURE_DEFS, TREASURE_DEFS } from './data';
import { applyAction, createGame, effectiveExit, GameError, type GameState } from './engine';
import { botAction } from './bot';

// Deterministic rng: cycles 0.99, 0.5, 0.01, ... so dice are high/mid/low.
function seeded(): () => number { let i = 0; const seq = [0.99, 0.5, 0.01, 0.7, 0.3, 0.9]; return () => seq[i++ % seq.length]; }
function game(players = 2, rng: () => number = seeded()) {
  return createGame(Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: `P${i}` })), { rng });
}
function give(s: GameState, idx: number, defId: string) {
  const card = { uid: `test-${defId}-${Math.random()}`, defId };
  s.players[idx].hand.push(card); return card.uid;
}
function clearHand(s: GameState, idx: number) { s.discard.push(...s.players[idx].hand); s.players[idx].hand = []; }

describe('deck data', () => {
  it('has 125 adventure cards and 25 treasure cards', () => {
    expect(ADVENTURE_DEFS).toHaveLength(125);
    expect(TREASURE_DEFS).toHaveLength(25);
  });
});

describe('setup', () => {
  it('deals 5 cards each and starts at threshold 100 for 2 players', () => {
    const s = game(2);
    expect(s.players.every(p => p.hand.length === 5)).toBe(true);
    expect(s.threshold).toBe(100);
  });
  it('uses 70 threshold for 6 players', () => { expect(game(6).threshold).toBe(70); });
});

describe('movement & exit', () => {
  it('advances entry distance and flips to exit at threshold, drawing a treasure', () => {
    const s = game(2); clearHand(s, 0);
    const c1 = give(s, 0, 'lab40-0'); applyAction(s, 'p0', { type: 'move', cardUid: c1 });
    expect(s.players[0].entryDist).toBe(40); expect(s.players[0].exiting).toBe(false);
    // refresh drew cards; clear again for controlled next move — set current back via hand control
    s.current = 0; clearHand(s, 0);
    const c2 = give(s, 0, 'lab40-1'); applyAction(s, 'p0', { type: 'move', cardUid: c2 });
    s.current = 0; clearHand(s, 0);
    const c3 = give(s, 0, 'lab30-0'); applyAction(s, 'p0', { type: 'move', cardUid: c3 });
    expect(s.players[0].entryDist).toBe(110);
    expect(s.players[0].exiting).toBe(true);
    expect(s.players[0].treasures.length).toBeGreaterThanOrEqual(1);
  });
  it('exits safely when effective exit distance reaches entry distance', () => {
    const s = game(2); const p = s.players[0];
    p.entryDist = 100; p.exiting = true; p.treasures = [];
    const c = give(s, 0, 'lab40-0'); applyAction(s, 'p0', { type: 'move', cardUid: c });
    expect(p.exited).toBe(false);
    s.current = 0; clearHand(s, 0);
    const c2 = give(s, 0, 'lab40-1'); applyAction(s, 'p0', { type: 'move', cardUid: c2 }); // exit 80
    expect(p.exited).toBe(false);
    s.current = 0; clearHand(s, 0);
    const c3 = give(s, 0, 'lab30-0'); applyAction(s, 'p0', { type: 'move', cardUid: c3 }); // exit 110
    expect(p.exited).toBe(true);
    expect(s.endPhase).toBe(true);
    expect(p.exitBonus).toBe(true);
  });
});

describe('monsters & battle', () => {
  it('blocks movement while a monster is present and allows a battle attempt', () => {
    const s = game(2, () => 0.99); // every die rolls a 6
    const p0 = s.players[0], p1 = s.players[1];
    p1.labyrinth.push({ uid: 'seed-lab', defId: 'lab20-0' });
    const m = give(s, 0, 'mo-goblin'); applyAction(s, 'p0', { type: 'placeMonster', cardUid: m, targetId: 'p1' });
    expect(p1.monster?.defId).toBe('mo-goblin');
    // p1 cannot move
    const lab = give(s, 1, 'lab20-1');
    expect(() => applyAction(s, 'p1', { type: 'move', cardUid: lab })).toThrow(GameError);
    // battle with a strong character (seeded dice roll high first)
    const ch = give(s, 1, 'ch-diane');
    applyAction(s, 'p1', { type: 'battle', cardUids: [ch] });
    expect(p1.monster).toBeNull();
    expect(p1.stats.monstersDefeated).toBe(1);
  });
  it('cleric banishes an undead monster', () => {
    const s = game(2);
    s.players[0].monster = { uid: 'm1', defId: 'mo-skeleton', placedBy: 'p1' };
    const cl = give(s, 0, 'cleric-0');
    applyAction(s, 'p0', { type: 'battle', cardUids: [cl] });
    expect(s.players[0].monster).toBeNull();
  });
});

describe('trap on refresh', () => {
  it('prompts discard-down-to-1 when a trap is drawn and no Thief is held', () => {
    const s = game(2);
    // Force the refresh draw to be a trap followed by harmless labyrinth cards
    // (deck pops from the end; no Thief in hand, so the trap must trigger).
    s.deck = ['lab10-2', 'lab10-1', 'lab20-2', 'lab20-1', 'trap-0'];
    clearHand(s, 0);
    const c = give(s, 0, 'lab10-0');
    applyAction(s, 'p0', { type: 'move', cardUid: c });
    expect(s.pending?.type).toBe('trap');
    const keep = s.players[0].hand[0].uid;
    applyAction(s, 'p0', { type: 'resolveTrap', keepUid: keep });
    expect(s.players[0].hand).toHaveLength(1);
    expect(s.pending).toBeNull();
  });
});

describe('scoring', () => {
  it('awards first exit 100 and applies excess penalty x2 / shortfall x10, floored at 0', () => {
    const s = game(2);
    const p = s.players[0];
    p.exiting = true; p.exited = true; p.exitBonus = true; p.entryDist = 100; p.exitDist = 110;
    p.treasures = [{ uid: 't1', defId: 'tr-crown', revealed: false }]; // 300g
    s.players[1].exiting = true; s.players[1].entryDist = 100; s.players[1].exitDist = 80; // shortfall 20 -> 200 penalty
    s.players[1].treasures = [{ uid: 't2', defId: 'tr-amulet', revealed: false }]; // 150g -> floored 0
    // End phase, only p1 remaining: discard their last card, then game ends.
    s.endPhase = true; s.current = 1; clearHand(s, 1);
    const last = give(s, 1, 'lab10-0');
    applyAction(s, 'p1', { type: 'discard', cardUids: [last] });
    expect(s.phase).toBe('finished');
    expect(s.scores![0].total).toBe(300 + 100 - 20); // excess 10 x2
    expect(s.scores![1].total).toBe(0);
  });
  it('players who never reached the chest score 0', () => {
    const s = game(2);
    s.players[0].exited = true; s.players[0].entryDist = 100; s.players[0].exitDist = 100;
    s.players[1].treasures = [{ uid: 't9', defId: 'tr-crown', revealed: false }]; // treasure-room treasure, never flipped
    s.endPhase = true; s.current = 1; clearHand(s, 1);
    const last = give(s, 1, 'lab10-0');
    applyAction(s, 'p1', { type: 'discard', cardUids: [last] });
    expect(s.scores![1].total).toBe(0);
  });
});

describe('bot', () => {
  it('produces a legal action for a fresh game', () => {
    const s = game(2);
    const action = botAction(s, s.players[0]);
    expect(action.type).toBeTruthy();
    if (action.type === 'move') applyAction(s, 'p0', action);
  });
});

describe('return bonus', () => {
  it('counts returnBonus treasures toward effective exit distance', () => {
    const s = game(2);
    s.players[0].treasures = [{ uid: 't1', defId: 'tr-goldpile', revealed: true }]; // +10
    s.players[0].exitDist = 90;
    expect(effectiveExit(s.players[0])).toBe(100);
  });
});
