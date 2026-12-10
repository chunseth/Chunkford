import { makeDeck, shuffle, suit, rank, sortHand } from '../deck.js';

const team = seat => seat % 2;
const higher = (a, b, led) => {
  // Does card a beat card b, given the suit that was led?
  if (suit(a) === suit(b)) return rank(a) > rank(b);
  if (suit(a) === 'S') return true;
  if (suit(b) === 'S') return false;
  return suit(a) === led;
};

function winningPlay(trick) {
  const led = suit(trick[0].card);
  return trick.reduce((best, play) => (higher(play.card, best.card, led) ? play : best));
}

function deal(state) {
  const deck = shuffle(makeDeck());
  state.hands = [0, 1, 2, 3].map(i => sortHand(deck.slice(i * 13, i * 13 + 13)));
  state.bids = [null, null, null, null];
  state.tricks = [0, 0, 0, 0];
  state.trick = [];
  state.lastTrick = null;
  state.broken = false;
  state.phase = 'bid';
  state.turn = (state.dealer + 1) % 4;
  state.handSummary = null;
}

function legalCards(state, seat) {
  const hand = state.hands[seat];
  if (!state.trick.length) {
    const nonSpades = hand.filter(c => suit(c) !== 'S');
    return state.broken || !nonSpades.length ? hand.slice() : nonSpades;
  }
  const led = suit(state.trick[0].card);
  const follow = hand.filter(c => suit(c) === led);
  return follow.length ? follow : hand.slice();
}

function scoreHand(state) {
  const summary = [0, 1].map(t => {
    const seats = [t, t + 2];
    let delta = 0, newBags = 0;
    const notes = [];
    const bidders = seats.filter(s => state.bids[s] > 0);
    const bid = bidders.reduce((sum, s) => sum + state.bids[s], 0);
    const took = bidders.reduce((sum, s) => sum + state.tricks[s], 0);
    for (const s of seats.filter(s => state.bids[s] === 0)) {
      if (state.tricks[s] === 0) { delta += 100; notes.push({ seat: s, nil: 'made' }); }
      else { delta -= 100; newBags += state.tricks[s]; notes.push({ seat: s, nil: 'failed' }); }
    }
    let set = false;
    if (bid > 0) {
      if (took >= bid) { delta += bid * 10 + (took - bid); newBags += took - bid; }
      else { delta -= bid * 10; set = true; }
    }
    const before = state.bags[t];
    state.bags[t] += newBags;
    let bagPenalty = false;
    if (state.bags[t] >= 10) { delta -= 100; state.bags[t] -= 10; bagPenalty = true; }
    state.scores[t] += delta;
    return { team: t, bid, took: seats.reduce((n, s) => n + state.tricks[s], 0), delta, set, bags: state.bags[t], addedBags: state.bags[t] - before + (bagPenalty ? 10 : 0), bagPenalty, notes, boston: seats.reduce((n, s) => n + state.tricks[s], 0) === 13 };
  });
  for (const t of [0, 1]) {
    state.stats[t].penalties += summary[t].bagPenalty ? 1 : 0;
    state.stats[t].sets += summary[1 - t].set ? 1 : 0;
    state.stats[t].bostons += summary[t].boston ? 1 : 0;
    for (const note of summary[t].notes) if (note.nil === 'made') state.stats[t].nils.add(note.seat);
  }
  state.handSummary = summary;
  state.phase = 'handOver';
  state.pause = { ms: 4500 };
}

export default {
  id: 'spades',
  name: 'Spades',
  minPlayers: 4,
  maxPlayers: 4,
  // A big room plays at several tables of four at once. Bots fill the last table.
  roomMax: 20,
  seatsFor: n => Math.max(4, Math.ceil(n / 4) * 4),
  tableSizes: n => Array(Math.ceil(n / 4)).fill(4),
  options: { target: [300, 200, 500] },

  setup(n, options = {}) {
    const state = { n: 4, target: options.target || 300, dealer: Math.floor(Math.random() * 4), scores: [0, 0], bags: [0, 0], handNo: 1, over: false, pause: null,
      stats: [0, 1].map(() => ({ penalties: 0, sets: 0, bostons: 0, nils: new Set() })) };
    deal(state);
    return state;
  },

  legalActions(state, seat) {
    if (state.over || state.pause || state.turn !== seat) return [];
    if (state.phase === 'bid') return Array.from({ length: 14 }, (_, bid) => ({ type: 'bid', bid }));
    if (state.phase === 'play') return legalCards(state, seat).map(card => ({ type: 'play', card }));
    return [];
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.pause || state.turn !== seat) throw new Error("It isn't your turn.");
    if (state.phase === 'bid') {
      if (action.type !== 'bid' || !Number.isInteger(action.bid) || action.bid < 0 || action.bid > 13) throw new Error('Bid from nil to 13.');
      state.bids[seat] = action.bid;
      state.turn = (seat + 1) % 4;
      if (state.bids.every(b => b !== null)) state.phase = 'play';
      return;
    }
    if (state.phase !== 'play' || action.type !== 'play') throw new Error('Play a card.');
    if (!legalCards(state, seat).includes(action.card)) {
      if (!state.hands[seat].includes(action.card)) throw new Error("That card isn't in your hand.");
      throw new Error(state.trick.length ? 'You have to follow suit.' : 'Spades aren’t broken yet.');
    }
    state.hands[seat].splice(state.hands[seat].indexOf(action.card), 1);
    if (suit(action.card) === 'S') state.broken = true;
    state.trick.push({ seat, card: action.card });
    if (state.trick.length < 4) { state.turn = (seat + 1) % 4; return; }
    const winner = winningPlay(state.trick).seat;
    state.tricks[winner] += 1;
    state.trickWinner = winner;
    state.turn = winner;
    state.pause = { ms: 1300 };
  },

  // Called by the room after state.pause.ms, to move past a finished trick or hand.
  advance(state) {
    state.pause = null;
    if (state.phase === 'play' && state.trick.length === 4) {
      state.lastTrick = { plays: state.trick, winner: state.trickWinner };
      state.trick = [];
      if (state.hands.every(h => !h.length)) scoreHand(state);
      return;
    }
    if (state.phase === 'handOver') {
      const [a, b] = state.scores;
      if ((a >= state.target || b >= state.target) && a !== b) {
        const win = a > b ? 0 : 1;
        state.over = true;
        state.phase = 'over';
        state.result = {
          winners: [win, win + 2],
          points: [0, 1, 2, 3].map(s => state.scores[team(s)]),
          stats: [0, 1, 2, 3].map(s => ({ team: team(s), nilMade: state.stats[team(s)].nils.has(s), setOpponents: state.stats[team(s)].sets > 0, boston: state.stats[team(s)].bostons > 0, noBagPenalty: state.stats[team(s)].penalties === 0 })),
          summary: `won ${Math.max(a, b)} to ${Math.min(a, b)}`
        };
        return;
      }
      state.dealer = (state.dealer + 1) % 4;
      state.handNo += 1;
      deal(state);
    }
  },

  botAction(state, seat) {
    const hand = state.hands[seat];
    if (state.phase === 'bid') {
      let est = 0;
      for (const s of ['H', 'D', 'C']) {
        const cards = hand.filter(c => suit(c) === s).map(rank);
        if (cards.includes(14)) est += cards.length <= 5 ? 1 : 0.6;
        if (cards.includes(13) && cards.length >= 2 && cards.length <= 4) est += 0.7;
        if (cards.length <= 1) est += 0.4;
      }
      const spades = hand.filter(c => suit(c) === 'S').map(rank);
      for (const r of spades) if (r >= 12) est += 1;
      est += Math.max(0, spades.length - 3) * 0.8;
      if (spades.length && spades.length <= 3) est += spades.filter(r => r < 12 && r >= 10).length * 0.4;
      const partnerBid = state.bids[(seat + 2) % 4];
      let bid = Math.max(1, Math.round(est));
      if (partnerBid !== null && partnerBid + bid > 13) bid = Math.max(1, 13 - partnerBid);
      return { type: 'bid', bid };
    }
    const legal = legalCards(state, seat).sort((a, b) => rank(a) - rank(b));
    const lowest = cards => cards.slice().sort((a, b) => (suit(a) === 'S') - (suit(b) === 'S') || rank(a) - rank(b))[0];
    const partner = (seat + 2) % 4;
    const teamBid = (state.bids[seat] || 0) + (state.bids[partner] || 0);
    const teamTricks = state.tricks[seat] + state.tricks[partner];
    const wantTricks = state.bids[seat] !== 0 && teamTricks < teamBid;
    const protectNil = state.bids[partner] === 0 && state.tricks[partner] === 0;
    if (state.bids[seat] === 0) {
      // Nil: duck under the winning card if possible, otherwise dump the highest card.
      if (!state.trick.length) return { type: 'play', card: lowest(legal) };
      const best = winningPlay(state.trick).card;
      const led = suit(state.trick[0].card);
      const under = legal.filter(c => !higher(c, best, led));
      return { type: 'play', card: under.length ? under.at(-1) : legal.at(-1) };
    }
    if (!state.trick.length) {
      const aces = legal.filter(c => rank(c) === 14 && suit(c) !== 'S');
      if (aces.length && wantTricks) return { type: 'play', card: aces[0] };
      return { type: 'play', card: lowest(legal) };
    }
    const led = suit(state.trick[0].card);
    const best = winningPlay(state.trick);
    const partnerWinning = best.seat === partner;
    const winners = legal.filter(c => higher(c, best.card, led));
    const last = state.trick.length === 3;
    if (partnerWinning && !(protectNil)) return { type: 'play', card: lowest(legal) };
    if (winners.length && (wantTricks || protectNil)) {
      const pick = last || !winners.some(c => suit(c) === led) ? winners[0] : winners.filter(c => suit(c) === led).at(-1);
      return { type: 'play', card: pick };
    }
    return { type: 'play', card: lowest(legal) };
  },

  view(state, seat) {
    return {
      hand: state.hands[seat] ?? null,
      handSizes: state.hands.map(h => h.length),
      phase: state.phase,
      turn: state.pause ? null : state.turn,
      dealer: state.dealer,
      bids: state.bids,
      tricks: state.tricks,
      trick: state.trick,
      lastTrick: state.lastTrick,
      trickWinner: state.trick.length === 4 ? state.trickWinner : null,
      broken: state.broken,
      scores: state.scores,
      bags: state.bags,
      target: state.target,
      handNo: state.handNo,
      handSummary: state.handSummary,
      over: state.over,
      playable: state.phase === 'play' && state.turn === seat && !state.pause ? legalCards(state, seat) : []
    };
  }
};
