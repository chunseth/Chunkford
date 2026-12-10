// The level-up reward pool. Each level-up rolls one thing you don't own yet.
import { KINDS } from './catalog.js';

// Share of rolls per kind, out of 100. Games are 10%.
export const WEIGHTS = { games: 10, titles: 30, emotes: 20, backs: 20, dice: 20 };
export const PITY = 8; // If 7 level-ups in a row gave no game, the 8th one does.

const unowned = (profile, kind) => KINDS[kind].filter(id => !profile.owned[kind].includes(id));

// Rolls and grants one reward. rng returns a number in [0, 1). Returns { kind, id } or null if you own everything.
export function rollReward(profile, rng = Math.random) {
  const games = unowned(profile, 'games');
  let kind;
  if (games.length && profile.levelsSinceGame + 1 >= PITY) kind = 'games';
  else {
    // Kinds you've completed drop out, and their share goes to the rest.
    const open = Object.keys(WEIGHTS).filter(k => unowned(profile, k).length);
    if (!open.length) return null;
    const total = open.reduce((sum, k) => sum + WEIGHTS[k], 0);
    let r = rng() * total;
    kind = open.find(k => (r -= WEIGHTS[k]) < 0) || open.at(-1);
  }
  const options = unowned(profile, kind);
  const id = options[Math.floor(rng() * options.length)];
  profile.owned[kind].push(id);
  profile.levelsSinceGame = kind === 'games' ? 0 : profile.levelsSinceGame + 1;
  return { kind, id };
}
