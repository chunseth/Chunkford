import { CATEGORIES, LETTERS, firstLetter } from './chunkergories-lists.js';
import { placesFrom } from '../dice.js';

// Chunkergories: everyone gets the same letter and the same list of categories, then races a
// timer to write one answer per category starting with that letter. Answers are then shown to the
// whole table. An answer scores 1 if it starts with the letter, nobody else wrote the same thing,
// and the other players didn't vote it out. Most points after the last round wins.
//
// Everyone writes at once, so the game has no turns: each phase is a timed pause (state.pause)
// that the room runs, and it ends early once every person at the table says they're done.
export const LIST_SIZE = 10;
export const ROUND_CHOICES = [3, 1, 5];
const WRITE_MS = 120000;
const REVIEW_MS = n => Math.min(180000, 60000 + 8000 * n);
const SCORES_MS = 8000;
const EARLY_MS = 1200;
const MAX_ANSWER = 40;
// How often a bot answers a category when it knows a word for it.
const BOT_RATE = 0.6;

const ARTICLE = /^(the|a|an)\s+/i;
export const tidy = text => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER);
export const fitsLetter = (text, letter) => firstLetter(text) === letter;
// Two answers match when they're the same apart from case, spaces, punctuation, accents, a leading
// "the", "a" or "an", and a plural s.
export function sameKey(text) {
  let key = tidy(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(ARTICLE, '').replace(/[^a-z0-9]/g, '');
  if (key.length > 3 && key.endsWith('s')) key = key.slice(0, -1);
  return key;
}

const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
const titleCase = text => text.replace(/(^|\s)(\p{L})/gu, (_, gap, ch) => gap + ch.toUpperCase());
const blankSheet = () => Array(LIST_SIZE).fill('');
const humansOf = state => [...Array(state.n).keys()].filter(seat => !state.bots.includes(seat));

function startRound(state) {
  const letters = LETTERS.filter(l => !state.usedLetters.includes(l));
  state.letter = letters[Math.floor(Math.random() * letters.length)];
  state.usedLetters.push(state.letter);
  // Fresh categories each round; once a long game has used them all, start the pool over.
  let pool = CATEGORIES.map((_, i) => i).filter(i => !state.usedCats.includes(i));
  if (pool.length < LIST_SIZE) { state.usedCats = []; pool = CATEGORIES.map((_, i) => i); }
  state.cats = shuffle(pool).slice(0, LIST_SIZE);
  state.usedCats.push(...state.cats);
  state.phase = 'write';
  state.answers = Array.from({ length: state.n }, blankSheet);
  state.done = Array(state.n).fill(false);
  state.votes = state.cats.map(() => Array.from({ length: state.n }, () => []));
  state.reviewed = Array(state.n).fill(false);
  state.roundPoints = null;
  state.marks = null;
  setPhaseTimer(state, WRITE_MS);
}

function setPhaseTimer(state, ms) {
  state.pause = { ms };
  state.deadline = Date.now() + ms;
}

// Once every person has finished, the phase closes after a short beat.
function endEarlyIfAllIn(state, flags) {
  const people = humansOf(state);
  if (people.length && people.every(seat => flags[seat]) && state.pause.ms > EARLY_MS) setPhaseTimer(state, EARLY_MS);
}

function botSheets(state) {
  for (const seat of state.bots) {
    state.answers[seat] = state.cats.map(c => {
      const words = CATEGORIES[c].byLetter[state.letter];
      return words && Math.random() < BOT_RATE ? titleCase(words[Math.floor(Math.random() * words.length)]) : '';
    });
  }
}

// How each answer on the table stands right now: blank, wrong letter, voted out, a duplicate, or good.
export function markAnswers(state) {
  const people = humansOf(state);
  return state.cats.map((_, c) => {
    const keys = state.answers.map(sheet => (fitsLetter(sheet[c], state.letter) ? sameKey(sheet[c]) : ''));
    return state.answers.map((sheet, seat) => {
      if (!tidy(sheet[c])) return 'blank';
      if (!keys[seat]) return 'letter';
      const others = people.filter(p => p !== seat).length;
      if (others && state.votes[c][seat].length * 2 > others) return 'out';
      if (keys.some((k, other) => other !== seat && k === keys[seat])) return 'dup';
      return 'ok';
    });
  });
}

function scoreRound(state) {
  state.marks = markAnswers(state);
  state.roundPoints = Array(state.n).fill(0);
  state.marks.forEach(row => row.forEach((mark, seat) => {
    if (mark === 'ok') state.roundPoints[seat] += 1;
    if (mark === 'out') state.stats[seat].votedOut += 1;
    if (mark === 'dup') state.stats[seat].matched += 1;
  }));
  state.roundPoints.forEach((pts, seat) => {
    state.totals[seat] += pts;
    state.stats[seat].bestRound = Math.max(state.stats[seat].bestRound, pts);
    if (pts === LIST_SIZE) state.stats[seat].perfectRounds += 1;
  });
}

function finish(state) {
  const top = Math.max(...state.totals);
  const places = placesFrom(state.totals);
  state.over = true;
  state.pause = null;
  state.result = {
    winners: state.totals.map((t, i) => (t === top ? i : -1)).filter(i => i >= 0),
    points: state.totals.slice(),
    stats: state.stats.map((st, seat) => ({ ...st, score: state.totals[seat], place: places[seat] })),
    summary: `won with ${top} point${top === 1 ? '' : 's'}`
  };
}

export default {
  id: 'chunkergories',
  name: 'Chunkergories',
  minPlayers: 2,
  maxPlayers: 16,
  options: { rounds: ROUND_CHOICES },

  // extra.bots lists the seats bots play. They write their lists when time runs out and never vote.
  setup(n, options = {}, extra = {}) {
    const state = { n, rounds: ROUND_CHOICES.includes(Number(options.rounds)) ? Number(options.rounds) : ROUND_CHOICES[0],
      round: 1, bots: Array.isArray(extra.bots) ? extra.bots.filter(s => Number.isInteger(s) && s >= 0 && s < n) : [...Array(n).keys()],
      usedLetters: [], usedCats: [], totals: Array(n).fill(0), turn: null, over: false, last: null,
      stats: Array.from({ length: n }, () => ({ bestRound: 0, perfectRounds: 0, matched: 0, votedOut: 0 })) };
    startRound(state);
    return state;
  },

  legalActions(state, seat) {
    if (state.over || state.bots.includes(seat)) return [];
    if (state.phase === 'write') return [{ type: 'answers' }, { type: 'done' }];
    if (state.phase === 'review') return [{ type: 'vote' }, { type: 'reviewed' }];
    return [];
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    const type = action.type;
    if (type === 'answers' || type === 'done') {
      if (state.phase !== 'write') throw new Error('Time’s up for this list.');
      if (Array.isArray(action.answers)) state.answers[seat] = state.cats.map((_, c) => tidy(action.answers[c]));
      if (type === 'done') {
        state.done[seat] = action.done !== false;
        endEarlyIfAllIn(state, state.done);
      }
      return;
    }
    if (type === 'vote') {
      if (state.phase !== 'review') throw new Error('Voting is closed.');
      const c = Number(action.cat);
      const target = Number(action.target);
      if (!state.votes[c] || !state.answers[target]) throw new Error('Pick an answer.');
      if (target === seat) throw new Error('You can’t vote out your own answer.');
      if (state.bots.includes(seat)) throw new Error('Bots don’t vote.');
      if (!fitsLetter(state.answers[target][c], state.letter)) throw new Error('That answer already doesn’t count.');
      const voters = state.votes[c][target];
      const out = action.out !== false;
      if (out && !voters.includes(seat)) voters.push(seat);
      if (!out && voters.includes(seat)) voters.splice(voters.indexOf(seat), 1);
      state.last = { type: 'vote', seat, cat: c, target, out };
      return;
    }
    if (type === 'reviewed') {
      if (state.phase !== 'review') throw new Error('Voting is closed.');
      state.reviewed[seat] = action.done !== false;
      endEarlyIfAllIn(state, state.reviewed);
      return;
    }
    throw new Error('That isn’t a move in Chunkergories.');
  },

  // The room calls this when a phase's timer runs out.
  advance(state) {
    if (state.over) return;
    if (state.phase === 'write') {
      botSheets(state);
      state.phase = 'review';
      setPhaseTimer(state, REVIEW_MS(state.n));
      return;
    }
    if (state.phase === 'review') {
      scoreRound(state);
      if (state.round >= state.rounds) return finish(state);
      state.phase = 'scores';
      setPhaseTimer(state, SCORES_MS);
      return;
    }
    state.round += 1;
    startRound(state);
  },

  // Nobody takes turns, so a bot never has a move to make.
  botAction() { return { type: 'reviewed' }; },

  view(state, seat) {
    const writing = state.phase === 'write' && !state.over;
    const me = seat >= 0 && seat < state.n ? seat : -1;
    return {
      phase: state.over ? 'over' : state.phase,
      round: state.round,
      rounds: state.rounds,
      letter: state.letter,
      cats: state.cats.map(c => CATEGORIES[c].name),
      endsIn: state.over ? 0 : Math.max(0, state.deadline - Date.now()),
      bots: state.bots,
      mine: me >= 0 ? state.answers[me] : null,
      // While people write, the table only sees how far along everyone is.
      filled: state.answers.map(sheet => sheet.filter(a => tidy(a)).length),
      done: state.done,
      reviewed: state.reviewed,
      sheets: writing ? null : state.answers,
      marks: writing ? null : state.marks || markAnswers(state),
      against: writing ? null : state.votes.map(row => row.map(voters => voters.length)),
      myVotes: writing || me < 0 ? null : state.votes.map(row => row.map(voters => voters.includes(me))),
      roundPoints: state.roundPoints,
      totals: state.totals,
      turn: null,
      over: state.over
    };
  }
};
