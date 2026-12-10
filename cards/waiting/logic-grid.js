import { timer, clock, shuffle } from './util.js';

// Game Night: a 4-person logic puzzle. Four friends each have one game, one snack and one seat.
// The clues are picked so exactly one answer fits, and reasoning from them alone finds it.
const PEOPLE = ['Ava', 'Ben', 'Cleo', 'Dev'];
const CATS = [
  { id: 'game', label: 'Game', items: ['Chunk', 'Spades', 'Yacht', 'Farkle'] },
  { id: 'snack', label: 'Snack', items: ['Popcorn', 'Pretzels', 'Nachos', 'Cookies'] },
  { id: 'seat', label: 'Seat', items: ['1', '2', '3', '4'] }
];
const SNACK_WORD = { Popcorn: 'popcorn', Pretzels: 'pretzels', Nachos: 'nachos', Cookies: 'cookies' };

// Every possible answer: for each category, which item each person has (index lists).
const PERMS = (() => {
  const out = [];
  const go = (rest, acc) => { if (!rest.length) out.push(acc); rest.forEach((x, i) => go([...rest.slice(0, i), ...rest.slice(i + 1)], [...acc, x])); };
  go([0, 1, 2, 3], []);
  return out;
})();
const ALL = PERMS.flatMap(a => PERMS.flatMap(b => PERMS.map(c => [a, b, c])));

// A "thing" is a person or an item: { cat: -1 for people, else category index; i }.
const owner = (sol, t) => (t.cat < 0 ? t.i : sol[t.cat].indexOf(t.i));
const seatOf = (sol, t) => sol[2][owner(sol, t)];
const CHECKS = {
  same: (sol, c) => owner(sol, c.a) === owner(sol, c.b),
  not: (sol, c) => owner(sol, c.a) !== owner(sol, c.b),
  nextTo: (sol, c) => Math.abs(seatOf(sol, c.a) - seatOf(sol, c.b)) === 1,
  leftOf: (sol, c) => seatOf(sol, c.a) < seatOf(sol, c.b)
};
const fits = (sol, clues) => clues.every(c => CHECKS[c.type](sol, c));

function phrase(t) {
  if (t.cat < 0) return PEOPLE[t.i];
  const item = CATS[t.cat].items[t.i];
  if (t.cat === 0) return `the ${item} fan`;
  if (t.cat === 1) return `the one with ${SNACK_WORD[item]}`;
  return `whoever is in seat ${item}`;
}
const cap = s => s[0].toUpperCase() + s.slice(1);
function clueText(c) {
  const a = phrase(c.a); const b = phrase(c.b);
  if (c.type === 'same') {
    if (c.a.cat < 0 && c.b.cat === 0) return `${a} plays ${CATS[0].items[c.b.i]}.`;
    if (c.a.cat < 0 && c.b.cat === 1) return `${a} brought ${SNACK_WORD[CATS[1].items[c.b.i]]}.`;
    if (c.a.cat < 0 && c.b.cat === 2) return `${a} sits in seat ${CATS[2].items[c.b.i]}.`;
    return `${cap(a)} is ${b}.`;
  }
  if (c.type === 'not') {
    if (c.a.cat < 0 && c.b.cat === 0) return `${a} doesn’t play ${CATS[0].items[c.b.i]}.`;
    if (c.a.cat < 0 && c.b.cat === 1) return `${a} didn’t bring ${SNACK_WORD[CATS[1].items[c.b.i]]}.`;
    if (c.a.cat < 0 && c.b.cat === 2) return `${a} isn’t in seat ${CATS[2].items[c.b.i]}.`;
    return `${cap(a)} isn’t ${b}.`;
  }
  if (c.type === 'nextTo') return `${cap(a)} sits right next to ${b}.`;
  return `${cap(a)} sits in a lower-numbered seat than ${b}.`;
}

function randomThing(cat) { return { cat, i: Math.floor(Math.random() * 4) }; }
function randomClue(sol) {
  // Clues about seats are only ever "next to" or "left of", never the seat number with a non-person.
  for (;;) {
    const type = ['same', 'not', 'not', 'nextTo', 'leftOf'][Math.floor(Math.random() * 5)];
    const ca = Math.random() < 0.6 ? -1 : Math.floor(Math.random() * 2);
    let cb = Math.floor(Math.random() * (type === 'same' || type === 'not' ? 3 : 2));
    if (ca >= 0 && cb === ca) cb = (cb + 1) % 2;
    const c = { type, a: randomThing(ca), b: randomThing(type === 'nextTo' || type === 'leftOf' ? (Math.random() < 0.5 ? -1 : cb) : cb) };
    if (c.a.cat === c.b.cat && c.a.i === c.b.i) continue;
    if ((type === 'same' || type === 'not') && ca >= 0 && c.b.cat === 2) continue;
    if (type === 'same' && Math.random() < 0.6) continue; // keep giveaway clues rare
    if (fits(sol, [c])) return c;
  }
}

export function makePuzzle() {
  for (;;) {
    const sol = [shuffle([0, 1, 2, 3]), shuffle([0, 1, 2, 3]), shuffle([0, 1, 2, 3])];
    const clues = [];
    let left = ALL;
    for (let k = 0; k < 40 && left.length > 1; k++) {
      const c = randomClue(sol);
      const next = left.filter(s => CHECKS[c.type](s, c));
      if (next.length < left.length) { clues.push(c); left = next; }
    }
    if (left.length !== 1) continue;
    // Drop clues the answer doesn't need.
    for (let k = clues.length - 1; k >= 0; k--) {
      const rest = clues.filter((_, j) => j !== k);
      if (ALL.filter(s => fits(s, rest)).length === 1) clues.splice(k, 1);
    }
    if (clues.length >= 5 && clues.length <= 9) return { sol, clues: shuffle(clues) };
  }
}

export default {
  id: 'logic-grid',
  name: 'Game Night',
  icon: '🕵️',
  blurb: 'Who plays what? A 4-person logic puzzle',
  better: 'low',
  format: clock,
  rules: [
    'Four friends each have one game, one snack and one seat (seats 1 to 4 in a row). No two share any of them.',
    'Use the clues to work out who has what. Every puzzle has exactly one answer, and the clues are enough to reach it.',
    'Pick each friend’s game, snack and seat from the menus. Tap a clue to cross it off once you’ve used it.',
    'Press Check when the table is full.'
  ],
  start(root, api) {
    const { sol, clues } = makePuzzle();
    const answer = PEOPLE.map(() => CATS.map(() => ''));
    const used = new Set();
    let done = false; let checks = 0;
    const t = timer(api, 'Time ');
    function draw(feedback = '') {
      root.innerHTML = `<div class="lg">
          <ol class="lg-clues">${clues.map((c, k) => `<li><button type="button" class="lg-clue ${used.has(k) ? 'used' : ''}" data-clue="${k}" aria-pressed="${used.has(k)}">${clueText(c)}</button></li>`).join('')}</ol>
          <table class="lg-table"><thead><tr><th scope="col"><span class="sr">Friend</span></th>${CATS.map(c => `<th scope="col">${c.label}</th>`).join('')}</tr></thead>
          <tbody>${PEOPLE.map((p, r) => `<tr><th scope="row">${p}</th>${CATS.map((cat, ci) => `<td><select data-r="${r}" data-c="${ci}" aria-label="${p}’s ${cat.label.toLowerCase()}" ${done ? 'disabled' : ''}>
              <option value="">–</option>${cat.items.map((item, i) => `<option value="${i}" ${answer[r][ci] === String(i) ? 'selected' : ''}>${ci === 2 ? `Seat ${item}` : item}</option>`).join('')}</select></td>`).join('')}</tr>`).join('')}</tbody></table>
          ${feedback ? `<p class="lg-feedback" role="alert">${feedback}</p>` : ''}
          ${done ? '' : `<div class="wg-actions"><button type="button" class="button primary" data-check ${answer.every(row => row.every(Boolean)) ? '' : 'disabled'}>Check</button></div>`}
        </div>`;
    }
    root.addEventListener('change', event => {
      const sel = event.target.closest('select[data-r]');
      if (!sel) return;
      t.start();
      const r = Number(sel.dataset.r); const c = Number(sel.dataset.c);
      // Picking an item another friend has moves it here.
      if (sel.value) answer.forEach((row, rr) => { if (rr !== r && row[c] === sel.value) row[c] = ''; });
      answer[r][c] = sel.value;
      draw();
      root.querySelector(`select[data-r="${r}"][data-c="${c}"]`)?.focus();
    });
    root.addEventListener('click', event => {
      const clue = event.target.closest('[data-clue]');
      if (clue) { const k = Number(clue.dataset.clue); used.has(k) ? used.delete(k) : used.add(k); return draw(); }
      if (event.target.closest('[data-check]') && !done) {
        checks += 1;
        const wrong = answer.reduce((n, row, r) => n + row.filter((v, c) => Number(v) !== sol[c][r]).length, 0);
        if (!wrong) { done = true; const ms = t.stop(); draw(); return api.finish(ms, `Solved in ${clock(ms)}${checks > 1 ? ` after ${checks} checks` : ''}!`); }
        draw(`${wrong} ${wrong === 1 ? 'pick is' : 'picks are'} wrong. Keep going.`);
      }
    });
    draw();
    api.status('Read the clues, then fill in the table.');
    return () => t.stop();
  }
};
