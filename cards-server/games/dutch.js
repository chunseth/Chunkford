import { makeDeck, shuffle, rank } from '../deck.js';

// Dutch: everyone has a face-down 2×2 grid and tries to end with the fewest points.
// Kings are 0, aces 1, 2–10 face value, jacks and queens 10.
// Slots 0 and 1 are the top row, 2 and 3 the bottom row. You see your bottom two once at the start.
// On your turn draw from the stock or take the top discard, then swap it into your grid or (stock only) discard it.
// Discarding a card you just drew uses its power: 7–8 look at one of your cards, 9–10 look at someone else's,
// J–Q swap one of yours with someone else's without looking. Call Dutch instead of drawing and everyone else gets one more turn.
const SLOTS = 4;
const MEMORIZE_MS = 8000;
const PEEK_MS = 3000;
const MAX_LAPS = 15;
const UNKNOWN = 75 / 13; // the average card value, for bots guessing at cards they haven't seen

export const value = card => {
  const r = rank(card);
  return r === 13 ? 0 : r === 14 ? 1 : r >= 11 ? 10 : r;
};
const powerOf = card => {
  const r = rank(card);
  return r === 7 || r === 8 ? 'own' : r === 9 || r === 10 ? 'other' : r === 11 || r === 12 ? 'swap' : null;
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
  state.power = null;
  state.peek = null;
  state.turns += 1;
  state.turn = (state.turn + 1) % state.n;
  if (state.dutch !== null && state.turn === state.dutch) return finish(state, 'dutch');
  if (state.dutch === null && state.turns >= state.n * MAX_LAPS) return finish(state, 'laps');
}

function finish(state, how) {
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

function opponents(state, seat) {
  return [...Array(state.n).keys()].filter(s => s !== seat);
}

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
    return { n, grids, stock, discard, known, turn: 0, turns: 0, phase: 'memorize', drawn: null, drawnFrom: null, power: null, peek: null,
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
    if (state.phase === 'power') {
      const list = [{ type: 'skip' }];
      if (state.power === 'own') list.push(...slots.map(slot => ({ type: 'peek', target: seat, slot })));
      if (state.power === 'other') for (const target of opponents(state, seat)) list.push(...slots.map(slot => ({ type: 'peek', target, slot })));
      if (state.power === 'swap') {
        for (const target of opponents(state, seat).filter(t => t !== state.dutch)) {
          for (const slot of slots) list.push(...slots.map(theirSlot => ({ type: 'trade', slot, target, theirSlot })));
        }
      }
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
      state.last = { seat, type, card: state.drawnFrom === 'discard' ? state.drawn : null };
      return;
    }

    if (state.phase === 'hold') {
      if (type === 'swap') {
        if (!slotOk(action.slot)) throw new Error('Pick one of your four cards.');
        const old = state.grids[seat][action.slot];
        state.grids[seat][action.slot] = state.drawn;
        // Everyone saw a card taken from the discard go in; a card from the stock only you saw.
        state.known.forEach((k, viewer) => { k[seat][action.slot] = viewer === seat || state.drawnFrom === 'discard' ? state.drawn : null; });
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
        const power = powerOf(card);
        if (!power) return endTurn(state);
        state.phase = 'power';
        state.power = power;
        return;
      }
      throw new Error('Swap it into your grid or discard it.');
    }

    if (state.phase === 'power') {
      if (type === 'skip') {
        state.last = { seat, type: 'skip', power: state.power };
        return endTurn(state);
      }
      if (type === 'peek') {
        const target = Number(action.target);
        if (!slotOk(action.slot) || !(target >= 0 && target < state.n)) throw new Error('Pick a card to look at.');
        if (state.power === 'own' && target !== seat) throw new Error('A 7 or 8 lets you look at one of your own cards.');
        if (state.power === 'other' && target === seat) throw new Error('A 9 or 10 lets you look at someone else’s card.');
        if (state.power === 'swap') throw new Error('A jack or queen swaps cards. It doesn’t peek.');
        const card = state.grids[target][action.slot];
        state.known[seat][target][action.slot] = card;
        state.peek = { seat, target, slot: action.slot, card };
        state.last = { seat, type: 'peek', target, slot: action.slot };
        state.log.push(state.last);
        state.phase = 'peek';
        state.pause = { ms: PEEK_MS };
        return;
      }
      if (type === 'trade') {
        if (state.power !== 'swap') throw new Error('Only a jack or queen lets you swap.');
        const target = Number(action.target);
        if (!slotOk(action.slot) || !slotOk(action.theirSlot) || !(target >= 0 && target < state.n) || target === seat) throw new Error('Pick one of your cards and one of someone else’s.');
        if (target === state.dutch) throw new Error('Cards of the player who called Dutch are locked.');
        const mine = state.grids[seat][action.slot];
        state.grids[seat][action.slot] = state.grids[target][action.theirSlot];
        state.grids[target][action.theirSlot] = mine;
        // What anyone knew about those two cards moves with them.
        for (const k of state.known) [k[seat][action.slot], k[target][action.theirSlot]] = [k[target][action.theirSlot], k[seat][action.slot]];
        state.last = { seat, type: 'trade', slot: action.slot, target, theirSlot: action.theirSlot };
        state.log.push(state.last);
        return endTurn(state);
      }
      throw new Error('Use the card’s power or skip it.');
    }
    throw new Error('Unknown move.');
  },

  // After the memorize time at the start, or after a peeked card has been shown.
  advance(state) {
    state.pause = null;
    if (state.phase === 'memorize') {
      state.phase = 'draw';
      return;
    }
    if (state.phase === 'peek') endTurn(state);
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
    if (state.phase === 'power') {
      if (state.power === 'own') {
        const slot = mine.findIndex(c => !c);
        return slot >= 0 ? { type: 'peek', target: seat, slot } : { type: 'skip' };
      }
      if (state.power === 'other') {
        const spots = opponents(state, seat).flatMap(target => [0, 1, 2, 3].filter(slot => !state.known[seat][target][slot]).map(slot => ({ target, slot })));
        if (!spots.length) return { type: 'skip' };
        const pick = spots[Math.floor(Math.random() * spots.length)];
        return { type: 'peek', ...pick };
      }
      if (state.power === 'swap') {
        const targets = opponents(state, seat).filter(t => t !== state.dutch);
        const myWorst = mine[worst] ? value(mine[worst]) : null;
        if (myWorst === null || !targets.length) return { type: 'skip' };
        let best = null;
        for (const target of targets) {
          for (let theirSlot = 0; theirSlot < SLOTS; theirSlot++) {
            const seen = state.known[seat][target][theirSlot];
            if (seen && value(seen) <= myWorst - 3 && (!best || value(seen) < best.v)) best = { target, theirSlot, v: value(seen) };
          }
        }
        if (!best && myWorst >= 9) {
          const target = targets[Math.floor(Math.random() * targets.length)];
          const blind = [0, 1, 2, 3].filter(s => !state.known[seat][target][s]);
          if (blind.length) best = { target, theirSlot: blind[Math.floor(Math.random() * blind.length)] };
        }
        return best ? { type: 'trade', slot: worst, target: best.target, theirSlot: best.theirSlot } : { type: 'skip' };
      }
    }
    return { type: 'skip' };
  },

  view(state, seat) {
    const me = seat >= 0;
    // Face up: every card once the game is over, your bottom row while memorizing, and the card you peeked at.
    const grids = state.grids.map((grid, s) => grid.map((card, slot) => {
      if (state.over) return card;
      if (me && s === seat && slot >= 2 && state.phase === 'memorize') return card;
      if (me && state.peek && state.peek.seat === seat && state.peek.target === s && state.peek.slot === slot) return card;
      return null;
    }));
    const holding = state.turn === seat || state.drawnFrom === 'discard';
    return {
      grids,
      turn: state.over || state.phase === 'memorize' ? null : state.turn,
      phase: state.phase,
      memorizeMs: state.phase === 'memorize' ? Math.max(0, MEMORIZE_MS - (Date.now() - (state.pause?.at || Date.now()))) : 0,
      top: state.discard.at(-1) ?? null,
      stock: state.stock.length + Math.max(0, state.discard.length - 1),
      drawn: state.drawn && holding ? state.drawn : null,
      holding: Boolean(state.drawn),
      drawnFrom: state.drawnFrom,
      power: state.power,
      peek: state.peek && { seat: state.peek.seat, target: state.peek.target, slot: state.peek.slot },
      dutch: state.dutch,
      canDutch: me && state.turn === seat && state.phase === 'draw' && state.dutch === null && state.turns >= state.n && !state.pause,
      totals: state.over ? state.totals : null,
      last: state.last,
      over: state.over
    };
  }
};
