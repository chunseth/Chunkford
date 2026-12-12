import { roll, placesFrom } from '../dice.js';

// Pass the Chunk: everyone starts with 3 chips. On your turn roll one die per chip (up to 3).
// 1–2 passes a chip left, 3–4 passes one right, 5 puts one in the middle, 6 keeps it.
// With no chips you sit out but stay in, since chips can come back. Last player holding chips wins the middle.
const START = 3;
// A short breather after every roll so everyone sees the dice and the chips land before the next roll.
const BETWEEN_ROLLS = 1000;
export const OUTCOME = d => (d <= 2 ? 'left' : d <= 4 ? 'right' : d === 5 ? 'middle' : 'keep');

const holders = state => state.chips.map((c, i) => (c > 0 ? i : -1)).filter(i => i >= 0);
const nextHolder = (state, seat) => { for (let i = 1; i <= state.n; i++) { const s = (seat + i) % state.n; if (state.chips[s] > 0) return s; } return seat; };

export default {
  id: 'pass-the-chunk',
  name: 'Pass the Chunk',
  dice: true,
  minPlayers: 3,
  maxPlayers: 16,

  setup(n) {
    const first = Math.floor(Math.random() * n);
    return { n, chips: Array(n).fill(START), middle: 0, turn: first, turns: 0, lapStart: first, over: false, pause: null, last: null,
      lastHad: Array(n).fill(0), lostThisLap: Array(n).fill(false),
      stats: Array.from({ length: n }, () => ({ chipsLeft: START, keptAll: false })) };
  },

  legalActions(state, seat) {
    return state.over || state.pause || state.turn !== seat ? [] : [{ type: 'roll' }];
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.pause || state.turn !== seat) throw new Error("It isn't your turn.");
    if (action.type !== 'roll') throw new Error('Roll the dice.');
    const dice = roll(Math.min(START, state.chips[seat]));
    state.rollNo = (state.rollNo || 0) + 1;
    const left = (seat - 1 + state.n) % state.n;
    const right = (seat + 1) % state.n;
    for (const d of dice) {
      const where = OUTCOME(d);
      if (where === 'keep') continue;
      state.chips[seat] -= 1;
      state.lostThisLap[seat] = true;
      if (where === 'left') state.chips[left] += 1;
      else if (where === 'right') state.chips[right] += 1;
      else state.middle += 1;
    }
    state.turns += 1;
    state.chips.forEach((c, i) => { if (c > 0) state.lastHad[i] = state.turns; });
    state.last = { seat, dice, left, right };
    if (holders(state).length <= 1) { state.pause = { ms: 1600 }; return; }
    const next = nextHolder(state, seat);
    // A lap ends when play passes the seat it started from.
    const passed = (next - state.lapStart + state.n) % state.n <= (seat - state.lapStart + state.n) % state.n;
    if (passed) {
      state.lostThisLap.forEach((lost, i) => { if (!lost && state.chips[i] > 0) state.stats[i].keptAll = true; });
      state.lostThisLap = Array(state.n).fill(false);
      state.lapStart = next;
    }
    state.turn = next;
    state.pause = { ms: BETWEEN_ROLLS, next: true };
  },

  advance(state) {
    const { next } = state.pause || {};
    state.pause = null;
    if (next) return;
    const winner = holders(state)[0] ?? state.last.seat;
    state.chips[winner] += state.middle;
    state.wonMiddle = state.middle;
    state.middle = 0;
    // The winner first, then whoever held chips longest.
    const places = placesFrom(state.lastHad.map((t, i) => (i === winner ? Infinity : t)));
    state.over = true;
    state.result = {
      winners: [winner],
      points: state.chips.slice(),
      stats: state.stats.map((st, seat) => ({ ...st, chipsLeft: state.chips[seat], place: places[seat] })),
      summary: `kept the last chips and won ${state.wonMiddle} from the middle`
    };
  },

  botAction() { return { type: 'roll' }; },

  view(state) {
    return {
      // Goes up by one with every roll, so the page knows when to play the throw animation.
      rollNo: state.rollNo || 0,
      chips: state.chips,
      middle: state.middle,
      last: state.last,
      turn: state.over || state.pause ? null : state.turn,
      over: state.over
    };
  }
};
