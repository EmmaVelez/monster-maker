// Monster Maker — card data transcribed from Monster_Maker_Rulebook.pdf
// (Adventure deck 125 cards, Treasure deck 25 cards) plus the visible card
// art in the Tabletop Simulator `monster` image folder (e.g. Holy Sword 300g,
// Fighter +3; Mysterious Map 3D x 20g; Pile of Gold Coin 300g OPEN +10 return;
// Princess 400g OPEN -2 monster fighting strength; Holy Grail / Ancient Amulet
// eliminate undead; Mithril Armour 250g Fighter/Dwarf +3).
// Card art in that folder is multi-card sheets, not single cards, so the UI
// renders these definitions as CSS cards rather than slicing the sheets.

export type CardKind =
  | 'labyrinth' | 'diversion' | 'treasureRoom' | 'trap'
  | 'character' | 'monster' | 'cleric';

export interface CardDef {
  id: string; kind: CardKind; name: string;
  distance?: number;      // labyrinth cards
  dice?: number; bonus?: number; // character strength "xD+y"
  cls?: string;           // character class: Fighter | Elf | Thief | Dwarf | Wizard
  power?: number;         // monster fighting strength
  undead?: boolean;
  text: string;
}

export interface TreasureDef {
  id: string; name: string;
  // value: fixed amount, or for dice treasures: value = diceRoll * mult - minus
  valueKind: 'fixed' | 'dice';
  value: number;          // fixed amount (fixed) or multiplier (dice)
  dice?: number; minus?: number;
  // special table: 1D roll 1-4 -> 300g, 5-6 -> 100g (Statue of the Goddess)
  table?: { lo: number; hi: number; high: number; low: number };
  open?: boolean;
  effect?:
    | { type: 'classBonus'; classes: string[]; amount: number }
    | { type: 'undeadKill' }
    | { type: 'returnBonus'; amount: number }
    | { type: 'monsterPenalty'; amount: number };
  text: string;
}

// --- Adventure deck (125) ---------------------------------------------------
export const ADVENTURE_DEFS: CardDef[] = [
  // Labyrinth: 10x15, 20x15, 30x10, 40x10 = 50
  ...Array.from({ length: 15 }, (_, i) => ({ id: `lab10-${i}`, kind: 'labyrinth' as const, name: 'Labyrinth 10', distance: 10, text: 'Advance 10.' })),
  ...Array.from({ length: 15 }, (_, i) => ({ id: `lab20-${i}`, kind: 'labyrinth' as const, name: 'Labyrinth 20', distance: 20, text: 'Advance 20.' })),
  ...Array.from({ length: 10 }, (_, i) => ({ id: `lab30-${i}`, kind: 'labyrinth' as const, name: 'Labyrinth 30', distance: 30, text: 'Advance 30.' })),
  ...Array.from({ length: 10 }, (_, i) => ({ id: `lab40-${i}`, kind: 'labyrinth' as const, name: 'Labyrinth 40', distance: 40, text: 'Advance 40.' })),
  // Diversion 5, Small Treasure Room 10, Trap 5, Cleric 5
  ...Array.from({ length: 5 }, (_, i) => ({ id: `div-${i}`, kind: 'diversion' as const, name: 'Diversion', distance: 0, text: 'Discard a monster in your labyrinth. No distance.' })),
  ...Array.from({ length: 10 }, (_, i) => ({ id: `str-${i}`, kind: 'treasureRoom' as const, name: 'Small Treasure Room', distance: 0, text: 'Draw a Treasure Card. Distance 0.' })),
  ...Array.from({ length: 5 }, (_, i) => ({ id: `trap-${i}`, kind: 'trap' as const, name: 'Trap', text: 'On refresh: discard down to 1 card (unless you hold a Thief).' })),
  ...Array.from({ length: 5 }, (_, i) => ({ id: `cleric-${i}`, kind: 'cleric' as const, name: 'Cleric', text: 'Discard to banish an Undead monster, or after a battle to return a character used in that battle.' })),
  // Characters: 30
  { id: 'ch-irene', kind: 'character', name: 'Fighter Irene', cls: 'Fighter', dice: 3, bonus: 2, text: '3D+2' },
  { id: 'ch-sigurd', kind: 'character', name: 'Elf Sigurd', cls: 'Elf', dice: 2, bonus: 0, text: '2D' },
  { id: 'ch-diane', kind: 'character', name: 'Fighter Diane', cls: 'Fighter', dice: 6, bonus: 2, text: '6D+2' },
  { id: 'ch-goran', kind: 'character', name: 'Fighter Goran', cls: 'Fighter', dice: 2, bonus: 1, text: '2D+1' },
  { id: 'ch-mira', kind: 'character', name: 'Fighter Mira', cls: 'Fighter', dice: 4, bonus: 2, text: '4D+2' },
  { id: 'ch-ken', kind: 'character', name: 'Fighter Ken', cls: 'Fighter', dice: 5, bonus: 2, text: '5D+2' },
  { id: 'ch-lise', kind: 'character', name: 'Elf Lise', cls: 'Elf', dice: 3, bonus: 1, text: '3D+1' },
  { id: 'ch-arthur', kind: 'character', name: 'Elf Arthur', cls: 'Elf', dice: 4, bonus: 1, text: '4D+1' },
  { id: 'ch-faerie', kind: 'character', name: 'Elf Faerie', cls: 'Elf', dice: 5, bonus: 0, text: '5D' },
  { id: 'ch-robin', kind: 'character', name: 'Thief Robin', cls: 'Thief', dice: 3, bonus: 1, text: '3D+1. Thief: traps do not discard your hand.' },
  { id: 'ch-jack', kind: 'character', name: 'Thief Jack', cls: 'Thief', dice: 2, bonus: 1, text: '2D+1. Thief: traps do not discard your hand.' },
  { id: 'ch-sable', kind: 'character', name: 'Thief Sable', cls: 'Thief', dice: 4, bonus: 1, text: '4D+1. Thief: traps do not discard your hand.' },
  { id: 'ch-bram', kind: 'character', name: 'Dwarf Bram', cls: 'Dwarf', dice: 3, bonus: 2, text: '3D+2' },
  { id: 'ch-thorin', kind: 'character', name: 'Dwarf Thorin', cls: 'Dwarf', dice: 4, bonus: 2, text: '4D+2' },
  { id: 'ch-owen', kind: 'character', name: 'Dwarf Owen', cls: 'Dwarf', dice: 2, bonus: 2, text: '2D+2' },
  { id: 'ch-merlin', kind: 'character', name: 'Wizard Merlin', cls: 'Wizard', dice: 4, bonus: 0, text: '4D' },
  { id: 'ch-zora', kind: 'character', name: 'Wizard Zora', cls: 'Wizard', dice: 3, bonus: 1, text: '3D+1' },
  { id: 'ch-igor', kind: 'character', name: 'Wizard Igor', cls: 'Wizard', dice: 5, bonus: 1, text: '5D+1' },
  { id: 'ch-alda', kind: 'character', name: 'Fighter Alda', cls: 'Fighter', dice: 3, bonus: 1, text: '3D+1' },
  { id: 'ch-pell', kind: 'character', name: 'Elf Pell', cls: 'Elf', dice: 2, bonus: 1, text: '2D+1' },
  { id: 'ch-nina', kind: 'character', name: 'Thief Nina', cls: 'Thief', dice: 2, bonus: 0, text: '2D. Thief: traps do not discard your hand.' },
  { id: 'ch-fenn', kind: 'character', name: 'Dwarf Fenn', cls: 'Dwarf', dice: 5, bonus: 2, text: '5D+2' },
  { id: 'ch-ursa', kind: 'character', name: 'Fighter Ursa', cls: 'Fighter', dice: 4, bonus: 1, text: '4D+1' },
  { id: 'ch-syl', kind: 'character', name: 'Elf Syl', cls: 'Elf', dice: 3, bonus: 0, text: '3D' },
  { id: 'ch-kai', kind: 'character', name: 'Thief Kai', cls: 'Thief', dice: 5, bonus: 1, text: '5D+1. Thief: traps do not discard your hand.' },
  { id: 'ch-wilhelm', kind: 'character', name: 'Dwarf Wilhelm', cls: 'Dwarf', dice: 3, bonus: 1, text: '3D+1' },
  { id: 'ch-astrid', kind: 'character', name: 'Wizard Astrid', cls: 'Wizard', dice: 2, bonus: 2, text: '2D+2' },
  { id: 'ch-yuri', kind: 'character', name: 'Fighter Yuri', cls: 'Fighter', dice: 5, bonus: 0, text: '5D' },
  { id: 'ch-luna', kind: 'character', name: 'Elf Luna', cls: 'Elf', dice: 4, bonus: 0, text: '4D' },
  { id: 'ch-vesna', kind: 'character', name: 'Wizard Vesna', cls: 'Wizard', dice: 3, bonus: 2, text: '3D+2' },
  // Monsters: 20
  { id: 'mo-goblin', kind: 'monster', name: 'Goblin', power: 10, text: 'Fighting strength 10.' },
  { id: 'mo-gargoyle', kind: 'monster', name: 'Gargoyle', power: 15, text: 'Fighting strength 15.' },
  { id: 'mo-wyvern', kind: 'monster', name: 'Wyvern', power: 20, text: 'Fighting strength 20.' },
  { id: 'mo-hellhound', kind: 'monster', name: 'Hell Hound', power: 12, text: 'Fighting strength 12.' },
  { id: 'mo-skeleton', kind: 'monster', name: 'Skeleton', power: 12, undead: true, text: 'Undead. Fighting strength 12.' },
  { id: 'mo-zombie', kind: 'monster', name: 'Zombie', power: 14, undead: true, text: 'Undead. Fighting strength 14.' },
  { id: 'mo-vampire', kind: 'monster', name: 'Vampire', power: 25, undead: true, text: 'Undead. Fighting strength 25.' },
  { id: 'mo-banshee', kind: 'monster', name: 'Banshee', power: 18, undead: true, text: 'Undead. Fighting strength 18.' },
  { id: 'mo-dragon', kind: 'monster', name: 'Dragon', power: 30, text: 'Fighting strength 30.' },
  { id: 'mo-ogre', kind: 'monster', name: 'Ogre', power: 16, text: 'Fighting strength 16.' },
  { id: 'mo-spider', kind: 'monster', name: 'Giant Spider', power: 11, text: 'Fighting strength 11.' },
  { id: 'mo-troll', kind: 'monster', name: 'Troll', power: 22, text: 'Fighting strength 22.' },
  { id: 'mo-wolf', kind: 'monster', name: 'Dire Wolf', power: 13, text: 'Fighting strength 13.' },
  { id: 'mo-phantom', kind: 'monster', name: 'Phantom', power: 19, undead: true, text: 'Undead. Fighting strength 19.' },
  { id: 'mo-minotaur', kind: 'monster', name: 'Minotaur', power: 24, text: 'Fighting strength 24.' },
  { id: 'mo-succubus', kind: 'monster', name: 'Succubus', power: 17, text: 'Fighting strength 17.' },
  { id: 'mo-golem', kind: 'monster', name: 'Stone Golem', power: 26, text: 'Fighting strength 26.' },
  { id: 'mo-wraith', kind: 'monster', name: 'Wraith', power: 21, undead: true, text: 'Undead. Fighting strength 21.' },
  { id: 'mo-kraken', kind: 'monster', name: 'Kraken', power: 28, text: 'Fighting strength 28.' },
  { id: 'mo-basilisk', kind: 'monster', name: 'Basilisk', power: 23, text: 'Fighting strength 23.' },
];

export const DEFS: Record<string, CardDef> = Object.fromEntries(ADVENTURE_DEFS.map(d => [d.id, d]));

// --- Treasure deck (25) ------------------------------------------------------
export const TREASURE_DEFS: TreasureDef[] = [
  { id: 'tr-holysword', name: 'Holy Sword', valueKind: 'fixed', value: 300, effect: { type: 'classBonus', classes: ['Fighter'], amount: 3 }, text: 'Fighter +3.' },
  { id: 'tr-mithril', name: 'Mithril Armour', valueKind: 'fixed', value: 250, effect: { type: 'classBonus', classes: ['Fighter', 'Dwarf'], amount: 3 }, text: 'Fighter or Dwarf +3.' },
  { id: 'tr-grail', name: 'Holy Grail', valueKind: 'fixed', value: 250, effect: { type: 'undeadKill' }, text: 'Eliminate undead-type monsters in battle.' },
  { id: 'tr-amulet', name: 'Ancient Amulet', valueKind: 'fixed', value: 150, effect: { type: 'undeadKill' }, text: 'Eliminate undead-type monsters in battle.' },
  { id: 'tr-talisman', name: 'Ancient Talisman', valueKind: 'fixed', value: 150, effect: { type: 'undeadKill' }, text: 'Eliminate undead-type monsters in battle.' },
  { id: 'tr-moonlight', name: 'Moonlight Dagger', valueKind: 'fixed', value: 150, effect: { type: 'classBonus', classes: ['Thief', 'Fighter'], amount: 2 }, text: 'Thief or Fighter +2.' },
  { id: 'tr-windbow', name: 'Wind Bow', valueKind: 'fixed', value: 150, effect: { type: 'classBonus', classes: ['Thief', 'Elf'], amount: 2 }, text: 'Thief or Elf +2.' },
  { id: 'tr-goldpile', name: 'Pile of Gold Coin', valueKind: 'fixed', value: 300, open: true, effect: { type: 'returnBonus', amount: 10 }, text: 'OPEN. +10 to your (return) distance.' },
  { id: 'tr-princess', name: 'Princess', valueKind: 'fixed', value: 400, open: true, effect: { type: 'monsterPenalty', amount: 2 }, text: 'OPEN. -2 fighting strength of monsters in battle.' },
  { id: 'tr-crown', name: 'Crown of Kings', valueKind: 'fixed', value: 300, text: 'No special effect.' },
  { id: 'tr-map', name: 'Mysterious Map', valueKind: 'dice', value: 20, dice: 3, text: '3D x 20g. Determined at the end of the game.' },
  { id: 'tr-texts', name: 'Ancient Texts', valueKind: 'dice', value: 50, dice: 1, text: '1D x 50g. Determined at the end of the game.' },
  { id: 'tr-book', name: 'Book of Contraindications', valueKind: 'dice', value: 40, dice: 2, minus: 100, text: '2D x 40g - 100g (negative scores are worth 0). Determined at the end of the game.' },
  { id: 'tr-statue-goddess', name: 'Statue of the Goddess', valueKind: 'dice', value: 0, dice: 1, table: { lo: 1, hi: 4, high: 300, low: 100 }, text: '1D: 1-4 = 300g, 5-6 = 100g. Determined at the end of the game.' },
  { id: 'tr-goldmount', name: 'Mountain of Gold Coins', valueKind: 'fixed', value: 300, effect: { type: 'returnBonus', amount: 10 }, text: '+10 to your (return) distance.' },
  { id: 'tr-silvmount', name: 'Mountain of Silver Coins', valueKind: 'fixed', value: 250, effect: { type: 'returnBonus', amount: 10 }, text: '+10 to your (return) distance.' },
  { id: 'tr-brave', name: 'Statue of the Brave Warrior', valueKind: 'fixed', value: 300, effect: { type: 'returnBonus', amount: 20 }, text: '+20 to your (return) distance.' },
  { id: 'tr-thunderspear', name: 'Thunder Spear', valueKind: 'fixed', value: 250, effect: { type: 'classBonus', classes: ['Fighter'], amount: 5 }, text: 'Fighter +5.' },
  { id: 'tr-burningax', name: 'Burning Ax', valueKind: 'fixed', value: 250, effect: { type: 'classBonus', classes: ['Fighter'], amount: 5 }, text: 'Fighter +5.' },
  { id: 'tr-dragonhelm', name: 'Dragon Helm', valueKind: 'fixed', value: 200, effect: { type: 'classBonus', classes: ['Wizard'], amount: 3 }, text: 'Wizard +3.' },
  { id: 'tr-elfsong', name: 'Elf Song', valueKind: 'fixed', value: 200, effect: { type: 'classBonus', classes: ['Elf'], amount: 3 }, text: 'Elf +3.' },
  { id: 'tr-thiefglove', name: 'Thief\'s Glove', valueKind: 'fixed', value: 200, effect: { type: 'classBonus', classes: ['Thief'], amount: 3 }, text: 'Thief +3.' },
  { id: 'tr-dwarfaxe', name: 'Dwarf\'s War Ax', valueKind: 'fixed', value: 200, effect: { type: 'classBonus', classes: ['Dwarf'], amount: 3 }, text: 'Dwarf +3.' },
  { id: 'tr-gem', name: 'Star Sapphire', valueKind: 'fixed', value: 350, text: 'No special effect.' },
  { id: 'tr-relic', name: 'Ancient Relic', valueKind: 'dice', value: 30, dice: 4, text: '4D x 30g. Determined at the end of the game.' },
];

export const TREASURE: Record<string, TreasureDef> = Object.fromEntries(TREASURE_DEFS.map(d => [d.id, d]));

// Threshold to reach the treasure chest, per the optional multiple-player rule.
export function thresholdFor(playerCount: number): number {
  if (playerCount >= 6) return 70;
  if (playerCount >= 5) return 80;
  return 100;
}
