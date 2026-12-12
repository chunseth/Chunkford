import { shuffle } from '../deck.js';

// Tile Rummy: number tiles 1–13 in four colors, two of each, plus two jokers (106 tiles).
// A tile id is color + number + copy letter ('O7a', 'T13b'); jokers are 'Ja' and 'Jb'.
// On your turn, lay down or rearrange tiles so every set on the table is valid, using at least
// one tile from your rack; or draw a tile. A set is a run (3+ in a row, one color) or a group
// (3–4 of one number, all different colors). Your first play must be new sets from your own rack
// worth 30 or more. First to empty their rack wins.
export const COLORS = ['O', 'T', 'P', 'G'];
const RACK = 14;
const FIRST_MELD = 30;
const JOKER_PENALTY = 30;
// The table is a grid of cells, COLS wide. Each set sits in one row with at least one empty cell either side,
// so touching tiles always mean one set. Everyone sees the same layout.
export const COLS = 14;
const MAX_ROWS = 40;

export const isJoker = id => id[0] === 'J';
export const colorOf = id => id[0];
export const numberOf = id => (isJoker(id) ? 0 : parseInt(id.slice(1), 10));
const tileValue = id => (isJoker(id) ? JOKER_PENALTY : numberOf(id));

function makeTiles() {
  const tiles = [];
  for (const copy of ['a', 'b']) {
    for (const c of COLORS) for (let n = 1; n <= 13; n++) tiles.push(`${c}${n}${copy}`);
    tiles.push(`J${copy}`);
  }
  return tiles;
}

export const sortRack = rack => rack.sort((a, b) => (isJoker(a) - isJoker(b)) || COLORS.indexOf(colorOf(a)) - COLORS.indexOf(colorOf(b)) || numberOf(a) - numberOf(b) || a.localeCompare(b));

// Reads a set. Returns { kind, value, tiles } with tiles in table order, or null if it isn't valid.
export function readSet(ids) {
  if (!Array.isArray(ids) || ids.length < 3 || ids.length > 13) return null;
  const real = ids.filter(id => !isJoker(id));
  const jokers = ids.filter(isJoker);
  if (!real.length) return null;
  return readRun(real, jokers) || readGroup(real, jokers);
}

function readRun(real, jokers) {
  const color = colorOf(real[0]);
  if (real.some(id => colorOf(id) !== color)) return null;
  const nums = real.map(numberOf);
  if (new Set(nums).size !== nums.length) return null;
  const len = real.length + jokers.length;
  const lo = Math.min(...nums), hi = Math.max(...nums);
  const span = hi - lo + 1;
  if (span > len) return null;
  // Spare jokers extend the run upward, then downward.
  const extra = len - span;
  const up = Math.min(extra, 13 - hi);
  const start = lo - (extra - up);
  if (start < 1) return null;
  const slots = Array(len).fill(null);
  for (const id of real) slots[numberOf(id) - start] = id;
  const spare = [...jokers];
  const tiles = slots.map(id => id ?? spare.shift());
  const value = Array.from({ length: len }, (_, i) => start + i).reduce((a, b) => a + b, 0);
  return { kind: 'run', value, tiles };
}

function readGroup(real, jokers) {
  const len = real.length + jokers.length;
  if (len > 4) return null;
  const n = numberOf(real[0]);
  if (real.some(id => numberOf(id) !== n)) return null;
  const colors = real.map(colorOf);
  if (new Set(colors).size !== colors.length) return null;
  const tiles = [...real].sort((a, b) => COLORS.indexOf(colorOf(a)) - COLORS.indexOf(colorOf(b))).concat(jokers);
  return { kind: 'group', value: n * len, tiles };
}

const setKey = ids => [...ids].sort().join(',');

// Where each set sits. Sets keep the spot the player gave them if it's free (with a gap either side); an unchanged
// set keeps its old spot; a changed set stays near the old set it shares most tiles with; anything else goes in
// the first spot with room, row by row.
export function layoutTable(table, prevTable = [], prevLayout = [], wanted = null) {
  const taken = new Set();
  const fits = (row, col, len) => {
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= MAX_ROWS || col < 0 || col + len > COLS) return false;
    for (let c = col - 1; c <= col + len; c++) if (taken.has(`${row}:${c}`)) return false;
    return true;
  };
  const out = Array(table.length).fill(null);
  const put = (i, row, col) => { out[i] = { row, col }; for (let c = col; c < col + table[i].length; c++) taken.add(`${row}:${c}`); };
  if (Array.isArray(wanted)) table.forEach((set, i) => { const p = wanted[i]; if (p && fits(p.row, p.col, set.length)) put(i, p.row, p.col); });
  const before = prevTable.map((set, i) => ({ set, at: prevLayout[i], key: setKey(set) })).filter(b => b.at);
  table.forEach((set, i) => {
    if (out[i]) return;
    const same = before.find(b => !b.used && b.key === setKey(set));
    if (same && fits(same.at.row, same.at.col, set.length)) { same.used = true; put(i, same.at.row, same.at.col); }
  });
  table.forEach((set, i) => {
    if (out[i]) return;
    const near = before.map(b => ({ b, shared: b.set.filter(id => set.includes(id)).length })).filter(x => x.shared).sort((a, b) => b.shared - a.shared)[0]?.b;
    if (near) {
      // Same row, as close to the old spot as there's room for.
      const cols = [...Array(COLS).keys()].sort((a, b) => Math.abs(a - near.at.col) - Math.abs(b - near.at.col));
      const col = cols.find(c => fits(near.at.row, c, set.length));
      if (col !== undefined) return put(i, near.at.row, col);
    }
    for (let row = 0; row < MAX_ROWS; row++) for (let col = 0; col + set.length <= COLS; col++) if (fits(row, col, set.length)) return put(i, row, col);
  });
  return out;
}
const rackValue = rack => rack.reduce((sum, id) => sum + tileValue(id), 0);

function finish(state, how) {
  state.over = true;
  const values = state.racks.map(rackValue);
  let winners;
  if (how === 'out') winners = [state.racks.findIndex(r => !r.length)];
  else {
    const best = Math.min(...values);
    winners = values.map((v, s) => (v === best ? s : -1)).filter(s => s >= 0);
  }
  const pot = values.reduce((a, b) => a + b, 0);
  const points = values.map((v, s) => (winners.includes(s) ? Math.round((pot - v) / winners.length) : -v));
  const order = values.map((v, s) => s).sort((a, b) => values[a] - values[b]);
  state.result = {
    winners,
    points,
    stats: state.racks.map((rack, s) => ({ place: order.indexOf(s) + 1, tilesLeft: rack.length, rackValue: values[s], plays: state.plays[s], wentOut: how === 'out' && winners.includes(s) })),
    summary: how === 'out' ? 'went out first' : `had the lowest tiles left (${Math.min(...values)}) when the pool ran dry`
  };
}

function nextTurn(state) {
  state.turn = (state.turn + 1) % state.n;
}

// Sets a bot (or the sim) can make from a rack alone: greedy runs and groups, then jokers to finish pairs.
function rackSets(rack) {
  let left = [...rack];
  const sets = [];
  const take = ids => { for (const id of ids) left.splice(left.indexOf(id), 1); sets.push(ids); };
  for (;;) {
    const options = [];
    for (const c of COLORS) {
      const byNum = new Map();
      for (const id of left) if (!isJoker(id) && colorOf(id) === c && !byNum.has(numberOf(id))) byNum.set(numberOf(id), id);
      let run = [];
      for (let n = 1; n <= 14; n++) {
        if (byNum.has(n)) run.push(byNum.get(n));
        else { if (run.length >= 3) options.push(run); run = []; }
      }
    }
    for (let n = 1; n <= 13; n++) {
      const seen = new Map();
      for (const id of left) if (!isJoker(id) && numberOf(id) === n && !seen.has(colorOf(id))) seen.set(colorOf(id), id);
      if (seen.size >= 3) options.push([...seen.values()]);
    }
    if (!options.length) break;
    options.sort((a, b) => readSet(b).value - readSet(a).value);
    take(options[0]);
  }
  // A joker turns a pair (same number, or same color one or two apart) into a set.
  for (const joker of left.filter(isJoker)) {
    const real = left.filter(id => !isJoker(id));
    let best = null;
    for (let i = 0; i < real.length; i++) for (let j = i + 1; j < real.length; j++) {
      const read = readSet([real[i], real[j], joker]);
      if (read && (!best || read.value > best.value)) best = { ids: [real[i], real[j], joker], value: read.value };
    }
    if (best) take(best.ids);
  }
  return sets;
}

export default {
  id: 'tile-rummy',
  name: 'Tile Rummy',
  minPlayers: 2,
  maxPlayers: 4,
  // Up to 4 share one table. A bigger room splits into even tables of 3 or 4 that play at once.
  roomMax: 20,
  tableSizes: n => {
    if (n <= 4) return [n];
    const count = Math.ceil(n / 4);
    return Array.from({ length: count }, (_, i) => Math.floor(n / count) + (i < n % count ? 1 : 0));
  },

  setup(n) {
    const stock = shuffle(makeTiles());
    const racks = Array.from({ length: n }, () => sortRack(stock.splice(0, RACK)));
    return { n, racks, stock, table: [], layout: [], turn: 0, opened: Array(n).fill(false), plays: Array(n).fill(0), idle: 0, over: false, pause: null, log: [] };
  },

  legalActions(state, seat) {
    if (state.over || state.turn !== seat) return [];
    return [{ type: state.stock.length ? 'draw' : 'pass' }];
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.turn !== seat) throw new Error("It isn't your turn.");
    const rack = state.racks[seat];
    if (action.type === 'draw' || action.type === 'pass') {
      if (state.stock.length) {
        rack.push(state.stock.pop());
        sortRack(rack);
        state.idle = 0;
        state.log.push({ seat, type: 'draw' });
      } else {
        state.idle += 1;
        state.log.push({ seat, type: 'pass' });
        // With the pool empty, a full lap with no plays ends the game.
        if (state.idle >= state.n) return finish(state, 'blocked');
      }
      return nextTurn(state);
    }
    if (action.type !== 'play' || !Array.isArray(action.table)) throw new Error('Arrange your tiles, then press Done.');
    if (action.table.length > 60 || action.table.some(set => !Array.isArray(set))) throw new Error('That table isn’t valid.');
    const kept = action.table.map((set, i) => ({ set: set.map(String), at: Array.isArray(action.layout) ? action.layout[i] : null })).filter(x => x.set.length);
    const proposed = kept.map(x => x.set);
    const flat = proposed.flat();
    if (new Set(flat).size !== flat.length) throw new Error('A tile is on the table twice.');
    const before = new Set(state.table.flat());
    for (const id of before) if (!flat.includes(id)) throw new Error('Tiles already on the table have to stay on the table.');
    const added = flat.filter(id => !before.has(id));
    if (!added.length) throw new Error('Play at least one tile from your rack, or draw.');
    for (const id of added) if (!rack.includes(id)) throw new Error('One of those tiles isn’t in your rack.');
    const reads = proposed.map(readSet);
    const bad = reads.findIndex(r => !r);
    if (bad >= 0) throw new Error(`The set ${proposed[bad].length < 3 ? 'with fewer than 3 tiles' : 'you changed'} isn’t a run or a group.`);
    if (!state.opened[seat]) {
      // First play: the old sets stay exactly as they were, and new sets use only your own tiles.
      const old = new Map();
      for (const set of state.table) old.set(setKey(set), (old.get(setKey(set)) || 0) + 1);
      let value = 0;
      for (let i = 0; i < proposed.length; i++) {
        const key = setKey(proposed[i]);
        if (old.get(key)) { old.set(key, old.get(key) - 1); continue; }
        if (proposed[i].some(id => before.has(id))) throw new Error('On your first play you can only lay down new sets from your own rack.');
        value += reads[i].value;
      }
      if (value < FIRST_MELD) throw new Error(`Your first play needs sets worth ${FIRST_MELD} or more. These are worth ${value}.`);
      state.opened[seat] = true;
    }
    const oldTable = state.table;
    state.table = reads.map(r => r.tiles);
    state.layout = layoutTable(state.table, oldTable, state.layout || [], kept.map(x => x.at));
    state.racks[seat] = rack.filter(id => !added.includes(id));
    state.plays[seat] += 1;
    state.idle = 0;
    state.log.push({ seat, type: 'play', tiles: added });
    if (!state.racks[seat].length) return finish(state, 'out');
    nextTurn(state);
  },

  advance(state) { state.pause = null; },

  botAction(state, seat) {
    const rack = state.racks[seat];
    const fresh = rackSets(rack);
    const table = state.table.map(set => [...set]);
    if (!state.opened[seat]) {
      const value = fresh.reduce((sum, set) => sum + readSet(set).value, 0);
      if (value >= FIRST_MELD) return { type: 'play', table: [...table, ...fresh] };
      return { type: state.stock.length ? 'draw' : 'pass' };
    }
    // Lay off single tiles on sets already out, split runs to fit a tile in the middle,
    // and borrow spare tiles (the end of a long run, one of a group of four) to finish pairs.
    const used = new Set(fresh.flat());
    const spare = () => rack.filter(id => !used.has(id));
    let changed = true;
    while (changed) {
      changed = false;
      for (const id of spare()) {
        const fit = table.find(set => readSet([...set, id]));
        if (fit) { fit.push(id); fit.splice(0, fit.length, ...readSet(fit).tiles); used.add(id); changed = true; continue; }
        if (isJoker(id)) continue;
        for (let i = 0; i < table.length && !used.has(id); i++) {
          const read = readSet(table[i]);
          if (read.kind !== 'run' || read.tiles.some(isJoker) || colorOf(read.tiles[0]) !== colorOf(id)) continue;
          const at = read.tiles.findIndex(t => numberOf(t) === numberOf(id));
          if (at < 2 || read.tiles.length - at < 3) continue;
          table.splice(i, 1, [...read.tiles.slice(0, at), id], read.tiles.slice(at));
          used.add(id); changed = true;
        }
      }
      const left = spare().filter(id => !isJoker(id));
      for (let a = 0; a < left.length && !changed; a++) for (let b = a + 1; b < left.length && !changed; b++) {
        for (let i = 0; i < table.length && !changed; i++) {
          const read = readSet(table[i]);
          if (read.tiles.length < 4 || read.tiles.some(isJoker)) continue;
          const ends = read.kind === 'run' ? [read.tiles[0], read.tiles.at(-1)] : read.tiles;
          for (const borrow of ends) {
            const trio = readSet([left[a], left[b], borrow]);
            if (!trio) continue;
            table[i] = read.tiles.filter(t => t !== borrow);
            table.push(trio.tiles);
            used.add(left[a]); used.add(left[b]); changed = true;
            break;
          }
        }
      }
    }
    if (!used.size) return { type: state.stock.length ? 'draw' : 'pass' };
    return { type: 'play', table: [...table, ...fresh] };
  },

  view(state, seat) {
    return {
      hand: state.racks[seat] ?? null,
      handSizes: state.racks.map(r => r.length),
      table: state.table,
      // Each set's row and first column on the table grid (see layoutTable).
      layout: state.layout?.length === state.table.length ? state.layout : layoutTable(state.table),
      cols: COLS,
      stock: state.stock.length,
      turn: state.turn,
      opened: state.opened,
      firstMeld: FIRST_MELD,
      moves: state.log.length,
      last: state.log.at(-1) ?? null,
      over: state.over
    };
  }
};
