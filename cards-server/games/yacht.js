import { roll, counts, sum, subsets, placesFrom } from '../dice.js';

// Yacht: 12 turns, one per box on your card. Each turn roll five dice up to three times,
// holding any you like between rolls, then score the roll in an empty box.
export const CATS = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes', 'choice', 'fourKind', 'fullHouse', 'smallStraight', 'bigStraight', 'yacht'];
const BONUS_AT = 63;
const BONUS = 35;

export function scoreFor(cat, dice) {
  const c = counts(dice);
  const face = CATS.indexOf(cat) + 1;
  if (face >= 1 && face <= 6) return c[face] * face;
  const has = run => run.every(f => c[f]);
  switch (cat) {
    case 'choice': return sum(dice);
    case 'fourKind': { const f = c.findIndex(n => n >= 4); return f > 0 ? f * 4 : 0; }
    case 'fullHouse': return c.includes(3) && c.includes(2) ? sum(dice) : 0;
    case 'smallStraight': return has([1, 2, 3, 4]) || has([2, 3, 4, 5]) || has([3, 4, 5, 6]) ? 15 : 0;
    case 'bigStraight': return has([1, 2, 3, 4, 5]) || has([2, 3, 4, 5, 6]) ? 30 : 0;
    case 'yacht': return c.includes(5) ? 50 : 0;
    default: return 0;
  }
}

const upper = card => CATS.slice(0, 6).reduce((s, cat) => s + (card[cat] ?? 0), 0);
const totalOf = card => CATS.reduce((s, cat) => s + (card[cat] ?? 0), 0) + (upper(card) >= BONUS_AT ? BONUS : 0);

function startTurn(state, seat) {
  state.turn = seat;
  // The turn's first roll waits for the player to throw it.
  state.dice = [];
  state.toRoll = true;
  state.rollsLeft = 3;
  state.held = [];
}

export default {
  id: 'yacht',
  name: 'Yacht',
  dice: true,
  minPlayers: 1,
  maxPlayers: 8,

  setup(n) {
    const state = { n, cards: Array.from({ length: n }, () => ({})), over: false, pause: null, last: null,
      stats: Array.from({ length: n }, () => ({ yachts: 0 })) };
    startTurn(state, 0);
    return state;
  },

  legalActions(state, seat) {
    if (state.over || state.pause || state.turn !== seat) return [];
    if (state.toRoll) return [{ type: 'roll', hold: [] }];
    const out = CATS.filter(cat => state.cards[seat][cat] === undefined).map(cat => ({ type: 'score', cat }));
    if (state.rollsLeft > 0) for (const hold of subsets(5)) if (hold.length < 5) out.push({ type: 'roll', hold });
    return out;
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.pause || state.turn !== seat) throw new Error("It isn't your turn.");
    if (state.toRoll) {
      if (action.type !== 'roll') throw new Error('Roll the dice to start your turn.');
      state.toRoll = false;
      state.dice = roll(5);
      state.rollNo = (state.rollNo || 0) + 1;
      state.rollsLeft -= 1;
      state.held = [];
      return;
    }
    if (action.type === 'roll') {
      if (state.rollsLeft <= 0) throw new Error('No rolls left. Pick a box to score.');
      const hold = new Set(Array.isArray(action.hold) ? action.hold.filter(i => Number.isInteger(i) && i >= 0 && i < 5) : []);
      state.dice = state.dice.map((d, i) => (hold.has(i) ? d : roll(1)[0]));
      state.rollNo += 1;
      state.rollsLeft -= 1;
      state.held = [...hold].sort((a, b) => a - b);
      return;
    }
    if (action.type !== 'score') throw new Error('Roll again or pick a box.');
    const card = state.cards[seat];
    if (!CATS.includes(action.cat)) throw new Error('Pick a box on your card.');
    if (card[action.cat] !== undefined) throw new Error('That box is already filled.');
    const points = scoreFor(action.cat, state.dice);
    card[action.cat] = points;
    if (action.cat === 'yacht' && points) state.stats[seat].yachts += 1;
    state.last = { seat, cat: action.cat, points, dice: state.dice.slice() };
    state.held = [];
    state.pause = { ms: 1200 };
  },

  advance(state) {
    state.pause = null;
    const next = (state.turn + 1) % state.n;
    if (next === 0 && Object.keys(state.cards[state.n - 1]).length === CATS.length) {
      const totals = state.cards.map(totalOf);
      const top = Math.max(...totals);
      const places = placesFrom(totals);
      state.over = true;
      state.result = {
        winners: totals.map((t, i) => (t === top ? i : -1)).filter(i => i >= 0),
        points: totals,
        stats: state.stats.map((st, seat) => ({ ...st, score: totals[seat], place: places[seat] })),
        summary: `won with ${top} points`
      };
      return;
    }
    startTurn(state, next);
  },

  botAction(state, seat) {
    if (state.toRoll) return { type: 'roll', hold: [] };
    const card = state.cards[seat];
    const open = CATS.filter(cat => card[cat] === undefined);
    const dice = state.dice;
    const c = counts(dice);
    // How good a box is for this roll: its score, weighted so small boxes aren't wasted early.
    const worth = cat => {
      const s = scoreFor(cat, dice);
      const face = CATS.indexOf(cat) + 1;
      if (face <= 6) return s - face * 2.6 + (c[face] >= 3 ? 6 : 0);
      if (cat === 'choice') return s - 22;
      if (cat === 'fourKind') return s ? s + 4 : -8;
      return s ? s : -6 - (cat === 'yacht' ? 6 : 0);
    };
    const bestCat = open.slice().sort((a, b) => worth(b) - worth(a))[0];
    const done = state.rollsLeft === 0 || (['yacht', 'bigStraight', 'fullHouse'].includes(bestCat) && scoreFor(bestCat, dice) > 0) || worth(bestCat) >= 20;
    if (done) return { type: 'score', cat: bestCat };
    const straight = open.some(cat => cat.endsWith('Straight')) && new Set(dice).size >= 4 && c.filter(n => n >= 2).length <= 1;
    let hold;
    if (straight) {
      const seen = new Set();
      hold = dice.map((d, i) => (seen.has(d) ? -1 : (seen.add(d), i))).filter(i => i >= 0);
    } else {
      // Hold the face we have most of (higher face on ties) whose box is still useful.
      const faces = [6, 5, 4, 3, 2, 1].sort((a, b) => c[b] - c[a] || b - a);
      const face = faces.find(f => card[CATS[f - 1]] === undefined || open.includes('yacht') || open.includes('fourKind')) ?? faces[0];
      hold = dice.map((d, i) => (d === face ? i : -1)).filter(i => i >= 0);
    }
    if (hold.length >= 5) return { type: 'score', cat: bestCat };
    return { type: 'roll', hold };
  },

  view(state, seat) {
    const me = seat >= 0 ? state.cards[seat] : null;
    return {
      // Goes up by one with every roll, so the page knows when to play the throw animation.
      rollNo: state.rollNo || 0,
      dice: state.dice,
      held: state.held || [],
      rollsLeft: state.rollsLeft,
      toRoll: Boolean(state.toRoll),
      cards: state.cards,
      totals: state.cards.map(totalOf),
      uppers: state.cards.map(upper),
      preview: me && !state.pause && !state.toRoll && state.turn === seat ? Object.fromEntries(CATS.filter(cat => me[cat] === undefined).map(cat => [cat, scoreFor(cat, state.dice)])) : null,
      last: state.last,
      turn: state.over || state.pause ? null : state.turn,
      round: Math.min(12, Object.keys(state.cards[state.turn] || {}).length + 1),
      over: state.over
    };
  }
};
