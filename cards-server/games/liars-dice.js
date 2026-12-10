import { roll, placesFrom } from '../dice.js';

// Liar's Dice: everyone hides 5 dice. Bid how many of a face are on the whole table (1s are wild).
// Each bid raises the count, or keeps the count and raises the face. Call "Liar!" on the last bid,
// or "Spot on" if you think it's exactly right. Whoever is wrong loses a die. Last player with dice wins.
const START = 5;

const matching = (state, face) => state.dice.flat().filter(d => d === face || d === 1).length;
const total = state => state.dice.reduce((s, d) => s + d.length, 0);
const alive = state => state.dice.map((d, seat) => (d.length ? seat : -1)).filter(s => s >= 0);
const nextAlive = (state, seat) => { for (let i = 1; i <= state.n; i++) { const s = (seat + i) % state.n; if (state.dice[s].length) return s; } return seat; };
const higher = (bid, count, face) => !bid || count > bid.count || (count === bid.count && face > bid.face);

function newRound(state, starter) {
  state.dice = state.dice.map(d => (d.length ? roll(d.length).sort((a, b) => a - b) : []));
  state.rollNo = (state.rollNo || 0) + 1;
  state.bid = null;
  state.bids = [];
  state.reveal = null;
  state.turn = state.dice[starter].length ? starter : nextAlive(state, starter);
  state.round += 1;
}

export default {
  id: 'liars-dice',
  name: 'Liar’s Dice',
  dice: true,
  minPlayers: 2,
  maxPlayers: 10,

  setup(n) {
    const state = { n, dice: Array.from({ length: n }, () => Array(START).fill(1)), round: 0, outOrder: [], over: false, pause: null,
      stats: Array.from({ length: n }, () => ({ exactCall: false, diceLeft: START })) };
    newRound(state, Math.floor(Math.random() * n));
    return state;
  },

  legalActions(state, seat) {
    if (state.over || state.pause || state.turn !== seat) return [];
    const out = [];
    const max = total(state);
    for (let count = state.bid ? state.bid.count : 1; count <= max; count++) {
      for (let face = 2; face <= 6; face++) if (higher(state.bid, count, face)) out.push({ type: 'bid', count, face });
    }
    if (state.bid) out.push({ type: 'liar' }, { type: 'exact' });
    return out;
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.pause || state.turn !== seat) throw new Error("It isn't your turn.");
    if (action.type === 'bid') {
      const { count, face } = action;
      if (!Number.isInteger(count) || !Number.isInteger(face) || face < 2 || face > 6 || count < 1 || count > total(state)) throw new Error('Bid a count and a face from 2 to 6.');
      if (!higher(state.bid, count, face)) throw new Error('Raise the count, or keep it and pick a higher face.');
      state.bid = { seat, count, face };
      state.bids.push(state.bid);
      state.turn = nextAlive(state, seat);
      return;
    }
    if (action.type !== 'liar' && action.type !== 'exact') throw new Error('Bid, or call the last bid.');
    if (!state.bid) throw new Error('There’s no bid to call yet.');
    const { count, face, seat: bidder } = state.bid;
    const actual = matching(state, face);
    let loser;
    let gainer = null;
    if (action.type === 'liar') {
      loser = actual >= count ? seat : bidder;
      if (actual === count && loser === seat) state.stats[bidder].exactCall = true;
    } else if (actual === count) {
      // Spot on: the caller gets a die back (up to 5) and nobody loses one.
      loser = null;
      gainer = seat;
      state.stats[seat].exactCall = true;
    } else loser = seat;
    state.reveal = { caller: seat, call: action.type, bidder, count, face, actual, loser, gainer, dice: state.dice.map(d => d.slice()) };
    state.pause = { ms: 4200 };
  },

  advance(state) {
    state.pause = null;
    const { loser, gainer, caller } = state.reveal;
    if (gainer !== null && state.dice[gainer].length < START) state.dice[gainer].push(1);
    if (loser !== null) {
      state.dice[loser].pop();
      if (!state.dice[loser].length) state.outOrder.push(loser);
    }
    state.stats.forEach((st, seat) => { st.diceLeft = state.dice[seat].length; });
    const left = alive(state);
    if (left.length === 1) {
      const winner = left[0];
      // Place: the winner, then whoever went out last, and so on.
      const rank = [winner, ...state.outOrder.slice().reverse()];
      const places = placesFrom(state.dice.map((_, seat) => -rank.indexOf(seat)));
      state.over = true;
      state.result = {
        winners: [winner],
        points: state.dice.map(d => d.length),
        stats: state.stats.map((st, seat) => ({ ...st, place: places[seat] })),
        summary: `won with ${state.dice[winner].length} ${state.dice[winner].length === 1 ? 'die' : 'dice'} left`
      };
      return;
    }
    newRound(state, loser ?? caller);
  },

  botAction(state, seat) {
    const mine = state.dice[seat];
    const unknown = total(state) - mine.length;
    const expect = face => mine.filter(d => d === face || d === 1).length + unknown / 3;
    const bid = state.bid;
    if (bid) {
      const e = expect(bid.face);
      if (Math.abs(e - bid.count) < 0.35 && Math.random() < 0.25) return { type: 'exact' };
      if (bid.count > e + 0.9 + Math.random() * 0.6) return { type: 'liar' };
    }
    // Raise on the face we hold most of, by the smallest step that's still believable.
    const faces = [2, 3, 4, 5, 6].sort((a, b) => expect(b) - expect(a) || b - a);
    for (const face of faces) {
      const count = !bid ? Math.max(1, Math.floor(expect(face) * 0.8)) : face > bid.face ? bid.count : bid.count + 1;
      if (count <= total(state) && higher(bid, count, face) && count <= expect(face) + 1.2) return { type: 'bid', count, face };
    }
    return bid ? { type: 'liar' } : { type: 'bid', count: 1, face: faces[0] };
  },

  view(state, seat) {
    return {
      // Goes up by one with every roll, so the page knows when to play the throw animation.
      rollNo: state.rollNo || 0,
      myDice: state.dice[seat] ?? null,
      diceCounts: state.dice.map(d => d.length),
      totalDice: total(state),
      bid: state.bid,
      bids: state.bids.slice(-6),
      reveal: state.reveal && state.pause ? state.reveal : null,
      round: state.round,
      turn: state.pause ? null : state.turn,
      over: state.over
    };
  }
};
