// Nertz over real sockets: two people and eight bots play at once, and two drops race for one pile.
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';

const port = 3998;
const server = spawn('node', ['index.js'], { env: { ...process.env, PORT: port, TIME_SCALE: '0.05' }, stdio: 'inherit' });
await new Promise(r => setTimeout(r, 600));
const connect = id => io(`http://localhost:${port}`, { auth: { id }, transports: ['websocket'] });
const call = (s, event, payload) => new Promise((resolve, reject) => s.emit(event, payload, res => (res.ok ? resolve(res) : reject(Object.assign(new Error(`${event}: ${res.error}`), { code: res.code })))));
const fail = message => { server.kill(); throw new Error(message); };

const alice = connect('alice-nertz-000000000000');
const bob = connect('bob-nertz-00000000000000');
const latest = new Map();
let result = null;
alice.on('room', r => latest.set('alice', r));
bob.on('room', r => latest.set('bob', r));
alice.on('result', r => { result = r; });
const { code } = await call(alice, 'room:create', { profile: { name: 'Alice' } });
await call(bob, 'room:join', { code, profile: { name: 'Bob' } });
for (let i = 0; i < 8; i++) await call(alice, 'room:bot');
await call(alice, 'room:game', { gameId: 'nertz' });
await call(alice, 'room:start');
await new Promise(r => setTimeout(r, 100));
const view = latest.get('alice').game.view;
if (view.players.length !== 10 || view.slots !== 40 || view.hand.nertz !== 13) fail('nertz did not deal 10 players');

// Bots play on their own clocks: the middle fills without anyone taking a turn.
await new Promise(r => setTimeout(r, 1500));
if (!latest.get('alice').game.view.piles.length && !latest.get('alice').game.view.paused) fail('bots did not play');

// Two people acting in the same instant both get answers, and a card that isn't there is refused.
// (The race itself, where the second drop is told who beat it, is checked in sim.mjs.)
const flips = await Promise.all([call(alice, 'game:act', { action: { type: 'flip' } }), call(bob, 'game:act', { action: { type: 'flip' } })].map(p => p.catch(e => e)));
if (flips.some(f => f instanceof Error && !/round is over/.test(f.message))) fail(`flip failed: ${flips.map(f => f.message)}`);
const bad = await call(alice, 'game:act', { action: { type: 'center', from: { zone: 'nertz' }, card: 'S99', pile: 'new' } }).catch(e => e);
if (!(bad instanceof Error)) fail('stale card was accepted');

// Away people count as stuck, so with both people gone the bots finish the game.
await call(alice, 'game:act', { action: { type: 'stuck' } }).catch(() => {});
bob.close();
const started = Date.now();
while (!result && Date.now() - started < 120000) {
  // Alice keeps saying stuck so bots never wait on her.
  await call(alice, 'game:act', { action: { type: 'stuck' } }).catch(() => {});
  await new Promise(r => setTimeout(r, 200));
}
if (!result) fail('nertz game never finished');
if (Math.max(...result.players.map(p => p.points)) < 50) fail('finished under 50');
console.log('nertz', result.summary, result.players.map(p => `${p.name}:${p.points}`).join(' '));
alice.close();
server.kill();
console.log('nertz smoke ok');
