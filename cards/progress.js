// Profile, XP, levels and badges, kept in this browser.
// The XP rules live in rewards/xp.js and each game's badges in rewards/<game>.js.
import { levelOf, levelStart, xpFor } from './rewards/xp.js';
import { BADGES, GAMES } from './rewards/index.js';

export { levelOf, levelStart, BADGES, GAMES };

const KEY = 'chunkford.cards.profile.v1';

export const EMOJIS = ['🙂', '😎', '🦊', '🐸', '🐙', '🦄', '🐻', '👾'];
export const BACKS = [
  { id: 'red', name: 'Red', level: 1 },
  { id: 'blue', name: 'Blue', level: 1 },
  { id: 'green', name: 'Felt', level: 2 },
  { id: 'orange', name: 'Chunkford', level: 3 },
  { id: 'night', name: 'Midnight', level: 5 },
  { id: 'gold', name: 'Gold', level: 8 }
];

// v2 adds lastDay (the local date of your last game) and per-game best streaks.
// Older profiles load as they are and pick up the new fields, so no XP or badges are lost.
const fresh = () => ({ v: 2, name: '', emoji: EMOJIS[0], back: 'red', xp: 0, games: 0, wins: 0, streak: 0, lastDay: '', badges: {}, byGame: {} });

export function load() {
  try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)), v: 2 }; }
  catch { return fresh(); }
}

export function save(profile) {
  try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch { /* Private mode: progress lasts for this visit. */ }
}

const localDay = now => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Applies one finished game to the profile and says what was earned.
export function record(profile, result, myId, now = Date.now()) {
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

  const ctx = { profile, result, me, s: me.stats || {}, now };
  const badges = BADGES.filter(b => (b.group === 'general' || b.group === result.gameId) && !profile.badges[b.id] && b.check(ctx));
  for (const b of badges) profile.badges[b.id] = now;
  save(profile);
  const level = levelOf(profile.xp);
  return { xp, gained, badges, level, levelUp: level > beforeLevel, unlocked: BACKS.filter(b => b.level > beforeLevel && b.level <= level) };
}
