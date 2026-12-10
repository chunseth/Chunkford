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

// Someone who joins mid-game watches: they follow a player's hand, can switch, can't act, and see emotes.
async function checkSpectator() {
  const dave = connect('dave-0000000000000000000');
  let seen = null;
  const emotes = [];
  dave.on('room', room => { seen = room; });
  for (const s of [dave, alice]) s.on('emote', e => emotes.push(e));
  await call(dave, 'room:join', { code, profile: { name: 'Dave' } });
  await new Promise(r => setTimeout(r, 60));
  const g = seen.game;
  if (!g || g.seat !== -1 || g.watching !== 0 || !Array.isArray(g.view.hand)) throw new Error('late joiner should watch seat 0');
  if (seen.players.some(p => p.id === 'dave-0000000000000000000')) throw new Error('late joiner was seated');
  await call(dave, 'room:follow', { target: 'bob-00000000000000000000' });
  await new Promise(r => setTimeout(r, 60));
  if (seen.game.watching !== 1 || seen.game.view.handSizes[1] !== seen.game.view.hand.length) throw new Error('follow did not switch to Bob');
  if (seen.game.view.playable.length || seen.game.view.canCall) throw new Error('spectator view should have no actions');
  await call(dave, 'game:act', { action: { type: 'draw' } }).then(() => { throw new Error('spectator acted'); }, e => { if (!/watching/.test(e.message)) throw e; });
  await call(alice, 'room:follow', { target: 'bob-00000000000000000000' }).then(() => { throw new Error('player followed'); }, e => { if (!/playing/.test(e.message)) throw e; });
  await call(dave, 'emote', { emoji: '🔥' });
  await new Promise(r => setTimeout(r, 60));
  if (emotes.filter(e => e.from === 'dave-0000000000000000000').length !== 2) throw new Error('spectator emote should reach players and spectators');
  // Bets: whole chips up to 25, one per game, spectators only.
  const refuse = (p, pattern) => p.then(() => { throw new Error(`bet allowed: ${pattern}`); }, e => { if (!pattern.test(e.message)) throw e; });
  await refuse(call(dave, 'bet:place', { target: 'alice-0000000000000000', stake: 26 }), /between 1 and 25/);
  await refuse(call(dave, 'bet:place', { target: 'alice-0000000000000000', stake: 2.5 }), /between 1 and 25/);
  await refuse(call(alice, 'bet:place', { target: 'bob-00000000000000000000', stake: 5 }), /own game/);
  const placed = await call(dave, 'bet:place', { target: 'alice-0000000000000000', stake: 10 });
  if (!placed.gameNo) throw new Error('bet should return the game number');
  await refuse(call(dave, 'bet:place', { target: 'bob-00000000000000000000', stake: 5 }), /already/);
  await new Promise(r => setTimeout(r, 60));
  if (seen.myBet?.stake !== 10 || seen.betCount !== 1) throw new Error('bet should show in the room');
  console.log('spectator ok');
  return { dave, seen: () => seen };
}

let spectator = null;
async function playOut(gameId) {
  await call(alice, 'room:game', { gameId, options: { target: 200 } });
  await call(alice, 'room:start');
  if (gameId === 'chunk') spectator = await checkSpectator();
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
      if (gameId === 'speed') {
        const fit = c => v.centers.findIndex(top => top && [1, 12].includes(Math.abs(Number(c.slice(1)) - Number(top.slice(1)))));
        const card = v.hand.find(c => fit(c) >= 0);
        if (!card || v.stuck || v.phase !== 'play') continue;
        try { await call(s, 'game:act', { action: { type: 'play', card, pile: fit(card) } }); } catch (e) { if (!/can’t go|isn't in|Flipping|ready|No game|over/.test(e.message)) throw e; }
        continue;
      }
      if (v.turn !== g.seat) continue;
      if (gameId === 'tile-rummy') action = { type: v.stock ? 'draw' : 'pass' };
      else if (gameId === 'liars-dice') action = v.bid && v.bid.count >= 3 ? { type: 'liar' } : { type: 'bid', count: (v.bid?.count || 0) + 1, face: 6 };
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
await playOut('chunk');
{
  // Dave's bet on Alice settles when Chunk ends. He leaves so he isn't dealt into the next game.
  await new Promise(r => setTimeout(r, 100));
  const settled = spectator.seen().myBetResults?.find(b => b.id === 'dave-0000000000000000000');
  if (!settled || settled.stake !== 10 || typeof settled.won !== 'boolean') throw new Error('bet should settle when the game ends');
  console.log('bet settled:', settled.won ? 'won' : 'lost');
  await call(spectator.dave, 'room:leave');
  spectator.dave.close();
}
for (const id of ['spades', 'president', 'oh-hell', 'bs', 'liars-dice', 'pass-the-chunk', 'farkle', 'yacht', 'bunco']) await playOut(id);
// Bunco filled the table to four with bots.
if (latest.get('alice').seats.length !== 4) throw new Error('bunco should seat 4');
// Speed seats two, so the bots Bunco added step out first.
for (const p of latest.get('alice').players.filter(p => p.bot)) await call(alice, 'room:remove', { target: p.id });
for (const id of ['speed', 'tile-rummy']) await playOut(id);

await new Promise(r => setTimeout(r, 200));
console.log('results', results);
console.log('tally', JSON.stringify(latest.get('alice').tally));
if (results.length !== 24) throw new Error(`expected 24 result events, got ${results.length}`);
alice.close(); bob.close(); server.kill();
console.log('smoke ok');
process.exit(0);
