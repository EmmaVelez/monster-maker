import { useEffect, useRef, useState } from 'react';

type Def = any;
interface HandCardView { uid: string; def: Def }
interface TreasureView { uid: string; revealed: boolean; def: Def | null }
interface PlayerView {
  id: string; name: string; isBot: boolean; isMe: boolean; handCount: number;
  hand: HandCardView[];
  labyrinth: HandCardView[];
  monster: { uid: string; def: Def; placedBy: string } | null;
  entryDist: number; exitDist: number; exiting: boolean; exited: boolean;
  treasures: TreasureView[]; stats: any; exitBonus: boolean;
}
interface Pending {
  type: 'trap' | 'treasureDiscard' | 'heal'; playerId: string;
  drawnUid?: string; clericHandUids?: string[]; battleCharUids?: string[]; battleCharDefs?: { uid: string; def: Def }[];
}
interface View {
  room: string; started?: boolean; threshold?: number; rewards?: boolean;
  current?: number; phase?: string; endPhase?: boolean; firstExiter?: string | null;
  deckCount?: number; discardCount?: number; treasureDeckCount?: number;
  pending: Pending | null; log: string[]; players: PlayerView[]; seats?: any[]; hostId?: string; wantBots?: number;
  scores?: { playerId: string; treasures: number; treasureRolls: string[]; exitBonus: number; penalty: number; rewards: number; total: number }[] | null;
}

const wsUrl = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
const playerId = () => {
  let id = sessionStorage.getItem('mm-player-id');
  if (!id) { id = `p-${Math.random().toString(36).slice(2, 10)}`; sessionStorage.setItem('mm-player-id', id); }
  return id;
};

// Card image mappings - using local artwork from Tabletop Simulator monster folder
const cardImages: Record<string, string> = {
  // Characters
  'ch-irene': '/cards/7r3Bdzs7.png',
  'ch-sigurd': '/cards/w7bXpzf17.png',
  'ch-diane': '/cards/vzdqkkh21.png',
  'ch-goran': '/cards/vqCyZRB5.png',
  'ch-mira': '/cards/vkrznv21.png',
  'ch-ken': '/cards/TYx8dSW10.png',
  'ch-lise': '/cards/TYrWfqp20.png',
  'ch-arthur': '/cards/QHyM1c19.png',
  'ch-faerie': '/cards/vpmqwGwMostDiscardedTreasures.png',
  'ch-robin': '/cards/vDvts6k22.png',
  'ch-jack': '/cards/vjwtddd23.png',
  'ch-sable': '/cards/v3rvdWf13.png',
  'ch-bram': '/cards/cop1Psfvc25.png',
  'ch-thorin': '/cards/ooMN99Jj224.png',
  'ch-owen': '/cards/oMN99Jj224.png',
  'ch-merlin': '/cards/oMhT913qALTERNATEPATH.png',
  'ch-zora': '/cards/oZFm3FrTRAP.png',
  'ch-igor': '/cards/oDjpPcSREVERSEADVENTURECARDjpg.jpg',
  'ch-alda': '/cards/oF5XprS515.png',
  'ch-pell': '/cards/oGFrVznm14.png',
  'ch-nina': '/cards/oDjpPcSREVERSEADVENTURECARDjpg.jpg',
  'ch-fenn': '/cards/oFmgnjq43.png',
  'ch-ursa': '/cards/oZFm3FrTRAP.png',
  'ch-syl': '/cards/oDjpPcSREVERSEADVENTURECARDjpg.jpg',
  'ch-kai': '/cards/oFhy3nYL2.png',
  'ch-wilhelm': '/cards/ombNJy8n6.png',
  'ch-astrid': '/cards/w7bXpzf17.png',
  'ch-yuri': '/cards/oF5XprS515.png',
  'ch-luna': '/cards/oGFrVznm14.png',
  'ch-vesna': '/cards/oDjpPcSREVERSEADVENTURECARDjpg.jpg',
  
  // Monsters
  'mo-goblin': '/cards/vqCyZRB5.png',
  'mo-gargoyle': '/cards/vkrznv21.png',
  'mo-wyvern': '/cards/TYx8dSW10.png',
  'mo-hellhound': '/cards/vpmqwGwMostDiscardedTreasures.png',
  'mo-skeleton': '/cards/vjwtddd23.png',
  'mo-zombie': '/cards/v3rvdWf13.png',
  'mo-vampire': '/cards/cop1Psfvc25.png',
  'mo-banshee': '/cards/cop1Psfvc25.png',
  'mo-dragon': '/cards/oZFm3FrTRAP.png',
  'mo-ogre': '/cards/oF5XprS515.png',
  'mo-spider': '/cards/oDjpPcSREVERSEADVENTURECARDjpg.jpg',
  'mo-troll': '/cards/oDjpPcSREVERSEADVENTURECARDjpg.jpg',
  'mo-wolf': '/cards/oGFrVznm14.png',
  'mo-phantom': '/cards/vqCyZRB5.png',
  'mo-minotaur': '/cards/w7bXpzf17.png',
  'mo-succubus': '/cards/vzdqkkh21.png',
  'mo-golem': '/cards/oDjpPcSREVERSEADVENTURECARDjpg.jpg',
  'mo-wraith': '/cards/oZFm3FrTRAP.png',
  'mo-kraken': '/cards/oFhy3nYL2.png',
  'mo-basilisk': '/cards/ombNJy8n6.png',
  
  // Labyrinth cards
  'lab10-0': '/cards/o2yQXYsTMostLabrinthCards.png',
  'lab20-0': '/cards/o2yQXYsTMostLabrinthCards.png',
  'lab30-0': '/cards/o2yQXYsTMostLabrinthCards.png',
  'lab40-0': '/cards/o2yQXYsTMostLabrinthCards.png',
  
  // Diversion, Treasure Room, Trap
  'div-0': '/cards/oDjpPcSREVERSEADVENTURECARDjpg.jpg',
  'str-0': '/cards/vqCyZRB5.png',
  'trap-0': '/cards/oZFm3FrTRAP.png',
  
  // Cleric
  'cleric-0': '/cards/XDRTtcDCLERIC.png',
};

// Fallback images for cards not in the mapping
const getCardImage = (def: Def, uid: string): string => {
  const imageId = def.id || uid;
  
  // Try to find matching image
  if (cardImages[imageId]) {
    return cardImages[imageId];
  }
  
  // Fallback based on card kind
  switch (def.kind) {
    case 'labyrinth':
      return '/cards/o2yQXYsTMostLabrinthCards.png';
    case 'diversion':
      return '/cards/oDjpPcSREVERSEADVENTURECARDjpg.jpg';
    case 'treasureRoom':
      return '/cards/vqCyZRB5.png';
    case 'trap':
      return '/cards/oZFm3FrTRAP.png';
    case 'cleric':
      return '/cards/XDRTtcDCLERIC.png';
    case 'character':
      return '/cards/w7bXpzf17.png';
    case 'monster':
      return '/cards/vqCyZRB5.png';
    default:
      return '/cards/oDjpPcSREVERSEADVENTURECARDjpg.jpg';
  }
};

const getCardBackImage = (): string => {
  return '/cards/Cwpwt7cBACK.png';
};

const cardClass = (def: Def) => `card k-${def.kind}`;
const strength = (def: Def) => def.kind === 'character' ? `${def.dice}D+${def.bonus ?? 0} ${def.cls ?? ''}`.trim() : def.kind === 'monster' ? `⚔ ${def.power}${def.undead ? ' · Undead' : ''}` : def.kind === 'labyrinth' ? `Distance ${def.distance}` : def.kind === 'treasureRoom' ? 'Draw a treasure · 0' : def.kind === 'diversion' ? 'Discard a monster · 0' : def.kind === 'trap' ? 'Discard down to 1!' : def.kind === 'cleric' ? 'Cleric' : '';

function CardFace({ view, selected, onClick, back = false }: { view: HandCardView; selected?: boolean; onClick?: () => void; back?: boolean }) {
  const d = view.def;
  const imgId = def.id || view.uid;
  const imageSrc = back ? getCardBackImage() : getCardImage(d, imgId);
  
  return (
    <button className={`${cardClass(d)} ${selected ? 'selected' : ''}`} onClick={onClick} disabled={!onClick}>
      {back ? (
        // Card back - just show the back image
        <img 
          src={imageSrc} 
          alt="Card back" 
          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '8px' }}
        />
      ) : (
        // Card front with art
        <>
          <div style={{
            position: 'relative',
            width: '100%',
            height: '200px',
            marginBottom: '0.5rem',
            borderRadius: '8px',
            overflow: 'hidden',
            border: '2px solid #8b6945'
          }}>
            <img 
              src={imageSrc} 
              alt={d.name} 
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>
          <span className="card-kind">{d.kind}</span>
          <span className="card-name">{d.name}</span>
          <span className="card-stat">{strength(d)}</span>
          <span className="card-text">{d.text}</span>
        </>
      )}
    </button>
  );
}

export default function App() {
  const [name, setName] = useState(() => localStorage.getItem('mm-name') ?? '');
  const [joinCode, setJoinCode] = useState('');
  const [bots, setBots] = useState(1);
  const [rewards, setRewards] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [targetId, setTargetId] = useState('');
  const [mode, setMode] = useState<'idle' | 'battle' | 'place' | 'discard'>('idle');
  const [healChoice, setHealChoice] = useState({ returnUid: '', clericUid: '' });
  const wsRef = useRef<WebSocket | null>(null);
  const idRef = useRef(playerId());

  useEffect(() => {
    const ws = new WebSocket(wsUrl()); wsRef.current = ws;
    ws.onopen = () => { setConnected(true); ws.send(JSON.stringify({ type: 'hello', playerId: idRef.current, name })); };
    ws.onclose = () => setConnected(false);
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'state') { setView(msg.view); setSelected([]); setMode('idle'); }
      if (msg.type === 'error') setError(msg.message);
    };
    return () => ws.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = (obj: any) => { if (wsRef.current?.readyState === 1) wsRef.current.send(JSON.stringify(obj)); };
  const act = (action: any) => { setSelected([]); setMode('idle'); send({ type: 'action', action }); };
  // Lobby views (before the game starts) have no `players` array — only `seats`.
  const me = view?.players?.find(p => p.isMe);
  const myTurn = view?.started && !view.pending && me && view.current === view.players.indexOf(me) && !me.exited;
  const pendingMine = view?.pending && me && view.pending.playerId === me.id;

  if (!view) return <main className="lobby">
    <h1>🏰 Monster Maker</h1>
    <p className="tagline">Race through the labyrinth, grab treasure, and get back out — but watch for monsters planted in your path.</p>
    <p className="status">{connected ? '🟢 Connected to server' : '🔴 Connecting…'}</p>
    {error && <p className="error">{error}</p>}
    <label>Your name <input value={name} onChange={e => { setName(e.target.value); localStorage.setItem('mm-name', e.target.value); }} placeholder="Adventurer" /></label>
    <div className="row">
      <button className="primary" onClick={() => send({ type: 'create', rewards, bots })}>Create room</button>
      <label>Bots <input type="number" min={0} max={5} value={bots} onChange={e => setBots(Number(e.target.value))} /></label>
      <label><input type="checkbox" checked={rewards} onChange={e => setRewards(e.target.checked)} /> Reward rules (+100g)</label>
    </div>
    <div className="row">
      <input value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} placeholder="ROOM CODE" maxLength={4} />
      <button onClick={() => joinCode && send({ type: 'join', code: joinCode })}>Join room</button>
    </div>
    <details><summary>How to play</summary>
      <ol><li>On your turn do <b>one</b> action: move (Labyrinth card), place a Monster on another player, battle your monster with Character cards (roll dice!), or discard cards.</li>
      <li>Then draw back up to 5 Adventure cards. A Trap forces you to discard down to 1 card (unless you hold a Thief).</li>
      <li>Reach {100} distance to draw a Treasure and flip to exit. Get back with exit distance ≥ entry distance — overshoot costs 2g per point, undershoot costs 10g per point.</li>
      <li>First player out gets +100g. Highest score after everyone returns wins.</li></ol></details>
  </main>;

  if (!view.started) return <main className="lobby">
    <h1>🏰 Room {view.room}</h1>
    <p>Share this code: <b className="code">{view.room}</b></p>
    {error && <p className="error">{error}</p>}
    <h3>Players ({view.seats?.length ?? 0}/6)</h3>
    <ul>{(view.seats ?? []).map((s: any) => <li key={s.id}>{s.name} {s.id === view.hostId ? '👑 host' : ''} {s.isBot ? '(bot)' : ''}</li>)}</ul>
    <p>{view.wantBots ? `${view.wantBots} bot(s) will fill the table on start.` : 'No bots requested — start with at least 2 humans (1 bot is auto-added if you start alone).'}</p>
    <button className="primary" disabled={view.hostId !== idRef.current} onClick={() => send({ type: 'start' })}>
      {view.hostId !== idRef.current ? 'Waiting for host to start…' : 'Start game'}</button>
    <button onClick={() => send({ type: 'leave' })}>Leave</button>
  </main>;

  const curPlayer = view.players[view.current ?? 0];
  return <main className="game">
    <header>
      <h1>🏰 Monster Maker <small>Room {view.room}</small></h1>
      <span className="turn">Turn: <b>{curPlayer?.name}</b>{myTurn ? ' (you!)' : ''}{view.endPhase ? ' · ⚠️ END PHASE — no hand refresh' : ''}</span>
      <span className="deck">Deck {view.deckCount} · Discard {view.discardCount} · Treasure deck {view.treasureDeckCount} · Threshold {view.threshold}</span>
    </header>
    {error && <p className="error">{error}</p>}
    {view.phase === 'finished' && view.scores && <section className="scores">
      <h2>🏆 Victory Judgment</h2>
      {view.scores.map(sc => {
        const p = view.players.find(x => x.id === sc.playerId)!;
        return <div key={sc.playerId} className={sc.total === Math.max(...view.scores!.map(s => s.total)) ? 'winner' : ''}>
          <b>{p.name}</b> — treasures {sc.treasures}g{sc.treasureRolls.length ? ` (${sc.treasureRolls.join('; ')})` : ''} + exit bonus {sc.exitBonus}g − penalty {sc.penalty}g + rewards {sc.rewards}g = <b>{sc.total}g</b>
        </div>;
      })}
      <button className="primary" onClick={() => location.reload()}>Play again</button>
    </section>}
    <div className="board">
      {view.players.map(p => <section key={p.id} className={`player ${p.id === me?.id ? 'me' : ''} ${view.current === view.players.indexOf(p) ? 'active' : ''}`}>
        <h3>{p.isMe ? '🧑‍🤝‍🧑' : p.isBot ? '🤖' : '🧑'} {p.name} {p.exited ? '🏁 exited' : p.exiting ? '↩ exiting' : '↪ entering'} {p.exitBonus ? '⭐ +100' : ''}</h3>
        <p className="dist">Entry {p.entryDist} / {view.threshold} · Exit {p.exitDist} · Hand: {p.handCount}</p>
        <div className="labyrinth">
          {p.labyrinth.length === 0 && <span className="empty">No labyrinth cards yet</span>}
          {p.labyrinth.map(c => <div key={c.uid} className="mini">{c.def.kind === 'labyrinth' ? `+${c.def.distance}` : c.def.kind === 'diversion' ? 'diversion' : 'treasure room'}</div>)}
          {p.monster && <div className="mini monster">👹 {p.monster.def.name} ⚔{p.monster.def.power}{p.monster.def.undead ? ' (undead)' : ''} <small>by {view.players.find(x => x.id === p.monster!.placedBy)?.name}</small></div>}
        </div>
        <div className="treasures">
          {p.treasures.length === 0 && <span className="empty">No treasures</span>}
          {p.treasures.map(t => t.revealed && t.def ?
            <div key={t.uid} className="treasure">💰 {t.def.name} {t.def.open ? '🔓 OPEN' : ''} <small>{t.def.text}</small></div> :
            <div key={t.uid} className="treasure hidden">💰 Hidden treasure</div>)}
        </div>
        {p.id === me?.id && <div className="stats">Defeated {p.stats.monstersDefeated} · Placed {p.stats.monstersPlaced} · Labyrinth {p.stats.labyrinthCards} · Traps {p.stats.trapsDrawn} · Treasures discarded {p.stats.treasuresDiscarded}</div>}
      </section>)}
    </div>
    {me && <section className="hand-panel">
      <h2>Your hand {myTurn ? '— choose one action' : pendingMine ? '— decision needed' : ''}</h2>
      <div className="hand">
        {me.hand.map(c => {
          const selectable = !!myTurn && (
            mode === 'discard' ? true :
            mode === 'battle' ? ['character', 'cleric'].includes(c.def.kind) && !!me.monster :
            mode === 'place' ? c.def.kind === 'monster' :
            mode === 'idle' && ['labyrinth', 'diversion', 'treasureRoom'].includes(c.def.kind));
          return <CardFace key={c.uid} view={c} selected={selected.includes(c.uid)} onClick={selectable ? () => {
            if (mode === 'idle') {
              if (c.def.kind === 'labyrinth' && me.monster) { setError('A monster blocks your labyrinth — battle it, divert, or discard.'); return; }
              if (c.def.kind === 'treasureRoom' && me.monster) { setError('A monster blocks your labyrinth.'); return; }
              setError(''); act({ type: 'move', cardUid: c.uid });
            } else setSelected(prev => prev.includes(c.uid) ? prev.filter(u => u !== c.uid) : [...prev, c.uid]);
          } : undefined} />;
        })}
        {me.hand.length === 0 && <p>No cards in hand.</p>}
      </div>
      {myTurn && <div className="actions">
        <button disabled={!me.monster} onClick={() => { setMode('battle'); setSelected([]); }}>⚔ Battle monster</button>
        <button onClick={() => { setMode('place'); setSelected([]); }}>👹 Place monster</button>
        <button onClick={() => { setMode('discard'); setSelected([]); }}>🗑 Discard hand</button>
        {mode === 'battle' && <><span>Selected: {selected.length}</span><button className="primary" disabled={!selected.length} onClick={() => act({ type: 'battle', cardUids: selected })}>Roll dice!</button></>}
        {mode === 'place' && <><select value={targetId} onChange={e => setTargetId(e.target.value)}>
          <option value="">Target player…</option>
          {view.players.filter(t => t.id !== me.id && !t.exiting && !t.exited && !t.monster && t.labyrinth.length > 0).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select><button className="primary" disabled={!selected.length || !targetId} onClick={() => act({ type: 'placeMonster', cardUid: selected[0], targetId })}>Place!</button></>}
        {mode === 'discard' && <button className="primary" disabled={view.endPhase && selected.length === 0 && !view.players[view.current ?? 0].hand.length} onClick={() => act({ type: 'discard', cardUids: selected })}>Discard {selected.length} card(s)</button>}
        <button onClick={() => setMode('idle')}>Cancel</button>
      </div>}
    </section>}
    {pendingMine && view.pending?.type === 'trap' && <section className="modal">
      <h2>🪤 Trap!</h2><p>You drew a Trap Card. Discard all but <b>one</b> card — choose the keeper:</p>
      <div className="hand">{me!.hand.map(c => <CardFace key={c.uid} view={c} selected={selected[0] === c.uid} onClick={() => setSelected([c.uid])} />)}</div>
      <button className="primary" disabled={!selected.length} onClick={() => act({ type: 'resolveTrap', keepUid: selected[0] })}>Keep this card</button>
    </section>}
    {pendingMine && view.pending?.type === 'treasureDiscard' && <section className="modal">
      <h2>💰 Third treasure!</h2><p>Maximum is 2 treasures. Discard one <b>non-OPEN</b> treasure (the drawn one is face-down and unlisted until you choose):</p>
      {me!.treasures.filter(t => !t.def?.open).map(t => <button key={t.uid} onClick={() => act({ type: 'resolveTreasureDiscard', discardUid: t.uid })}>Discard {t.revealed && t.def ? t.def.name : 'hidden treasure'}</button>)}
      <p className="hint">If only OPEN treasures can be discarded, use "Discard drawn treasure":</p>
      <button onClick={() => act({ type: 'resolveTreasureDiscard', discardUid: view.pending!.drawnUid! })}>Discard the newly drawn treasure</button>
    </section>}
    {pendingMine && view.pending?.type === 'heal' && <section className="modal">
      <h2>✨ Cleric healing</h2><p>Discard a Cleric still in your hand to return one character used in the battle?</p>
      <div className="row">{(view.pending!.battleCharDefs ?? []).map(({ uid, def }) => <button key={uid} className={healChoice.returnUid === uid ? 'primary' : ''} onClick={() => setHealChoice({ ...healChoice, returnUid: uid })}>↩ Return {def.name}</button>)}</div>
      <div className="row">{view.pending!.clericHandUids!.map(uid => <button key={uid} className={healChoice.clericUid === uid ? 'primary' : ''} onClick={() => setHealChoice({ ...healChoice, clericUid: uid })}>✨ Spend a Cleric</button>)}</div>
      <button className="primary" disabled={!healChoice.returnUid || !healChoice.clericUid} onClick={() => act({ type: 'resolveHeal', heal: true, returnUid: healChoice.returnUid, clericUid: healChoice.clericUid })}>Heal</button>
      <button onClick={() => act({ type: 'resolveHeal', heal: false })}>No thanks</button>
    </section>}
    <aside className="log"><h3>📜 Game log</h3><ul>{view.log.map((l, i) => <li key={i}>{l}</li>)}</ul></aside>
  </main>;
}
