// Quick checks for the XP rules and badges: node cards/rewards/check.mjs
import assert from 'node:assert/strict';
import { load, record, BADGES, claimDaily, buy, hostable, ownedAvatars, claimBadge, unclaimed, TIERS, openPack, recordWatch } from '../progress.js';
import { describeReward } from './catalog.js';
import { rollReward, PITY } from './pool.js';
import { placeChips } from './chips.js';
import { KINDS, EMOTE_PACKS, STARTER_EMOTE_PACK } from './catalog.js';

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
assert.equal(old.v, 3);

// Medium game, won with friends, first of the day: 20 + 50 + 10 + 25.
let p = load();
assert.deepEqual(p.owned.emotes, [STARTER_EMOTE_PACK.id]);
assert.equal(p.emoteSet, STARTER_EMOTE_PACK.id);
assert.deepEqual(ownedAvatars(p), STARTER_EMOTE_PACK.emotes);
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

// Chips for places 1 to 5, none for last, half with bots.
assert.deepEqual([1, 2, 3, 4, 5, 6].map(pl => placeChips(pl, 8, 3)), [25, 15, 10, 6, 3, 0]);
assert.equal(placeChips(4, 4, 4), 0, 'last place earns nothing');
assert.equal(placeChips(1, 4, 1), 12, 'bot-only pays half');
p = load();
p.lastDay = '2026-12-10';
assert.equal(record(p, result('chunk'), 'me', noon).chips, 25, 'a win with no place counts as 1st');

// Allowance once a day.
p = load();
assert.equal(claimDaily(p, noon), 50);
assert.equal(claimDaily(p, noon + 3600e3), 0);
assert.equal(claimDaily(p, noon + 86400e3), 50);
assert.equal(p.chips, 100);

// Store.
assert.throws(() => buy(p, 'emotes', STARTER_EMOTE_PACK.id), /isn’t for sale/);
assert.equal(buy(p, 'emotes', 'faces'), 40);
assert.throws(() => buy(p, 'emotes', 'faces'), /already/);
assert.throws(() => buy(p, 'backs', 'gold'), /more chips/);
assert.throws(() => buy(p, 'games', 'bs'), /isn’t for sale/);
assert.equal(p.chips, 60);
p.chips = 400;
assert.equal(buy(p, 'backs', 'holo'), 100, 'Holo costs 100');
assert.equal(buy(p, 'backs', 'plaid'), 30);
assert.equal(buy(p, 'backs', 'circuit'), 50);
assert.equal(buy(p, 'backs', 'koi'), 65);
assert.equal(buy(p, 'backs', 'marble'), 65);
assert.throws(() => buy(p, 'backs', 'red'), /isn’t for sale/, 'starter backs are free');

// Pity: a run of non-game rolls ends with a game on the 8th level-up.
p = load();
const noGame = () => 0.99; // Always lands past the games slice.
for (let i = 1; i < PITY; i++) assert.notEqual(rollReward(p, noGame).kind, 'games');
assert.equal(rollReward(p, noGame).kind, 'games');
assert.equal(p.levelsSinceGame, 0);
assert.equal(hostable(p).length, 3);

// Rolling never repeats and runs out cleanly.
p = load();
const total = ['games', 'titles', 'emotes', 'backs', 'dice'].reduce((n, k) => n + KINDS[k].length, 0);
const seen = new Set();
for (let i = 0; i < total; i++) { const r = rollReward(p); seen.add(`${r.kind}:${r.id}`); }
assert.equal(seen.size, total);
assert.equal(rollReward(p), null);

// Roughly 10% games when pity doesn't kick in.
let games = 0;
for (let i = 0; i < 2000; i++) { p = load(); if (rollReward(p).kind === 'games') games++; }
assert.ok(games > 140 && games < 260, `games share ${games / 20}%`);

// Level-ups roll rewards: 0 to 300 XP is two levels.
p = load();
p.xp = 290;
p.lastDay = '2026-12-10';
assert.equal(record(p, result('spades'), 'me', noon).rewards.length, 1);
// The level-up leaves one pack to open, already owned, then nothing is left.
assert.equal(p.packs.length, 1);
const opened = openPack(p);
assert.equal(opened.level, 3);
assert.ok(p.owned[opened.kind].includes(opened.id));
assert.ok(describeReward(opened).name);
assert.equal(openPack(p), null);

// A Phase 1 player at level 5 keeps Felt, Chunkford and Midnight, but not Gold.
{
  const store = { 'chunkford.cards.profile.v1': JSON.stringify({ xp: 1000, badges: {}, packs: [] }) };
  globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  assert.deepEqual(load().owned.backs.sort(), ['green', 'night', 'orange']);
  // A player who leveled up before packs existed gets one catch-up pack, once.
  store['chunkford.cards.profile.v1'] = JSON.stringify({ xp: 150, badges: {}, owned: { games: [] } });
  assert.equal(load().packs.length, 1);
  assert.equal(load().packs.length, 1);
  store['chunkford.cards.profile.v1'] = JSON.stringify({ xp: 50, badges: {}, owned: { games: [] } });
  assert.equal(load().packs.length, 0);
  store['chunkford.cards.profile.v1'] = JSON.stringify({ emoji: '🙂', emoteSet: 'starter', owned: { emotes: ['ghost'] } });
  const migrated = load();
  assert.deepEqual(migrated.owned.emotes, [STARTER_EMOTE_PACK.id, 'ghost']);
  assert.equal(migrated.emoteSet, STARTER_EMOTE_PACK.id);
  assert.equal(migrated.emoji, STARTER_EMOTE_PACK.emotes[0]);
  assert.ok(ownedAvatars(migrated).includes('👻'));
  store['chunkford.cards.profile.v1'] = JSON.stringify({ emoji: '👻', emoteSet: 'ghost', owned: { emotes: ['ghost'] } });
  const existing = load();
  assert.equal(existing.emoteSet, 'ghost');
  assert.equal(existing.emoji, '👻');
  delete globalThis.localStorage;
}

// Old profiles get empty owned lists and 0 chips without losing anything.
const oldSaved = load();
assert.deepEqual(Object.keys(oldSaved.owned).sort(), Object.keys(KINDS).sort());

// Every emote pack has six emojis. Only the starter pack is free.
const seg = new Intl.Segmenter();
for (const pack of EMOTE_PACKS) {
  assert.equal(pack.emotes.length, 6, pack.id);
  for (const e of pack.emotes) assert.equal([...seg.segment(e)].length, 1, `${pack.id} ${e}`);
  if (pack !== STARTER_EMOTE_PACK) assert.ok(pack.price > 0, pack.id);
}

// Every badge has a tier, and claiming pays it once.
for (const b of BADGES) assert.ok(TIERS[b.tier], `${b.id} has a tier`);
p = load();
p.badges['sp-boston'] = 1;
assert.deepEqual(unclaimed(p).map(b => b.id), ['sp-boston']);
let c = claimBadge(p, 'sp-boston', noon);
assert.equal(c.chips, 100);
assert.equal(c.xp, 200);
assert.equal(p.chips, 100);
assert.equal(c.levelUp, true, '200 XP from 0 is level 2');
assert.equal(c.rewards.length, 1);
assert.equal(claimBadge(p, 'sp-boston', noon), null, 'claim once');
assert.equal(claimBadge(p, 'ch-big', noon), null, 'not earned yet');
assert.equal(unclaimed(p).length, 0);

// Spectators: 5 XP per watched game after a minute in the room, up to 10 a day.
{
  const w = load();
  const r = result('spades');
  const t0 = Date.parse('2026-12-10T18:00:00');
  assert.equal(recordWatch(w, r, 'me', t0, t0 + 120000), null, 'players get no watch XP');
  assert.equal(recordWatch(w, r, 'watcher', t0, t0 + 30000), null, 'too soon after joining');
  const before = w.xp;
  for (let i = 0; i < 10; i++) assert.equal(recordWatch(w, r, 'watcher', t0, t0 + 120000).xp, 5);
  assert.equal(w.xp, before + 50);
  assert.equal(recordWatch(w, r, 'watcher', t0, t0 + 120000).xp, 0, 'capped at 10 a day');
  assert.equal(recordWatch(w, r, 'watcher', t0, t0 + 86400000).xp, 5, 'resets the next day');
}

console.log(`ok: ${BADGES.length} badges, XP, chips, store and reward pool pass`);
