import { shuffle } from '../deck.js';

// Chunk: an action-card shedding game. A card is a color letter plus a value:
// 'O7' orange seven, 'TS' teal skip, 'PR' plum reverse, 'GD' gold draw two, 'W' wild, 'W4' wild draw four.
export const COLORS = ['O', 'T', 'P', 'G'];
const STACK_CAP = 8;
// Draw cards: +2 and +4 both make the next player take cards unless they stack the same kind.
const DRAWS = { D: 2, W4: 4 };
const color = card => (card[0] === 'W' ? null : card[0]);
const kind = card => (card === 'W' || card === 'W4' ? card : card.slice(1));
const isWild = card => card[0] === 'W';
const isNumber = card => !isWild(card) && /^\d$/.test(kind(card));
const value = card => (isWild(card) ? 50 : /\d/.test(kind(card)) ? Number(kind(card)) : 20);

function makeDeck() {
  const deck = [];
  for (const c of COLORS) {
    deck.push(c + '0');
    for (let n = 1; n <= 9; n++) deck.push(c + n, c + n);
    for (const a of ['S', 'R', 'D']) deck.push(c + a, c + a);
  }
  for (let i = 0; i < 4; i++) deck.push('W', 'W4');
  return deck;
}

const order = ['O', 'T', 'P', 'G', 'W'];
const sortHand = hand => hand.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]) || value(a) - value(b) || a.localeCompare(b));

function playable(state, card) {
  if (state.pending) return kind(card) === state.pendingKind && state.pending + DRAWS[state.pendingKind] <= STACK_CAP;
  return isWild(card) || color(card) === state.color || kind(card) === kind(state.discard.at(-1));
}

function refill(state) {
  if (state.stock.length || state.discard.length < 2) return;
  const top = state.discard.pop();
  state.stock = shuffle(state.discard);
  state.discard = [top];
}

function draw(state, seat, count) {
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    refill(state);
    if (!state.stock.length) break;
    state.hands[seat].push(state.stock.shift());
    drawn++;
  }
  sortHand(state.hands[seat]);
  if (state.hands[seat].length > 1) state.called[seat] = false;
  return drawn;
}

const step = (state, from, by = 1) => (from + state.dir * by + state.n * 4) % state.n;
const canDraw = state => state.stock.length > 0 || state.discard.length > 1;

function advance(state, by = 1) {
  state.turn = step(state, state.turn, by);
  state.drew = false;
}

function finish(state, winner, how) {
  const points = Array(state.n).fill(0);
  const total = state.hands.reduce((sum, hand, seat) => (seat === winner ? sum : sum + hand.reduce((s, c) => s + value(c), 0)), 0);
  points[winner] = total;
  state.over = true;
  state.result = {
    winners: [winner],
    points,
    stats: state.hands.map((_, seat) => ({ wildFinish: seat === winner && how === 'wild', bigWin: seat === winner && total >= 100, called: seat === winner && state.calledEver[seat], caught: state.catches[seat] })),
    summary: `took ${total} point${total === 1 ? '' : 's'}`
  };
}

export default {
  id: 'chunk',
  name: 'Chunk',
  minPlayers: 2,
  maxPlayers: 10,

  setup(n) {
    const stock = shuffle(makeDeck());
    const hands = Array.from({ length: n }, () => sortHand(stock.splice(0, 7)));
    // Start on a number card so the first turn is plain and has a color.
    while (!isNumber(stock[0])) stock.push(stock.shift());
    const first = stock.shift();
    return { n, hands, stock, discard: [first], color: color(first), turn: Math.floor(Math.random() * n), dir: 1, pending: 0, pendingKind: null, drew: false, passes: 0,
      called: Array(n).fill(false), calledEver: Array(n).fill(false), catches: Array(n).fill(0), over: false, log: [] };
  },

  legalActions(state, seat) {
    if (state.over) return [];
    const actions = [];
    // Anyone can catch a player who is down to one card without calling Chunk!.
    state.hands.forEach((hand, target) => { if (target !== seat && hand.length === 1 && !state.called[target]) actions.push({ type: 'catch', target }); });
    const hand = state.hands[seat];
    if (hand.length <= 2 && !state.called[seat] && (hand.length === 1 || state.turn === seat)) actions.push({ type: 'call' });
    if (state.turn !== seat) return actions;
    for (const card of new Set(hand.filter(c => playable(state, c)))) actions.push({ type: 'play', card });
    if (state.pending) actions.push({ type: 'take' });
    else if (!state.drew && canDraw(state)) actions.push({ type: 'draw' });
    else actions.push({ type: 'pass' });
    return actions;
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    const hand = state.hands[seat];
    if (action.type === 'call') {
      if (state.called[seat] || hand.length > 2 || (hand.length === 2 && state.turn !== seat)) throw new Error('Call Chunk! when you’re about to play down to one card.');
      state.called[seat] = state.calledEver[seat] = true;
      state.log.push({ seat, type: 'call' });
      return;
    }
    if (action.type === 'catch') {
      const target = action.target;
      if (target === seat || state.hands[target]?.length !== 1 || state.called[target]) throw new Error('Nobody to catch right now.');
      draw(state, target, 2);
      state.catches[seat] += 1;
      state.log.push({ seat, type: 'catch', target });
      return;
    }
    if (state.turn !== seat) throw new Error("It isn't your turn.");
    if (action.type === 'play') {
      const index = hand.indexOf(action.card);
      if (index < 0) throw new Error("That card isn't in your hand.");
      if (!playable(state, action.card)) throw new Error(state.pending ? `Stack a ${state.pendingKind === 'D' ? '+2' : '+4'} or take the cards.` : 'That card doesn’t match the color or symbol.');
      const card = action.card;
      if (isWild(card) && !COLORS.includes(action.color)) throw new Error('Pick a color for your wild.');
      hand.splice(index, 1);
      state.discard.push(card);
      state.color = isWild(card) ? action.color : color(card);
      state.passes = 0;
      state.log.push({ seat, type: 'play', card, color: state.color });
      state.played = (state.played || 0) + 1;
      if (!hand.length) return finish(state, seat, isWild(card) ? 'wild' : 'card');
      const k = kind(card);
      if (k === 'R') {
        state.dir *= -1;
        return advance(state, state.n === 2 ? 2 : 1);
      }
      if (k === 'S') return advance(state, 2);
      if (DRAWS[k]) {
        state.pending += DRAWS[k];
        state.pendingKind = k;
        return advance(state);
      }
      return advance(state);
    }
    if (action.type === 'take') {
      if (!state.pending) throw new Error('There’s nothing to take.');
      const count = draw(state, seat, state.pending);
      state.log.push({ seat, type: 'took', count });
      state.pending = 0;
      state.pendingKind = null;
      return advance(state);
    }
    if (action.type === 'draw') {
      if (state.pending) throw new Error('Take the cards or stack another one.');
      if (state.drew) throw new Error('You already drew this turn.');
      if (!draw(state, seat, 1)) throw new Error('There are no cards left to draw.');
      state.drew = true;
      state.log.push({ seat, type: 'draw' });
      return;
    }
    if (action.type === 'pass') {
      if (state.pending) throw new Error('Take the cards or stack another one.');
      if (!state.drew && canDraw(state)) throw new Error('Draw a card before you pass.');
      state.passes += 1;
      state.log.push({ seat, type: 'pass' });
      if (state.passes >= state.n && !canDraw(state)) {
        const totals = state.hands.map(h => h.reduce((s, c) => s + value(c), 0));
        return finish(state, totals.indexOf(Math.min(...totals)), 'stuck');
      }
      return advance(state);
    }
    throw new Error('Unknown move.');
  },

  botAction(state, seat) {
    const hand = state.hands[seat];
    const target = state.hands.findIndex((h, t) => t !== seat && h.length === 1 && !state.called[t]);
    if (target >= 0) return { type: 'catch', target };
    // Bots remember to call most of the time.
    if (hand.length === 2 && !state.called[seat] && hand.some(c => playable(state, c)) && !state.forgot?.[seat]) {
      state.forgot ||= [];
      if (Math.random() < 0.15) state.forgot[seat] = true;
      else return { type: 'call' };
    }
    if (state.forgot?.[seat] && hand.length !== 2) state.forgot[seat] = false;
    const counts = Object.fromEntries(COLORS.map(c => [c, hand.filter(x => color(x) === c).length]));
    const best = COLORS.reduce((a, b) => (counts[b] > counts[a] ? b : a));
    const plays = hand.filter(c => playable(state, c));
    if (state.pending) return plays.length ? { type: 'play', card: plays[0], color: best } : { type: 'take' };
    const nextSize = state.hands[step(state, seat)].length;
    const rank = c => {
      if (isWild(c)) return kind(c) === 'W4' && nextSize <= 2 ? 90 : -50;
      const action = !/\d/.test(kind(c));
      return (action ? (nextSize <= 3 ? 60 : 10) : 0) + counts[color(c)] * 3 + value(c) / 10;
    };
    plays.sort((a, b) => rank(b) - rank(a));
    const pick = plays[0];
    if (pick && (!isWild(pick) || state.drew || !canDraw(state) || hand.length <= 2)) return { type: 'play', card: pick, color: best };
    if (!state.drew && canDraw(state)) return { type: 'draw' };
    if (pick) return { type: 'play', card: pick, color: best };
    return { type: 'pass' };
  },

  view(state, seat) {
    const me = seat >= 0;
    return {
      hand: state.hands[seat] ?? null,
      handSizes: state.hands.map(h => h.length),
      top: state.discard.at(-1),
      // The card under the top one, and how many cards have been played, so the page can animate each play.
      under: state.discard.at(-2) ?? null,
      played: state.played || 0,
      color: state.color,
      stock: state.stock.length + Math.max(0, state.discard.length - 1),
      turn: state.turn,
      dir: state.dir,
      pending: state.pending,
      pendingKind: state.pendingKind,
      drew: state.drew,
      called: state.called,
      over: state.over,
      last: state.log.at(-1) ?? null,
      canCall: me && this.legalActions(state, seat).some(a => a.type === 'call'),
      catchable: me ? this.legalActions(state, seat).filter(a => a.type === 'catch').map(a => a.target) : [],
      playable: me && state.turn === seat ? [...new Set(state.hands[seat].filter(c => playable(state, c)))] : []
    };
  }
};
