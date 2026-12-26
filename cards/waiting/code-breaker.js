const COLORS = [['r', 'Red', '#ff5d5d'], ['o', 'Orange', '#ff9a3c'], ['y', 'Yellow', '#ffd23f'], ['g', 'Green', '#3ddc84'], ['b', 'Blue', '#4ea8ff'], ['p', 'Purple', '#b07cff']];
const SLOTS = 4;
const TRIES = 8;

export function score(secret, guess) {
  let exact = 0; const s = []; const g = [];
  for (let i = 0; i < SLOTS; i++) { if (secret[i] === guess[i]) exact += 1; else { s.push(secret[i]); g.push(guess[i]); } }
  let near = 0;
  for (const c of g) { const k = s.indexOf(c); if (k >= 0) { near += 1; s.splice(k, 1); } }
  return { exact, near };
}

export default {
  id: 'code-breaker',
  name: 'Code Breaker',
  icon: '🔐',
  blurb: 'Crack 4 colors in 8 guesses',
  better: 'low',
  format: v => `${v} guess${v === 1 ? '' : 'es'}`,
  rules: [
    'A secret code of 4 colors is hidden. Colors can repeat.',
    'Tap colors to fill a guess, then press Guess.',
    'A filled dot ● means a right color in the right spot. A ring ○ means a right color in the wrong spot.',
    'Crack the code within 8 guesses.'
  ],
  start(root, api) {
    const secret = Array.from({ length: SLOTS }, () => COLORS[Math.floor(Math.random() * COLORS.length)][0]);
    const rows = [];
    let current = [];
    let over = false;
    const peg = c => { const col = COLORS.find(x => x[0] === c); return `<span class="cb-peg" style="--c:${col[2]}" role="img" aria-label="${col[1]}"></span>`; };
    function draw() {
      const line = (guess, fb) => `<li class="cb-row${fb ? '' : ' current'}">${Array.from({ length: SLOTS }, (_, i) => (guess[i] ? peg(guess[i]) : '<span class="cb-peg cb-slot" aria-hidden="true"></span>')).join('')}
        <span class="cb-fb" aria-label="${fb ? `${fb.exact} right spot, ${fb.near} wrong spot` : ''}">${fb ? '●'.repeat(fb.exact) + '○'.repeat(fb.near) : ''}</span></li>`;
      root.innerHTML = `<ol class="cb-board">${rows.map(r => line(r.guess, r.fb)).join('')}${!over ? line(current, null) : ''}</ol>
        ${over ? `<p class="cb-secret">Code: ${secret.map(peg).join('')}</p>` : `<div class="cb-pick">${COLORS.map(([c, name, hex]) => `<button type="button" class="cb-color" data-color="${c}" style="--c:${hex}" aria-label="${name}"></button>`).join('')}</div>
        <div class="wg-actions"><button type="button" class="button ghost" data-undo ${current.length ? '' : 'disabled'}>Undo</button><button type="button" class="button primary" data-guess ${current.length === SLOTS ? '' : 'disabled'}>Guess</button></div>`}`;
      if (!over) api.status(`Guess ${rows.length + 1} of ${TRIES}`);
    }
    root.addEventListener('click', event => {
      if (over) return;
      const color = event.target.closest('[data-color]');
      if (color && current.length < SLOTS) { current.push(color.dataset.color); return draw(); }
      if (event.target.closest('[data-undo]')) { current.pop(); return draw(); }
      if (event.target.closest('[data-guess]') && current.length === SLOTS) {
        const fb = score(secret, current);
        rows.push({ guess: current, fb });
        current = [];
        if (fb.exact === SLOTS) { over = true; draw(); return api.finish(rows.length, `Cracked in ${rows.length} guess${rows.length === 1 ? '' : 'es'}!`); }
        if (rows.length >= TRIES) { over = true; draw(); return api.finish(null, 'Out of guesses. Here’s the code.'); }
        draw();
      }
    });
    draw();
  }
};
