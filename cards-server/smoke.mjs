// Starts the server, has two people join a room, and plays Chunk and Spades to the end.
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { scoreSet } from './games/farkle.js';
import { subsets } from './dice.js';

const port = 3999;
const server = spawn('node', ['index.js'], { env: { ...process.env, PORT: port, TIME_SCALE: '0.02' }, stdio: 'inherit' });
await new Promise(r => setTimeout(r, 600));
const url = `http://localhost:${port}`;
const connect = id => io(url, { auth: { id }, transports: ['websocket'] });
const call = (s, event, payload) => new Promise((resolve, reject) => s.emit(event, payload, res => (res.ok ? resolve(res) : reject(new Error(`${event}: ${res.error}`)))));

const alice = connect('alice-0000000000000000');
const bob = connect('bob-00000000000000000000');
const latest = new Map();
const results = [];
for (const [name, s] of [['alice', alice], ['bob', bob]]) {
  s.on('room', room => latest.set(name, room));
  s.on('result', r => results.push([name, r.game, r.summary]));
}
const { code } = await call(alice, 'room:create', { profile: { name: 'Alice' } });
await call(bob, 'room:join', { code: code.toLowerCase(), profile: { name: 'Bob' } });
const carol = connect('carol-000000000000000000');
await call(carol, 'room:join', { code, profile: { name: 'alice ' } }).then(() => { throw new Error('duplicate name allowed'); }, e => { if (!/already called/.test(e.message)) throw e; });
carol.close();
for (let i = 0; i < 4; i++) await call(alice, 'room:bot');
await new Promise(r => setTimeout(r, 100));
const six = latest.get('alice');
if (six.players.length !== 6 || six.games.find(g => g.id === 'spades').available) throw new Error('spades should be closed at 6');
await call(alice, 'room:game', { gameId: 'spades' }).then(() => { throw new Error('spades allowed at 6'); }, e => { if (!/seats 4/.test(e.message)) throw e; });
for (const p of six.players.filter(p => p.bot)) await call(alice, 'room:remove', { target: p.id });
try { await call(bob, 'room:start'); throw new Error('non-host started'); } catch (e) { if (e.message === 'non-host started') throw e; }

async function playOut(gameId) {
  await call(alice, 'room:game', { gameId, options: { target: 200 } });
  await call(alice, 'room:start');
  const deadline = Date.now() + 240000;
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 40));
    for (const [name, s] of [['alice', alice], ['bob', bob]]) {
      const room = latest.get(name);
      const g = room?.game;
      if (!room?.playing || !g) continue;
      const v = g.view;
      let action;
      if (gameId === 'bs') {
        if (v.myTurn) action = { type: 'play', cards: [v.hand[0]] };
        else if (v.canCall && !v.allowed) action = { type: Math.random() < 0.2 ? 'call' : 'allow' };
        else continue;
        try { await call(s, 'game:act', { action }); } catch (e) { if (!/turn|nothing/.test(e.message)) throw e; }
        continue;
      }
      if (v.turn !== g.seat) continue;
      if (gameId === 'liars-dice') action = v.bid && v.bid.count >= 3 ? { type: 'liar' } : { type: 'bid', count: (v.bid?.count || 0) + 1, face: 6 };
      else if (gameId === 'bunco' || gameId === 'pass-the-chunk') action = { type: 'roll' };
      else if (gameId === 'yacht') action = v.rollsLeft === 2 ? { type: 'roll', hold: [0] } : { type: 'score', cat: Object.keys(v.preview || {})[0] };
      else if (gameId === 'farkle') {
        if (v.paused) continue;
        const keep = subsets(v.roll.length).filter(ix => scoreSet(ix.map(i => v.roll[i])) !== null).sort((a, b) => b.length - a.length)[0];
        const pts = v.turnPoints + scoreSet(keep.map(i => v.roll[i]));
        action = { type: pts >= 500 && keep.length < v.roll.length ? 'bank' : 'roll', keep };
      } else if (gameId === 'president') action = v.plays.length ? { type: 'play', cards: v.plays[0] } : { type: 'pass' };
      else if (gameId === 'oh-hell' && v.phase === 'bid') action = { type: 'bid', bid: v.forbidden === 0 ? 1 : 0 };
      else if (gameId === 'spades' && v.phase === 'bid') action = { type: 'bid', bid: 3 };
      else if (v.canCall) action = { type: 'call' };
      else if (v.playable.length) action = { type: 'play', card: v.playable[0], color: 'O' };
      else if (v.pending) action = { type: 'take' };
      else action = { type: v.drew || !v.stock ? 'pass' : 'draw' };
      try { await call(s, 'game:act', { action }); } catch (e) { if (!/turn/.test(e.message)) throw e; }
    }
    if (latest.get('alice')?.playing === false && latest.get('alice')?.game?.view.over) return;
  }
  throw new Error(`${gameId} did not finish`);
}
for (const id of ['chunk', 'spades', 'president', 'oh-hell', 'bs', 'liars-dice', 'pass-the-chunk', 'farkle', 'yacht', 'bunco']) await playOut(id);
// Bunco filled the table to four with bots.
if (latest.get('alice').seats.length !== 4) throw new Error('bunco should seat 4');
await new Promise(r => setTimeout(r, 200));
console.log('results', results);
console.log('tally', JSON.stringify(latest.get('alice').tally));
if (results.length !== 20) throw new Error(`expected 20 result events, got ${results.length}`);
alice.close(); bob.close(); server.kill();
console.log('smoke ok');
process.exit(0);
