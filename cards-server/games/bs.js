import { makeDeck, shuffle, rank, sortHand } from '../deck.js';

// BS: claim the next rank in order (A, 2, 3 … K) and play 1–4 cards face down.
// Anyone can call BS while the claim is open. Whoever is wrong takes the pile.
const ORDER = [14, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const CALL_WINDOW = 10000;

function nextTurn(state, from) {
  state.turn = (from + 1) % state.n;
  state.turns = (state.turns || 0) + 1;
  // With 13 players everyone would claim the same rank forever, so skip one rank each lap.
  const skip = state.n % ORDER.length === 0 && state.turns % state.n === 0 ? 2 : 1;
  state.rankIndex = (state.rankIndex + skip) % ORDER.length;
}

function finish(state, winner) {
  state.over = true;
  const sizes = state.hands.map(h => h.length);
  const sorted = [...sizes].sort((a, b) => a - b);
  state.result = {
    winners: [winner],
    points: sizes.map(s => -s),
    stats: state.stats.map((st, seat) => ({ callsWon: st.callsWon, liesInRow: st.bestLies, noLies: st.lies === 0, place: seat === winner ? 1 : sorted.indexOf(sizes[seat]) + 1 })),
    summary: 'emptied their hand first'
  };
}

export default {
  id: 'bs',
  name: 'BS',
  minPlayers: 3,
  maxPlayers: 16,

  setup(n) {
    const decks = n > 10 ? 2 : 1;
    const cards = shuffle(Array.from({ length: decks }, makeDeck).flat());
    const hands = Array.from({ length: n }, () => []);
    cards.forEach((card, i) => hands[i % n].push(card));
    hands.forEach(h => sortHand(h));
    // Whoever holds the ace of spades starts, claiming aces.
    const turn = hands.findIndex(h => h.includes('S14'));
    return { n, decks, hands, pile: [], rankIndex: 0, turn, claim: null, reveal: null, over: false, pause: null, log: [],
      stats: Array.from({ length: n }, () => ({ callsWon: 0, lies: 0, liesRun: 0, bestLies: 0 })) };
  },

  legalActions(state, seat) {
    if (state.over) return [];
    if (state.claim && !state.reveal && seat !== state.claim.seat) return [{ type: 'call' }, { type: 'allow' }];
    if (state.pause || state.turn !== seat) return [];
    const hand = state.hands[seat];
    return hand.map(card => ({ type: 'play', cards: [card] }));
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (action.type === 'allow') {
      if (!state.claim || state.reveal || seat === state.claim.seat) return;
      state.allowed ||= [];
      if (!state.allowed.includes(seat)) state.allowed.push(seat);
      return;
    }
    if (action.type === 'call') {
      if (!state.claim || state.reveal) throw new Error('There’s nothing to call right now.');
      if (seat === state.claim.seat) throw new Error('You can’t call your own claim.');
      const { claim } = state;
      const lie = claim.cards.some(c => rank(c) !== claim.rank);
      const loser = lie ? claim.seat : seat;
      state.hands[loser].push(...state.pile);
      sortHand(state.hands[loser]);
      if (lie) { state.stats[seat].callsWon += 1; state.stats[claim.seat].liesRun = 0; }
      state.reveal = { caller: seat, cards: claim.cards, lie, loser, taken: state.pile.length };
      state.pile = [];
      state.log.push({ seat, type: 'call', lie, loser });
      state.pause = { ms: 3000 };
      return;
    }
    if (state.pause || state.claim || state.turn !== seat) throw new Error("It isn't your turn.");
    if (action.type !== 'play' || !Array.isArray(action.cards) || action.cards.length < 1 || action.cards.length > 4) throw new Error('Play 1 to 4 cards.');
    const left = state.hands[seat].slice();
    for (const card of action.cards.map(String)) {
      const i = left.indexOf(card);
      if (i < 0) throw new Error("Those cards aren't in your hand.");
      left.splice(i, 1);
    }
    const claimRank = ORDER[state.rankIndex];
    const lie = action.cards.some(c => rank(c) !== claimRank);
    const st = state.stats[seat];
    if (lie) { st.lies += 1; st.liesRun += 1; st.bestLies = Math.max(st.bestLies, st.liesRun); }
    state.hands[seat] = left;
    state.pile.push(...action.cards);
    state.claim = { seat, rank: claimRank, count: action.cards.length, cards: action.cards.slice(), at: Date.now() };
    state.log.push({ seat, type: 'play', count: action.cards.length, rank: claimRank });
    state.pause = { ms: CALL_WINDOW, window: true };
  },

  // After the call window closes, or after a call has been shown.
  advance(state) {
    state.pause = null;
    const { claim } = state;
    state.claim = null;
    state.reveal = null;
    state.allowed = [];
    if (!state.hands[claim.seat].length) return finish(state, claim.seat);
    nextTurn(state, claim.seat);
  },

  // Gives bots a chance to call BS while a claim is open. Returns the seat and how long it waits.
  botCall(state, botSeats) {
    const { claim } = state;
    if (!claim || state.reveal) return null;
    const max = 4 * state.decks;
    let best = null;
    for (const seat of botSeats) {
      if (seat === claim.seat) continue;
      const mine = state.hands[seat].filter(c => rank(c) === claim.rank).length;
      const sure = mine + claim.count > max;
      const winning = state.hands[claim.seat].length === 0;
      const chance = sure ? 1 : winning ? 0.6 : claim.count >= 3 ? 0.3 : (mine + claim.count) / max > 0.6 ? 0.25 : 0.06;
      if (Math.random() < chance) {
        const delay = 900 + Math.random() * 2600;
        if (!best || delay < best.delay) best = { seat, delay };
      }
    }
    return best;
  },

  botAction(state, seat) {
    const hand = state.hands[seat];
    const claimRank = ORDER[state.rankIndex];
    const true_ = hand.filter(c => rank(c) === claimRank).slice(0, 4);
    if (true_.length) return { type: 'play', cards: true_ };
    // Lie with the card whose rank comes up last in the order.
    const distance = c => (ORDER.indexOf(rank(c)) - state.rankIndex + 13) % 13;
    const sorted = hand.slice().sort((a, b) => distance(b) - distance(a));
    const count = hand.length > 6 && Math.random() < 0.3 ? 2 : 1;
    return { type: 'play', cards: sorted.slice(0, count) };
  },

  view(state, seat) {
    const claim = state.claim && { seat: state.claim.seat, rank: state.claim.rank, count: state.claim.count, closesIn: state.reveal ? 0 : Math.max(0, CALL_WINDOW - (Date.now() - state.claim.at)) };
    return {
      hand: state.hands[seat] ?? null,
      handSizes: state.hands.map(h => h.length),
      turn: state.pause ? null : state.turn,
      rank: ORDER[state.rankIndex],
      pile: state.pile.length,
      claim,
      reveal: state.reveal,
      canCall: Boolean(state.claim && !state.reveal && seat >= 0 && seat !== state.claim.seat),
      allowed: Boolean(state.allowed?.includes(seat)),
      over: state.over,
      decks: state.decks,
      myTurn: !state.pause && !state.claim && state.turn === seat
    };
  }
};
