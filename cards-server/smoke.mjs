// Starts the server, has two people join a room, and plays Chunk and Spades to the end.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { io } from 'socket.io-client';
import { scoreSet } from './games/farkle.js';
import { subsets } from './dice.js';

// A fake chip bank standing in for the Supabase functions, with everyone starting at 100 chips.
const bank = { balances: new Map(), refs: new Set(), calls: [] };
const balance = name => bank.balances.get(name.trim().toLowerCase()) ?? 100;
const move = (name, delta, ref) => {
  if (ref && bank.refs.has(ref)) return null;
  const next = balance(name) + delta;
  if (next < 0) throw new Error('Not enough chips.');
  bank.balances.set(name.trim().toLowerCase(), next);
  if (ref) bank.refs.add(ref);
  return next;
};
const bankServer = createServer((req, res) => {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    const fn = req.url.split('/').pop();
    const a = JSON.parse(body);
    bank.calls.push({ fn, ...a });
    const send = (status, out) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(out)); };
    try {
      if (a.p_secret !== 'smoke-secret') throw new Error('Not the room server.');
      if (fn === 'card_srv_bet') {
        const cap = Math.min(25, Math.floor(balance(a.p_name) * 0.25));
        if (a.p_stake > cap) throw new Error(`You can bet up to ${cap} chips.`);
        return send(200, { chips: move(a.p_name, -a.p_stake, a.p_ref) });
      }
      if (fn === 'card_srv_pay') {
        const out = {};
        for (const item of a.p_items) { const b = move(item.name, item.amount, item.ref); if (b !== null) out[item.name.toLowerCase()] = b; }
        return send(200, out);
      }
      if (fn === 'card_srv_tip') return send(200, { from: move(a.p_from, -a.p_amount, a.p_ref + ':from'), to: move(a.p_to, a.p_amount, a.p_ref + ':to') });
      send(404, { message: 'no such function' });
    } catch (error) { send(400, { message: error.message }); }
  });
}).listen(0);
await new Promise(r => bankServer.once('listening', r));

const port = 3999;
const server = spawn('node', ['index.js'], { env: { ...process.env, PORT: port, TIME_SCALE: '0.02',
  CHIPS_SECRET: 'smoke-secret', SUPABASE_URL: `http://localhost:${bankServer.address().port}` }, stdio: 'inherit' });
process.on('exit', () => server.kill());
await new Promise(r => setTimeout(r, 600));
const url = `http://localhost:${port}`;
const connect = id => io(url, { auth: { id }, transports: ['websocket'] });
const call = (s, event, payload) => new Promise((resolve, reject) => s.emit(event, payload, res => (res.ok ? resolve(res) : reject(new Error(`${event}: ${res.error}`)))));

const alice = connect('alice-0000000000000000');
const bob = connect('bob-00000000000000000000');
const latest = new Map();
const results = [];
const chipEvents = [];
for (const [name, s] of [['alice', alice], ['bob', bob]]) {
  s.on('room', room => latest.set(name, room));
  s.on('chips', ({ chips }) => chipEvents.push([name, chips]));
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
if (six.players.length !== 6 || six.games.find(g => g.id === 'oh-hell').max !== 20 || six.games.find(g => g.id === 'spades').tableMax !== 4) throw new Error('spades and oh hell should split into tables');
if (!six.games.find(g => g.id === 'spades').available || six.games.find(g => g.id === 'farkle').max !== 8) throw new Error('spades should open at 6, farkle stays one table');
// A game that seats fewer than the lobby can still be picked: the extra players watch it.
await call(alice, 'room:game', { gameId: 'speed' });
await call(alice, 'room:game', { gameId: 'chunk' });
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
  bank.balances.set('dave', 20);
  await refuse(call(dave, 'bet:place', { target: 'alice-0000000000000000', stake: 10 }), /up to 5 chips/);
  bank.balances.set('dave', 100);
  const placed = await call(dave, 'bet:place', { target: 'alice-0000000000000000', stake: 10 });
  if (!placed.gameNo) throw new Error('bet should return the game number');
  if (placed.chips !== 90) throw new Error('bet should take the stake from the chip bank');
  await refuse(call(dave, 'bet:place', { target: 'bob-00000000000000000000', stake: 5 }), /already/);
  await new Promise(r => setTimeout(r, 60));
  if (seen.myBet?.stake !== 10 || seen.betCount !== 1) throw new Error('bet should show in the room');
  console.log('spectator ok');
  return { dave, seen: () => seen };
}

let spectator = null;
const wordActs = new Set();
async function playOut(gameId, onStart) {
  await call(alice, 'room:game', { gameId, options: { target: 200 } });
  await call(alice, 'room:start');
  if (gameId === 'chunk') spectator = await checkSpectator();
  if (onStart) await onStart();
  const deadline = Date.now() + 240000;
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 40));
    for (const [name, s] of [['alice', alice], ['bob', bob]]) {
      const room = latest.get(name);
      const g = room?.game;
      // With several tables, yours can finish while the others play on.
      if (!room?.playing || !g || g.view.over) continue;
      const v = g.view;
      let action;
      if (gameId === 'chunkergories') {
        // Both people write at once and press done; Alice votes out Bob's first answer.
        const step = `${name}:${g.gameNo}:${v.round}:${v.phase}`;
        if (v.phase === 'write' && v.sheets) throw new Error('chunkergories showed lists while writing');
        if (v.phase === 'write' && !wordActs.has(step)) {
          wordActs.add(step);
          const answers = v.cats.map((_, c) => (c < 3 ? `${v.letter}${name}${c}` : c === 3 ? `the ${v.letter}same` : ''));
          await call(s, 'game:act', { action: { type: 'done', answers } });
        } else if (v.phase === 'review' && !wordActs.has(step)) {
          wordActs.add(step);
          if (name === 'alice') await call(s, 'game:act', { action: { type: 'vote', cat: 0, target: room.seats.findIndex(p => p.name === 'Bob') } });
          await call(s, 'game:act', { action: { type: 'reviewed' } });
        }
        continue;
      }
      if (gameId === 'bs') {
        if (v.myTurn) action = { type: 'play', cards: [v.hand[0]] };
        else if (v.canCall && !v.allowed) action = { type: Math.random() < 0.2 ? 'call' : 'allow' };
        else continue;
        try { await call(s, 'game:act', { action }); } catch (e) { if (!/turn|nothing/.test(e.message)) throw e; }
        continue;
      }
      if (gameId === 'chunknames') {
        // Alice and Bob sit first, so they give the clues and see the key; bots fill in as guessers.
        if (!v.key || v.myTeam !== g.seat % 2) throw new Error('chunknames clue givers should see the key');
        if (v.canClue) action = { type: 'clue', word: 'quokka', count: 1 };
        else if (v.canGuess) action = { type: 'guess', index: v.uncovered.indexOf(false) };
        else continue;
        try { await call(s, 'game:act', { action }); } catch (e) { if (!/turn/.test(e.message)) throw e; }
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
      else if (gameId === 'yacht') action = v.toRoll ? { type: 'roll', hold: [] } : v.rollsLeft === 2 ? { type: 'roll', hold: [0] } : { type: 'score', cat: Object.keys(v.preview || {})[0] };
      else if (gameId === 'farkle') {
        if (v.paused) continue;
        if (v.toRoll) action = { type: 'roll' };
        else {
          const keep = subsets(v.roll.length).filter(ix => scoreSet(ix.map(i => v.roll[i])) !== null).sort((a, b) => b.length - a.length)[0];
          const pts = v.turnPoints + scoreSet(keep.map(i => v.roll[i]));
          action = { type: pts >= 500 && keep.length < v.roll.length ? 'bank' : 'roll', keep };
        }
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
  if (balance('dave') !== (settled.won ? 110 : 90)) throw new Error(`a ${settled.won ? 'won' : 'lost'} bet left Dave with ${balance('dave')}`);
  await call(spectator.dave, 'room:leave');
  spectator.dave.close();
}
for (const id of ['spades', 'president', 'oh-hell', 'bs', 'liars-dice', 'pass-the-chunk', 'farkle', 'yacht', 'chunknames', 'bunco']) await playOut(id);
// Bunco filled the table to four with bots.
if (latest.get('alice').seats.length !== 4) throw new Error('bunco should seat 4');
// Chunkergories: two rounds' worth of checks with the bots Bunco left at the table.
await call(alice, 'room:game', { gameId: 'chunkergories', options: { rounds: 1 } });
if (latest.get('alice').options.rounds !== 1 || latest.get('alice').options.target !== 200) throw new Error('chunkergories rounds should not touch the target score');
await playOut('chunkergories');
{
  const v = latest.get('alice').game.view;
  const seats = latest.get('alice').seats;
  const [a, b] = ['Alice', 'Bob'].map(n => seats.findIndex(p => p.name === n));
  if (v.marks[0][b] !== 'out' || v.marks[3][a] !== 'dup' || v.marks[3][b] !== 'dup') throw new Error(`chunkergories marks wrong: ${JSON.stringify(v.marks.slice(0, 4))}`);
  if (v.totals[a] !== 3 || v.totals[b] !== 2) throw new Error(`chunkergories totals wrong: ${v.totals}`);
  console.log('chunkergories ok', v.totals.join());
}

// Speed seats two, so the bots Bunco added step out first.
for (const p of latest.get('alice').players.filter(p => p.bot)) await call(alice, 'room:remove', { target: p.id });
for (const id of ['speed', 'tile-rummy']) await playOut(id);


// Big rooms: Spades splits 7 into two tables of four (a bot fills the second), and they play at the same time.
// Oh Hell keeps 7 at one table and splits 8 into two tables of four. A spectator switches between tables.
for (const p of latest.get('alice').players.filter(p => p.bot)) await call(alice, 'room:remove', { target: p.id });
for (let i = 0; i < 5; i++) await call(alice, 'room:bot');
let erin = null;
await playOut('spades', async () => {
  await new Promise(r => setTimeout(r, 60));
  const a = latest.get('alice');
  if (a.game.tables?.length !== 2 || a.seats.length !== 4 || a.game.table !== 0) throw new Error('spades at 7 should split into 2 tables of 4');
  if (!a.game.tables.every(t => t.players.length === 4)) throw new Error('each spades table seats 4');
  erin = connect('erin-0000000000000000000');
  let seen = null;
  erin.on('room', room => { seen = room; });
  await call(erin, 'room:join', { code, profile: { name: 'Erin' } });
  await new Promise(r => setTimeout(r, 60));
  if (seen.game.seat !== -1 || seen.game.table !== 0) throw new Error('spectator should start at the table with people');
  await call(erin, 'room:table', { table: 1 });
  await new Promise(r => setTimeout(r, 60));
  const second = a.game.tables[1].players.map(p => p.id);
  if (seen.game.table !== 1 || seen.seats.map(p => p.id).join() !== second.join() || !Array.isArray(seen.game.view.hand)) throw new Error('spectator should see table 2');
  await call(erin, 'room:follow', { target: second[2] });
  await new Promise(r => setTimeout(r, 60));
  if (seen.game.table !== 1 || seen.game.watching !== 2) throw new Error('follow should pick a seat at table 2');
  await call(erin, 'room:follow', { target: 'bob-00000000000000000000' });
  await new Promise(r => setTimeout(r, 60));
  if (seen.game.table !== 0 || seen.game.watching !== 1) throw new Error('following Bob should move to his table');
  await call(erin, 'room:table', { table: 5 }).then(() => { throw new Error('bad table allowed'); }, e => { if (!/Pick a table/.test(e.message)) throw e; });
  await call(alice, 'room:table', { table: 1 }).then(() => { throw new Error('player switched tables'); }, e => { if (!/playing/.test(e.message)) throw e; });
  await call(erin, 'bet:place', { target: second[0], stake: 5 });
  console.log('multi-table spectator ok');
  await call(erin, 'room:leave');
  erin.close();
});
{
  const r = results.at(-1);
  if (latest.get('alice').history[0].game !== 'Spades' || !r || r[1] !== 'Spades' || r[2] !== 'won their tables') throw new Error('multi-table spades should end with one result');
}
// Spades added a bot to fill its second table, so 8 are left for Oh Hell.
await playOut('oh-hell', async () => {
  await new Promise(r => setTimeout(r, 60));
  const g = latest.get('alice').game;
  if (g.tables?.length !== 2 || g.tables.some(t => t.players.length !== 4)) throw new Error('oh hell at 8 should split into 2 tables of 4');
});
await call(alice, 'room:remove', { target: latest.get('alice').players.findLast(p => p.bot).id });
await playOut('oh-hell', async () => {
  await new Promise(r => setTimeout(r, 60));
  if (latest.get('alice').game.tables) throw new Error('oh hell at 7 should be one table');
});
// Tile Rummy seats 4, so 7 play at a table of 4 and a table of 3.
await playOut('tile-rummy', async () => {
  await new Promise(r => setTimeout(r, 60));
  const g = latest.get('alice').game;
  if (g.tables?.map(t => t.players.length).join() !== '4,3') throw new Error('tile rummy at 7 should split 4 and 3');
});

// A room takes 20. When more people are in the lobby than a game seats, the first ones play and the rest watch.
// Anyone can sit out the next game, and anyone can ask the host to hand over hosting.
{
  const people = Array.from({ length: 10 }, (_, i) => connect(`crowd-${i}-0000000000000000`));
  const views = new Map();
  people.forEach((s, i) => s.on('room', room => views.set(i, room)));
  const { code: crowd } = await call(people[0], 'room:create', { profile: { name: 'P0' } });
  for (let i = 1; i < 10; i++) await call(people[i], 'room:join', { code: crowd, profile: { name: `P${i}` } });
  await call(people[3], 'room:sit-out', { on: true });
  await new Promise(r => setTimeout(r, 60));
  const lobby = views.get(0);
  if (lobby.players.length !== 9 || !lobby.watchers.find(w => w.name === 'P3')?.sitOut) throw new Error('sitting out should free the seat');
  await call(people[0], 'room:game', { gameId: 'yacht' });
  await call(people[0], 'room:start');
  await new Promise(r => setTimeout(r, 60));
  const seated = views.get(0).seats.map(p => p.name);
  if (seated.join() !== 'P0,P1,P2,P4,P5,P6,P7,P8') throw new Error(`first 8 should play yacht, got ${seated}`);
  if (views.get(9).game.seat !== -1 || views.get(3).game.seat !== -1) throw new Error('the 9th person and the sitter should watch');
  await call(people[0], 'host:request').then(() => { throw new Error('host asked for host'); }, e => { if (!/already/.test(e.message)) throw e; });
  await call(people[5], 'host:request');
  await new Promise(r => setTimeout(r, 60));
  if (views.get(0).hostRequest?.name !== 'P5') throw new Error('host should see the request');
  await call(people[5], 'host:answer', { accept: true }).then(() => { throw new Error('non-host answered'); }, e => { if (!/Only the host/.test(e.message)) throw e; });
  await call(people[0], 'host:answer', { accept: true });
  await new Promise(r => setTimeout(r, 60));
  if (views.get(0).hostId !== 'crowd-5-0000000000000000' || views.get(0).hostRequest) throw new Error('host should hand over');
  await call(people[3], 'room:sit-out', { on: false });
  await new Promise(r => setTimeout(r, 60));
  if (views.get(3).players.at(-1).name !== 'P3') throw new Error('P3 should be back in the lobby list');
  console.log('crowd, sit out and host request ok');
  people.forEach(s => s.close());
}
await new Promise(r => setTimeout(r, 200));
console.log('results', results);
console.log('tally', JSON.stringify(latest.get('alice').tally));
if (results.length !== 36) throw new Error(`expected 36 result events, got ${results.length}`);

// Chips: every game paid places into the bank once, and each person heard their own balance.
const paid = bank.calls.filter(c => c.fn === 'card_srv_pay').flatMap(c => c.p_items);
if (new Set(paid.map(i => i.ref)).size !== paid.length) throw new Error('a payout was sent twice');
if (paid.some(i => !['Alice', 'Bob', 'Dave', 'Erin'].includes(i.name))) throw new Error('only people get paid');
if (!paid.filter(i => i.ref.startsWith('game:')).length) throw new Error('games should pay places');
const lastAlice = chipEvents.filter(([n]) => n === 'alice').pop()?.[1];
if (lastAlice !== balance('alice')) throw new Error(`Alice was told ${lastAlice}, the bank has ${balance('alice')}`);
const before = [balance('alice'), balance('bob')];
await call(alice, 'tip', { to: 'bob-00000000000000000000', amount: 5, reason: 'good-play' });
await new Promise(r => setTimeout(r, 100));
if (balance('alice') !== before[0] - 5 || balance('bob') !== before[1] + 5) throw new Error('a tip should move 5 chips in the bank');
if (chipEvents.filter(([n]) => n === 'bob').pop()?.[1] !== balance('bob')) throw new Error('Bob should hear his balance after a tip');
bank.balances.set('alice', 3);
await new Promise(r => setTimeout(r, 3000));
await call(alice, 'tip', { to: 'bob-00000000000000000000', amount: 5, reason: 'good-play' }).then(() => { throw new Error('tip with 3 chips allowed'); }, e => { if (!/Not enough/.test(e.message)) throw e; });
console.log('chips ok:', paid.length, 'payouts');

// More people than seats: the first ones in the lobby play, the rest watch and stay in the lobby list.
{
  const crowd = ['p1', 'p2', 'p3', 'p4', 'p5'].map(n => ({ n, id: `${n}-crowd-0000000000000`, rooms: [] }));
  for (const c of crowd) { c.s = connect(c.id); c.s.on('room', room => c.rooms.push(room)); }
  const { code: crowdCode } = await call(crowd[0].s, 'room:create', { profile: { name: 'P1' } });
  for (const c of crowd.slice(1)) await call(c.s, 'room:join', { code: crowdCode, profile: { name: c.n.toUpperCase() } });
  // Spades now splits into tables, so a one-table game shows the overflow: Speed seats 2.
  await call(crowd[0].s, 'room:game', { gameId: 'speed' });
  await call(crowd[0].s, 'room:start');
  await new Promise(r => setTimeout(r, 100));
  const last = c => c.rooms.at(-1);
  const room = last(crowd[4]);
  if (room.seats.length !== 2 || room.seats.some(p => p.bot)) throw new Error('speed should seat the first 2 people');
  if (room.game.seat !== -1 || !room.watchers.some(w => w.id === crowd[4].id)) throw new Error('the 5th person should watch');
  if (room.players.length !== 5) throw new Error('the watcher should keep a lobby place');
  if (last(crowd[0]).game.seat !== 0) throw new Error('the host should be seated');
  for (const c of crowd) c.s.close();
  console.log('overflow ok');
}
bankServer.close();
alice.close(); bob.close(); server.kill();
console.log('smoke ok');
process.exit(0);
