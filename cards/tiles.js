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

export const sortTiles = tiles => [...tiles].sort((a, b) => (isJoker(a) - isJoker(b)) || ORDER.indexOf(colorOf(a)) - ORDER.indexOf(colorOf(b)) || numberOf(a) - numberOf(b) || a.localeCompare(b));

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
