import { timer, clock } from './util.js';

const W = 9; const H = 9; const MINES = 10;
const around = i => {
  const r = Math.floor(i / W); const c = i % W; const out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const rr = r + dr; const cc = c + dc;
    if ((dr || dc) && rr >= 0 && rr < H && cc >= 0 && cc < W) out.push(rr * W + cc);
  }
  return out;
};

export default {
  id: 'minesweeper',
  name: 'Minesweeper',
  icon: '💣',
  blurb: '9×9, 10 mines',
  better: 'low',
  format: clock,
  rules: [
    'Open every square that isn’t a mine. Your first tap is always safe.',
    'A number tells you how many of the 8 squares around it hide a mine.',
    'Switch to 🚩 mode (or long-press, or right-click) to flag a square you think is a mine.',
    'Tap a number whose mines are all flagged to open the squares around it.'
  ],
  start(root, api) {
    let mines = null;
    const open = new Set(); const flags = new Set();
    let flagMode = false; let over = false;
    const t = timer(api, () => `${MINES - flags.size} mines left · `);
    const count = i => around(i).filter(j => mines.has(j)).length;
    function place(first) {
      mines = new Set();
      const safe = new Set([first, ...around(first)]);
      while (mines.size < MINES) { const i = Math.floor(Math.random() * W * H); if (!safe.has(i)) mines.add(i); }
    }
    function reveal(i) {
      const stack = [i];
      while (stack.length) {
        const j = stack.pop();
        if (open.has(j) || flags.has(j)) continue;
        open.add(j);
        if (!mines.has(j) && count(j) === 0) stack.push(...around(j));
      }
    }
    function draw(boom = null) {
      root.innerHTML = `<div class="ms-grid" style="--w:${W}">${Array.from({ length: W * H }, (_, i) => {
          const isOpen = open.has(i) || (over && mines?.has(i));
          const n = isOpen && mines && !mines.has(i) ? count(i) : 0;
          const text = !isOpen ? (flags.has(i) ? '🚩' : '') : mines?.has(i) ? '💣' : n || '';
          return `<button type="button" class="ms-cell ${isOpen ? 'open' : ''} ${i === boom ? 'boom' : ''} n${n}" data-i="${i}" aria-label="${isOpen ? (mines?.has(i) ? 'mine' : n ? `${n} nearby` : 'empty') : flags.has(i) ? 'flagged' : 'hidden'}">${text}</button>`;
        }).join('')}</div>
        <div class="wg-actions"><button type="button" class="button ${flagMode ? 'primary' : 'ghost'}" data-mode aria-pressed="${flagMode}">🚩 Flag mode ${flagMode ? 'on' : 'off'}</button></div>`;
      if (!over && !t.running) api.status(`${MINES - flags.size} mines left`);
    }
    function hit(i, flag) {
      if (over) return;
      if (flag) { if (!open.has(i)) { flags.has(i) ? flags.delete(i) : flags.add(i); } return draw(); }
      if (flags.has(i)) return;
      if (!mines) { place(i); t.start(); }
      if (open.has(i)) {
        // Chord: open the neighbours of a number whose mines are flagged.
        const near = around(i);
        if (count(i) && near.filter(j => flags.has(j)).length === count(i)) {
          for (const j of near) {
            if (flags.has(j)) continue;
            if (mines.has(j)) return lose(j);
            reveal(j);
          }
        }
      } else if (mines.has(i)) return lose(i);
      else reveal(i);
      if (open.size === W * H - MINES) { over = true; const ms = t.stop(); draw(); return api.finish(ms, `Cleared in ${clock(ms)}!`); }
      draw();
    }
    function lose(i) { over = true; t.stop(); draw(i); api.finish(null, 'Boom. That was a mine.'); }
    root.addEventListener('click', event => {
      if (event.target.closest('[data-mode]')) { flagMode = !flagMode; return draw(); }
      const cell = event.target.closest('[data-i]');
      if (cell) hit(Number(cell.dataset.i), flagMode);
    });
    root.addEventListener('contextmenu', event => {
      const cell = event.target.closest('[data-i]');
      if (cell) { event.preventDefault(); hit(Number(cell.dataset.i), true); }
    });
    let press = null;
    root.addEventListener('pointerdown', event => {
      const cell = event.target.closest('[data-i]');
      if (!cell || event.pointerType === 'mouse') return;
      press = setTimeout(() => { press = 'done'; hit(Number(cell.dataset.i), true); }, 450);
    });
    const cancel = event => { if (press === 'done') { event?.preventDefault?.(); } else clearTimeout(press); };
    root.addEventListener('pointerup', cancel);
    root.addEventListener('pointercancel', cancel);
    root.addEventListener('click', event => { if (press === 'done') { event.stopImmediatePropagation(); press = null; } }, true);
    draw();
    return () => t.stop();
  }
};
