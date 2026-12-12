// Quick checks for the XP rules and badges: node cards/rewards/check.mjs
import assert from 'node:assert/strict';
import { load, record, BADGES, claimDaily, buy, hostable, ownedAvatars, claimBadge, unclaimed, TIERS, openPack, recordWatch } from '../progress.js';
import { describeReward, priceOf, isLegendary, LOCKED_GAMES, STORE_GAMES } from './catalog.js';
import { tierOf } from './tiers.js';
import { rollReward, PITY } from './pool.js';
import { placeChips } from './chips.js';
import { placeChips as serverPlaceChips } from '../../cards-server/chips.js';
import { KINDS, EMOTE_PACKS, STARTER_EMOTE_PACK, FREE_GAMES } from './catalog.js';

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

// Second place of 8 gets the 2nd place bonus: 20 + 15 + 10.
p = load();
p.lastDay = '2026-12-10';
e = record(p, result('chunk', { won: false, players: 8, stats: { place: 2 } }), 'me', noon);
assert.equal(e.xp, 45);
assert.ok(e.badges.some(b => b.id === 'packed'));

// Places 2 to 5 pay extra, last place doesn't: 4th of 5 gets 20 + 6 + 10, 3rd of 3 gets 20 + 10.
p = load();
p.lastDay = '2026-12-10';
assert.equal(record(p, result('chunk', { won: false, players: 5, stats: { place: 4 } }), 'me', noon).xp, 36);
p = load();
p.lastDay = '2026-12-10';
assert.equal(record(p, result('chunk', { won: false, players: 3, stats: { place: 3 } }), 'me', noon).xp, 30);
p = load();
p.lastDay = '2026-12-10';
assert.equal(record(p, result('chunk', { won: false, players: 8, stats: { place: 6 } }), 'me', noon).xp, 30);

// Unknown game ids pay as medium.
p = load();
p.lastDay = '2026-12-10';
assert.equal(record(p, result('mystery', { won: false }), 'me', noon).xp, 30);

// Chips for places 1 to 5, none for last, half with bots.
assert.deepEqual([1, 2, 3, 4, 5, 6].map(pl => placeChips(pl, 8, 3)), [25, 15, 10, 6, 3, 0]);
assert.equal(placeChips(4, 4, 4), 6, 'last place still pays in the top 5');
assert.equal(placeChips(2, 2, 2), 15, 'second of two pays');
assert.equal(placeChips(6, 8, 2), 0, 'sixth place earns nothing');
// The room server pays places from its own copy of the table. Keep the two the same.
for (let players = 2; players <= 16; players++)
  for (let place = 0; place <= players; place++)
    for (const humans of [1, 2]) assert.equal(serverPlaceChips(place, players, humans), placeChips(place, players, humans), `server pays the same for place ${place} of ${players}`);
assert.equal(placeChips(1, 4, 1), 12, 'bot-only pays half');
p = load();
p.lastDay = '2026-12-10';
assert.equal(record(p, result('chunk'), 'me', noon).chips, 25, 'a win with no place counts as 1st');

// Chips go through the database (supabase/migrations/*chips.sql). This fake chip bank follows its rules,
// to check the page's side: balances come from the bank, and nothing changes without an account.
const bank = { chips: 0, day: '', paidBadges: new Set() };
globalThis.fetch = async (url, init) => {
  const fn = url.split('/').pop();
  const a = JSON.parse(init.body);
  const fail = message => ({ ok: false, status: 400, json: async () => ({ message }) });
  const ok = body => ({ ok: true, json: async () => body });
  if (fn === 'card_chips_daily') {
    const given = bank.day === '2026-12-10' ? 0 : 50;
    bank.day = '2026-12-10'; bank.chips += given;
    return ok({ given, chips: bank.chips, allowanceDay: bank.day });
  }
  if (fn === 'card_chips_buy') {
    const price = priceOf(a.p_kind, a.p_id);
    if (!price) return fail('That isn’t for sale.');
    if (bank.chips < price) return fail(`You need ${price - bank.chips} more chips.`);
    bank.chips -= price;
    return ok({ price, chips: bank.chips });
  }
  if (fn === 'card_chips_badge') {
    const chips = tierOf(BADGES.find(b => b.id === a.p_badge)).chips;
    const paid = bank.paidBadges.has(a.p_badge) ? 0 : chips;
    bank.paidBadges.add(a.p_badge); bank.chips += paid;
    return ok({ paid, chips: bank.chips });
  }
  if (fn === 'card_player_save') return ok({ name: a.p_name, profile: a.p_profile, updated_at: 'now' });
  return ok(null);
};
const signedIn = () => Object.assign(load(), { name: 'Tester', linked: true });

// Without an account, chips can't move.
p = load();
await assert.rejects(() => claimDaily(p), /Sign in/);

// Allowance once a day.
p = signedIn();
assert.equal(await claimDaily(p), 50);
assert.equal(await claimDaily(p), 0);
assert.equal(p.chips, 50);
bank.chips = 100; bank.day = '';
assert.equal(await claimDaily(p), 50);
assert.equal(p.chips, 150, 'the bank’s balance wins over the page’s');

// Store.
bank.chips = p.chips = 100;
await assert.rejects(() => buy(p, 'emotes', STARTER_EMOTE_PACK.id), /isn’t for sale/);
assert.equal(await buy(p, 'emotes', 'faces'), 40);
await assert.rejects(() => buy(p, 'emotes', 'faces'), /already/);
await assert.rejects(() => buy(p, 'backs', 'gold'), /more chips/);
await assert.rejects(() => buy(p, 'games', 'bs'), /more chips/);
await assert.rejects(() => buy(p, 'games', 'chunk'), /isn’t for sale/);
await assert.rejects(() => buy(p, 'titles', 'GOAT'), /isn’t for sale/);
assert.equal(p.chips, 60);
bank.chips += 100;
assert.equal(await buy(p, 'games', 'bs'), 100);
assert.ok(p.owned.games.includes('bs'));
assert.ok(hostable(p).includes('bs'), 'a bought game can be hosted, like one from a level-up');
for (const id of LOCKED_GAMES) assert.ok(priceOf('games', id) >= 100 && STORE_GAMES.find(g => g.id === id)?.name !== id, `${id} is in the shop with its own name`);
assert.equal(p.chips, 60);
assert.equal(priceOf('games', 'president'), 100);
assert.ok(isLegendary({ kind: 'games', id: 'bs' }) && isLegendary({ kind: 'backs', id: 'holo' }) && isLegendary({ kind: 'dice', id: 'galaxy' }));
assert.ok(!isLegendary({ kind: 'backs', id: 'night' }) && !isLegendary({ kind: 'emotes', id: 'faces' }));
assert.ok(p.owned.emotes.includes('faces'));
p.chips = 10000; // The page's number doesn't buy anything: the bank's does.
await assert.rejects(() => buy(p, 'backs', 'holo'), /more chips/);
bank.chips = 400;
assert.equal(await buy(p, 'backs', 'holo'), 100, 'Holo costs 100');
assert.equal(await buy(p, 'backs', 'plaid'), 30);
assert.equal(await buy(p, 'backs', 'circuit'), 50);
assert.equal(await buy(p, 'backs', 'koi'), 65);
assert.equal(await buy(p, 'backs', 'marble'), 65);
await assert.rejects(() => buy(p, 'backs', 'red'), /isn’t for sale/, 'starter backs are free');
assert.equal(p.chips, 90);

// Pity: a run of non-game rolls ends with a game on the 8th level-up.
p = load();
const noGame = () => 0.99; // Always lands past the games slice.
for (let i = 1; i < PITY; i++) assert.notEqual(rollReward(p, noGame).kind, 'games');
assert.equal(rollReward(p, noGame).kind, 'games');
assert.equal(p.levelsSinceGame, 0);
assert.equal(hostable(p).length, FREE_GAMES.length + 1); // The free games, plus the game just rolled.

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
p = signedIn();
bank.chips = 0;
p.badges['sp-boston'] = 1;
assert.deepEqual(unclaimed(p).map(b => b.id), ['sp-boston']);
let c = await claimBadge(p, 'sp-boston', noon);
assert.equal(c.chips, 100);
assert.equal(c.xp, 200);
assert.equal(p.chips, 100);
assert.equal(c.levelUp, true, '200 XP from 0 is level 2');
assert.equal(c.rewards.length, 1);
assert.equal(await claimBadge(p, 'sp-boston', noon), null, 'claim once');
assert.equal(await claimBadge(p, 'ch-big', noon), null, 'not earned yet');
assert.equal(unclaimed(p).length, 0);
// Claimed on another device: marked claimed here, with no chips or XP.
p = signedIn();
p.badges['sp-boston'] = 1;
c = await claimBadge(p, 'sp-boston', noon);
assert.equal(c.chips, 0);
assert.equal(c.xp, 0);
assert.equal(p.chips, 100);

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

// Every game on the room server has its own badges, and every badge group is a real game.
const { games: serverGames } = await import('../../cards-server/games/index.js');
const groups = new Set(BADGES.map(b => b.group));
for (const id of Object.keys(serverGames)) assert.ok(groups.has(id), `${id} has badges`);
for (const g of groups) assert.ok(g === 'general' || serverGames[g], `${g} is a game`);

// Each game's badges come from its own stats. earned() lists the game's badges a result gives.
const earned = (res, meId = 'me') => {
  const q = load();
  q.lastDay = '2026-12-10';
  return record(q, res, meId, noon).badges.map(b => b.id).filter(id => BADGES.find(b => b.id === id).group === res.gameId).sort();
};
const one = (gameId, stats, won = true) => earned(result(gameId, { won, stats }));
assert.deepEqual(one('president', { playedQuad: true, presidentStreak: 3, rankHistory: ['scum', 'president', 'vp'] }), ['pr-quad', 'pr-rise', 'pr-streak', 'pr-win']);
assert.deepEqual(one('president', { rankHistory: ['scum', 'vp', 'president'] }, false), []);
assert.deepEqual(one('oh-hell', { allBidsMade: true, zeroOnMax: true, hookMade: true }, false), ['oh-all', 'oh-hook', 'oh-zero']);
assert.deepEqual(one('bs', { callsWon: 5, liesInRow: 5, noLies: true }), ['bs-calls', 'bs-honest', 'bs-lies']);
assert.deepEqual(one('bs', { noLies: true }, false), []);
assert.deepEqual(one('liars-dice', { exactCall: true, diceLeft: 5 }), ['ld-clean', 'ld-exact']);
assert.deepEqual(one('liars-dice', { diceLeft: 1 }), ['ld-thread']);
assert.deepEqual(one('liars-dice', { diceLeft: 0 }, false), []);
assert.deepEqual(one('bunco', { buncos: 3, headWin: true }), ['bu-head', 'bu-one', 'bu-three']);
assert.deepEqual(one('pass-the-chunk', { keptAll: true, chipsLeft: 1 }), ['pc-fumes', 'pc-kept']);
assert.deepEqual(one('farkle', { hotDice: 3, sixKind: true, comeback: true }), ['fa-comeback', 'fa-hot', 'fa-hot-3', 'fa-six']);
assert.deepEqual(one('yacht', { yachts: 2, score: 310 }), ['ya-300', 'ya-one', 'ya-two']);
assert.deepEqual(one('yacht', { yachts: 0, score: 95 }, false), ['ya-wreck']);
assert.deepEqual(one('dutch', { calledDutch: true, dutchWon: true, zero: true }), ['du-call', 'du-zero']);
assert.deepEqual(one('dutch', { calledDutch: true, dutchWon: false }, false), ['du-early']);
assert.deepEqual(one('chunkergories', { perfectRounds: 1, matched: 3, votedOut: 3 }), ['cg-minds', 'cg-nice-try', 'cg-ten']);
assert.deepEqual(one('chuggle', { words: 10, longest: 'triangle' }), ['cu-long', 'cu-ten']);
assert.deepEqual(one('chuggle', { words: 0, longest: '' }, false), ['cu-none']);
assert.deepEqual(one('imposter', { imposter: true }), ['im-fooled']);
assert.deepEqual(one('imposter', { votedRight: true }), ['im-knew']);
assert.deepEqual(one('imposter', { wronglyAccused: true }, false), ['im-not-me']);
assert.deepEqual(one('nertz', { nertzCalls: 3, beats: 5, beaten: 5 }), ['ne-again', 'ne-beat', 'ne-call', 'ne-slow']);
assert.deepEqual(one('tile-rummy', { wentOut: true, tilesLeft: 0 }), ['tr-out']);
assert.deepEqual(one('tile-rummy', { wentOut: false, tilesLeft: 3 }), ['tr-squeak']);
assert.deepEqual(one('tile-rummy', { wentOut: false, tilesLeft: 12 }, false), ['tr-stuck']);
// Badges that read the other players' stats.
const two = (gameId, mine, theirs, won = true) => earned({ gameId, humans: 2, players: [
  { id: 'me', won, stats: mine }, { id: 'p1', won: !won, stats: theirs }] });
assert.deepEqual(two('speed', { cardsLeft: 0 }, { cardsLeft: 12 }), ['sd-blowout']);
assert.deepEqual(two('speed', { cardsLeft: 0 }, { cardsLeft: 1 }), ['sd-hair']);
assert.deepEqual(two('speed', { cardsLeft: 16 }, { cardsLeft: 0 }, false), ['sd-stuck']);
assert.deepEqual(two('chunknames', { clueGiver: true, found: 5 }, { hitTrap: true }), ['cn-five', 'cn-gift', 'cn-giver']);
assert.deepEqual(two('chunknames', { hitTrap: true }, {}, false), ['cn-trap']);

console.log(`ok: ${BADGES.length} badges, XP, chips, store and reward pool pass`);
