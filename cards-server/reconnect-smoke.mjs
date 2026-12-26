// Refreshes and dropped connections: two people and a bot play Chunknames on a local server.
// A refresh opens a new connection before the old one closes; the player must stay in, keep getting
// updates, keep hosting, and play their own turn. Someone away gets the grace period before a bot plays.
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';

const port = 3997;
const SCALE = 0.1; // The grace period is 15s, so 1.5s here.
const server = spawn('node', ['index.js'], { env: { ...process.env, PORT: port, TIME_SCALE: String(SCALE) }, stdio: ['ignore', 'inherit', 'inherit'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
await wait(600);

const connect = id => new Promise((resolve, reject) => {
  const s = io(`http://localhost:${port}`, { auth: { id }, transports: ['websocket'], reconnection: false });
  s.room = null;
  s.on('room', r => { s.room = r; });
  s.once('connect', () => resolve(s));
  s.once('connect_error', reject);
});
const call = (s, event, payload = {}) => new Promise((resolve, reject) => s.timeout(3000).emit(event, payload, (t, r) => (t ? reject(new Error(`${event} timed out`)) : r.ok ? resolve(r) : reject(new Error(r.error)))));
const check = (ok, what) => { if (!ok) { server.kill(); throw new Error(what); } };

const A = 'alice-reconnect-000000', B = 'bob-reconnect-00000000';
let alice = await connect(A);
const bob = await connect(B);
const { code } = await call(alice, 'room:create', { profile: { name: 'Alice' } });
await call(bob, 'room:join', { code, profile: { name: 'Bob' } });
await call(alice, 'room:bot');
await call(alice, 'room:bot');
await call(alice, 'room:game', { gameId: 'chunknames' });
await call(alice, 'room:start');
await wait(100);

// Refresh: the new connection joins, then the old one closes late.
const stale = alice;
alice = await connect(A);
await call(alice, 'room:join', { code, profile: { name: 'Alice' } });
stale.disconnect();
await wait(200);
const me = () => bob.room.seats.find(p => p.id === A);
check(me().connected, 'a late close from the old connection marked Alice away');
check(bob.room.hostId === A, 'Alice lost hosting on a refresh');
check(alice.room?.code === code, 'Alice stopped getting updates after the refresh');
console.log('refresh ok: still connected and hosting');

// Alice is a clue giver (seat 0 or 1). While it's her clue and she's here, nobody plays for her.
const seat = bob.room.seats.findIndex(p => p.id === A);
const myClue = () => alice.room.game?.view.phase === 'clue' && alice.room.game.view.turn === seat && !alice.room.game.view.over;
// Bob plays his side until it's Alice's clue. A game that ends first (the trap) starts again.
async function untilAliceClue() {
  for (let i = 0; i < 400 && !myClue(); i++) {
    const v = bob.room.game?.view;
    if (!v || v.over || !bob.room.playing) { await wait(300); if (!bob.room.playing) await call(alice, 'room:start').catch(() => {}); await wait(100); continue; }
    if (v.canClue) await call(bob, 'game:act', { action: { type: 'clue', word: 'zzyzx', count: 1 } }).catch(() => {});
    else if (v.canGuess) await call(bob, 'game:act', { action: v.canPass ? { type: 'pass' } : { type: 'guess', index: v.uncovered.indexOf(false) } }).catch(() => {});
    await wait(50);
  }
  check(myClue(), 'never got to Alice’s clue');
}
await untilAliceClue();
const logLength = alice.room.game.view.log.length;

// She drops (no refresh yet). Within the grace period nothing is played for her; she comes back and plays.
alice.disconnect();
await wait(15000 * SCALE * 0.6);
check(bob.room.game.view.log.length === logLength, 'a bot played Alice’s turn inside the grace period');
check(!bob.room.seats.find(p => p.id === A).connected, 'Alice shows as away');
check(bob.room.hostId === A, 'hosting passed on before the grace period ran out');
alice = await connect(A);
await call(alice, 'room:join', { code, profile: { name: 'Alice' } });
await wait(15000 * SCALE * 0.8);
check(bob.room.game.view.log.length === logLength, 'the bot’s timer still fired after Alice came back');
await call(alice, 'game:act', { action: { type: 'clue', word: 'qwop', count: 1 } });
console.log('grace ok: nothing played while away, own turn after coming back');

// Gone for good: past the grace period a bot plays and hosting moves to Bob.
await untilAliceClue();
const before = alice.room.game.view.log.length;
alice.disconnect();
await wait(15000 * SCALE + 600);
check(bob.room.game.view.log.length > before, 'nobody played for Alice after the grace period');
check(bob.room.hostId === B, 'hosting didn’t pass to Bob once Alice was gone');
console.log('away ok: bot plays and hosting passes after the grace period');

server.kill();
console.log('reconnect smoke ok');
process.exit(0);
