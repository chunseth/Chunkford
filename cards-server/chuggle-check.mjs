// Chuggle's own checks: the word rules, then three people and two bots play a whole game on a real server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import chuggle, { pathFor, solve, pointsFor, isWord, ROUNDS } from './games/chuggle.js';

// Scoring by length.
assert.deepEqual(['cat', 'cats', 'crate', 'crates', 'catered', 'scattered'].map(pointsFor), [1, 1, 2, 3, 5, 11]);
assert.ok(isWord('quiet') && isWord('cat') && !isWord('xqzt'));

// Paths: touching tiles only, each tile once, and Qu is one tile worth two letters.
const board = ['Q', 'I', 'E', 'T',
  'A', 'S', 'N', 'O',
  'R', 'T', 'E', 'X',
  'L', 'M', 'P', 'Y'];
assert.deepEqual(pathFor(board, 'quiet'), [0, 1, 2, 3]);
assert.equal(pathFor(board, 'qiet'), null, 'Q is always Qu');
assert.ok(pathFor(board, 'star'), 'diagonals count');
assert.equal(pathFor(board, 'tat'), null, 'no tile twice');
assert.equal(pathFor(board, 'quit'), null, 'T is not next to I at the end of the row');
assert.ok(solve(board).includes('quiet'));
assert.ok(solve(board).every(w => w.length >= 3 && pathFor(board, w) && isWord(w)));

// Two players who find the same word both score nothing for it. Bots only play their own seats.
{
  const s = chuggle.setup(3, {}, [2]);
  s.board = board;
  s.solutions = solve(board);
  chuggle.apply(s, 0, { type: 'word', word: 'Quiet' });
  chuggle.apply(s, 0, { type: 'word', word: 'star' });
  chuggle.apply(s, 1, { type: 'word', word: 'star' });
  assert.throws(() => chuggle.apply(s, 0, { type: 'word', word: 'quiet' }), /already/);
  assert.throws(() => chuggle.apply(s, 0, { type: 'word', word: 'at' }), /at least 3/);
  assert.throws(() => chuggle.apply(s, 0, { type: 'word', word: 'zebra' }), /isn’t on the board/);
  assert.throws(() => chuggle.apply(s, 0, { type: 'word', word: 'tsne' }), /isn’t in the word list/);
  while (s.phase === 'play') chuggle.advance(s);
  const { words, roundPoints } = s.review;
  assert.deepEqual(words[0], [{ w: 'quiet', pts: 2, shared: false }, { w: 'star', pts: 0, shared: true }]);
  assert.deepEqual(words[1], [{ w: 'star', pts: 0, shared: true }]);
  assert.equal(roundPoints[0], 2);
  assert.ok(s.found[2].size > 0, 'the bot seat found words');
  assert.equal(chuggle.view(s, 0).mine.length, 2);
  assert.equal(chuggle.view(s, -1).mine, null, 'spectators have no list of their own');
  assert.throws(() => chuggle.apply(s, 0, { type: 'word', word: 'sent' }), /Time’s up/);
  while (!s.over) chuggle.advance(s);
  assert.equal(s.result.points.length, 3);
  assert.equal(s.round, ROUNDS);
}
// Five or more players get the big board, and words need four letters there.
{
  const s = chuggle.setup(6, {});
  assert.equal(s.board.length, 25);
  assert.equal(s.minLen, 4);
  assert.ok(s.solutions.every(w => w.length >= 4));
}
console.log('chuggle rules ok');

// A real server: Alice, Bob and Carol play with two bots on a 5×5 board.
const port = 3998;
const server = spawn('node', ['index.js'], { env: { ...process.env, PORT: port, TIME_SCALE: '0.02', SUPABASE_URL: '', CHIPS_SECRET: '' }, stdio: 'inherit' });
await new Promise(r => setTimeout(r, 700));
const url = `http://localhost:${port}`;
const call = (s, event, payload) => new Promise((resolve, reject) => s.emit(event, payload, res => (res.ok ? resolve(res) : reject(new Error(res.error)))));
const names = ['Alice', 'Bob', 'Carol'];
const people = names.map(name => {
  const s = io(url, { auth: { id: `${name.toLowerCase()}-chuggle-000000000` }, transports: ['websocket'] });
  const p = { name, s, room: null, results: [] };
  s.on('room', room => { p.room = room; });
  s.on('result', r => p.results.push(r));
  return p;
});
const [alice, bob, carol] = people;
const { code } = await call(alice.s, 'room:create', { profile: { name: 'Alice' } });
await call(bob.s, 'room:join', { code, profile: { name: 'Bob' } });
await call(carol.s, 'room:join', { code, profile: { name: 'Carol' } });
await call(alice.s, 'room:bot');
await call(alice.s, 'room:bot');
await call(alice.s, 'room:game', { gameId: 'chuggle' });
await call(alice.s, 'room:start');
await new Promise(r => setTimeout(r, 100));
assert.equal(alice.room.game.view.board.length, 25);
// Someone who joins mid-game watches the board but can't play.
const dave = io(url, { auth: { id: 'dave-chuggle-0000000000' }, transports: ['websocket'] });
await call(dave, 'room:join', { code, profile: { name: 'Dave' } });
await call(dave, 'game:act', { action: { type: 'word', word: 'tree' } }).then(() => { throw new Error('a spectator played'); }, e => assert.match(e.message, /watching/));

const sent = people.map(() => new Set());
const shared = [];
let rejected = 0;
let lastRound = 0;
const deadline = Date.now() + 120000;
while (!alice.results.length && Date.now() < deadline) {
  await new Promise(r => setTimeout(r, 30));
  const v = alice.room?.game?.view;
  if (!v || v.phase !== 'play') continue;
  if (v.round !== lastRound) {
    lastRound = v.round;
    people.forEach((_, i) => sent[i].clear());
    const words = solve(v.board.map(f => (f === 'Qu' ? 'Q' : f)), 4).sort();
    // Alice and Bob both send the first word; each person then sends a few of their own.
    if (words[0]) shared.push({ round: v.round, word: words[0] });
    const plan = [[words[0], words[1], words[2]], [words[0], words[3], words[4]], [words[5], 'zzzz', words[6]]];
    for (const [i, p] of people.entries()) {
      for (const word of plan[i].filter(Boolean)) {
        try { await call(p.s, 'game:act', { action: { type: 'word', word } }); sent[i].add(word); } catch (e) { if (!/word list|isn’t on/.test(e.message)) throw e; rejected++; }
      }
    }
    const mine = bob.room.game.view.mine.map(x => x.w);
    assert.deepEqual(mine.sort(), [...sent[1]].sort(), 'Bob sees his own words');
  }
}
assert.ok(alice.results.length, 'the game finished');
assert.ok(rejected >= ROUNDS, 'a made-up word is turned away');
const result = alice.results[0];
assert.equal(result.game, 'Chuggle');
assert.equal(result.players.length, 5);
assert.equal(lastRound, ROUNDS);
const review = alice.room.game.view.review;
const first = shared.find(x => x.round === ROUNDS);
if (first) {
  assert.ok(review.words[0].find(x => x.w === first.word)?.shared, 'a word Alice and Bob both found is shared');
  assert.equal(review.words[1].find(x => x.w === first.word)?.pts, 0);
}
// People only have the words they sent; bots found their own.
for (let i = 0; i < 3; i++) assert.deepEqual(review.words[i].map(x => x.w).sort(), [...sent[i]].sort());
assert.ok(review.words[3].length + review.words[4].length > 0, 'bots found words');
assert.deepEqual(result.players.map(p => p.points), alice.room.game.view.scores);
console.log('chuggle smoke ok:', result.players.map(p => `${p.name} ${p.points}`).join(', '));
for (const p of people) p.s.close();
dave.close();
server.kill();
process.exit(0);
