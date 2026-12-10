import { makeDeck, shuffle, suit, rank } from '../deck.js';

// Nertz: everyone plays solitaire with their own deck at once, racing to put cards on shared piles in the middle.
// No turns. Each player has a Nertz pile (10 cards, top face up), four work piles, and a stock they flip 3 at a time.
// The middle: an ace starts a pile wherever it's dropped, then each card is the same suit and one rank up or down. Aces wrap, so an ace
// takes a king or a two, and a seven takes a six or an eight.
// A round ends the moment someone empties their Nertz pile. Score +1 per card you put in the middle and
// -2 per card left in your Nertz pile. First to the target (50) at the end of a round wins.
// There's no Stuck button: the server sees every card, so when nobody can make a useful move even by
// flipping through their whole stock, a short countdown runs and then every stock shifts one card.
const NERTZ = 10;
const WORK = 4;
const FLIP = 3;
const TARGET = 50;
// Two drops on one pile this close together count as a race: the loser sees who beat them.
const RACE_MS = 3000;
const ROUND_PAUSE = 7000;
// If the table is stuck this many times in a row with no card reaching the middle, the round ends.
const MAX_SHIFTS = 10;
// How long a stuck table waits before the stocks shift.
const STALL_MS = 3000;
const FEED = 16;

const low = card => (rank(card) === 14 ? 1 : rank(card));
const red = card => suit(card) === 'H' || suit(card) === 'D';
const top = cards => cards[cards.length - 1];

// The middle: same suit, one rank up or down, aces wrap both ways.
export const fitsCenter = (card, under) => {
  if (!under) return rank(card) === 14;
  if (suit(card) !== suit(under)) return false;
  const gap = (low(card) - low(under) + 13) % 13;
  return gap === 1 || gap === 12;
};
// Work piles: one lower and the other color. Anything goes on an empty pile.
export const fitsWork = (card, under) => !under || (low(card) === low(under) - 1 && red(card) !== red(under));

function deal() {
  const deck = shuffle(makeDeck());
  return {
    nertz: deck.splice(0, NERTZ),
    work: Array.from({ length: WORK }, () => deck.splice(0, 1)),
    stock: deck,
    waste: [],
    played: 0
  };
}

function newRound(state) {
  state.round += 1;
  state.players = Array.from({ length: state.n }, deal);
  state.piles = [];
  state.stallSince = null;
  state.shifts = 0;
  state.pause = null;
  state.summary = null;
  state.startedAt = Date.now();
}

function log(state, event) {
  state.seq += 1;
  state.feed.push({ seq: state.seq, at: Date.now(), ...event });
  if (state.feed.length > FEED) state.feed.shift();
}

// The card a move takes, or an error if the source no longer holds it there.
function source(p, from) {
  if (!from || typeof from !== 'object') throw new Error('Pick up a card first.');
  if (from.zone === 'nertz') return { cards: p.nertz.length ? [top(p.nertz)] : [], take: () => [p.nertz.pop()] };
  if (from.zone === 'waste') return { cards: p.waste.length ? [top(p.waste)] : [], take: () => [p.waste.pop()] };
  if (from.zone === 'work') {
    const col = p.work[from.col];
    const i = Number(from.index);
    if (!col || !Number.isInteger(i) || i < 0 || i >= col.length) return { cards: [] };
    return { cards: col.slice(i), take: () => col.splice(i) };
  }
  throw new Error('You can only move your own cards.');
}

function endRound(state, caller = null) {
  const deltas = state.players.map(p => p.played - 2 * p.nertz.length);
  deltas.forEach((d, seat) => {
    state.scores[seat] += d;
    state.stats[seat].cardsPlayed += state.players[seat].played;
  });
  if (caller !== null) state.stats[caller].nertzCalls += 1;
  state.summary = { caller, rows: state.players.map((p, seat) => ({ played: p.played, left: p.nertz.length, delta: deltas[seat], total: state.scores[seat] })) };
  state.pause = { ms: ROUND_PAUSE, kind: 'round' };
  if (caller !== null) log(state, { type: 'nertz', seat: caller });
  else log(state, { type: 'stalled' });
}

// Where a new pile sits in the middle, as fractions of the board (0 to 1, the card's center).
// A pile lives where its ace was dropped. To keep piles from covering each other, the board is
// also split into one cell per possible pile (a wide grid, since most boards are wide). Bots drop
// their aces in an open cell, and an ace that lands on top of another pile slides to the nearest open cell.
const clamp = v => Math.min(0.97, Math.max(0.03, v));
function cells(state) {
  const slots = WORK * state.n;
  const cols = Math.max(2, Math.ceil(Math.sqrt(slots * 3)));
  const rows = Math.max(1, Math.ceil(slots / cols));
  return { cols, rows, gx: 1 / cols, gy: 1 / rows };
}
const covered = (state, x, y, { gx, gy }) => state.piles.some(p => Math.abs(p.x - x) < gx * 0.9 && Math.abs(p.y - y) < gy * 0.9);
function place(state, at) {
  const grid = cells(state);
  const open = [];
  for (let r = 0; r < grid.rows; r++) for (let c = 0; c < grid.cols; c++) {
    const x = (c + 0.5) * grid.gx;
    const y = (r + 0.5) * grid.gy;
    if (!covered(state, x, y, grid)) open.push({ x, y });
  }
  if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) {
    const spot = { x: clamp(at.x), y: clamp(at.y) };
    if (!covered(state, spot.x, spot.y, grid) || !open.length) return spot;
    return open.reduce((best, o) => (Math.hypot(o.x - spot.x, o.y - spot.y) < Math.hypot(best.x - spot.x, best.y - spot.y) ? o : best));
  }
  if (!open.length) return { x: clamp(Math.random()), y: clamp(Math.random()) };
  return open[Math.floor(Math.random() * open.length)];
}

// Any card reaching the middle resets the shift count.
const progress = state => { state.shifts = 0; };

// The next move that gets this player closer to the middle without flipping, or null.
function usefulMove(state, seat) {
  const p = state.players[seat];
  const tops = [];
  if (p.nertz.length) tops.push({ from: { zone: 'nertz' }, card: top(p.nertz) });
  if (p.waste.length) tops.push({ from: { zone: 'waste' }, card: top(p.waste) });
  p.work.forEach((col, c) => { if (col.length) tops.push({ from: { zone: 'work', col: c, index: col.length - 1 }, card: top(col) }); });
  // 1. Anything that goes in the middle, Nertz pile first.
  for (const t of tops) {
    if (rank(t.card) === 14) return { type: 'center', from: t.from, card: t.card, pile: 'new' };
    const pile = state.piles.find(pl => fitsCenter(t.card, top(pl.cards)));
    if (pile) return { type: 'center', from: t.from, card: t.card, pile: pile.id };
  }
  // 2. The Nertz card onto a work pile (any card fits an empty one).
  if (p.nertz.length) {
    const c = p.work.findIndex(col => fitsWork(top(p.nertz), top(col)));
    if (c >= 0) return { type: 'work', from: { zone: 'nertz' }, card: top(p.nertz), col: c };
  }
  // 3. Stack a whole work pile onto another to free a spot for the Nertz card.
  if (p.nertz.length) {
    for (let a = 0; a < WORK; a++) {
      const run = p.work[a];
      if (!run.length) continue;
      const b = p.work.findIndex((col, i) => i !== a && col.length && fitsWork(run[0], top(col)));
      if (b >= 0) return { type: 'work', from: { zone: 'work', col: a, index: 0 }, card: run[0], col: b };
    }
  }
  // 4. Move part of a work pile to uncover a card that can go in the middle.
  for (let a = 0; a < WORK; a++) {
    const col = p.work[a];
    for (let i = col.length - 1; i > 0; i--) {
      const below = col[i - 1];
      if (!(rank(below) === 14 || state.piles.some(pl => fitsCenter(below, top(pl.cards))))) continue;
      const b = p.work.findIndex((d, j) => j !== a && fitsWork(col[i], top(d)));
      if (b >= 0) return { type: 'work', from: { zone: 'work', col: a, index: i }, card: col[i], col: b };
    }
  }
  // 5. The waste card onto a work pile.
  if (p.waste.length) {
    const c = p.work.findIndex(col => col.length && fitsWork(top(p.waste), top(col)));
    if (c >= 0) return { type: 'work', from: { zone: 'waste' }, card: top(p.waste), col: c };
  }
  return null;
}

// Every card this player can reach as the waste top by flipping 3 at a time through a full pass.
function reachable(p) {
  let stock = p.stock.slice();
  let waste = p.waste.slice();
  const seen = new Set();
  const limit = Math.ceil((stock.length + waste.length) / FLIP) * 2 + 2;
  for (let i = 0; i < limit; i++) {
    if (stock.length) for (let k = 0; k < FLIP && stock.length; k++) waste.push(stock.pop());
    else { stock = waste.reverse(); waste = []; continue; }
    seen.add(top(waste));
  }
  return seen;
}

// Could this player do anything useful, now or after some flips?
function canMove(state, seat) {
  if (usefulMove(state, seat)) return true;
  const p = state.players[seat];
  for (const card of reachable(p)) {
    if (rank(card) === 14 || state.piles.some(pl => fitsCenter(card, top(pl.cards)))) return true;
    if (p.work.some(col => col.length && fitsWork(card, top(col)))) return true;
  }
  return false;
}

// When nobody who's here can move, count down, then shift every stock one card (or end the round
// after too many shifts with nothing played).
function checkStall(state, now = Date.now()) {
  const present = [...Array(state.n).keys()].filter(seat => !state.idle.includes(seat));
  if (present.some(seat => canMove(state, seat))) { state.stallSince = null; return false; }
  state.stallSince ??= now;
  if (now - state.stallSince < STALL_MS) return false;
  state.stallSince = null;
  state.shifts += 1;
  if (state.shifts > MAX_SHIFTS) { endRound(state); return true; }
  // Everyone turns their waste back into the stock and moves the top card to the bottom.
  for (const p of state.players) {
    const stock = [...p.waste.reverse(), ...p.stock];
    p.waste = [];
    if (stock.length > 1) stock.unshift(stock.pop());
    p.stock = stock;
  }
  log(state, { type: 'shift' });
  return true;
}

function afterPlay(state, seat) {
  const p = state.players[seat];
  state.stallSince = null;
  if (!p.nertz.length) endRound(state, seat);
}

export default {
  id: 'nertz',
  name: 'Nertz',
  minPlayers: 1,
  maxPlayers: 10,
  realtime: true,

  setup(n) {
    const state = { n, target: TARGET, round: 0, scores: Array(n).fill(0), seq: 0, feed: [], idle: [], over: false, turn: null, pause: null,
      stats: Array.from({ length: n }, () => ({ cardsPlayed: 0, nertzCalls: 0, beats: 0, beaten: 0 })) };
    newRound(state);
    return state;
  },

  // Seats the room says are away, checked after every move. Returns true if that changed the game.
  presence(state, idle, now) {
    state.idle = idle;
    if (state.pause || state.over) return false;
    return checkStall(state, now);
  },

  // When the room should check back even if nobody moves: the end of a stall countdown.
  wakeAt(state) {
    return state.stallSince && !state.pause && !state.over ? state.stallSince + STALL_MS : null;
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.pause) throw new Error('This round is over. The next one starts in a moment.');
    const p = state.players[seat];
    const type = action.type;

    if (type === 'flip') {
      if (p.stock.length) for (let i = 0; i < FLIP && p.stock.length; i++) p.waste.push(p.stock.pop());
      else if (p.waste.length) { p.stock = p.waste.reverse(); p.waste = []; }
      else throw new Error('Your stock is empty.');
      return {};
    }

    if (type === 'center') {
      const src = source(p, action.from);
      const card = src.cards[0];
      if (src.cards.length !== 1 || (action.card && card !== action.card)) throw Object.assign(new Error('Only the top card can go in the middle.'), { code: 'stale' });
      if (action.pile === 'new' || action.pile == null) {
        if (rank(card) !== 14) throw Object.assign(new Error('Only an ace starts a new pile.'), { code: 'illegal' });
        const spot = place(state, action.at);
        state.piles.push({ id: state.piles.length, cards: [], by: seat, at: Date.now(), x: spot.x, y: spot.y });
        const pile = top(state.piles);
        pile.cards.push(src.take()[0]);
        p.played += 1;
        progress(state);
        afterPlay(state, seat);
        return { pile: pile.id };
      }
      const pile = state.piles[Number(action.pile)];
      if (!pile) throw new Error('That pile is gone.');
      const under = top(pile.cards);
      if (!fitsCenter(card, under)) {
        // The pile changed since this player saw it, and someone else just played there: they were beaten.
        const now = Date.now();
        if (action.top && action.top !== under && pile.by !== seat && now - pile.at < RACE_MS) {
          state.stats[seat].beaten += 1;
          state.stats[pile.by].beats += 1;
          log(state, { type: 'beat', winner: pile.by, loser: seat, card, pile: pile.id, onto: under });
          return { beat: { by: pile.by, card: under } };
        }
        throw Object.assign(new Error('That card doesn’t go there.'), { code: 'illegal' });
      }
      pile.cards.push(src.take()[0]);
      pile.by = seat;
      pile.at = Date.now();
      p.played += 1;
      progress(state);
      afterPlay(state, seat);
      return { pile: pile.id };
    }

    if (type === 'work') {
      const src = source(p, action.from);
      if (!src.cards.length || (action.card && src.cards[0] !== action.card)) throw Object.assign(new Error('That card moved.'), { code: 'stale' });
      const dest = p.work[Number(action.col)];
      if (!dest) throw new Error('Pick one of your four piles.');
      if (action.from.zone === 'work' && Number(action.from.col) === Number(action.col)) throw Object.assign(new Error('It’s already there.'), { code: 'illegal' });
      if (!fitsWork(src.cards[0], top(dest))) throw Object.assign(new Error('That card doesn’t go there.'), { code: 'illegal' });
      dest.push(...src.take());
      afterPlay(state, seat);
      return {};
    }

    throw new Error('Drag a card to play it.');
  },

  advance(state) {
    state.pause = null;
    const best = Math.max(...state.scores);
    if (best < state.target) return newRound(state);
    state.over = true;
    const order = [...new Set(state.scores)].sort((a, b) => b - a);
    const winners = state.scores.map((s, i) => (s === best ? i : -1)).filter(i => i >= 0);
    state.result = {
      winners,
      points: state.scores.slice(),
      stats: state.stats.map((st, seat) => ({ ...st, place: order.indexOf(state.scores[seat]) + 1, rounds: state.round })),
      summary: `reached ${best} points`
    };
  },

  // How long a bot waits before its next move. Flipping is quick, real plays take a beat.
  botPace(state, seat, action) {
    const base = !action ? 1200 : action.type === 'flip' ? 550 : 1100;
    return base + Math.random() * 900;
  },

  botAction(state, seat) {
    const move = usefulMove(state, seat);
    if (move) return move;
    // Flip toward a card that can be used. With none left, wait for the table to shift.
    const p = state.players[seat];
    if ((p.stock.length || p.waste.length) && canMove(state, seat)) return { type: 'flip' };
    return null;
  },

  view(state, seat) {
    const me = state.players[seat];
    return {
      round: state.round,
      target: state.target,
      scores: state.scores,
      startedAt: state.startedAt,
      players: state.players.map(p => ({ nertz: p.nertz.length, played: p.played })),
      stallMs: state.stallSince && !state.pause ? Math.max(0, state.stallSince + STALL_MS - Date.now()) : null,
      piles: state.piles.map(pl => ({ id: pl.id, top: top(pl.cards), count: pl.cards.length, by: pl.by, x: pl.x, y: pl.y })),
      slots: WORK * state.n,
      cells: (({ cols, rows }) => ({ cols, rows }))(cells(state)),
      feed: state.feed,
      summary: state.summary,
      paused: Boolean(state.pause),
      pauseMs: state.pause ? ROUND_PAUSE : 0,
      hand: me ? { nertz: me.nertz.length, nertzTop: top(me.nertz) || null, work: me.work, stock: me.stock.length, waste: me.waste.slice(-FLIP), wasteCount: me.waste.length } : null,
      turn: null,
      over: state.over
    };
  }
};
