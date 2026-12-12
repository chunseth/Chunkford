import { makeDeck, shuffle, suit, rank, sortHand } from '../deck.js';

// Oh Hell: hands grow from 1 card up to the top size and back down. The turned card sets trump.
// Bid the exact number of tricks you'll take; the dealer can't make the bids add up to the hand size.
const MAX_HAND = 6;

function beats(a, b, led, trump) {
  if (suit(a) === suit(b)) return rank(a) > rank(b);
  if (suit(a) === trump) return true;
  if (suit(b) === trump) return false;
  return suit(a) === led;
}
const winning = (trick, trump) => trick.reduce((best, p) => (beats(p.card, best.card, suit(trick[0].card), trump) ? p : best));

function deal(state) {
  const size = state.sizes[state.handNo - 1];
  const deck = shuffle(makeDeck());
  state.size = size;
  state.hands = Array.from({ length: state.n }, (_, i) => sortHand(deck.slice(i * size, i * size + size)));
  state.trumpCard = deck[state.n * size];
  state.trump = suit(state.trumpCard);
  state.bids = Array(state.n).fill(null);
  state.tricks = Array(state.n).fill(0);
  state.trick = [];
  state.lastTrick = null;
  state.phase = 'bid';
  state.turn = (state.dealer + 1) % state.n;
  state.handSummary = null;
}

const forbidden = state => {
  // The dealer bids last and can't make the total equal the number of tricks.
  const others = state.bids.reduce((sum, b) => sum + (b ?? 0), 0);
  const left = state.bids.filter(b => b === null).length;
  return left === 1 ? state.size - others : null;
};

function legalCards(state, seat) {
  const hand = state.hands[seat];
  if (!state.trick.length) return hand.slice();
  const follow = hand.filter(c => suit(c) === suit(state.trick[0].card));
  return follow.length ? follow : hand.slice();
}

export default {
  id: 'oh-hell',
  name: 'Oh Hell',
  minPlayers: 3,
  maxPlayers: 7,
  // Up to 7 share one table. With 8 or more, the room splits into even tables of 4 to 6.
  roomMax: 20,
  tableSizes: n => {
    if (n <= 7) return [n];
    const count = Math.ceil(n / 6);
    return Array.from({ length: count }, (_, i) => Math.floor(n / count) + (i < n % count ? 1 : 0));
  },

  setup(n) {
    const top = Math.min(MAX_HAND, Math.floor(51 / n));
    const sizes = [...Array.from({ length: top }, (_, i) => i + 1), ...Array.from({ length: top - 1 }, (_, i) => top - 1 - i)];
    const state = { n, sizes, handNo: 1, dealer: Math.floor(Math.random() * n), scores: Array(n).fill(0), over: false, pause: null,
      stats: Array.from({ length: n }, () => ({ allBidsMade: true, zeroOnMax: false, hookMade: false })) };
    deal(state);
    return state;
  },

  legalActions(state, seat) {
    if (state.over || state.pause || state.turn !== seat) return [];
    if (state.phase === 'bid') {
      const no = forbidden(state);
      return Array.from({ length: state.size + 1 }, (_, bid) => bid).filter(b => b !== no).map(bid => ({ type: 'bid', bid }));
    }
    return legalCards(state, seat).map(card => ({ type: 'play', card }));
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.pause || state.turn !== seat) throw new Error("It isn't your turn.");
    if (state.phase === 'bid') {
      const bid = action.bid;
      if (action.type !== 'bid' || !Number.isInteger(bid) || bid < 0 || bid > state.size) throw new Error(`Bid from 0 to ${state.size}.`);
      const no = forbidden(state);
      if (bid === no) throw new Error(`As dealer you can’t bid ${no}: the bids can’t add up to ${state.size}.`);
      if (no !== null && no >= 0 && no <= state.size) state.hooked = { seat, blocked: no };
      state.bids[seat] = bid;
      state.turn = (seat + 1) % state.n;
      if (state.bids.every(b => b !== null)) { state.phase = 'play'; state.turn = (state.dealer + 1) % state.n; }
      return;
    }
    if (action.type !== 'play') throw new Error('Play a card.');
    if (!legalCards(state, seat).includes(action.card)) {
      if (!state.hands[seat].includes(action.card)) throw new Error("That card isn't in your hand.");
      throw new Error('You have to follow suit.');
    }
    state.hands[seat].splice(state.hands[seat].indexOf(action.card), 1);
    state.trick.push({ seat, card: action.card });
    if (state.trick.length < state.n) { state.turn = (seat + 1) % state.n; return; }
    const winner = winning(state.trick, state.trump).seat;
    state.tricks[winner] += 1;
    state.trickWinner = winner;
    state.turn = winner;
    state.pause = { ms: 1300 };
  },

  advance(state) {
    state.pause = null;
    if (state.phase === 'play' && state.trick.length === state.n) {
      state.lastTrick = { plays: state.trick, winner: state.trickWinner };
      state.trick = [];
      if (state.hands.every(h => !h.length)) {
        const top = Math.max(...state.sizes);
        state.handSummary = state.bids.map((bid, seat) => {
          const made = bid === state.tricks[seat];
          const delta = made ? 10 + bid : 0;
          state.scores[seat] += delta;
          const st = state.stats[seat];
          if (!made) st.allBidsMade = false;
          if (made && bid === 0 && state.size === top) st.zeroOnMax = true;
          if (made && state.hooked?.seat === seat) st.hookMade = true;
          return { seat, bid, took: state.tricks[seat], made, delta };
        });
        state.hooked = null;
        state.phase = 'handOver';
        state.pause = { ms: 4000 };
      }
      return;
    }
    if (state.phase === 'handOver') {
      if (state.handNo >= state.sizes.length) {
        const best = Math.max(...state.scores);
        const sorted = [...state.scores].sort((a, b) => b - a);
        state.over = true;
        state.phase = 'over';
        state.result = {
          winners: state.scores.map((s, i) => (s === best ? i : -1)).filter(i => i >= 0),
          points: state.scores.slice(),
          stats: state.stats.map((st, seat) => ({ ...st, place: sorted.indexOf(state.scores[seat]) + 1 })),
          summary: `won with ${best} points`
        };
        return;
      }
      state.handNo += 1;
      state.dealer = (state.dealer + 1) % state.n;
      deal(state);
    }
  },

  botAction(state, seat) {
    const hand = state.hands[seat];
    if (state.phase === 'bid') {
      let est = 0;
      for (const c of hand) {
        if (suit(c) === state.trump) est += rank(c) >= 12 ? 1 : rank(c) >= 9 ? 0.5 : 0.25;
        else if (rank(c) === 14) est += 0.9;
        else if (rank(c) === 13) est += 0.45;
      }
      if (state.size <= 2) est *= 0.8;
      let bid = Math.max(0, Math.min(state.size, Math.round(est)));
      const no = forbidden(state);
      if (bid === no) bid = bid > 0 && est < bid ? bid - 1 : bid < state.size ? bid + 1 : bid - 1;
      return { type: 'bid', bid };
    }
    const legal = legalCards(state, seat).sort((a, b) => rank(a) - rank(b));
    const want = state.tricks[seat] < state.bids[seat];
    if (!state.trick.length) {
      if (want) return { type: 'play', card: legal.filter(c => suit(c) !== state.trump).at(-1) || legal.at(-1) };
      return { type: 'play', card: legal[0] };
    }
    const led = suit(state.trick[0].card);
    const best = winning(state.trick, state.trump).card;
    const winners = legal.filter(c => beats(c, best, led, state.trump));
    const losers = legal.filter(c => !beats(c, best, led, state.trump));
    if (want && winners.length) return { type: 'play', card: winners[0] };
    if (!want && losers.length) return { type: 'play', card: losers.at(-1) };
    return { type: 'play', card: legal[0] };
  },

  view(state, seat) {
    return {
      hand: state.hands[seat] ?? null,
      handSizes: state.hands.map(h => h.length),
      phase: state.phase,
      turn: state.pause ? null : state.turn,
      dealer: state.dealer,
      size: state.size,
      handNo: state.handNo,
      totalHands: state.sizes.length,
      trump: state.trump,
      trumpCard: state.trumpCard,
      bids: state.bids,
      tricks: state.tricks,
      trick: state.trick,
      trickWinner: state.trick.length === state.n ? state.trickWinner : null,
      scores: state.scores,
      handSummary: state.handSummary,
      forbidden: state.phase === 'bid' && state.turn === seat ? forbidden(state) : null,
      over: state.over,
      playable: state.phase === 'play' && state.turn === seat && !state.pause ? legalCards(state, seat) : []
    };
  }
};
