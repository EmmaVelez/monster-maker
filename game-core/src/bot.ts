import { DEFS, TREASURE } from './data';
import type { Action, GameState, PlayerState } from './engine';
import { hasOtherAction } from './engine';

// Simple heuristic bot: move (preferring a treasure room / the largest
// useful distance), battle when the expected value looks sufficient, place
// a monster on the furthest-in opponent, otherwise discard the weakest cards.
function expected(charDef: any): number { return (charDef.dice ?? 0) * 3.5 + (charDef.bonus ?? 0); }

export function botAction(s: GameState, p: PlayerState): Action {
  if (s.pending) {
    if (s.pending.type === 'trap') {
      const best = [...p.hand].sort((a, b) => {
        const da = DEFS[a.defId], db = DEFS[b.defId];
        const score = (d: any) => d.kind === 'character' ? 100 + expected(d) : d.kind === 'labyrinth' ? 50 + (d.distance ?? 0) : d.kind === 'monster' ? 30 : 10;
        return score(db) - score(da);
      })[0];
      return { type: 'resolveTrap', keepUid: best.uid };
    }
    if (s.pending.type === 'treasureDiscard') {
      const drawn = s.treasureDiscard.find(t => t.uid === (s.pending as { drawnUid: string }).drawnUid);
      const candidates = [...p.treasures, ...(drawn ? [drawn] : [])].filter(t => !TREASURE[t.defId].open);
      candidates.sort((a, b) => TREASURE[a.defId].value - TREASURE[b.defId].value);
      return { type: 'resolveTreasureDiscard', discardUid: candidates[0].uid };
    }
    if (s.pending.type === 'heal') return { type: 'resolveHeal', heal: false };
  }
  if (p.monster) {
    const chars = p.hand.filter(c => DEFS[c.defId].kind === 'character');
    if (chars.length) {
      const exp = chars.reduce((sum, c) => sum + expected(DEFS[c.defId]), 0);
      const undeadKill = DEFS[p.monster.defId].undead && (p.hand.some(c => DEFS[c.defId].kind === 'cleric') || p.treasures.some(t => TREASURE[t.defId].effect?.type === 'undeadKill'));
      if (undeadKill || exp >= (DEFS[p.monster.defId].power ?? 99)) {
        const uids = undeadKill ? chars.map(c => c.uid) : chars.map(c => c.uid);
        // include a cleric only for undead banishes
        if (undeadKill) { const cl = p.hand.find(c => DEFS[c.defId].kind === 'cleric'); if (cl) uids.push(cl.uid); }
        return { type: 'battle', cardUids: uids };
      }
    }
  }
  // Treasure rooms are free treasure; diversions clear a monster.
  const diversion = p.hand.find(c => DEFS[c.defId].kind === 'diversion' && p.monster);
  if (diversion) return { type: 'move', cardUid: diversion.uid };
  const room = p.hand.find(c => DEFS[c.defId].kind === 'treasureRoom' && !p.monster);
  if (room) return { type: 'move', cardUid: room.uid };
  const moves = p.hand.filter(c => DEFS[c.defId].kind === 'labyrinth' && !p.monster)
    .sort((a, b) => (DEFS[b.defId].distance ?? 0) - (DEFS[a.defId].distance ?? 0));
  if (moves.length) return { type: 'move', cardUid: moves[0].uid };
  // Place a monster on the furthest opponent who is still entering.
  const monsters = p.hand.filter(c => DEFS[c.defId].kind === 'monster');
  const targets = s.players.filter(t => t.id !== p.id && !t.exiting && !t.exited && !t.monster && t.labyrinth.length > 0)
    .sort((a, b) => b.entryDist - a.entryDist);
  if (monsters.length && targets.length) return { type: 'placeMonster', cardUid: monsters[0].uid, targetId: targets[0].id };
  // Discard: keep the best 1-2 cards (monsters and big characters), drop the rest.
  const keep = [...p.hand].sort((a, b) => {
    const da = DEFS[a.defId], db = DEFS[b.defId];
    const score = (d: any) => d.kind === 'monster' ? 90 + (d.power ?? 0) : d.kind === 'character' ? 50 + expected(d) : d.kind === 'labyrinth' ? 30 + (d.distance ?? 0) : 10;
    return score(db) - score(da);
  }).slice(0, 2).map(c => c.uid);
  const discardUids = p.hand.map(c => c.uid).filter(uid => !keep.includes(uid));
  if (s.endPhase && discardUids.length === 0 && !hasOtherAction(s, p)) return { type: 'discard', cardUids: [p.hand[0].uid] };
  return { type: 'discard', cardUids: discardUids };
}
