import { makeDeck, shuffle, rank } from '../deck.js';

// Dutch: everyone has a face-down 2×2 grid and tries to end with the fewest points.
// Kings are 0, aces 1, 2–10 face value, jacks and queens 10.
// Slots 0 and 1 are the top row, 2 and 3 the bottom row. You see your bottom two once at the start.
// On your turn draw from the stock or take the top discard, then swap it into your grid or (stock only) discard it.
// Cards have no powers: after the opening look you only learn a card by swapping it out.
// Whatever card is drawn, from the stock or the discard, everyone at the table sees it.
// Call Dutch instead of drawing and everyone else gets one more turn.
const SLOTS = 4;
const MEMORIZE_MS = 8000;
const MAX_LAPS = 15;
// At the end every board turns face up one player at a time, then the last stays up a little longer.
const REVEAL_MS = 3000;
const LAST_REVEAL_MS = 4000;
const UNKNOWN = 75 / 13; // the average card value, for bots guessing at cards they haven't seen

export const value = card => {
  const r = rank(card);
  return r === 13 ? 0 : r === 14 ? 1 : r >= 11 ? 10 : r;
};
function refill(state) {
  if (state.stock.length || state.discard.length < 2) return;
  const top = state.discard.pop();
  state.stock = shuffle(state.discard);
  state.discard = [top];
}

function endTurn(state) {
  state.phase = 'draw';
  state.drawn = null;
  state.drawnFrom = null;
  state.turns += 1;
  state.turn = (state.turn + 1) % state.n;
  if (state.dutch !== null && state.turn === state.dutch) return finish(state, 'dutch');
  if (state.dutch === null && state.turns >= state.n * MAX_LAPS) return finish(state, 'laps');
}

// The game is decided: show each board in turn, starting with whoever called Dutch, then score.
function finish(state, how) {
  const first = state.dutch ?? state.turn;
  state.phase = 'reveal';
  state.how = how;
  state.turn = null;
  state.revealOrder = Array.from({ length: state.n }, (_, i) => (first + i) % state.n);
  state.shown = 0;
  state.pause = { ms: 600 };
}

function score(state) {
  const how = state.how;
  state.over = true;
  state.phase = 'over';
  state.pause = null;
  const totals = state.grids.map(g => g.reduce((s, c) => s + value(c), 0));
  const best = Math.min(...totals);
  const winners = totals.map((t, seat) => (t === best ? seat : -1)).filter(seat => seat >= 0);
  state.totals = totals;
  state.result = {
    winners,
    points: totals.map(t => -t),
    stats: totals.map((t, seat) => ({
      place: 1 + totals.filter(o => o < t).length,
      total: t,
      calledDutch: state.dutch === seat,
      dutchWon: state.dutch === seat && t === best,
      zero: t === 0
    })),
    summary: `had the lowest grid (${best} point${best === 1 ? '' : 's'})${how === 'laps' ? ' after 15 rounds' : ''}`
  };
}

// Who knows which card is where. known[viewer][seat][slot] is the card, or null if that viewer hasn't seen it.
const forget = (state, seat, slot) => state.known.forEach(k => { k[seat][slot] = null; });

export default {
  id: 'dutch',
  name: 'Dutch',
  minPlayers: 2,
  maxPlayers: 8,

  setup(n) {
    const stock = shuffle(makeDeck());
    const grids = Array.from({ length: n }, () => stock.splice(0, SLOTS));
    const known = Array.from({ length: n }, (_, viewer) => grids.map((_, seat) => Array.from({ length: SLOTS }, (_, slot) => (seat === viewer && slot >= 2 ? grids[seat][slot] : null))));
    const discard = [stock.pop()];
    return { n, grids, stock, discard, known, turn: 0, turns: 0, phase: 'memorize', drawn: null, drawnFrom: null, publicDraw: null,
      dutch: null, over: false, pause: { ms: MEMORIZE_MS }, last: null, log: [],
      stats: Array.from({ length: n }, () => ({})) };
  },

  legalActions(state, seat) {
    if (state.over || state.pause || state.turn !== seat) return [];
    const slots = [...Array(SLOTS).keys()];
    if (state.phase === 'draw') {
      const list = [];
      if (state.stock.length || state.discard.length > 1) list.push({ type: 'draw' });
      if (state.discard.length) list.push({ type: 'take' });
      if (state.dutch === null && state.turns >= state.n) list.push({ type: 'dutch' });
      return list;
    }
    if (state.phase === 'hold') {
      const list = slots.map(slot => ({ type: 'swap', slot }));
      if (state.drawnFrom === 'stock') list.push({ type: 'discard' });
      return list;
    }
    return [];
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.pause) throw new Error('Hang on a moment.');
    if (state.turn !== seat) throw new Error("It isn't your turn.");
    const slotOk = s => Number.isInteger(s) && s >= 0 && s < SLOTS;
    const type = action.type;

    if (state.phase === 'draw') {
      if (type === 'dutch') {
        if (state.dutch !== null) throw new Error('Dutch has already been called.');
        if (state.turns < state.n) throw new Error('Wait until everyone has had a turn before calling Dutch.');
        state.dutch = seat;
        state.last = { seat, type: 'dutch' };
        state.log.push(state.last);
        return endTurn(state);
      }
      if (type === 'draw') {
        refill(state);
        if (!state.stock.length) throw new Error('The stock is empty. Take the discard instead.');
        state.drawn = state.stock.pop();
        state.drawnFrom = 'stock';
      } else if (type === 'take') {
        if (!state.discard.length) throw new Error('There’s nothing to take.');
        state.drawn = state.discard.pop();
        state.drawnFrom = 'discard';
      } else throw new Error('Draw a card, take the discard, or call Dutch.');
      state.phase = 'hold';
      // Keep the public card visible after a quick swap or discard, until the next draw.
      state.publicDraw = { seat, card: state.drawn, from: state.drawnFrom };
      state.last = { seat, type, card: state.drawn };
      return;
    }

    if (state.phase === 'hold') {
      if (type === 'swap') {
        if (!slotOk(action.slot)) throw new Error('Pick one of your four cards.');
        const old = state.grids[seat][action.slot];
        state.grids[seat][action.slot] = state.drawn;
        // Everyone saw the drawn card, so everyone knows what went in.
        state.known.forEach(k => { k[seat][action.slot] = state.drawn; });
        state.discard.push(old);
        state.last = { seat, type: 'swap', slot: action.slot, card: old, from: state.drawnFrom };
        state.log.push(state.last);
        return endTurn(state);
      }
      if (type === 'discard') {
        if (state.drawnFrom !== 'stock') throw new Error('A card taken from the discard has to go into your grid.');
        const card = state.drawn;
        state.discard.push(card);
        state.drawn = null;
        state.last = { seat, type: 'discard', card };
        state.log.push(state.last);
        return endTurn(state);
      }
      throw new Error('Swap it into your grid or discard it.');
    }

    throw new Error('Unknown move.');
  },

  // After the memorize time at the start.
  advance(state) {
    state.pause = null;
    if (state.phase === 'memorize') state.phase = 'draw';
    else if (state.phase === 'reveal' && state.shown < state.n) {
      state.shown += 1;
      state.pause = { ms: state.shown < state.n ? REVEAL_MS : LAST_REVEAL_MS };
    } else if (state.phase === 'reveal') score(state);
  },

  botAction(state, seat) {
    const mine = state.known[seat][seat];
    const est = slot => (mine[slot] ? value(mine[slot]) : UNKNOWN);
    const total = [0, 1, 2, 3].reduce((s, slot) => s + est(slot), 0);
    const unknown = mine.filter(c => !c).length;
    const worst = [0, 1, 2, 3].reduce((a, b) => (est(b) > est(a) ? b : a));
    const laps = state.turns / state.n;

    if (state.phase === 'draw') {
      const canDutch = state.dutch === null && state.turns >= state.n;
      if (canDutch && ((unknown === 0 && total <= 6) || total <= 4 || (laps > 8 && total <= 12) || (laps > 12 && total <= 20))) return { type: 'dutch' };
      const top = state.discard.at(-1);
      if (top && value(top) <= 3 && value(top) < est(worst) - 1) return { type: 'take' };
      if (state.stock.length || state.discard.length > 1) return { type: 'draw' };
      return { type: 'take' };
    }
    if (state.phase === 'hold') {
      const v = value(state.drawn);
      if (state.drawnFrom === 'discard' || v < est(worst) - 0.5) return { type: 'swap', slot: worst };
      return { type: 'discard' };
    }
    return null;
  },

  view(state, seat) {
    const me = seat >= 0;
    // Face up: every card once the game is over, each revealed board at the end, and your bottom row while memorizing.
    const revealed = state.phase === 'reveal' ? state.revealOrder.slice(0, state.shown) : [];
    const grids = state.grids.map((grid, s) => grid.map((card, slot) => {
      if (state.over || revealed.includes(s)) return card;
      if (me && s === seat && slot >= 2 && state.phase === 'memorize') return card;
      return null;
    }));
    return {
      grids,
      turn: state.over || state.phase === 'memorize' || state.phase === 'reveal' ? null : state.turn,
      phase: state.phase,
      memorizeMs: state.phase === 'memorize' ? Math.max(0, MEMORIZE_MS - (Date.now() - (state.pause?.at || Date.now()))) : 0,
      top: state.discard.at(-1) ?? null,
      stock: state.stock.length + Math.max(0, state.discard.length - 1),
      drawn: state.drawn,
      publicDraw: state.publicDraw,
      holding: Boolean(state.drawn),
      drawnFrom: state.drawnFrom,
      // Goes up by one every turn, so the page can tell one draw or swap from the next.
      turns: state.turns,
      dutch: state.dutch,
      canDutch: me && state.turn === seat && state.phase === 'draw' && state.dutch === null && state.turns >= state.n && !state.pause,
      // Each board's total once it's face up, and the board shown last while revealing.
      totals: state.over ? state.totals : revealed.length ? state.grids.map((g, s) => (revealed.includes(s) ? g.reduce((t, c) => t + value(c), 0) : null)) : null,
      revealing: revealed.length ? revealed[revealed.length - 1] : null,
      last: state.last,
      over: state.over
    };
  }
};
