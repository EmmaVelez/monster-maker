# 🏰 Monster Maker

A multiplayer browser deck-building game in the style of the Resident Evil
deck-builder — race through the labyrinth, dodge monsters planted by rivals,
battle with dice, grab treasure, and return safely. Built from the
**Monster Maker** rulebook and card art in the local Tabletop Simulator
`monster` mod folder.

## Play

1. `npm install`
2. `npm run dev:server` (port 8080) and `npm run dev:client` (port 5173)
   — or `npm start` after `npm run build` to serve everything on one origin.
3. Create a room, share the 4-letter code, add bots if you like, and Start.
   2–6 players; a single player is auto-paired with a bot.

Rules summary: one action per turn (move / place monster / battle / discard
then draw to 5), reach the threshold (100, or 80/70 with 5–6 players) to
draw treasure and turn back, first exit gets +100g, overshoot costs 2g per
point and undershoot 10g per point. Full design notes in `PLAN.md`.

## Develop

```
npm test          # engine + server tests (vitest)
npm run typecheck
npm run build     # client bundle into client/dist
npm run smoke     # end-to-end WebSocket smoke test
```

## Deploy to Render

Push this repo to GitHub, then on Render: **New → Web Service → Blueprint**
and select the repo — `render.yaml` builds the client and runs the single
Node service (static files + WebSocket + `/healthz`) on the free plan.
No database is needed; rooms live in memory.

## Layout

- `game-core/` — pure game engine, 125 Adventure + 25 Treasure card data, bot AI
- `server/` — authoritative WebSocket rooms & per-player views
- `client/` — React + Vite UI (CSS-rendered cards)
