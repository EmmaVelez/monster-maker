import { ADVENTURE_DEFS, DEFS, TREASURE, TREASURE_DEFS, thresholdFor, type CardDef } from './data';

export interface HandCard { uid: string; defId: string }
export interface TreasureInstance { uid: string; defId: string; revealed: boolean }
export interface Stats { monstersDefeated: number; monstersPlaced: number; labyrinthCards: number; trapsDrawn: number; treasuresDiscarded: number }

export type Pending =
  | { type: 'trap'; playerId: string }
  | { type: 'treasureDiscard'; playerId: string; drawnUid: string }
  | { type: 'heal'; playerId: string; clericHandUids: string[]; battleCharUids: string[]; battleCharDefs: { uid: string; defId: string }[] };

export interface PlayerState {
  id: string; name: string; isBot: boolean;
  hand: HandCard[]; labyrinth: HandCard[];
  monster: { uid: string; defId: string; placedBy: string } | null;
  entryDist: number; exitDist: number; exiting: boolean; exited: boolean;
  treasures: TreasureInstance[]; stats: Stats; exitBonus: boolean;
}

export interface ScoreBreakdown { playerId: string; treasures: number; treasureRolls: string[]; exitBonus: number; penalty: number; rewards: number; total: number }

export interface GameState {
  players: PlayerState[]; current: number; deck: string[]; discard: HandCard[];
  treasureDeck: string[]; treasureDiscard: TreasureInstance[];
  phase: 'playing' | 'finished'; endPhase: boolean; firstExiter: string | null;
  pending: Pending | null; log: string[]; threshold: number; rewards: boolean;
  scores: ScoreBreakdown[] | null; uidCounter: number;
  rng: () => number;
}

export type Action =
  | { type: 'move'; cardUid: string }
  | { type: 'placeMonster'; cardUid: string; targetId: string }
  | { type: 'battle'; cardUids: string[] }
  | { type: 'discard'; cardUids: string[] }
  | { type: 'resolveTrap'; keepUid: string }
  | { type: 'resolveTreasureDiscard'; discardUid: string }
  | { type: 'resolveHeal'; heal: boolean; returnUid?: string; clericUid?: string };

export class GameError extends Error {}

let uidSeq = 0;
function nextUid(s: GameState): string { return `u${++s.uidCounter}-${++uidSeq}`; }
function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function rollDie(s: GameState): number { return 1 + Math.floor(s.rng() * 6); }
function defOf(c: HandCard): CardDef { return DEFS[c.defId]; }
const cur = (s: GameState) => s.players[s.current];
const byId = (s: GameState, id: string) => s.players.find(p => p.id === id)!;
function log(s: GameState, msg: string) { s.log.unshift(msg); if (s.log.length > 200) s.log.pop(); }
function takeFromHand(p: PlayerState, uid: string): HandCard {
  const i = p.hand.findIndex(c => c.uid === uid);
  if (i < 0) throw new GameError('Card not in hand');
  return p.hand.splice(i, 1)[0];
}
function returnBonus(p: PlayerState): number {
  return p.treasures.reduce((sum, t) => {
    const e = TREASURE[t.defId].effect;
    return e?.type === 'returnBonus' ? sum + e.amount : sum;
  }, 0);
}
function monsterPenalty(p: PlayerState): number {
  return p.treasures.reduce((sum, t) => {
    const e = TREASURE[t.defId].effect;
    return e?.type === 'monsterPenalty' ? sum + e.amount : sum;
  }, 0);
}
export function effectiveExit(p: PlayerState): number { return p.exitDist + returnBonus(p); }

function drawAdventure(s: GameState, p: PlayerState, n: number): HandCard[] {
  const drawn: HandCard[] = [];
  for (let i = 0; i < n; i++) {
    if (s.deck.length === 0) {
      if (s.discard.length === 0) break;
      s.deck = shuffle(s.discard.map(c => c.defId), s.rng); s.discard = [];
      log(s, 'Adventure deck reshuffled from discard pile.');
    }
    drawn.push({ uid: nextUid(s), defId: s.deck.pop()! });
  }
  p.hand.push(...drawn);
  return drawn;
}

// Draw a treasure with the max-2 / open rules (rulebook p16). May set pending.
function drawTreasure(s: GameState, p: PlayerState, why: string): void {
  if (p.treasures.length >= 2 && p.treasures.every(t => TREASURE[t.defId].open)) {
    log(s, `${p.name}: both treasures are OPEN — cannot draw a treasure (${why}).`); return;
  }
  if (s.treasureDeck.length === 0) {
    if (s.treasureDiscard.length === 0) return;
    s.treasureDeck = shuffle(s.treasureDiscard.map(t => t.defId), s.rng); s.treasureDiscard = [];
  }
  const drawn: TreasureInstance = { uid: nextUid(s), defId: s.treasureDeck.pop()!, revealed: false };
  drawn.revealed = !!TREASURE[drawn.defId].open;
  if (p.treasures.length < 2) {
    p.treasures.push(drawn);
    log(s, `${p.name} drew treasure: ${TREASURE[drawn.defId].name}${drawn.revealed ? ' (OPEN)' : ''} (${why}).`);
  } else {
    // third treasure: must discard one non-open treasure (existing or drawn)
    s.pending = { type: 'treasureDiscard', playerId: p.id, drawnUid: drawn.uid };
    log(s, `${p.name} drew a third treasure — must discard one non-OPEN treasure.`);
    // stash drawn in treasureDiscard temporarily; resolved by resolveTreasureDiscard
    s.treasureDiscard.push(drawn);
  }
}

function advance(s: GameState): void {
  if (s.endPhase && s.players.every(p => p.exited || p.hand.length === 0)) { finishGame(s); return; }
  if (s.players.every(p => p.exited)) { finishGame(s); return; }
  if (!s.endPhase && s.players.every(p => p.hand.length === 0)) { finishGame(s); return; }
  let next = s.current;
  do { next = (next + 1) % s.players.length; } while (s.players[next].exited);
  s.current = next;
}

function refresh(s: GameState, p: PlayerState): void {
  if (s.endPhase) return;
  const drawn = drawAdventure(s, p, 5 - p.hand.length);
  const traps = drawn.filter(c => DEFS[c.defId].kind === 'trap');
  if (traps.length === 0) return;
  p.stats.trapsDrawn += traps.length;
  const hasThief = p.hand.some(c => DEFS[c.defId].cls === 'Thief');
  if (hasThief) {
    const trapUids = new Set(traps.map(c => c.uid));
    p.hand = p.hand.filter(c => !trapUids.has(c.uid));
    s.discard.push(...drawn.filter(c => trapUids.has(c.uid)));
    log(s, `${p.name} drew ${traps.length} trap(s) but holds a Thief — trap(s) discarded, no hand penalty.`);
    return;
  }
  s.pending = { type: 'trap', playerId: p.id };
  log(s, `${p.name} drew ${traps.length} trap(s) — must discard down to 1 card.`);
}

function endTurn(s: GameState, p: PlayerState): void {
  if (!s.pending) { refresh(s, p); }
  if (!s.pending) advance(s);
}

function checkEndPhase(s: GameState, p: PlayerState): void {
  if (p.exited && !s.endPhase) {
    s.endPhase = true; s.firstExiter = p.id; p.exitBonus = true;
    log(s, `${p.name} exited first! Exit Bonus +100g. End phase begins — no more hand refreshes.`);
  }
}

export function createGame(
  players: { id: string; name: string; isBot?: boolean }[],
  opts: { rng?: () => number; rewards?: boolean } = {},
): GameState {
  if (players.length < 2 || players.length > 6) throw new GameError('2-6 players required');
  const s: GameState = {
    players: players.map(pl => ({
      id: pl.id, name: pl.name, isBot: !!pl.isBot, hand: [], labyrinth: [], monster: null,
      entryDist: 0, exitDist: 0, exiting: false, exited: false, treasures: [],
      stats: { monstersDefeated: 0, monstersPlaced: 0, labyrinthCards: 0, trapsDrawn: 0, treasuresDiscarded: 0 },
      exitBonus: false,
    })),
    current: 0, deck: shuffle(ADVENTURE_DEFS.map(d => d.id), opts.rng ?? Math.random), discard: [],
    treasureDeck: shuffle(TREASURE_DEFS.map(d => d.id), opts.rng ?? Math.random), treasureDiscard: [],
    phase: 'playing', endPhase: false, firstExiter: null, pending: null, log: [],
    threshold: thresholdFor(players.length), rewards: !!opts.rewards, scores: null, uidCounter: 0,
    rng: opts.rng ?? Math.random,
  };
  // Deal 5 each; a dealt trap is shown, discarded and replaced (rulebook p6).
  for (const p of s.players) {
    let hand = drawAdventure(s, p, 5);
    while (hand.some(c => DEFS[c.defId].kind === 'trap')) {
      const traps = hand.filter(c => DEFS[c.defId].kind === 'trap');
      p.hand = p.hand.filter(c => !traps.includes(c));
      s.discard.push(...traps); p.stats.trapsDrawn += traps.length;
      hand = drawAdventure(s, p, traps.length);
    }
    log(s, `${p.name} dealt 5 cards.`);
  }
  return s;
}

export function legalMoveCard(p: PlayerState, defId: string): boolean {
  const d = DEFS[defId];
  if (d.kind === 'labyrinth') return !p.monster;
  if (d.kind === 'diversion') return !!p.monster;
  if (d.kind === 'treasureRoom') return true; // usable even under a monster? rulebook: counts as labyrinth card; block like movement
  return false;
}
export function hasOtherAction(s: GameState, p: PlayerState): boolean {
  if (p.hand.some(c => DEFS[c.defId].kind === 'labyrinth' && !p.monster)) return true;
  if (p.hand.some(c => DEFS[c.defId].kind === 'diversion' && p.monster)) return true;
  if (p.hand.some(c => DEFS[c.defId].kind === 'treasureRoom') && !p.monster) return true;
  if (p.hand.some(c => DEFS[c.defId].kind === 'monster') &&
      s.players.some(t => t.id !== p.id && !t.exited && !t.exiting && !t.monster && t.labyrinth.length > 0)) return true;
  if (p.monster && p.hand.some(c => ['character', 'cleric'].includes(DEFS[c.defId].kind))) return true;
  return false;
}

function doMove(s: GameState, p: PlayerState, cardUid: string): void {
  const peek = p.hand.find(c => c.uid === cardUid);
  if (!peek) throw new GameError('Card not in hand');
  const d = defOf(peek);
  if (d.kind === 'treasureRoom' && p.monster) throw new GameError('Cannot move while a monster blocks your labyrinth');
  if (d.kind === 'labyrinth' && p.monster) throw new GameError('Cannot move while a monster blocks your labyrinth');
  const card = takeFromHand(p, cardUid);
  if (d.kind === 'diversion') {
    if (!p.monster) throw new GameError('Diversion requires a monster in your labyrinth');
    const m = p.monster; s.discard.push({ uid: m.uid, defId: m.defId }); p.monster = null;
    p.labyrinth.push(card); p.stats.labyrinthCards++;
    log(s, `${p.name} played Diversion — ${DEFS[m.defId].name} avoided.`);
  } else if (d.kind === 'treasureRoom') {
    if (p.monster) throw new GameError('Cannot move while a monster blocks your labyrinth');
    p.labyrinth.push(card); p.stats.labyrinthCards++;
    log(s, `${p.name} found a Small Treasure Room.`);
    drawTreasure(s, p, 'Small Treasure Room');
  } else if (d.kind === 'labyrinth') {
    if (p.monster) throw new GameError('Cannot move while a monster blocks your labyrinth');
    p.labyrinth.push(card); p.stats.labyrinthCards++;
    if (!p.exiting) {
      p.entryDist += d.distance ?? 0;
      log(s, `${p.name} advances ${d.distance} (entry ${p.entryDist}/${s.threshold}).`);
      if (p.entryDist >= s.threshold) {
        p.exiting = true;
        log(s, `${p.name} reaches a treasure chest and turns to exit!`);
        drawTreasure(s, p, 'treasure chest');
      }
    } else {
      p.exitDist += d.distance ?? 0;
      log(s, `${p.name} exits ${d.distance} (exit ${effectiveExit(p)} vs entry ${p.entryDist}).`);
      if (effectiveExit(p) >= p.entryDist) { p.exited = true; log(s, `${p.name} has safely returned to the surface!`); }
    }
  } else throw new GameError('Not a movement card');
  if (s.pending) return; // treasure discard pending: turn ends when resolved
  checkEndPhase(s, p);
  endTurn(s, p);
}

function doPlaceMonster(s: GameState, p: PlayerState, cardUid: string, targetId: string): void {
  const target = byId(s, targetId);
  if (!target) throw new GameError('Unknown target');
  if (target.id === p.id) throw new GameError('Cannot place a monster on yourself');
  if (target.exited || target.exiting) throw new GameError('Cannot place a monster on a player who is exiting/exited');
  if (target.labyrinth.length === 0) throw new GameError('Target has no labyrinth cards yet');
  if (target.monster) throw new GameError('Target already has a monster');
  const card = takeFromHand(p, cardUid);
  if (defOf(card).kind !== 'monster') throw new GameError('Not a monster card');
  target.monster = { uid: card.uid, defId: card.defId, placedBy: p.id };
  p.stats.monstersPlaced++;
  log(s, `${p.name} placed ${defOf(card).name} (${defOf(card).power}) in ${target.name}'s labyrinth!`);
  endTurn(s, p);
}

function doBattle(s: GameState, p: PlayerState, cardUids: string[]): void {
  if (!p.monster) throw new GameError('No monster in your labyrinth to battle');
  if (cardUids.length === 0) throw new GameError('Select at least one character card');
  const selected = cardUids.map(uid => takeFromHand(p, uid));
  const monsters = p.monster;
  const mdef = DEFS[monsters.defId];
  const chars = selected.filter(c => DEFS[c.defId].kind === 'character');
  const clerics = selected.filter(c => DEFS[c.defId].kind === 'cleric');
  if (selected.length !== chars.length + clerics.length) throw new GameError('Only character and cleric cards can battle');
  const undeadTreasure = p.treasures.find(t => TREASURE[t.defId].effect?.type === 'undeadKill');
  const usedTreasureUids: string[] = [];
  let win: boolean; let detail = '';
  if (mdef.undead && (clerics.length > 0 || undeadTreasure)) {
    win = true;
    if (clerics.length > 0) detail = 'Banished by Cleric.';
    else { usedTreasureUids.push(undeadTreasure!.uid); detail = `Banished by ${TREASURE[undeadTreasure!.defId].name}.`; }
  } else {
    // Assign each class-bonus treasure to at most one character (rulebook p17), stacking.
    const bonusTreasures = p.treasures.filter(t => TREASURE[t.defId].effect?.type === 'classBonus')
      .sort((a, b) => (TREASURE[b.defId].effect as any).amount - (TREASURE[a.defId].effect as any).amount);
    const usedCharIdx = new Set<number>(); const bonuses: Record<number, number> = {};
    for (const t of bonusTreasures) {
      const e = TREASURE[t.defId].effect as { classes: string[]; amount: number };
      const idx = chars.findIndex((c, i) => !usedCharIdx.has(i) && e.classes.includes(DEFS[c.defId].cls ?? ''));
      if (idx >= 0) { usedCharIdx.add(idx); bonuses[idx] = (bonuses[idx] ?? 0) + e.amount; usedTreasureUids.push(t.uid); }
    }
    let value = 0; const rolls: string[] = [];
    chars.forEach((c, i) => {
      const d = DEFS[c.defId]; let roll = 0;
      for (let k = 0; k < (d.dice ?? 0); k++) roll += rollDie(s);
      const total = roll + (d.bonus ?? 0) + (bonuses[i] ?? 0);
      value += total; rolls.push(`${d.name}: ${roll}+${(d.bonus ?? 0) + (bonuses[i] ?? 0)} = ${total}`);
    });
    const effPower = Math.max(0, (mdef.power ?? 0) - monsterPenalty(p));
    win = value >= effPower;
    detail = `Battle value ${value} (${rolls.join('; ')}) vs ${mdef.name} ${effPower}${monsterPenalty(p) ? ` (after -${monsterPenalty(p)} treasure penalty)` : ''} — ${win ? 'VICTORY' : 'defeat'}.`;
  }
  for (const uid of usedTreasureUids) { const t = p.treasures.find(x => x.uid === uid); if (t) t.revealed = true; }
  if (win) {
    p.monster = null; p.stats.monstersDefeated++;
    s.discard.push({ uid: monsters.uid, defId: monsters.defId });
    log(s, `${p.name} defeated ${mdef.name}! ${detail}`);
  } else {
    log(s, `${p.name} failed to defeat ${mdef.name}. ${detail}`);
  }
  s.discard.push(...selected);
  // Cleric healing: a Cleric still in hand may return one character used in this battle.
  const handClerics = p.hand.filter(c => DEFS[c.defId].kind === 'cleric');
  if (handClerics.length > 0 && chars.length > 0) {
    s.pending = { type: 'heal', playerId: p.id, clericHandUids: handClerics.map(c => c.uid), battleCharUids: chars.map(c => c.uid), battleCharDefs: chars.map(c => ({ uid: c.uid, defId: c.defId })) };
    return;
  }
  endTurn(s, p);
}

function doDiscard(s: GameState, p: PlayerState, cardUids: string[]): void {
  if (s.endPhase && cardUids.length === 0 && !hasOtherAction(s, p)) throw new GameError('End phase: discard at least 1 card when no other action is possible');
  const removed = cardUids.map(uid => takeFromHand(p, uid));
  s.discard.push(...removed);
  log(s, `${p.name} discarded ${removed.length} card(s).`);
  endTurn(s, p);
}

export function applyAction(s: GameState, playerId: string, action: Action): void {
  if (s.phase === 'finished') throw new GameError('Game is over');
  const p = byId(s, playerId);
  if (!p) throw new GameError('Unknown player');
  // Pending prompts belong to one player and block all other actions.
  if (s.pending) {
    if (s.pending.playerId !== playerId) throw new GameError('Waiting on another player\'s decision');
    if (s.pending.type === 'trap' && action.type === 'resolveTrap') {
      if (!p.hand.some(c => c.uid === action.keepUid)) throw new GameError('Keep card not in hand');
      const kept = p.hand.find(c => c.uid === action.keepUid)!;
      const rest = p.hand.filter(c => c.uid !== action.keepUid);
      p.hand = [kept]; s.discard.push(...rest); s.pending = null;
      log(s, `${p.name} kept ${DEFS[kept.defId].name} after the trap.`);
      advance(s); return;
    }
    if (s.pending.type === 'treasureDiscard' && action.type === 'resolveTreasureDiscard') {
      const drawn = s.treasureDiscard.find(t => t.uid === (s.pending as { drawnUid: string }).drawnUid);
      const all = [...p.treasures, ...(drawn ? [drawn] : [])];
      const discardTarget = all.find(t => t.uid === action.discardUid);
      if (!discardTarget) throw new GameError('Treasure to discard not found');
      if (TREASURE[discardTarget.defId].open) throw new GameError('OPEN treasures cannot be discarded');
      p.treasures = p.treasures.filter(t => t.uid !== action.discardUid);
      s.treasureDiscard = s.treasureDiscard.filter(t => t.uid !== action.discardUid);
      // re-add the drawn treasure unless it was the discarded one
      if (drawn && drawn.uid !== action.discardUid && !p.treasures.includes(drawn)) p.treasures.push(drawn);
      p.stats.treasuresDiscarded++;
      s.pending = null;
      log(s, `${p.name} discarded treasure ${TREASURE[discardTarget.defId].name}.`);
      checkEndPhase(s, p); // a pending treasure may have come from the chest flip
      endTurn(s, p); return;
    }
    if (s.pending.type === 'heal' && action.type === 'resolveHeal') {
      if (action.heal) {
        if (!action.returnUid || !action.clericUid) throw new GameError('Choose a character to return and a Cleric to spend');
        const cleric = takeFromHand(p, action.clericUid);
        const used = s.pending.battleCharUids.find(uid => uid === action.returnUid);
        if (!used) throw new GameError('Character was not used in this battle');
        const discIdx = s.discard.findIndex(c => c.uid === used);
        if (discIdx < 0) throw new GameError('Character not in discard pile');
        const returned = s.discard.splice(discIdx, 1)[0]; p.hand.push(returned); s.discard.push(cleric);
        log(s, `${p.name} used a Cleric to return ${DEFS[returned.defId].name}.`);
      } else log(s, `${p.name} declined Cleric healing.`);
      s.pending = null; endTurn(s, p); return;
    }
    throw new GameError('A pending decision must be resolved first');
  }
  if (p.id !== cur(s).id || p.exited) throw new GameError('Not your turn');
  switch (action.type) {
    case 'move': doMove(s, p, action.cardUid); break;
    case 'placeMonster': doPlaceMonster(s, p, action.cardUid, action.targetId); break;
    case 'battle': doBattle(s, p, action.cardUids); break;
    case 'discard': doDiscard(s, p, action.cardUids); break;
    default: throw new GameError('Pending decision required');
  }
}

export function treasureValue(s: GameState, t: TreasureInstance): { value: number; rollText: string } {
  const d = TREASURE[t.defId];
  if (d.table) { const r = rollDie(s); return { value: r >= d.table.lo && r <= d.table.hi ? d.table.high : d.table.low, rollText: `1D=${r}` }; }
  if (d.valueKind === 'dice') {
    let sum = 0; const rolls: number[] = [];
    for (let i = 0; i < (d.dice ?? 0); i++) { const r = rollDie(s); rolls.push(r); sum += r; }
    return { value: Math.max(0, sum * d.value - (d.minus ?? 0)), rollText: `${d.dice}D=[${rolls.join(',')}]` };
  }
  return { value: d.value, rollText: '' };
}

export function finishGame(s: GameState): void {
  if (s.phase === 'finished') return;
  s.phase = 'finished'; s.pending = null;
  const rewardCats: { key: keyof Stats; label: string }[] = [
    { key: 'monstersDefeated', label: 'Most monsters defeated' },
    { key: 'monstersPlaced', label: 'Most monsters placed' },
    { key: 'labyrinthCards', label: 'Most labyrinth cards played' },
    { key: 'trapsDrawn', label: 'Most traps drawn' },
    { key: 'treasuresDiscarded', label: 'Most treasures discarded' },
  ];
  const rewardByPlayer = new Map<string, number>();
  if (s.rewards) {
    for (const cat of rewardCats) {
      const max = Math.max(...s.players.map(p => p.stats[cat.key]));
      const winners = s.players.filter(p => p.stats[cat.key] === max);
      if (max > 0 && winners.length === 1) {
        rewardByPlayer.set(winners[0].id, (rewardByPlayer.get(winners[0].id) ?? 0) + 100);
        log(s, `Reward: ${winners[0].name} — ${cat.label} (+100g).`);
      }
    }
  }
  s.scores = s.players.map(p => {
    if (!p.exiting && !p.exited) return { playerId: p.id, treasures: 0, treasureRolls: [], exitBonus: 0, penalty: 0, rewards: rewardByPlayer.get(p.id) ?? 0, total: 0 };
    let treasures = 0; const rolls: string[] = [];
    for (const t of p.treasures) { const r = treasureValue(s, t); treasures += r.value; if (r.rollText) rolls.push(`${TREASURE[t.defId].name}: ${r.rollText} -> ${r.value}g`); }
    const exitBonus = p.exitBonus ? 100 : 0;
    const diff = effectiveExit(p) - p.entryDist;
    const penalty = diff > 0 ? diff * 2 : Math.abs(diff) * 10;
    const rewards = rewardByPlayer.get(p.id) ?? 0;
    return { playerId: p.id, treasures, treasureRolls: rolls, exitBonus, penalty, rewards, total: Math.max(0, treasures + exitBonus - penalty + rewards) };
  });
  const max = Math.max(...s.scores.map(x => x.total));
  log(s, `Victory Judgment complete. Winner(s): ${s.scores.filter(x => x.total === max).map(x => s.players.find(p => p.id === x.playerId)!.name).join(', ')} (${max}g).`);
}
