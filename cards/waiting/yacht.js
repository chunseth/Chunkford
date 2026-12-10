import { dieFace, tumble } from './util.js';

const CATS = [['ones', 'Ones'], ['twos', 'Twos'], ['threes', 'Threes'], ['fours', 'Fours'], ['fives', 'Fives'], ['sixes', 'Sixes'],
  ['choice', 'Choice'], ['fourKind', 'Four of a kind'], ['fullHouse', 'Full house'], ['smallStraight', 'Small straight'], ['bigStraight', 'Big straight'], ['yacht', 'Yacht']];

export function scoreFor(cat, dice) {
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dice) c[d] += 1;
  const sum = dice.reduce((a, b) => a + b, 0);
  const face = CATS.findIndex(x => x[0] === cat) + 1;
  if (face <= 6) return c[face] * face;
  const has = run => run.every(f => c[f]);
  if (cat === 'choice') return sum;
  if (cat === 'fourKind') { const f = c.findIndex(n => n >= 4); return f > 0 ? f * 4 : 0; }
  if (cat === 'fullHouse') return c.includes(3) && c.includes(2) ? sum : 0;
  if (cat === 'smallStraight') return has([1, 2, 3, 4]) || has([2, 3, 4, 5]) || has([3, 4, 5, 6]) ? 15 : 0;
  if (cat === 'bigStraight') return has([1, 2, 3, 4, 5]) || has([2, 3, 4, 5, 6]) ? 30 : 0;
  return c.includes(5) ? 50 : 0;
}

const roll = () => 1 + Math.floor(Math.random() * 6);

export default {
  id: 'yacht',
  name: 'Solo Yacht',
  icon: '⛵',
  blurb: '12 turns, beat your best',
  better: 'high',
  format: v => `${v} pts`,
  rules: [
    'Roll five dice up to three times a turn. Tap dice to hold them between rolls.',
    'Score the roll in one empty box. After 12 turns the card is full.',
    'Ones to Sixes score that face. 63 or more across them adds a 35 bonus.',
    'Choice is the total. Four of a kind scores those four dice. Full house scores all five.',
    'Small straight 15, big straight 30, Yacht (five of a kind) 50.'
  ],
  start(root, api) {
    const card = {};
    let dice = [0, 0, 0, 0, 0];
    let held = new Set();
    let rollsLeft = 3;
    let justRolled = new Set();
    const upper = () => CATS.slice(0, 6).reduce((s, [c]) => s + (card[c] ?? 0), 0);
    const total = () => CATS.reduce((s, [c]) => s + (card[c] ?? 0), 0) + (upper() >= 63 ? 35 : 0);
    const turn = () => Object.keys(card).length + 1;
    function draw() {
      const rolled = rollsLeft < 3;
      const cell = ([cat, label]) => {
        const has = card[cat] !== undefined;
        const preview = rolled && !has ? scoreFor(cat, dice) : null;
        const inner = `<span>${label}</span><b>${has ? card[cat] : preview ?? ''}</b>`;
        return preview !== null
          ? `<button type="button" class="ycell open ${preview ? '' : 'zero'}" data-cat="${cat}" aria-label="Score ${preview} in ${label}">${inner}</button>`
          : `<div class="ycell ${has ? 'filled' : ''}">${inner}</div>`;
      };
      root.innerHTML = `<div class="ycard">
          <div class="ycol">${CATS.slice(0, 6).map(cell).join('')}<div class="ycell bonus"><span>Bonus (63+)</span><b>${upper() >= 63 ? 35 : `${upper()}/63`}</b></div></div>
          <div class="ycol">${CATS.slice(6).map(cell).join('')}<div class="ycell total"><span>Total</span><b>${total()}</b></div></div>
        </div>
        <div class="wg-dice">${rolled ? dice.map((d, i) => `<button type="button" class="wdie-btn" data-die="${i}" aria-pressed="${held.has(i)}" ${rollsLeft ? '' : 'disabled'}>${dieFace(d, held.has(i) ? 'held' : '', justRolled.has(i) ? [...justRolled].indexOf(i) : undefined)}</button>`).join('') : '<p class="hint">Roll to start your turn.</p>'}</div>
        <div class="wg-actions">${turn() <= 12 ? `<button type="button" class="button primary" data-roll ${rollsLeft ? '' : 'disabled'}>${rolled ? `Roll ${5 - held.size}` : 'Roll'} (${rollsLeft} left)</button>` : ''}</div>`;
      if (turn() <= 12) api.status(`Turn ${turn()} of 12 · ${total()} pts`);
    }
    root.addEventListener('click', event => {
      const die = event.target.closest('[data-die]');
      if (die && rollsLeft) { const i = Number(die.dataset.die); held.has(i) ? held.delete(i) : held.add(i); return draw(); }
      if (event.target.closest('[data-roll]') && rollsLeft) {
        justRolled = new Set(dice.map((_, i) => i).filter(i => !(held.has(i) && rollsLeft < 3)));
        dice = dice.map((d, i) => (held.has(i) && rollsLeft < 3 ? d : roll()));
        rollsLeft -= 1;
        draw();
        justRolled = new Set();
        return tumble(root);
      }
      const cell = event.target.closest('[data-cat]');
      if (cell) {
        card[cell.dataset.cat] = scoreFor(cell.dataset.cat, dice);
        held = new Set(); rollsLeft = 3; dice = [0, 0, 0, 0, 0];
        draw();
        if (turn() > 12) api.finish(total(), `Final score: ${total()}.`);
      }
    });
    draw();
  }
};
