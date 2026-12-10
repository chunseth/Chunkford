import { dieFace, tumble } from './util.js';

const roll = () => 1 + Math.floor(Math.random() * 6);
// Can some of these tiles add up to target?
const canMake = (tiles, target) => {
  const go = (i, left) => left === 0 || (i < tiles.length && left > 0 && (go(i + 1, left - tiles[i]) || go(i + 1, left)));
  return go(0, target);
};

export default {
  id: 'shut-the-box',
  name: 'Shut the Box',
  icon: '📦',
  blurb: 'Flip all nine tiles',
  better: 'low',
  format: v => (v === 0 ? 'shut!' : `${v} left`),
  rules: [
    'Tiles 1 to 9 start open. Roll two dice.',
    'Flip down any open tiles that add up to the roll, like 8 = 5 + 3, or just the 8.',
    'Once the open tiles add up to 6 or less, you roll one die.',
    'When no tiles can make the roll, the game ends. Your score is the open tiles added up, so lower is better.',
    'Flip every tile and you shut the box: a perfect 0.'
  ],
  start(root, api) {
    let open = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    let dice = [];
    let picked = new Set();
    let over = false;
    let throwing = false;
    const sum = list => list.reduce((a, b) => a + b, 0);
    const target = () => sum(dice);
    function draw() {
      const p = sum([...picked]);
      root.innerHTML = `<div class="stb-tiles">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => {
          const up = open.includes(n);
          return `<button type="button" class="stb-tile ${up ? '' : 'down'} ${picked.has(n) ? 'picked' : ''}" data-tile="${n}" ${up && dice.length && !over ? '' : 'disabled'} aria-pressed="${picked.has(n)}">${n}</button>`;
        }).join('')}</div>
        <div class="wg-dice">${dice.map((d, i) => dieFace(d, '', throwing ? i : undefined)).join('')}</div>
        <div class="wg-actions">${over ? '' : dice.length
          ? `<button type="button" class="button primary" data-flip ${p === target() ? '' : 'disabled'}>Flip ${picked.size ? [...picked].sort((a, b) => a - b).join(' + ') : ''}${picked.size ? ` = ${p}` : 'tiles'}</button>`
          : `<button type="button" class="button primary" data-roll>Roll ${sum(open) <= 6 ? 'one die' : 'two dice'}</button>`}</div>`;
      if (!over) api.status(dice.length ? `Make ${target()} from the open tiles.` : `${sum(open)} still open.`);
    }
    root.addEventListener('click', event => {
      if (over) return;
      if (event.target.closest('[data-roll]')) {
        dice = sum(open) <= 6 ? [roll()] : [roll(), roll()];
        picked = new Set();
        throwing = true;
        draw();
        throwing = false;
        tumble(root);
        if (!canMake(open, target())) {
          over = true;
          const left = sum(open);
          throwing = true;
          draw();
          throwing = false;
          api.finish(left, `No tiles make ${target()}. You finished with ${left} open.`);
        }
        return;
      }
      const tile = event.target.closest('[data-tile]');
      if (tile) { const n = Number(tile.dataset.tile); picked.has(n) ? picked.delete(n) : picked.add(n); return draw(); }
      if (event.target.closest('[data-flip]') && sum([...picked]) === target()) {
        open = open.filter(n => !picked.has(n));
        dice = []; picked = new Set();
        if (!open.length) { over = true; draw(); return api.finish(0, 'You shut the box!'); }
        draw();
      }
    });
    draw();
  }
};
