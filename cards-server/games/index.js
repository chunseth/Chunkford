import chunk from './chunk.js';
import spades from './spades.js';
import president from './president.js';
import ohHell from './oh-hell.js';
import bs from './bs.js';

export const games = Object.fromEntries([chunk, spades, president, ohHell, bs].map(game => [game.id, game]));
