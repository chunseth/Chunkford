// Tile Rummy tiles in the page. The server has the same rules in cards-server/games/tile-rummy.js;
// this copy lets the table arrange sets and flag broken ones while you move tiles around.
// A tile id is color + number + copy letter ('O7a'); jokers are 'Ja' and 'Jb'.
export const TILE_COLORS = { O: 'orange', T: 'teal', P: 'plum', G: 'gold' };
const ORDER = Object.keys(TILE_COLORS);
// A shape under each number, so colors can be told apart without seeing color.
const SHAPE = { O: 'circle', T: 'triangle', P: 'square', G: 'diamond' };

export const isJoker = id => id[0] === 'J';
export const colorOf = id => id[0];
export const numberOf = id => (isJoker(id) ? 0 : parseInt(id.slice(1), 10));

export const tileLabel = id => (isJoker(id) ? 'Joker' : `${TILE_COLORS[colorOf(id)]} ${numberOf(id)}`);

// By color: each color in number order, so runs sit together. By number: all the 7s together, so groups do.
export const sortTiles = (tiles, by = 'color') => [...tiles].sort((a, b) => (isJoker(a) - isJoker(b))
  || (by === 'number'
    ? numberOf(a) - numberOf(b) || ORDER.indexOf(colorOf(a)) - ORDER.indexOf(colorOf(b))
    : ORDER.indexOf(colorOf(a)) - ORDER.indexOf(colorOf(b)) || numberOf(a) - numberOf(b))
  || a.localeCompare(b));

export function readSet(ids) {
  if (ids.length < 3 || ids.length > 13) return null;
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
  if (hi - lo + 1 > len) return null;
  const extra = len - (hi - lo + 1);
  const up = Math.min(extra, 13 - hi);
  const start = lo - (extra - up);
  if (start < 1) return null;
  const slots = Array(len).fill(null);
  for (const id of real) slots[numberOf(id) - start] = id;
  const spare = [...jokers];
  return { kind: 'run', value: len * start + (len * (len - 1)) / 2, tiles: slots.map(id => id ?? spare.shift()) };
}

function readGroup(real, jokers) {
  if (real.length + jokers.length > 4) return null;
  const n = numberOf(real[0]);
  if (real.some(id => numberOf(id) !== n)) return null;
  if (new Set(real.map(colorOf)).size !== real.length) return null;
  const tiles = [...real].sort((a, b) => ORDER.indexOf(colorOf(a)) - ORDER.indexOf(colorOf(b))).concat(jokers);
  return { kind: 'group', value: n * tiles.length, tiles };
}

// A set as the player left it: arranged if it reads as a run or group, otherwise as placed.
export const arrange = ids => readSet(ids)?.tiles ?? ids;

export function tileHTML(id, { button = false, selected = false, where = '' } = {}) {
  const joker = isJoker(id);
  const cls = `ntile ${joker ? 'joker' : `t-${TILE_COLORS[colorOf(id)]}`} ${selected ? 'selected' : ''}`;
  const face = joker
    ? '<b aria-hidden="true">★</b><i class="tile-mark joker-mark" aria-hidden="true"></i>'
    : `<b aria-hidden="true">${numberOf(id)}</b><i class="tile-mark ${SHAPE[colorOf(id)]}" aria-hidden="true"></i>`;
  const attrs = `class="${cls}" data-tile="${id}" data-fly="t-${id}"${where ? ` data-where="${where}"` : ''}`;
  if (!button) return `<span ${attrs} role="img" aria-label="${tileLabel(id)}">${face}</span>`;
  return `<button type="button" ${attrs} aria-label="${tileLabel(id)}" aria-pressed="${selected}">${face}</button>`;
}

/* ---------- The board ---------- */
// The table is a grid COLS cells wide, like the server's (cards-server/games/tile-rummy.js). Each set sits in one
// row with an empty cell either side, so tiles that touch are always one set. A set here is { tiles, row, col }.
export const COLS = 14;

export function boardFrom(table, layout) {
  const sets = table.map((tiles, i) => ({ tiles: [...tiles], row: layout?.[i]?.row, col: layout?.[i]?.col }));
  const placed = [];
  for (const s of sets) {
    if (Number.isInteger(s.row) && Number.isInteger(s.col) && fits(placed, s, s.row, s.col)) { placed.push(s); continue; }
    s.row = undefined;
  }
  // Anything without a spot (an older server, or a clash) goes in the first one with room.
  for (const s of sets) if (s.row === undefined) { Object.assign(s, firstFree(placed, s.tiles.length)); placed.push(s); }
  return sets;
}

export const boardTable = sets => sets.map(s => s.tiles);
export const boardLayout = sets => sets.map(s => ({ row: s.row, col: s.col }));
export const boardRows = sets => sets.reduce((most, s) => Math.max(most, s.row + 1), 0);
export const cloneBoard = sets => sets.map(s => ({ ...s, tiles: [...s.tiles] }));

// Is there room for set s (or a set of `len` tiles) at row, col, with a gap from every other set?
function fits(sets, s, row, col, len = s.tiles.length) {
  if (col < 0 || col + len > COLS || row < 0) return false;
  return sets.every(o => o === s || o.row !== row || col + len < o.col || col > o.col + o.tiles.length);
}

function firstFree(sets, len, skip = null) {
  for (let row = 0; ; row++) for (let col = 0; col + len <= COLS; col++) if (fits(sets, skip, row, col, len)) return { row, col };
}

// Which set a drop at (row, x) lands in. x is in cells and fractional, so the half of a cell you're over counts.
// Returns { set, at } (the index the tile goes in at) or null for empty felt.
export function dropTarget(sets, row, x) {
  const cell = Math.floor(x);
  const right = x - cell >= 0.5;
  const inRow = sets.filter(s => s.row === row);
  const on = inRow.find(s => cell >= s.col && cell < s.col + s.tiles.length);
  if (on) return { set: on, at: cell - on.col + (right ? 1 : 0) };
  const before = inRow.find(s => s.col + s.tiles.length === cell); // ends just left of this cell
  const after = inRow.find(s => s.col === cell + 1); // starts just right of it
  if (before && after) return right ? { set: after, at: 0 } : { set: before, at: before.tiles.length };
  if (before) return { set: before, at: before.tiles.length };
  if (after) return { set: after, at: 0 };
  return null;
}

// Lifts a tile off the board. Taking one from the middle of a set splits it in two, and nothing else moves.
export function takeTile(sets, id) {
  const i = sets.findIndex(s => s.tiles.includes(id));
  if (i < 0) return sets;
  const s = sets[i];
  const k = s.tiles.indexOf(id);
  const left = s.tiles.slice(0, k);
  const right = s.tiles.slice(k + 1);
  const parts = [];
  if (left.length) parts.push({ tiles: left, row: s.row, col: s.col });
  if (right.length) parts.push({ tiles: right, row: s.row, col: s.col + k + 1 });
  sets.splice(i, 1, ...parts);
  for (const p of parts) p.tiles = arrange(p.tiles);
  return sets;
}

// Puts a tile down at (row, x). Next to or on a set, it joins that set; on open felt, it starts one.
// If the set then runs off the edge or into a neighbor, the board makes room: first by sliding that set,
// then by nudging the others in its row, and only if the row is full by moving the set to the nearest open spot.
export function dropTile(sets, id, row, x) {
  const t = dropTarget(sets, row, x);
  let s;
  if (t) {
    s = t.set;
    s.tiles.splice(t.at, 0, id);
    if (t.at === 0) s.col -= 1;
  } else {
    s = { tiles: [id], row, col: Math.max(0, Math.min(COLS - 1, Math.floor(x))) };
    sets.push(s);
  }
  s.tiles = arrange(s.tiles);
  settle(sets, s);
  return sets;
}

function settle(sets, s) {
  const len = s.tiles.length;
  if (fits(sets, s, s.row, s.col)) return;
  const others = sets.filter(o => o !== s && o.row === s.row).sort((a, b) => a.col - b.col);
  const lefts = others.filter(o => o.col < s.col);
  const rights = others.filter(o => o.col >= s.col);
  // 1. Slide this set within the gap between its neighbors.
  const lo = lefts.length ? lefts.at(-1).col + lefts.at(-1).tiles.length + 1 : 0;
  const hi = (rights.length ? rights[0].col - 1 : COLS) - len;
  if (lo <= hi) { s.col = Math.max(lo, Math.min(hi, s.col)); return; }
  // 2. Nudge the whole row apart, keeping its order, if everything still fits in it.
  const row = [...lefts, s, ...rights];
  if (row.reduce((n, o) => n + o.tiles.length, 0) + row.length - 1 <= COLS) {
    const want = row.map(o => o.col);
    for (let i = 0; i < row.length; i++) want[i] = Math.max(want[i], i ? want[i - 1] + row[i - 1].tiles.length + 1 : 0);
    for (let i = row.length - 1; i >= 0; i--) want[i] = Math.min(want[i], i < row.length - 1 ? want[i + 1] - row[i].tiles.length - 1 : COLS - row[i].tiles.length);
    row.forEach((o, i) => { o.col = want[i]; });
    return;
  }
  // 3. The row is full: the set moves to the nearest open spot (rows below win ties).
  let best = null;
  const rows = boardRows(sets) + 1;
  for (let r = 0; r <= rows; r++) for (let c = 0; c + len <= COLS; c++) {
    if (r === s.row || !fits(sets, s, r, c)) continue;
    const cost = Math.abs(r - s.row) * 4 + Math.abs(c - s.col) * 0.5 + (r < s.row ? 1 : 0);
    if (!best || cost < best.cost) best = { r, c, cost };
  }
  s.row = best.r;
  s.col = best.c;
}
