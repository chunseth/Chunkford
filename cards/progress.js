// Profile, XP, levels and badges, kept in this browser and saved to the player's account by name (account.js).
// The XP rules live in rewards/xp.js and each game's badges in rewards/<game>.js.
import { levelOf, levelStart, xpFor, WATCHED, WATCH_CAP, WATCH_MIN_MS } from './rewards/xp.js';
import { BADGES, GAMES } from './rewards/index.js';
import { KINDS, FREE_GAMES, STARTER_BACKS, EMOTE_PACKS, STARTER_EMOTE_PACK, priceOf } from './rewards/catalog.js';
import { rollReward } from './rewards/pool.js';
import { placeChips } from './rewards/chips.js';
import { TIERS, tierOf } from './rewards/tiers.js';
import { fetchPlayer, savePlayer, chipsDaily, chipsBuy, chipsBadge } from './account.js';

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
  return upgrade(saved);
}

// Fills in fields older profiles are missing. Used for this browser's profile and for ones loaded from an account.
function upgrade(saved) {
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

function keep(profile) {
  try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch { /* Private mode: progress lasts for this visit. */ }
}

export function save(profile) {
  if (profile.linked) profile.dirty = true;
  keep(profile);
  if (profile.linked) syncSoon(profile);
}

/* ---------- Accounts: the player name is the account ---------- */

// Fields that only describe this browser's copy, never sent to the account.
const LOCAL_ONLY = ['name', 'linked', 'dirty', 'syncedAt'];
const forAccount = profile => Object.fromEntries(Object.entries(profile).filter(([key]) => !LOCAL_ONLY.includes(key)));

let syncTimer = null;
let syncing = Promise.resolve();
function syncSoon(profile, delay = 1500) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => sync(profile), delay);
}

// Sends unsaved changes to the account. Changes made while a save is on its way are sent next.
export function sync(profile, options) {
  clearTimeout(syncTimer);
  syncing = syncing.then(async () => {
    if (!profile.linked || !profile.dirty || !profile.name) return;
    profile.dirty = false;
    keep(profile);
    try {
      const saved = await savePlayer(profile.name, forAccount(profile), options);
      profile.syncedAt = saved.updated_at;
    } catch {
      profile.dirty = true;
      if (!options?.keepalive) syncSoon(profile, 15000);
    }
    keep(profile);
  });
  return syncing;
}

// Swaps this browser's profile for the account's, in place, so code holding the profile sees the change.
function adopt(profile, account) {
  const next = upgrade(account.profile || {});
  for (const key of Object.keys(profile)) delete profile[key];
  Object.assign(profile, next, { name: account.name, linked: true, dirty: false, syncedAt: account.updated_at });
  keep(profile);
}

// Signs in with a name. A name someone has used loads that account.
// A new name becomes a new account: it keeps this browser's progress if the browser had no account yet,
// and starts fresh if it was signed in to someone else.
// Throws if the account server can't be reached. Returns { returning } to say which happened.
export async function signIn(profile, name) {
  const account = await fetchPlayer(name);
  if (account) {
    adopt(profile, account);
    return { returning: true };
  }
  if (profile.linked) adopt(profile, { name, profile: {}, updated_at: '' });
  profile.name = name;
  profile.linked = true;
  profile.dirty = true;
  profile.syncedAt = '';
  await sync(profile);
  return { returning: false };
}

// Signs this browser out: saves anything not yet sent, then starts a fresh guest profile here.
// The account keeps its progress, and signing in with the same name brings it back.
// Throws if unsaved progress couldn't reach the account, so nothing is lost.
export async function signOut(profile) {
  await sync(profile);
  if (profile.linked && profile.dirty) throw new Error('Couldn’t save your progress before signing out. Check your connection and try again.');
  clearTimeout(syncTimer);
  const next = upgrade({});
  for (const key of Object.keys(profile)) delete profile[key];
  Object.assign(profile, next);
  keep(profile);
}

// Brings this browser up to date with its account. Returns true if the profile changed.
export async function refresh(profile) {
  if (!profile.name) return false;
  await syncing;
  const account = await fetchPlayer(profile.name);
  const moreXp = account && (account.profile?.xp || 0) >= profile.xp;
  // Progress from before accounts: link it to the name. If the name already has an account, keep whichever has more XP.
  // The same goes when both this browser and the account changed since they last matched (offline play on two devices).
  const changedThere = account && account.updated_at !== profile.syncedAt;
  if (account && (!profile.linked || profile.dirty ? changedThere && moreXp : changedThere)) {
    adopt(profile, account);
    return true;
  }
  if (!profile.linked || !account) {
    profile.linked = true;
    profile.dirty = true;
  }
  await sync(profile);
  return false;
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
  // The room server pays these into your account and sends the new balance; this is just for the results screen.
  const chips = placeChips(place, result.players.length, result.humans);

  const ctx = { profile, result, me, s: me.stats || {}, now };
  const badges = BADGES.filter(b => (b.group === 'general' || b.group === result.gameId) && !profile.badges[b.id] && b.check(ctx));
  for (const b of badges) profile.badges[b.id] = now;
  const level = levelOf(profile.xp);
  const rewards = rollLevelUps(profile, beforeLevel, level, rng);
  save(profile);
  return { xp, gained, chips, badges, rewards, level, levelUp: level > beforeLevel, unlocked: BACKS.filter(b => b.level > beforeLevel && b.level <= level) };
}

// Spectators get a little XP for each game they watch to the end, up to WATCH_CAP games a day.
// since is when you came into the room; joining at the last second doesn't count.
export function recordWatch(profile, result, myId, since, now = Date.now(), rng = Math.random) {
  if (result.players.some(p => p.id === myId) || !since || now - since < WATCH_MIN_MS) return null;
  const day = localDay(now);
  if (profile.watchDay !== day) { profile.watchDay = day; profile.watchedToday = 0; }
  if (profile.watchedToday >= WATCH_CAP) return { xp: 0, capped: true };
  const beforeLevel = levelOf(profile.xp);
  profile.xp += WATCHED;
  profile.watchedToday += 1;
  profile.watched = (profile.watched || 0) + 1;
  const level = levelOf(profile.xp);
  const rewards = rollLevelUps(profile, beforeLevel, level, rng);
  save(profile);
  return { xp: WATCHED, level, levelUp: level > beforeLevel, rewards, left: WATCH_CAP - profile.watchedToday };
}

/* ---------- Chips: the database keeps the balance and checks every change ---------- */

// Sets the balance the database reported. Chips are never sent back: saving ignores them.
export function setChips(profile, chips) {
  if (!Number.isInteger(chips)) return;
  profile.chips = chips;
  keep(profile);
}

const needAccount = profile => {
  if (!profile.linked || !profile.name) throw new Error('Sign in with your player name to use chips.');
};

// Gives today's 50 chips if they haven't been claimed. Returns the chips given.
export async function claimDaily(profile) {
  needAccount(profile);
  const daily = await chipsDaily(profile.name);
  profile.allowanceDay = daily.allowanceDay || '';
  setChips(profile, daily.chips);
  return daily.given;
}

// Buys from the store: kind is emotes, backs, dice or waiting. Throws a message to show if it can't.
export async function buy(profile, kind, id) {
  if (!priceOf(kind, id)) throw new Error('That isn’t for sale.');
  if (profile.owned[kind].includes(id)) throw new Error('You already have that.');
  needAccount(profile);
  const bought = await chipsBuy(profile.name, kind, id);
  profile.owned[kind].push(id);
  profile.chips = bought.chips;
  save(profile);
  return bought.price;
}

// Badges you've earned but haven't claimed yet. Badges earned before claiming existed count too.
export const unclaimed = profile => BADGES.filter(b => profile.badges[b.id] && !profile.claimed[b.id]);

// Claims an earned badge's chips and XP. Returns what was paid, or null if there's nothing to claim.
// A badge pays its chips once per account, so one already claimed on another device pays nothing here.
export async function claimBadge(profile, id, now = Date.now(), rng = Math.random) {
  const badge = BADGES.find(b => b.id === id);
  if (!badge || !profile.badges[id] || profile.claimed[id]) return null;
  needAccount(profile);
  const paid = await chipsBadge(profile.name, id);
  const xp = paid.paid ? tierOf(badge).xp : 0;
  const chips = paid.paid;
  const beforeLevel = levelOf(profile.xp);
  profile.claimed[id] = now;
  profile.chips = paid.chips;
  profile.xp += xp;
  const level = levelOf(profile.xp);
  const rewards = rollLevelUps(profile, beforeLevel, level, rng);
  save(profile);
  return { chips, xp, level, levelUp: level > beforeLevel, rewards };
}

// Spectator bets: even money, whole chips, up to 25% of your stack or 25 chips, whichever is less.
// The room server takes the stake from your account when you bet, and pays a win back doubled.
// Both caps are checked again in the database; these are for the page.
export const MAX_BET = 25;
export const betCap = profile => Math.max(0, Math.min(Math.floor(profile.chips * 0.25), MAX_BET));

export function placeBet(profile, bet, chips) {
  profile.pendingBet = bet;
  if (Number.isInteger(chips)) profile.chips = chips;
  save(profile);
}

// Pays out the pending bet if one of these results is for it. Returns the result, or null.
export function settleBet(profile, results, code) {
  const bet = profile.pendingBet;
  if (!bet || bet.code !== code) return null;
  const result = (results || []).find(r => r.gameNo === bet.gameNo);
  if (!result) return null;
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
