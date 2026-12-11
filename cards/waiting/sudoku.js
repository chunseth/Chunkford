import { timer, clock, shuffle } from './util.js';

// 6×6 Sudoku with 2×3 boxes. Puzzles are solvable with singles only, so no guessing.
const N = 6; const BR = 2; const BC = 3;
const peers = Array.from({ length: N * N }, (_, i) => {
  const r = Math.floor(i / N); const c = i % N; const out = new Set();
  for (let k = 0; k < N; k++) { out.add(r * N + k); out.add(k * N + c); }
  const br = r - (r % BR); const bc = c - (c % BC);
  for (let a = 0; a < BR; a++) for (let b = 0; b < BC; b++) out.add((br + a) * N + bc + b);
  out.delete(i);
  return [...out];
});
const units = [
  ...Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => r * N + c)),
  ...Array.from({ length: N }, (_, c) => Array.from({ length: N }, (_, r) => r * N + c)),
  ...Array.from({ length: N }, (_, b) => { const br = Math.floor(b / 2) * BR; const bc = (b % 2) * BC; const out = []; for (let a = 0; a < BR; a++) for (let d = 0; d < BC; d++) out.push((br + a) * N + bc + d); return out; })
];

function fill(grid, i = 0) {
  if (i === N * N) return true;
  for (const v of shuffle([1, 2, 3, 4, 5, 6])) {
    if (peers[i].every(p => grid[p] !== v)) { grid[i] = v; if (fill(grid, i + 1)) return true; }
  }
  grid[i] = 0;
  return false;
}

// Solve with naked and hidden singles. Returns true if that fills the grid.
export function singlesSolve(start) {
  const g = start.slice();
  let progress = true;
  while (progress) {
    progress = false;
    const cands = g.map((v, i) => (v ? null : [1, 2, 3, 4, 5, 6].filter(n => peers[i].every(p => g[p] !== n))));
    for (let i = 0; i < g.length; i++) if (cands[i]?.length === 1) { g[i] = cands[i][0]; progress = true; }
    if (progress) continue;
    for (const unit of units) for (let n = 1; n <= N; n++) {
      if (unit.some(i => g[i] === n)) continue;
      const spots = unit.filter(i => cands[i]?.includes(n));
      if (spots.length === 1) { g[spots[0]] = n; progress = true; }
    }
  }
  return g.every(Boolean);
}

export function makePuzzle() {
  const sol = Array(N * N).fill(0);
  fill(sol);
  const puzzle = sol.slice();
  for (const i of shuffle([...Array(N * N).keys()])) {
    const keep = puzzle[i];
    puzzle[i] = 0;
    if (!singlesSolve(puzzle)) puzzle[i] = keep;
    if (puzzle.filter(Boolean).length <= 13) break;
  }
  return { sol, puzzle };
}

export default {
  id: 'sudoku',
  name: 'Mini Sudoku',
  icon: '🔢',
  blurb: '6×6, no guessing needed',
  better: 'low',
  format: clock,
  rules: [
    'Fill the grid so every row, every column and every 2×3 box has 1 to 6 once each.',
    'Tap a square, then tap a number. Tap Erase to clear it.',
    'Clashing numbers turn red.',
    'Every puzzle can be solved by logic, with no guessing.'
  ],
  start(root, api) {
    const { sol, puzzle } = makePuzzle();
    const grid = puzzle.slice();
    let at = grid.findIndex(v => !v);
    let done = false;
    const t = timer(api, 'Time ');
    function draw() {
      const clash = i => grid[i] && peers[i].some(p => grid[p] === grid[i]);
      root.innerHTML = `<div class="sd-grid">${grid.map((v, i) => {
          const r = Math.floor(i / N); const c = i % N;
          const cls = [puzzle[i] ? 'given' : '', i === at ? 'at' : '', clash(i) && !puzzle[i] ? 'bad' : '', c % BC === BC - 1 && c < N - 1 ? 'edge-r' : '', r % BR === BR - 1 && r < N - 1 ? 'edge-b' : ''].join(' ');
          return `<button type="button" class="sd-cell ${cls}" data-i="${i}" ${puzzle[i] || done ? 'disabled' : ''} aria-label="Row ${r + 1}, column ${c + 1}${v ? `: ${v}` : ''}">${v || ''}</button>`;
        }).join('')}</div>
        <div class="sd-pad">${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="button ghost" data-n="${n}" ${done ? 'disabled' : ''}>${n}</button>`).join('')}<button type="button" class="button ghost" data-n="0" ${done ? 'disabled' : ''}>Erase</button></div>`;
    }
    root.addEventListener('click', event => {
      if (done) return;
      const cell = event.target.closest('[data-i]');
      if (cell) { at = Number(cell.dataset.i); return draw(); }
      const key = event.target.closest('[data-n]');
      if (key && at >= 0 && !puzzle[at]) {
        t.start();
        grid[at] = Number(key.dataset.n);
        if (grid.every((v, i) => v === sol[i])) { done = true; const ms = t.stop(); draw(); return api.finish(ms, `Solved in ${clock(ms)}!`); }
        draw();
      }
    });
    draw();
    api.status('Tap a square, then a number.');
    return () => t.stop();
  }
};
