# Monster Maker — Plan

Multiplayer browser implementation of **Monster Maker** (Sho Project / Epoch),
 modelled on the architecture of the sibling `re-deck-builder` project in
`C:\users\manny\dev`: npm workspaces (`game-core`, `server`, `client`),
TypeScript, React + Vite, `ws` authoritative server, single-origin Render
blueprint. All rules come from `Monster_Maker_Rulebook.pdf` and the card art
in `Documents\My Games\Tabletop Simulator\Mods\Images\monster`.

## Rules implemented (rulebook page refs)
- Setup: 5-card hands, dealt traps discarded & replaced (p6); 2-6 players,
  thresholds 100 / 80 (5p) / 70 (6p) (p22).
- One action per turn — move, place a monster, battle, discard hand — then
  refresh to 5 (p7, p13). Trap on refresh discards down to 1 unless a Thief
  is held (p13). End-phase: no refresh, forced discard if no other action
  is possible (p18).
- Movement: Labyrinth 10/20/30/40; reaching threshold flips to exit and
  draws a treasure; Diversion discards a monster (p8-9); Small Treasure
  Room draws a treasure at distance 0 (p9). Monsters block movement (p8).
- Monsters: one per labyrinth, only on players with labyrinth cards who
  are still entering (p10, p18). Battle = sum of character dice + bonuses
  vs monster power, no accumulating damage (p10-12); Cleric banishes
  Undead and can heal a battle character (p11). Battle treasures apply
  one-per-character and stack (p17).
- Treasures: max 2, OPEN treasures face-up and non-discardable, dice values
  rolled at Victory Judgment (p16-17, p19).
- End phase on first exit (+100g); scoring = treasures + exit bonus −
  distance penalty (excess ×2, shortfall ×10, floor 0); never-reached-chest
  players score 0 (p19-21). Optional reward rules (+100g each, ties none)
  toggleable in the lobby (p22).

## Source material notes
- The `monster` image folder contains **multi-card sheets** (and rulebook
  pages), not individual cards — the engine data was transcribed from the
  rulebook text and the readable individual treasure cards (Holy Sword,
  Mysterious Map, Pile of Gold Coin, Princess, …); the UI renders cards
  as CSS cards from that data instead of slicing sheets.
- Card counts verified: 125 Adventure (50 Labyrinth, 30 Character, 20
  Monster, 5 Diversion, 10 Treasure Room, 5 Trap, 5 Cleric) and 25
  Treasure cards.

## Architecture
- `game-core` — pure, seeded-RNG engine (`engine.ts`), card data (`data.ts`),
  heuristic bot (`bot.ts`), vitest suite.
- `server` — authoritative WebSocket rooms (4-letter codes), per-player
  sanitized views (hands/face-down treasures hidden), bot scheduler.
- `client` — React/Vite lobby, board, hand, battle/place/discard actions,
  trap / third-treasure / cleric-heal prompts, Victory Judgment screen.
- Deploy: `render.yaml` single Web Service (build client, run server,
  `/healthz`).

## Known simplifications (documented for playtesting)
- Return-bonus treasures count toward effective exit distance
  (exitDist + bonuses vs entryDist), per the FAQ stacking note; the
  rulebook's worked examples contain inconsistent figures on this point.
- Battle-treasure assignment is automatic (largest bonus first, one
  treasure per character) rather than a manual pick.
- No persistence: rooms/games live in server memory; reconnect re-joins
  by room code only before the game starts.
