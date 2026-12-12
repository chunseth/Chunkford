// Every game's rewards in one place. To add a game, write its file and list it here.
// A game file without a length pays XP as a medium game.
import general from './general.js';
import chunk from './chunk.js';
import spades from './spades.js';
import president from './president.js';
import ohHell from './oh-hell.js';
import bs from './bs.js';
import liarsDice from './liars-dice.js';
import bunco from './bunco.js';
import passTheChunk from './pass-the-chunk.js';
import farkle from './farkle.js';
import yacht from './yacht.js';
import dutch from './dutch.js';
import imposter from './imposter.js';
import chunkergories from './chunkergories.js';
import chuggle from './chuggle.js';
import chunknames from './chunknames.js';
import nertz from './nertz.js';
import speed from './speed.js';
import tileRummy from './tile-rummy.js';

export const GROUPS = [general, chunk, spades, president, ohHell, bs, liarsDice, bunco, passTheChunk, farkle, yacht, dutch,
  imposter, chunkergories, chuggle, chunknames, nertz, speed, tileRummy];
export const GAMES = Object.fromEntries(GROUPS.filter(g => g.length).map(g => [g.id, g]));
export const BADGES = GROUPS.flatMap(g => g.badges.map(b => ({ ...b, group: g.id })));
