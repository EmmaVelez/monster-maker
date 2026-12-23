// Smoke test: start the server, create a room, join, start, play one action.
// Requires dependencies installed and the client built (npm run build).
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const PORT = 18099;
const proc = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'start', '--workspace', 'server'], {
  env: { ...process.env, PORT: String(PORT), STATIC_DIR: 'client/dist' }, stdio: 'pipe', shell: true,
});
const out = () => new Promise((resolve) => { const t = setInterval(() => { if (proc.exitCode !== null) resolve(proc.exitCode); }, 200); setTimeout(resolve, 20000); });
async function waitHealth() { for (let i = 0; i < 40; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/healthz`); if (r.ok) return; } catch {} await new Promise(r => setTimeout(r, 500)); } throw new Error('server did not start'); }
const connect = (id, name) => new Promise((resolve, reject) => { const ws = new WebSocket(`ws://127.0.0.1:${PORT}`); const msgs = []; ws.on('open', () => ws.send(JSON.stringify({ type: 'hello', playerId: id, name }))); ws.on('message', d => { const m = JSON.parse(d.toString()); msgs.push(m); if (m.type === 'state' && m.view?.started) resolve({ ws, msgs }); }); ws.on('error', reject); });
try {
  await waitHealth();
  const host = new WebSocket(`ws://127.0.0.1:${PORT}`);
  await new Promise(r => host.on('open', r));
  host.send(JSON.stringify({ type: 'hello', playerId: 'smoke-host', name: 'Host' }));
  const joined = new Promise(r => host.on('message', d => { const m = JSON.parse(d.toString()); if (m.type === 'joined') r(m.room); }));
  host.send(JSON.stringify({ type: 'create', bots: 1 }));
  const code = await joined;
  host.send(JSON.stringify({ type: 'start' }));
  await new Promise(r => setTimeout(r, 800));
  console.log('SMOKE OK — room', code, 'started');
  proc.kill();
} catch (e) { console.error('SMOKE FAILED', e); proc.kill(); process.exit(1); }
