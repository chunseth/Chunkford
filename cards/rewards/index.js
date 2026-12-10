// Every game's rewards in one place. To add a game, write its file and list it here.
import general from './general.js';
import chunk from './chunk.js';
import spades from './spades.js';

export const GROUPS = [general, chunk, spades];
export const GAMES = Object.fromEntries(GROUPS.filter(g => g.length).map(g => [g.id, g]));
export const BADGES = GROUPS.flatMap(g => g.badges.map(b => ({ ...b, group: g.id })));
