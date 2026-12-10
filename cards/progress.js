// Profile, XP, levels and badges, kept in this browser.
// The XP rules live in rewards/xp.js and each game's badges in rewards/<game>.js.
import { levelOf, levelStart, xpFor } from './rewards/xp.js';
import { BADGES, GAMES } from './rewards/index.js';
import { KINDS, FREE_GAMES, STARTER_BACKS, EMOTE_PACKS, STARTER_EMOTE_PACK } from './rewards/catalog.js';
import { rollReward } from './rewards/pool.js';
import { placeChips, claimAllowance, buy as buyItem } from './rewards/chips.js';
import { TIERS, tierOf } from './rewards/tiers.js';

export { levelOf, levelStart, BADGES, GAMES, TIERS, tierOf };

const KEY = 'chunkford.cards.profile.v1';

// Backs everyone can pick. Other backs are owned (profile.owned.backs) through the store or level-ups.
// level stays on each entry because the page's back picker still reads it.
export const BACKS = STARTER_BACKS.map(b => ({ ...b, level: 1 }));

// Phase 1 unlocked these backs by level. Players who reached those levels keep them.
const PHASE1_BACKS = { green: 2, orange: 3, night: 5, gold: 8 };

// v2 added lastDay (the local date of your last game). v3 adds chips, the allowance day,
// owned rewards and the pity counter. Older profiles load as they are and pick up the new
// fields, so no XP or badges are lost, and backs Phase 1 unlocked by level become owned.
const noneOwned = () => Object.fromEntries(Object.keys(KINDS).map(kind => [kind, []]));
const fresh = () => ({ v: 3, name: '', emoji: STARTER_EMOTE_PACK.emotes[0], back: 'red', xp: 0, games: 0, wins: 0, streak: 0, lastDay: '',
  chips: 0, allowanceDay: '', levelsSinceGame: 0, title: '', emoteSet: STARTER_EMOTE_PACK.id, packs: [], badges: {}, claimed: {}, byGame: {} });

export const ownedEmotePacks = profile => EMOTE_PACKS.filter(pack => profile.owned.emotes.includes(pack.id));
export const ownedAvatars = profile => [...new Set(ownedEmotePacks(profile).flatMap(pack => pack.emotes))];

export function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* Start fresh. */ }
  const profile = { ...fresh(), ...saved, v: 3 };
  profile.owned = { ...noneOwned(), ...saved.owned };
  const savedEmotes = Array.isArray(profile.owned.emotes) ? profile.owned.emotes : [];
  profile.owned.emotes = [...new Set([STARTER_EMOTE_PACK.id, ...savedEmotes])];
  if (!ownedEmotePacks(profile).some(pack => pack.id === profile.emoteSet)) profile.emoteSet = STARTER_EMOTE_PACK.id;
  if (!ownedAvatars(profile).includes(profile.emoji)) profile.emoji = STARTER_EMOTE_PACK.emotes[0];
  if (!saved.owned) {
    const level = levelOf(profile.xp);
    for (const [id, needed] of Object.entries(PHASE1_BACKS)) if (level >= needed) profile.owned.backs.push(id);
  }
  // Level-up rewards used to be granted without being shown. Players who already leveled up get one pack to open.
  if (!Array.isArray(saved.packs)) {
    profile.packs = [];
    const level = levelOf(profile.xp);
    if (level >= 2) {
      const reward = rollReward(profile);
      if (reward) profile.packs.push({ ...reward, level });
      save(profile);
    }
  }
  return profile;
}

// Each level-up leaves a card pack to open. The reward is already owned; opening it just shows it.
export function openPack(profile) {
  const pack = profile.packs.shift();
  save(profile);
  return pack || null;
}

// Games you can host: the free ones plus any you've unlocked.
export const hostable = profile => [...FREE_GAMES, ...profile.owned.games];

export function save(profile) {
  try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch { /* Private mode: progress lasts for this visit. */ }
}

export const localDay = now => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// One level-up reward per level gained.
// One reward per level gained.
function rollLevelUps(profile, from, to, rng) {
  const rewards = [];
  for (let l = from; l < to; l++) {
    const reward = rollReward(profile, rng);
    if (reward) rewards.push({ ...reward, level: l + 1 });
  }
  // Each level-up leaves a card pack to open.
  profile.packs.push(...rewards);
  return rewards;
}

// Applies one finished game to the profile and says what was earned.
export function record(profile, result, myId, now = Date.now(), rng = Math.random) {
  const me = result.players.find(p => p.id === myId);
  if (!me) return null;
  const beforeLevel = levelOf(profile.xp);
  const day = localDay(now);
  const gained = xpFor({ length: GAMES[result.gameId]?.length, me, result, lastDay: profile.lastDay, day });
  const xp = gained.reduce((sum, g) => sum + g.xp, 0);
  profile.xp += xp;
  profile.games += 1;
  profile.wins += me.won ? 1 : 0;
  profile.streak = me.won ? profile.streak + 1 : 0;
  profile.lastDay = day;
  const game = profile.byGame[result.gameId] ||= { games: 0, wins: 0 };
  game.games += 1;
  game.wins += me.won ? 1 : 0;

  const place = me.stats?.place || (me.won ? 1 : 0);
  const chips = placeChips(place, result.players.length, result.humans);
  profile.chips += chips;

  const ctx = { profile, result, me, s: me.stats || {}, now };
  const badges = BADGES.filter(b => (b.group === 'general' || b.group === result.gameId) && !profile.badges[b.id] && b.check(ctx));
  for (const b of badges) profile.badges[b.id] = now;
  const level = levelOf(profile.xp);
  const rewards = rollLevelUps(profile, beforeLevel, level, rng);
  save(profile);
  return { xp, gained, chips, badges, rewards, level, levelUp: level > beforeLevel, unlocked: BACKS.filter(b => b.level > beforeLevel && b.level <= level) };
}

// Gives today's 50 chips if they haven't been claimed. Returns the chips given.
export function claimDaily(profile, now = Date.now()) {
  const given = claimAllowance(profile, localDay(now));
  if (given) save(profile);
  return given;
}

// Buys from the store: kind is emotes, backs, dice or waiting. Throws a message to show if it can't.
export function buy(profile, kind, id) {
  const price = buyItem(profile, kind, id);
  save(profile);
  return price;
}

// Badges you've earned but haven't claimed yet. Badges earned before claiming existed count too.
export const unclaimed = profile => BADGES.filter(b => profile.badges[b.id] && !profile.claimed[b.id]);

// Claims an earned badge's chips and XP. Returns what was paid, or null if there's nothing to claim.
export function claimBadge(profile, id, now = Date.now(), rng = Math.random) {
  const badge = BADGES.find(b => b.id === id);
  if (!badge || !profile.badges[id] || profile.claimed[id]) return null;
  const { chips, xp } = tierOf(badge);
  const beforeLevel = levelOf(profile.xp);
  profile.claimed[id] = now;
  profile.chips += chips;
  profile.xp += xp;
  const level = levelOf(profile.xp);
  const rewards = rollLevelUps(profile, beforeLevel, level, rng);
  save(profile);
  return { chips, xp, level, levelUp: level > beforeLevel, rewards };
}

// Spectator bets: even money, whole chips, up to 25% of your stack or 25 chips, whichever is less.
// The stake leaves your stack when you bet. A win pays it back plus the same again.
export const MAX_BET = 25;
export const betCap = profile => Math.max(0, Math.min(Math.floor(profile.chips * 0.25), MAX_BET));

export function placeBet(profile, bet) {
  if (!Number.isInteger(bet.stake) || bet.stake < 1 || bet.stake > betCap(profile)) throw new Error(`Bet between 1 and ${betCap(profile)} chips.`);
  profile.chips -= bet.stake;
  profile.pendingBet = bet;
  save(profile);
}

// Pays out the pending bet if one of these results is for it. Returns the result, or null.
export function settleBet(profile, results, code) {
  const bet = profile.pendingBet;
  if (!bet || bet.code !== code) return null;
  const result = (results || []).find(r => r.gameNo === bet.gameNo);
  if (!result) return null;
  if (result.won) profile.chips += bet.stake * 2;
  profile.pendingBet = null;
  save(profile);
  return { ...bet, won: result.won };
}

// Leaving the table before the game ends gives up the stake.
export function forfeitBet(profile) {
  if (!profile.pendingBet) return;
  profile.pendingBet = null;
  save(profile);
}
