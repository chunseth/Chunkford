import { makeDeck, shuffle, rank, sortHand } from '../deck.js';

// Speed: two players race at the same time, with no turns. Play a card one rank above or below
// either center card (aces sit next to both 2 and King). Your hand refills to five from your own
// stock. When neither player can move, both side piles flip a fresh card onto the centers.
// The first to empty their hand and stock wins.
const HAND = 5;
const STOCK = 15;
const SIDE = 5;
// The pause before the first flip, and after both players get stuck.
const READY_MS = 1600;
const STUCK_MS = 1300;

export const fits = (card, top) => {
  if (!top) return false;
  const d = Math.abs(rank(card) - rank(top));
  return d === 1 || d === 12;
};

const legalPiles = (state, card) => [0, 1].filter(p => fits(card, state.centers[p].at(-1)));
const canMove = (state, seat) => state.hands[seat].some(card => legalPiles(state, card).length);

// The card you draw takes the spot of the card you just played, so the rest of your hand stays put.
function refill(state, seat, slot) {
  const hand = state.hands[seat];
  if (hand.length < HAND && state.stocks[seat].length) hand.splice(slot, 0, state.stocks[seat].pop());
}

function checkStuck(state) {
  if (state.over || state.pause) return;
  if (canMove(state, 0) || canMove(state, 1)) return;
  state.stuck = true;
  state.pause = { ms: STUCK_MS };
}

function flip(state) {
  if (!state.sides[0].length && !state.sides[1].length) {
    // Side piles are used up: everything under the two center cards is shuffled into new side piles.
    const under = shuffle(state.centers.flatMap(pile => pile.slice(0, -1)));
    if (!under.length) return false;
    state.centers = state.centers.map(pile => pile.slice(-1));
    const half = Math.ceil(under.length / 2);
    state.sides = [under.slice(0, half), under.slice(half)];
    state.log.push({ type: 'reshuffle' });
  }
  for (const p of [0, 1]) {
    const from = state.sides[p].length ? state.sides[p] : state.sides[1 - p];
    if (!from.length) continue;
    state.centers[p].push(from.pop());
    state.seq[p] += 1;
    state.by[p] = -1;
  }
  state.log.push({ type: 'flip' });
  return true;
}

function finish(state, winners, how) {
  state.over = true;
  const left = [0, 1].map(s => state.hands[s].length + state.stocks[s].length);
  state.result = {
    winners,
    points: left.map(n => -n),
    stats: [0, 1].map(s => ({ place: winners.includes(s) ? 1 : 2, cardsLeft: left[s], plays: state.plays[s] })),
    summary: how
  };
}

export default {
  id: 'speed',
  name: 'Speed',
  minPlayers: 2,
  maxPlayers: 2,
  realtime: true,

  setup() {
    const deck = shuffle(makeDeck());
    const take = count => deck.splice(0, count);
    const state = {
      n: 2,
      turn: null,
      hands: [sortHand(take(HAND)), sortHand(take(HAND))],
      stocks: [take(STOCK), take(STOCK)],
      sides: [take(SIDE), take(SIDE)],
      centers: [[], []],
      // How many cards each center pile has taken, and who played the top one (-1 for a flip).
      seq: [0, 0],
      by: [-1, -1],
      plays: [0, 0],
      stuck: false,
      phase: 'ready',
      over: false,
      pause: { ms: READY_MS },
      log: []
    };
    // 52 - 10 hand - 30 stock - 10 side = 2 cards left; they go to the bottom of the side piles.
    state.sides[0].unshift(deck.pop());
    state.sides[1].unshift(deck.pop());
    return state;
  },

  legalActions(state, seat) {
    if (state.over || state.pause || seat < 0) return [];
    return state.hands[seat].flatMap(card => legalPiles(state, card).map(pile => ({ type: 'play', card, pile })));
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.pause) throw new Error(state.phase === 'ready' ? 'Get ready…' : 'Flipping new cards…');
    if (action.type !== 'play') throw new Error('Tap a card to play it.');
    const card = String(action.card);
    const hand = state.hands[seat];
    const i = hand.indexOf(card);
    if (i < 0) throw new Error("That card isn't in your hand.");
    const piles = legalPiles(state, card);
    const pile = action.pile === 0 || action.pile === 1 ? action.pile : piles[0];
    if (!piles.includes(pile)) throw new Error('That card can’t go there.');
    hand.splice(i, 1);
    state.centers[pile].push(card);
    state.seq[pile] += 1;
    state.by[pile] = seat;
    state.plays[seat] += 1;
    state.stuck = false;
    state.log.push({ type: 'play', seat, card, pile });
    refill(state, seat, i);
    if (!hand.length && !state.stocks[seat].length) return finish(state, [seat], 'played out first');
    checkStuck(state);
  },

  advance(state) {
    state.pause = null;
    state.phase = 'play';
    state.stuck = false;
    if (!flip(state)) {
      // Nothing left to flip and nobody can move: fewest cards left wins.
      const left = [0, 1].map(s => state.hands[s].length + state.stocks[s].length);
      const best = Math.min(...left);
      return finish(state, [0, 1].filter(s => left[s] === best), `had the fewest cards left (${best})`);
    }
    checkStuck(state);
  },

  // Speed has no turns. The room asks for a bot move on a timer; null means the bot has nothing to play.
  botAction(state, seat) {
    const plays = this.legalActions(state, seat);
    if (!plays.length) return null;
    return plays[Math.floor(Math.random() * plays.length)];
  },

  // How long a bot takes to spot a play, in ms.
  botDelay() {
    return 850 + Math.random() * 900;
  },

  view(state, seat) {
    return {
      hand: state.hands[seat] ?? null,
      handSizes: state.hands.map(h => h.length),
      stocks: state.stocks.map(s => s.length),
      sides: state.sides.map(s => s.length),
      centers: state.centers.map(pile => pile.at(-1) ?? null),
      unders: state.centers.map(pile => pile.at(-2) ?? null),
      seq: state.seq,
      by: state.by,
      phase: state.phase,
      stuck: state.stuck,
      turn: null,
      last: state.log.at(-1) ?? null,
      over: state.over
    };
  }
};
