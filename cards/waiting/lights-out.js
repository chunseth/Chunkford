import { timer, clock } from './util.js';

const N = 5;
export default {
  id: 'lights-out',
  name: 'Lights Out',
  icon: '💡',
  blurb: 'Switch off every light',
  better: 'low',
  format: v => `${v} taps`,
  rules: [
    'Tapping a light flips it and the lights above, below, left and right of it.',
    'Turn every light off.',
    'Every puzzle can be solved. Fewer taps is better.'
  ],
  start(root, api) {
    const grid = Array(N * N).fill(false);
    const press = i => {
      const r = Math.floor(i / N); const c = i % N;
      for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + dr; const cc = c + dc;
        if (rr >= 0 && rr < N && cc >= 0 && cc < N) grid[rr * N + cc] = !grid[rr * N + cc];
      }
    };
    // Scramble from all-off with random taps, so the puzzle is always solvable.
    while (grid.filter(Boolean).length < 6) for (let k = 0; k < 8; k++) press(Math.floor(Math.random() * N * N));
    let taps = 0; let done = false;
    const t = timer(api, 'Time ');
    function draw() {
      root.innerHTML = `<div class="lo-grid">${grid.map((on, i) => `<button type="button" class="lo-cell ${on ? 'on' : ''}" data-i="${i}" aria-pressed="${on}" aria-label="Light ${Math.floor(i / N) + 1}, ${i % N + 1}: ${on ? 'on' : 'off'}" ${done ? 'disabled' : ''}></button>`).join('')}</div>`;
      if (!done) api.status(`${grid.filter(Boolean).length} lights on · ${taps} taps`);
    }
    root.addEventListener('click', event => {
      const cell = event.target.closest('[data-i]');
      if (!cell || done) return;
      t.start(); press(Number(cell.dataset.i)); taps += 1;
      if (grid.every(on => !on)) { done = true; const ms = t.stop(); draw(); return api.finish(taps, `All off in ${taps} taps (${clock(ms)}).`); }
      draw();
    });
    draw();
    return () => t.stop();
  }
};
