import { timer, clock } from './util.js';

const N = 5;
const cluesOf = line => { const out = []; let run = 0; for (const v of line) { if (v) run += 1; else if (run) { out.push(run); run = 0; } } if (run) out.push(run); return out.length ? out : [0]; };

// Every way to place a line's clue, used to solve by line logic.
function arrangements(clue, n) {
  if (clue.length === 1 && clue[0] === 0) return [Array(n).fill(0)];
  const out = [];
  const go = (k, pos, line) => {
    if (k === clue.length) { out.push(line.concat(Array(n - line.length).fill(0))); return; }
    const rest = clue.slice(k + 1).reduce((a, b) => a + b + 1, 0);
    for (let start = pos; start + clue[k] + rest <= n; start++) {
      const next = line.concat(Array(start - line.length).fill(0), Array(clue[k]).fill(1));
      if (k < clue.length - 1) next.push(0);
      go(k + 1, next.length, next);
    }
  };
  go(0, 0, []);
  return out;
}

// True if row and column logic alone fills the whole grid, so it never needs a guess.
export function lineSolvable(rows, cols) {
  const grid = Array.from({ length: N }, () => Array(N).fill(-1));
  let changed = true;
  const step = (clue, get, set) => {
    const known = Array.from({ length: N }, (_, i) => get(i));
    const fits = arrangements(clue, N).filter(a => a.every((v, i) => known[i] === -1 || known[i] === v));
    for (let i = 0; i < N; i++) if (known[i] === -1 && fits.length && fits.every(a => a[i] === fits[0][i])) { set(i, fits[0][i]); changed = true; }
  };
  while (changed) {
    changed = false;
    rows.forEach((clue, r) => step(clue, i => grid[r][i], (i, v) => { grid[r][i] = v; }));
    cols.forEach((clue, c) => step(clue, i => grid[i][c], (i, v) => { grid[i][c] = v; }));
  }
  return grid.every(row => row.every(v => v !== -1));
}

export function makePuzzle() {
  for (;;) {
    const sol = Array.from({ length: N }, () => Array.from({ length: N }, () => (Math.random() < 0.58 ? 1 : 0)));
    const rows = sol.map(cluesOf);
    const cols = sol[0].map((_, c) => cluesOf(sol.map(r => r[c])));
    if (lineSolvable(rows, cols)) return { sol, rows, cols };
  }
}

export default {
  id: 'nonogram',
  name: 'Picture Puzzles',
  icon: '<svg class="wg-picture-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="4" fill="#342855" stroke="#bdabff" stroke-width="1.5"/><path fill="#ffd23f" d="M5 5h4v4H5z"/><path fill="#a78bfa" d="M15 10h4v4h-4zM10 15h4v4h-4zM15 15h4v4h-4zM5 15h4v4H5z"/></svg>',
  blurb: '5×5 picture grids',
  better: 'low',
  format: clock,
  rules: [
    'Fill squares to draw the hidden picture.',
    'The numbers by each row and column are the runs of filled squares in it, in order. “2 1” means two filled, at least one gap, then one filled.',
    'Switch to ✕ mode to mark squares you know are empty.',
    'Every puzzle can be solved from the numbers alone, no guessing.'
  ],
  start(root, api) {
    const { sol, rows, cols } = makePuzzle();
    const state = Array.from({ length: N }, () => Array(N).fill(0)); // 0 empty, 1 filled, 2 marked
    let markMode = false; let done = false;
    const t = timer(api, 'Time ');
    function draw() {
      root.innerHTML = `<div class="ng" style="--n:${N}">
          <span></span>${cols.map(c => `<span class="ng-col">${c.map(n => `<b>${n}</b>`).join('')}</span>`).join('')}
          ${state.map((row, r) => `<span class="ng-row">${rows[r].join(' ')}</span>${row.map((v, c) => `<button type="button" class="ng-cell ${v === 1 ? 'fill' : v === 2 ? 'mark' : ''}" data-r="${r}" data-c="${c}" aria-label="Row ${r + 1}, column ${c + 1}: ${v === 1 ? 'filled' : v === 2 ? 'marked empty' : 'blank'}" ${done ? 'disabled' : ''}>${v === 2 ? '✕' : ''}</button>`).join('')}`).join('')}
        </div>
        <div class="wg-actions"><button type="button" class="button ${markMode ? 'primary' : 'ghost'}" data-mode aria-pressed="${markMode}">✕ mode ${markMode ? 'on' : 'off'}</button></div>`;
    }
    root.addEventListener('click', event => {
      if (event.target.closest('[data-mode]')) { markMode = !markMode; return draw(); }
      const cell = event.target.closest('[data-r]');
      if (!cell || done) return;
      t.start();
      const r = Number(cell.dataset.r); const c = Number(cell.dataset.c);
      const want = markMode ? 2 : 1;
      state[r][c] = state[r][c] === want ? 0 : want;
      if (state.every((row, i) => row.every((v, j) => (v === 1) === (sol[i][j] === 1)))) { done = true; const ms = t.stop(); draw(); return api.finish(ms, `Solved in ${clock(ms)}!`); }
      draw();
    });
    draw();
    api.status('Tap a square to fill it.');
    return () => t.stop();
  }
};
