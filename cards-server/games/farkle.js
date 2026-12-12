import { roll, counts, subsets, placesFrom } from '../dice.js';

// Farkle: roll six dice, set aside scoring dice, then roll the rest or bank. A roll with nothing
// that scores is a farkle and loses the turn's points. Score with all six and roll all six again
// (hot dice). Your first bank must be 500 or more. Reaching 10,000 gives everyone else one last turn.
const GOAL = 10000;
const ENTRY = 500;

// The score of a set of dice when every die in it counts, or null if any die doesn't.
export function scoreSet(dice) {
  if (!dice.length) return null;
  const c = counts(dice);
  if (dice.length === 6) {
    if (c.some(n => n === 6)) return 3000;
    if ([1, 2, 3, 4, 5, 6].every(f => c[f] === 1)) return 1500;
    if (c.filter(n => n === 3).length === 2) return 2500;
    if (c.filter(n => n === 2).length === 3 || (c.some(n => n === 4) && c.some(n => n === 2))) return 1500;
  }
  let score = 0;
  for (let f = 1; f <= 6; f++) {
    const n = c[f];
    if (n >= 3) score += n === 5 ? 2000 : n === 4 ? 1000 : f === 1 ? 1000 : f * 100;
    else if (f === 1) score += n * 100;
    else if (f === 5) score += n * 50;
    else if (n) return null;
  }
  return score;
}

// The best score any part of this roll can make (0 means a farkle).
const best = dice => Math.max(0, ...subsets(dice.length).map(ix => scoreSet(ix.map(i => dice[i])) ?? 0));

function startTurn(state, seat) {
  state.turn = seat;
  state.kept = [];
  state.turnPoints = 0;
  // The turn's first roll waits for the player to throw it.
  state.roll = [];
  state.toRoll = true;
  state.farkle = false;
  state.hot = false;
}

// How long fresh dice sit on the table before the roller can keep any, so everyone sees them land.
const AFTER_ROLL = 2000;

function checkRoll(state) {
  if (best(state.roll) === 0) {
    state.farkle = true;
    state.last = { seat: state.turn, type: 'farkle', lost: state.turnPoints };
    state.pause = { ms: 2200 };
  } else state.pause = { ms: AFTER_ROLL, look: true };
  if (state.roll.length === 6 && state.roll.filter(d => d === state.roll[0]).length === 6) state.stats[state.turn].sixKind = true;
}

function nextTurn(state) {
  const n = state.n;
  const next = (state.turn + 1) % n;
  if (state.finalFrom !== null && next === state.finalFrom) return finish(state);
  startTurn(state, next);
}

function finish(state) {
  const top = Math.max(...state.scores);
  const winners = state.scores.map((s, i) => (s === top ? i : -1)).filter(i => i >= 0);
  const places = placesFrom(state.scores);
  state.over = true;
  state.result = {
    winners,
    points: state.scores.slice(),
    stats: state.stats.map((st, seat) => ({ hotDice: st.hotDice, sixKind: st.sixKind, comeback: winners.includes(seat) && st.lastLate, place: places[seat] })),
    summary: `won with ${top.toLocaleString('en-US')}`
  };
}

const keepOf = (state, indices) => {
  if (!Array.isArray(indices) || !indices.length) throw new Error('Pick at least one scoring die to keep.');
  const ix = [...new Set(indices)].sort((a, b) => a - b);
  if (ix.length !== indices.length || ix.some(i => !Number.isInteger(i) || i < 0 || i >= state.roll.length)) throw new Error('Pick dice from this roll.');
  const score = scoreSet(ix.map(i => state.roll[i]));
  if (score === null) throw new Error('Every die you keep has to score.');
  return { ix, score };
};

export default {
  id: 'farkle',
  name: 'Farkle',
  dice: true,
  minPlayers: 2,
  maxPlayers: 8,

  setup(n) {
    const state = { n, scores: Array(n).fill(0), finalFrom: null, over: false, pause: null, last: null,
      stats: Array.from({ length: n }, () => ({ hotDice: 0, sixKind: false, lastLate: false })) };
    startTurn(state, Math.floor(Math.random() * n));
    return state;
  },

  legalActions(state, seat) {
    if (state.over || state.pause || state.turn !== seat) return [];
    if (state.toRoll) return [{ type: 'roll' }];
    const out = [];
    for (const keep of subsets(state.roll.length)) {
      const score = scoreSet(keep.map(i => state.roll[i]));
      if (score === null) continue;
      out.push({ type: 'roll', keep });
      const banked = state.turnPoints + score;
      if (state.scores[seat] > 0 || banked >= ENTRY) out.push({ type: 'bank', keep });
    }
    return out;
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.pause || state.turn !== seat) throw new Error("It isn't your turn.");
    if (state.toRoll) {
      if (action.type !== 'roll') throw new Error('Roll the dice to start your turn.');
      state.toRoll = false;
      state.roll = roll(6);
      state.rollNo = (state.rollNo || 0) + 1;
      checkRoll(state);
      return;
    }
    if (action.type !== 'roll' && action.type !== 'bank') throw new Error('Keep some dice, then roll or bank.');
    const { ix, score } = keepOf(state, action.keep);
    const kept = ix.map(i => state.roll[i]);
    const points = state.turnPoints + score;
    if (action.type === 'bank') {
      if (!state.scores[seat] && points < ENTRY) throw new Error(`Your first bank needs ${ENTRY} points. You have ${points}.`);
      state.scores[seat] += points;
      state.last = { seat, type: 'bank', points, kept };
      const top = Math.max(...state.scores);
      if (top >= 7500) {
        const low = Math.min(...state.scores);
        state.scores.forEach((s, i) => { if (s === low && s < top) state.stats[i].lastLate = true; });
      }
      if (state.finalFrom === null && state.scores[seat] >= GOAL) state.finalFrom = seat;
      state.pause = { ms: 1400 };
      state.banked = true;
      return;
    }
    state.turnPoints = points;
    state.kept.push(...kept);
    const left = state.roll.length - ix.length;
    state.hot = left === 0;
    if (state.hot) { state.stats[seat].hotDice += 1; state.kept = []; }
    state.last = { seat, type: state.hot ? 'hot' : 'roll', kept, points };
    state.roll = roll(state.hot ? 6 : left);
    state.rollNo += 1;
    checkRoll(state);
  },

  advance(state) {
    const { look } = state.pause || {};
    state.pause = null;
    if (look) return;
    state.banked = false;
    nextTurn(state);
  },

  botAction(state, seat) {
    if (state.toRoll) return { type: 'roll' };
    // Keep every scoring die from the best set, then bank once the turn is worth it.
    const options = this.legalActions(state, seat).filter(a => a.type === 'roll');
    const value = a => scoreSet(a.keep.map(i => state.roll[i]));
    const top = Math.max(...options.map(value));
    const bestKeep = options.filter(a => value(a) === top).sort((a, b) => a.keep.length - b.keep.length)[0].keep;
    const points = state.turnPoints + top;
    const left = state.roll.length - bestKeep.length;
    const onBoard = state.scores[seat] > 0;
    const leader = Math.max(...state.scores.filter((_, i) => i !== seat));
    const chasing = state.finalFrom !== null && state.scores[seat] + points <= leader;
    let bank = left !== 0 && (onBoard || points >= ENTRY) && !chasing &&
      (points >= (left >= 4 ? 700 : left === 3 ? 400 : 300) || state.scores[seat] + points >= 10000);
    if (left === 0) bank = false;
    return { type: bank ? 'bank' : 'roll', keep: bestKeep };
  },

  view(state, seat) {
    return {
      // Goes up by one with every roll, so the page knows when to play the throw animation.
      rollNo: state.rollNo || 0,
      roll: state.roll,
      toRoll: Boolean(state.toRoll),
      kept: state.kept,
      turnPoints: state.turnPoints,
      farkle: state.farkle && Boolean(state.pause),
      banked: state.banked && Boolean(state.pause),
      scores: state.scores,
      goal: GOAL,
      entry: ENTRY,
      finalFrom: state.finalFrom,
      last: state.last,
      turn: state.over ? null : state.turn,
      paused: Boolean(state.pause),
      over: state.over
    };
  }
};
