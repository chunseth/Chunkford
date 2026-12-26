import { timer, clock } from './util.js';

const levels = [
  { id: 'easy', name: 'Easy', cols: 9, rows: 9, mines: 10 },
  { id: 'medium', name: 'Medium', cols: 16, rows: 16, mines: 40 },
  { id: 'hard', name: 'Hard', cols: 30, rows: 16, mines: 99 },
  { id: 'very-hard', name: 'Very hard', cols: 30, rows: 24, mines: 160 }
];
const flag = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21h12M12 21V4" stroke="currentColor" stroke-width="2"/><path d="M12 3v12L3 9Z" fill="currentColor"/></svg>';
const mine = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="7" fill="currentColor"/><circle cx="10" cy="10" r="2" fill="var(--ms-cell-bg)"/></svg>';

export default {
  id: 'minesweeper',
  name: 'Minesweeper',
  icon: '💣',
  blurb: 'Four board difficulties',
  better: 'low',
  format: clock,
  levels,
  rules: [
    'Tap a square to reveal it. Your first tap and the squares around it are safe.',
    'Touch and hold a square to place or remove a flag. On desktop, right-click or press F.',
    'A number tells you how many mines touch that square. Tap the number once that many neighbors are flagged to open the others.',
    'Reveal every safe square to win. Swipe to move around larger boards, or use the arrow keys.'
  ],
  start(root, api) {
    const { cols, rows, mines: totalMines } = api.level;
    const size = cols * rows;
    let mines = null;
    const opened = new Set();
    const flags = new Set();
    let over = false;
    let focused = 0;

    function neighbors(i) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const nearby = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const r = row + dr;
        const c = col + dc;
        if ((dr || dc) && r >= 0 && r < rows && c >= 0 && c < cols) nearby.push(r * cols + c);
      }
      return nearby;
    }
    const nearby = Array.from({ length: size }, (_, i) => neighbors(i));
    const count = i => nearby[i].filter(j => mines.has(j)).length;

    root.innerHTML = `<div class="ms-panel">
      <div class="ms-levels" role="group" aria-label="Difficulty">${levels.map(level => `<button type="button" data-ms-level="${level.id}" aria-pressed="${level.id === api.level.id}">${level.name}</button>`).join('')}</div>
      <p class="ms-hint">Tap to reveal. Hold or right-click to flag.</p>
      <div class="ms-hud"><span>Mines left <b class="ms-count">${totalMines}</b></span><span>${cols} × ${rows}</span><span>Time <b class="ms-time">0:00</b></span></div>
      <div class="ms-scroll"><div class="ms-grid ${api.level.id}" style="--w:${cols}" role="group" aria-label="${api.level.name} Minesweeper board">${Array.from({ length: size }, (_, i) => `<button type="button" class="ms-cell" data-i="${i}" tabindex="${i ? -1 : 0}" aria-keyshortcuts="F"></button>`).join('')}</div></div>
    </div>`;
    const grid = root.querySelector('.ms-grid');
    const cells = [...grid.children];
    const counter = root.querySelector('.ms-count');
    const time = root.querySelector('.ms-time');
    const t = timer({ status: text => { time.textContent = text; } });
    let press = null;
    let suppressClick = null;

    function draw(boom = null) {
      counter.textContent = totalMines - flags.size;
      for (let i = 0; i < size; i++) {
        const isMine = mines?.has(i);
        const isOpen = opened.has(i);
        const flagged = flags.has(i);
        const number = isOpen ? count(i) : 0;
        let state = 'hidden';
        if (i === boom) state = 'detonated';
        else if (boom !== null && flagged && !isMine) state = 'incorrect';
        else if (flagged || (over && boom === null && isMine)) state = 'flagged';
        else if (over && isMine) state = 'mine';
        else if (isOpen) state = number ? `n${number}` : 'empty';
        const cell = cells[i];
        if (cell.dataset.state === state) continue;
        cell.dataset.state = state;
        cell.classList.toggle('open', isOpen || state === 'mine' || state === 'detonated');
        cell.innerHTML = { flagged: flag, mine, detonated: mine, incorrect: flag }[state] ?? (number || '');
        const label = { detonated: 'detonated mine', incorrect: 'incorrect flag' }[state] ?? (number ? `${number} nearby mines` : state);
        cell.setAttribute('aria-label', `Row ${Math.floor(i / cols) + 1}, column ${i % cols + 1}: ${label}`);
      }
    }

    function place(first) {
      mines = new Set();
      const safe = new Set([first, ...nearby[first]]);
      while (mines.size < totalMines) {
        const i = Math.floor(Math.random() * size);
        if (!safe.has(i)) mines.add(i);
      }
    }

    function reveal(i) {
      const stack = [i];
      while (stack.length) {
        const j = stack.pop();
        if (opened.has(j) || flags.has(j)) continue;
        opened.add(j);
        if (count(j) === 0) stack.push(...nearby[j]);
      }
    }

    function end(boom = null) {
      over = true;
      const ms = t.stop();
      time.textContent = clock(ms);
      if (boom === null) for (const i of mines) flags.add(i);
      draw(boom);
      if (boom === null) api.finish(ms, `Cleared in ${clock(ms)}!`);
      else api.finish(null, 'Boom. That was a mine.');
    }

    function hit(i, mark = false) {
      if (over) return;
      if (mark) {
        if (opened.has(i)) return;
        if (!flags.delete(i)) flags.add(i);
        return draw();
      }
      if (flags.has(i)) return;
      if (!mines) { place(i); t.start(); }
      let targets = [i];
      if (opened.has(i)) {
        const number = count(i);
        if (!number || nearby[i].filter(j => flags.has(j)).length !== number) return;
        targets = nearby[i].filter(j => !flags.has(j));
      }
      for (const j of targets) {
        if (mines.has(j)) return end(j);
        reveal(j);
      }
      if (opened.size === size - totalMines) return end();
      draw();
    }

    const cellAt = event => event.target.closest('[data-i]');
    function clearPress() {
      clearTimeout(press?.timer);
      press = null;
    }
    grid.addEventListener('pointerdown', event => {
      if (!event.isPrimary) { clearPress(); return; }
      clearPress();
      suppressClick = null;
      const cell = cellAt(event);
      if (!cell || event.pointerType === 'mouse' || event.button !== 0 || over) return;
      const i = Number(cell.dataset.i);
      if (opened.has(i)) return;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, timer: setTimeout(() => {
        suppressClick = cell;
        hit(i, true);
      }, 450) };
    });
    grid.addEventListener('pointermove', event => {
      if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 9) clearPress();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) {
      grid.addEventListener(type, event => { if (press?.id === event.pointerId) clearPress(); });
    }
    grid.addEventListener('click', event => {
      const cell = cellAt(event);
      if (!cell) return;
      if (event.detail && suppressClick === cell) { suppressClick = null; return; }
      hit(Number(cell.dataset.i));
    });
    grid.addEventListener('contextmenu', event => {
      const cell = cellAt(event);
      if (!cell) return;
      event.preventDefault();
      if (!press && event.pointerType !== 'touch' && event.pointerType !== 'pen' && suppressClick !== cell) hit(Number(cell.dataset.i), true);
    });
    grid.addEventListener('focusin', event => {
      const cell = cellAt(event);
      if (!cell) return;
      cells[focused].tabIndex = -1;
      focused = Number(cell.dataset.i);
      cell.tabIndex = 0;
    });
    grid.addEventListener('keydown', event => {
      const i = Number(cellAt(event)?.dataset.i);
      if (Number.isNaN(i)) return;
      const key = event.key.toLowerCase();
      if (key === 'f') {
        event.preventDefault();
        if (!event.repeat) hit(i, true);
        return;
      }
      const next = {
        arrowleft: i % cols > 0 ? i - 1 : i,
        arrowright: i % cols < cols - 1 ? i + 1 : i,
        arrowup: i >= cols ? i - cols : i,
        arrowdown: i < size - cols ? i + cols : i
      }[key];
      if (next !== undefined) { event.preventDefault(); cells[next].focus(); }
    });
    root.querySelector('.ms-levels').addEventListener('click', event => {
      const level = event.target.closest('[data-ms-level]');
      if (level && level.dataset.msLevel !== api.level.id) api.changeLevel(level.dataset.msLevel);
    });
    draw();
    return () => { clearPress(); t.stop(); };
  }
};
