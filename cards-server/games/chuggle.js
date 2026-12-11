import { readFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { shuffle } from '../deck.js';
import { placesFrom } from '../dice.js';

// Chuggle: everyone gets the same shaken grid of letters and has three minutes to find words.
// A word is a path of touching letters (sideways, up and down, or diagonal), each letter used once.
// When time is up, a word more than one player found scores nothing. Longer words score more.
// Three rounds; the highest total wins. Up to four players share a 4×4 grid; five or more get 5×5.

// Our own letter dice, built from English letter frequencies. Q is printed as Qu and counts as two letters.
const SMALL_DICE = ['OECSTN', 'IELTBH', 'UARPGT', 'EIGRFS', 'AEMHRY', 'EEKYCS', 'OOQSHN', 'IERDLN',
  'OOLNTD', 'AEJWND', 'OIXTPM', 'EASLRT', 'IAVCSN', 'AUZBML', 'EATFWD', 'UICRHS'];
const BIG_DICE = ['EASDTN', 'EENCHR', 'OIHLNY', 'UAMGCT', 'AAXWHT', 'IEQHGP', 'EEINPT', 'OEHSNT', 'AOKBCR',
  'IAVNSC', 'OEZFLR', 'AEJNLT', 'IIKLNR', 'UEDTRS', 'EESHPR', 'OECDSL', 'AARSTD', 'AEIMWF', 'UAMBRS',
  'OORDTS', 'OIYMLF', 'OERTDL', 'EOBTGL', 'IUVWYP', 'IUGNST'];

export const ROUNDS = 3;
export const ROUND_MS = 180000;
const TICK_MS = 5000; // how often the clock ticks for bots and for the countdown everyone sees
const REVIEW_MS = 15000;
const TICKS = ROUND_MS / TICK_MS;

// The ENABLE word list (public domain), words of three letters or more. See words/README.md.
const WORDS = new Set(readFileSync(new URL('../words/enable.txt', import.meta.url), 'utf8').split('\n').filter(Boolean));
const PREFIXES = new Set();
for (const word of WORDS) for (let i = 1; i < word.length; i++) PREFIXES.add(word.slice(0, i));

export const isWord = word => WORDS.has(word);
export const pointsFor = word => {
  const n = word.length;
  return n <= 4 ? 1 : n === 5 ? 2 : n === 6 ? 3 : n === 7 ? 5 : 11;
};
const tile = face => (face === 'Q' ? 'qu' : face.toLowerCase());

export function shake(size) {
  const dice = shuffle((size === 5 ? BIG_DICE : SMALL_DICE).slice());
  return dice.map(die => die[randomInt(die.length)]);
}

function neighbors(size) {
  return Array.from({ length: size * size }, (_, i) => {
    const r = Math.floor(i / size), c = i % size, out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if ((dr || dc) && rr >= 0 && rr < size && cc >= 0 && cc < size) out.push(rr * size + cc);
    }
    return out;
  });
}

// The path of tiles that spells word on the board, or null if it can't be made.
export function pathFor(board, word) {
  const size = Math.sqrt(board.length);
  const near = neighbors(size);
  const tiles = board.map(tile);
  const used = new Set();
  const walk = (i, at, path) => {
    if (!word.startsWith(tiles[i], at)) return null;
    const next = at + tiles[i].length;
    path.push(i);
    used.add(i);
    if (next === word.length) return path;
    for (const j of near[i]) if (!used.has(j)) { const found = walk(j, next, path); if (found) return found; }
    path.pop();
    used.delete(i);
    return null;
  };
  for (let i = 0; i < board.length; i++) { const found = walk(i, 0, []); if (found) return found; }
  return null;
}

// Every word on the board at least minLen letters long.
export function solve(board, minLen = 3) {
  const size = Math.sqrt(board.length);
  const near = neighbors(size);
  const tiles = board.map(tile);
  const found = new Set();
  const used = new Array(board.length).fill(false);
  const walk = (i, sofar) => {
    const word = sofar + tiles[i];
    if (!PREFIXES.has(word) && !WORDS.has(word)) return;
    if (word.length >= minLen && WORDS.has(word)) found.add(word);
    used[i] = true;
    for (const j of near[i]) if (!used[j]) walk(j, word);
    used[i] = false;
  };
  for (let i = 0; i < board.length; i++) walk(i, '');
  return [...found];
}

function startRound(state) {
  // Shake until the board holds a fair number of words, so no round is a dud.
  let board, words;
  for (let tries = 0; tries < 20; tries++) {
    board = shake(state.size);
    words = solve(board, state.minLen);
    if (words.length >= (state.size === 5 ? 120 : 40)) break;
  }
  state.board = board;
  state.solutions = words;
  state.found = Array.from({ length: state.n }, () => new Set());
  state.phase = 'play';
  state.ticksLeft = TICKS;
  state.pause = { ms: TICK_MS };
}

// How likely a bot is to land a word of each length on a tick: mostly short ones, now and then a long one.
const BOT_WEIGHT = { 3: 6, 4: 5, 5: 3, 6: 1.5, 7: 0.6 };
function botTick(state) {
  for (const seat of state.bots) {
    if (Math.random() > 0.35 * state.skill[seat]) continue;
    const mine = state.found[seat];
    const open = state.solutions.filter(w => !mine.has(w));
    if (!open.length) continue;
    const weights = open.map(w => BOT_WEIGHT[w.length] ?? 0.2);
    let pick = Math.random() * weights.reduce((a, b) => a + b, 0);
    const i = weights.findIndex(w => (pick -= w) <= 0);
    mine.add(open[i < 0 ? open.length - 1 : i]);
  }
}

function scoreRound(state) {
  const counts = new Map();
  for (const words of state.found) for (const w of words) counts.set(w, (counts.get(w) || 0) + 1);
  const words = state.found.map(set => [...set].sort((a, b) => b.length - a.length || a.localeCompare(b))
    .map(w => ({ w, pts: counts.get(w) > 1 ? 0 : pointsFor(w), shared: counts.get(w) > 1 })));
  const roundPoints = words.map(list => list.reduce((s, x) => s + x.pts, 0));
  roundPoints.forEach((p, seat) => {
    state.scores[seat] += p;
    const st = state.stats[seat];
    st.words += words[seat].filter(x => !x.shared).length;
    const long = words[seat].find(x => !x.shared);
    if (long && long.w.length > st.longest.length) st.longest = long.w;
  });
  const missed = state.solutions.filter(w => !counts.has(w)).sort((a, b) => b.length - a.length || a.localeCompare(b)).slice(0, 6);
  state.review = { round: state.round, board: state.board, words, roundPoints, missed, total: state.solutions.length };
}

export default {
  id: 'chuggle',
  name: 'Chuggle',
  minPlayers: 1,
  maxPlayers: 16,

  // bots: seats the room fills with bots. Without it (the bot-only sim) every seat plays itself.
  setup(n, options = {}, extra = null) {
    // The room passes { bots: [seats] }; tests can pass the list of seats directly.
    const bots = Array.isArray(extra) ? extra : extra?.bots ?? null;
    const size = n >= 5 ? 5 : 4;
    const state = { n, size, minLen: size === 5 ? 4 : 3, round: 1, rounds: ROUNDS, scores: Array(n).fill(0), turn: null,
      bots: bots ?? [...Array(n).keys()], skill: Array.from({ length: n }, () => 0.7 + Math.random() * 0.6),
      stats: Array.from({ length: n }, () => ({ words: 0, longest: '' })), review: null, over: false, pause: null };
    startRound(state);
    return state;
  },

  legalActions() { return []; },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (action.type !== 'word') throw new Error('Type or trace a word.');
    if (state.phase !== 'play') throw new Error('Time’s up for this round.');
    const word = String(action.word ?? '').toLowerCase().replace(/[^a-z]/g, '');
    if (word.length < state.minLen) throw new Error(`Words need at least ${state.minLen} letters.`);
    if (word.length > 30) throw new Error('That’s too long for this board.');
    if (state.found[seat].has(word)) throw new Error(`You already have ${word.toUpperCase()}.`);
    if (!pathFor(state.board, word)) throw new Error(`${word.toUpperCase()} isn’t on the board.`);
    if (!WORDS.has(word)) throw new Error(`${word.toUpperCase()} isn’t in the word list.`);
    state.found[seat].add(word);
  },

  advance(state) {
    state.pause = null;
    if (state.phase === 'play') {
      botTick(state);
      state.ticksLeft -= 1;
      if (state.ticksLeft > 0) { state.pause = { ms: TICK_MS }; return; }
      scoreRound(state);
      state.phase = 'review';
      state.pause = { ms: REVIEW_MS };
      return;
    }
    if (state.round < state.rounds) {
      state.round += 1;
      state.review = null;
      startRound(state);
      return;
    }
    const top = Math.max(...state.scores);
    const places = placesFrom(state.scores);
    state.over = true;
    state.result = {
      winners: state.scores.map((s, i) => (s === top ? i : -1)).filter(i => i >= 0),
      points: state.scores.slice(),
      stats: state.stats.map((st, seat) => ({ ...st, score: state.scores[seat], place: places[seat] })),
      summary: `won with ${top} point${top === 1 ? '' : 's'}`
    };
  },

  botAction() { return { type: 'word', word: '' }; },

  view(state, seat) {
    const { pause } = state;
    const tickLeft = pause ? Math.max(0, pause.ms - (pause.at ? Date.now() - pause.at : 0)) : 0;
    const playing = state.phase === 'play' && !state.over;
    const mine = seat >= 0 ? [...state.found[seat]].map(w => ({ w, pts: pointsFor(w) })) : null;
    return {
      phase: state.over ? 'over' : state.phase,
      round: state.round,
      rounds: state.rounds,
      size: state.size,
      minLen: state.minLen,
      board: state.board.map(face => (face === 'Q' ? 'Qu' : face)),
      // Milliseconds left in this round (or until the next one), as of this update.
      msLeft: playing ? (state.ticksLeft - 1) * TICK_MS + tickLeft : tickLeft,
      roundMs: ROUND_MS,
      counts: state.found.map(set => set.size),
      scores: state.scores,
      mine,
      review: state.review,
      turn: null,
      over: state.over
    };
  }
};
