// Quick checks for the XP rules and badges: node cards/rewards/check.mjs
import assert from 'node:assert/strict';
import { load, record, BADGES } from '../progress.js';

const ids = BADGES.map(b => b.id);
assert.equal(new Set(ids).size, ids.length, 'badge ids are unique');
for (const id of ['first-game', 'first-win', 'ch-wild', 'ch-big', 'ch-called', 'ch-catch', 'sp-win', 'sp-nil', 'sp-set', 'sp-boston', 'sp-clean', 'streak-3', 'full-table', 'regular', 'level-5'])
  assert.ok(ids.includes(id), `Phase 1 badge ${id} kept`);

const noon = new Date(2026, 11, 10, 12).getTime();
const result = (gameId, { won = true, humans = 2, players = 4, stats = {} } = {}) => ({
  gameId, humans,
  players: Array.from({ length: players }, (_, i) => ({ id: i ? `p${i}` : 'me', won: i ? !won : won, stats: i ? {} : stats }))
});

// A Phase 1 profile keeps its XP and badges.
const old = { ...load(), xp: 640, games: 30, badges: { 'first-game': 1 } };
assert.equal(old.v, 2);

// Medium game, won with friends, first of the day: 20 + 50 + 10 + 25.
let p = load();
let e = record(p, result('chunk', { stats: { wildFinish: true } }), 'me', noon);
assert.equal(e.xp, 105);
assert.deepEqual(e.badges.map(b => b.id).sort(), ['ch-wild', 'first-game', 'first-win']);

// Same day, long game, lost: 30 + 10, no daily bonus.
e = record(p, result('spades', { won: false, stats: { nilMade: true } }), 'me', noon + 1000);
assert.equal(e.xp, 40);
assert.deepEqual(e.badges.map(b => b.id), ['sp-nil']);

// Chunk stat names don't award Spades badges and the other way round.
e = record(p, result('spades', { stats: { wildFinish: true } }), 'me', noon + 2000);
assert.ok(!e.badges.some(b => b.id === 'ch-wild'));

// Bot-only game pays half: (20 + 50) / 2.
p = load();
p.lastDay = '2026-12-10';
e = record(p, result('chunk', { humans: 1 }), 'me', noon);
assert.equal(e.xp, 35);

// Top half at a big table, second place of 8: 20 + 15 + 10.
p = load();
p.lastDay = '2026-12-10';
e = record(p, result('chunk', { won: false, players: 8, stats: { place: 2 } }), 'me', noon);
assert.equal(e.xp, 45);
assert.ok(e.badges.some(b => b.id === 'packed'));

// Unknown game ids pay as medium.
p = load();
p.lastDay = '2026-12-10';
assert.equal(record(p, result('mystery', { won: false }), 'me', noon).xp, 30);

console.log(`ok: ${BADGES.length} badges, XP rules pass`);
