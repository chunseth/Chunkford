import { makeDeck, shuffle, suit, rank } from '../deck.js';

// President: 3 is low and 2 is high. Lead any set of one rank; others must beat it
// with the same number of cards, or pass. The first player out is President.
const power = card => (rank(card) === 2 ? 15 : rank(card));
const HANDS = 4;
const sortHand = hand => hand.sort((a, b) => power(a) - power(b) || suit(a).localeCompare(suit(b)));

function titles(n) {
  // Title for each finishing place, best first.
  const list = Array(n).fill('citizen');
  list[0] = 'president';
  list[n - 1] = 'scum';
  if (n >= 4) { list[1] = 'vp'; list[n - 2] = 'vice-scum'; }
  return list;
}

function deal(state) {
  const decks = state.n > 10 ? 2 : 1;
  const cards = shuffle(Array.from({ length: decks }, makeDeck).flat());
  state.hands = Array.from({ length: state.n }, () => []);
  cards.forEach((card, i) => state.hands[i % state.n].push(card));
  state.hands.forEach(sortHand);
  state.pile = null;
  state.passed = Array(state.n).fill(false);
  state.finished = [];
  state.swaps = [];
  if (state.ranks) {
    // Scum gives their best two cards to the President, who sends back their two lowest; VP and Vice-Scum swap one.
    const bySeat = title => state.ranks.indexOf(title);
    const swap = (low, high, count) => {
      if (low < 0 || high < 0) return;
      const best = state.hands[low].splice(-count, count);
      state.hands[high].push(...best);
      sortHand(state.hands[high]);
      const worst = state.hands[high].splice(0, count);
      state.hands[low].push(...worst);
      sortHand(state.hands[low]);
      state.swaps.push({ from: low, to: high, gave: best, got: worst });
    };
    swap(bySeat('scum'), bySeat('president'), 2);
    swap(bySeat('vice-scum'), bySeat('vp'), 1);
    state.turn = bySeat('scum');
  } else {
    const opener = state.hands.findIndex(h => h.includes('C3'));
    state.turn = opener;
  }
  state.leader = state.turn;
  state.phase = 'play';
}

function active(state, seat) {
  return state.hands[seat].length > 0;
}

function nextActive(state, from) {
  for (let i = 1; i <= state.n; i++) {
    const seat = (from + i) % state.n;
    if (active(state, seat) && !state.passed[seat]) return seat;
  }
  return -1;
}

function endTrick(state) {
  // Whoever played last leads, or the next player still in if they've gone out.
  const last = state.pile.seat;
  state.passed = Array(state.n).fill(false);
  state.pile = null;
  state.turn = active(state, last) ? last : nextActive(state, last);
  state.leader = state.turn;
}

function finishHand(state) {
  const order = [...state.finished, ...state.hands.map((h, s) => s).filter(s => !state.finished.includes(s))];
  const names = titles(state.n);
  state.ranks = Array(state.n);
  order.forEach((seat, place) => {
    state.ranks[seat] = names[place];
    state.scores[seat] += state.n - 1 - place;
    state.history[seat].push(names[place]);
  });
  state.lastOrder = order;
  state.phase = 'handOver';
  state.pause = { ms: 4000 };
}

function groups(hand) {
  const by = new Map();
  for (const card of hand) by.set(power(card), [...(by.get(power(card)) || []), card]);
  return [...by.entries()].sort((a, b) => a[0] - b[0]);
}

export default {
  id: 'president',
  name: 'President',
  minPlayers: 4,
  maxPlayers: 16,

  setup(n) {
    const state = { n, handNo: 1, totalHands: HANDS, scores: Array(n).fill(0), history: Array.from({ length: n }, () => []), ranks: null, quads: Array(n).fill(false), over: false, pause: null, log: [] };
    deal(state);
    return state;
  },

  legalActions(state, seat) {
    if (state.over || state.pause || state.turn !== seat || state.phase !== 'play') return [];
    const actions = [];
    for (const [p, cards] of groups(state.hands[seat])) {
      const counts = state.pile ? [state.pile.cards.length] : Array.from({ length: cards.length }, (_, i) => i + 1);
      for (const count of counts) if (count <= cards.length && (!state.pile || p > state.pile.power)) actions.push({ type: 'play', cards: cards.slice(0, count) });
    }
    if (state.pile) actions.push({ type: 'pass' });
    return actions;
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.pause || state.turn !== seat || state.phase !== 'play') throw new Error("It isn't your turn.");
    const hand = state.hands[seat];
    if (action.type === 'pass') {
      if (!state.pile) throw new Error('You’re leading. Play any set of cards.');
      state.passed[seat] = true;
      state.log.push({ seat, type: 'pass' });
      // The trick ends once nobody but the last player to play is still in it.
      const others = state.hands.some((h, s) => s !== state.pile.seat && h.length && !state.passed[s]);
      if (!others) { state.trickEnd = true; state.pause = { ms: 900 }; return; }
      state.turn = nextActive(state, seat);
      return;
    }
    if (action.type !== 'play' || !Array.isArray(action.cards) || !action.cards.length) throw new Error('Pick cards to play.');
    const cards = action.cards.map(String);
    const left = hand.slice();
    for (const card of cards) {
      const i = left.indexOf(card);
      if (i < 0) throw new Error("Those cards aren't in your hand.");
      left.splice(i, 1);
    }
    const p = power(cards[0]);
    if (cards.some(c => power(c) !== p)) throw new Error('Play cards of one rank.');
    if (state.pile) {
      if (cards.length !== state.pile.cards.length) throw new Error(`Play ${state.pile.cards.length} card${state.pile.cards.length > 1 ? 's' : ''} to match.`);
      if (p <= state.pile.power) throw new Error('Play a higher rank, or pass.');
    }
    state.hands[seat] = left;
    if (cards.length >= 4) state.quads[seat] = true;
    state.pile = { seat, cards, power: p };
    state.log.push({ seat, type: 'play', cards });
    if (!left.length) state.finished.push(seat);
    const stillIn = state.hands.filter(h => h.length).length;
    if (stillIn <= 1) return finishHand(state);
    const next = nextActive(state, seat);
    if (next < 0 || next === seat) { state.trickEnd = true; state.pause = { ms: 900 }; return; }
    state.turn = next;
  },

  advance(state) {
    state.pause = null;
    if (state.trickEnd) { state.trickEnd = false; endTrick(state); return; }
    if (state.phase === 'handOver') {
      if (state.handNo >= state.totalHands) {
        const best = Math.max(...state.scores);
        const sorted = [...state.scores].sort((a, b) => b - a);
        state.over = true;
        state.result = {
          winners: state.scores.map((s, i) => (s === best ? i : -1)).filter(i => i >= 0),
          points: state.scores.slice(),
          stats: state.scores.map((s, seat) => {
            let streak = 0, bestStreak = 0;
            for (const r of state.history[seat]) { streak = r === 'president' ? streak + 1 : 0; bestStreak = Math.max(bestStreak, streak); }
            return { place: sorted.indexOf(s) + 1, rankHistory: state.history[seat], playedQuad: state.quads[seat], presidentStreak: bestStreak };
          }),
          summary: `won with ${best} points over ${state.totalHands} hands`
        };
        return;
      }
      state.handNo += 1;
      deal(state);
    }
  },

  botAction(state, seat) {
    const hand = state.hands[seat];
    const sets = groups(hand);
    if (!state.pile) {
      // Lead the lowest set, keeping 2s for later unless that's all that's left.
      const [, cards] = sets.find(([p]) => p !== 15) || sets[0];
      return { type: 'play', cards };
    }
    const need = state.pile.cards.length;
    const fits = sets.filter(([p, cards]) => p > state.pile.power && cards.length >= need);
    // Prefer an exact fit so pairs aren't broken up.
    const pick = fits.find(([p, cards]) => cards.length === need && (p !== 15 || hand.length <= 4)) || fits.find(([p]) => p !== 15 || hand.length <= 4);
    return pick ? { type: 'play', cards: pick[1].slice(0, need) } : { type: 'pass' };
  },

  view(state, seat) {
    return {
      hand: state.hands[seat] ?? null,
      handSizes: state.hands.map(h => h.length),
      phase: state.phase,
      turn: state.pause ? null : state.turn,
      pile: state.pile && { seat: state.pile.seat, cards: state.pile.cards },
      passed: state.passed,
      finished: state.finished,
      ranks: state.ranks,
      scores: state.scores,
      handNo: state.handNo,
      totalHands: state.totalHands,
      lastOrder: state.phase === 'handOver' ? state.lastOrder : null,
      swaps: state.swaps.filter(s => s.from === seat || s.to === seat),
      last: state.log.at(-1) ?? null,
      over: state.over,
      plays: state.turn === seat && !state.pause ? this.legalActions(state, seat).filter(a => a.type === 'play').map(a => a.cards) : []
    };
  }
};
