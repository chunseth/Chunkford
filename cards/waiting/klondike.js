import { shuffle, timer, clock } from './util.js';

// Klondike, draw 3. Cards are strings like 'H12' (suit then rank 1–13).
const SUITS = ['S', 'H', 'D', 'C'];
const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const NAME = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
const suit = c => c[0];
const rank = c => Number(c.slice(1));
const red = c => suit(c) === 'H' || suit(c) === 'D';
const label = c => `${NAME[rank(c)] || rank(c)}${SYM[suit(c)]}`;

export default {
  id: 'klondike',
  name: 'Klondike',
  icon: '🂡',
  blurb: 'Classic solitaire, draw 3',
  better: 'low',
  format: clock,
  rules: [
    'Build four piles in the top right, one per suit, from Ace up to King.',
    'In the seven columns, stack cards down in alternating colors, like a black 9 on a red 10. You can move a run of face-up cards together.',
    'Only a King (or a run starting with one) can go in an empty column.',
    'Tap the deck to turn over three cards. Only the top one can be played. When the deck runs out, tap it to start again.',
    'Tap a card to pick it up, then tap where it goes. Tap a picked card again to send it to the suit piles.'
  ],
  start(root, api) {
    const deck = shuffle(SUITS.flatMap(s => Array.from({ length: 13 }, (_, i) => `${s}${i + 1}`)));
    const cols = Array.from({ length: 7 }, (_, i) => ({ down: deck.splice(0, i), up: deck.splice(0, 1) }));
    let stock = deck;
    let waste = [];
    const found = { S: [], H: [], D: [], C: [] };
    let sel = null; // { from: 'waste' | 'found' | col index, index }
    let moves = 0;
    let won = false;
    const clockTimer = timer(api, 'Time ');

    const toFoundation = c => { const f = found[suit(c)]; return rank(c) === f.length + 1; };
    const toColumn = (c, col) => {
      const top = cols[col].up.at(-1);
      if (!top) return !cols[col].down.length && rank(c) === 13;
      return red(top) !== red(c) && rank(top) === rank(c) + 1;
    };
    const picked = () => {
      if (!sel) return [];
      if (sel.from === 'waste') return waste.length ? [waste.at(-1)] : [];
      if (sel.from === 'found') return found[sel.suit].length ? [found[sel.suit].at(-1)] : [];
      return cols[sel.from].up.slice(sel.index);
    };
    function take() {
      if (sel.from === 'waste') waste.pop();
      else if (sel.from === 'found') found[sel.suit].pop();
      else {
        const col = cols[sel.from];
        col.up.splice(sel.index);
        if (!col.up.length && col.down.length) col.up.push(col.down.pop());
      }
    }
    function moveTo(dest) {
      const cards = picked();
      if (!cards.length) return false;
      if (dest === 'found') {
        if (cards.length !== 1 || !toFoundation(cards[0])) return false;
        take(); found[suit(cards[0])].push(cards[0]);
      } else {
        if (sel.from === dest || !toColumn(cards[0], dest)) return false;
        take(); cols[dest].up.push(...cards);
      }
      moves += 1; sel = null; clockTimer.start();
      return true;
    }
    const cardHTML = (c, attrs = '', cls = '') => `<button type="button" class="kc ${red(c) ? 'red' : ''} ${cls}" ${attrs} aria-label="${label(c)}"><span>${label(c)}</span><b>${SYM[suit(c)]}</b></button>`;
    function draw() {
      const isSel = (from, i) => sel && sel.from === from && (i === undefined || i >= sel.index);
      const done = !stock.length && !waste.length && cols.every(c => !c.down.length);
      root.innerHTML = `<div class="kl">
        <div class="kl-top">
          <button type="button" class="kc back ${stock.length ? '' : 'empty'}" data-stock aria-label="${stock.length ? `Deck, ${stock.length} cards. Turn three` : 'Start the deck again'}">${stock.length ? '' : '↻'}</button>
          <div class="kl-waste">${waste.slice(-3).map((c, i, arr) => (i === arr.length - 1 ? cardHTML(c, 'data-waste', isSel('waste') ? 'sel' : '') : `<span class="kc under ${red(c) ? 'red' : ''}"><span>${label(c)}</span></span>`)).join('') || '<span class="kc slot"></span>'}</div>
          <span class="kl-gap"></span>
          ${SUITS.map(s => (found[s].length ? cardHTML(found[s].at(-1), `data-found="${s}"`, sel?.from === 'found' && sel.suit === s ? 'sel' : '') : `<button type="button" class="kc slot" data-found="${s}" aria-label="${SYM[s]} pile">${SYM[s]}</button>`)).join('')}
        </div>
        <div class="kl-cols">${cols.map((col, ci) => `<div class="kl-col" data-col="${ci}">
          ${col.down.map(() => '<span class="kc back down"></span>').join('')}
          ${col.up.map((c, i) => cardHTML(c, `data-col="${ci}" data-i="${i}"`, isSel(ci, i) ? 'sel' : '')).join('')}
          ${!col.down.length && !col.up.length ? `<button type="button" class="kc slot" data-col="${ci}" aria-label="Empty column"></button>` : ''}
        </div>`).join('')}</div>
        ${done && !won ? '<div class="wg-actions"><button type="button" class="button primary" data-auto>Finish</button></div>' : ''}
      </div>`;
      if (!clockTimer.running && !won) api.status(`Moves ${moves}`);
    }
    function checkWin() {
      if (Object.values(found).every(f => f.length === 13)) {
        won = true;
        const ms = clockTimer.stop();
        draw();
        api.finish(ms, `Solved in ${clock(ms)} and ${moves} moves.`);
        return true;
      }
      return false;
    }
    root.addEventListener('click', event => {
      if (won) return;
      const t = event.target;
      if (t.closest('[data-auto]')) {
        let moved = true;
        while (moved) {
          moved = false;
          for (let ci = 0; ci < 7; ci++) {
            const c = cols[ci].up.at(-1);
            if (c && toFoundation(c)) { sel = { from: ci, index: cols[ci].up.length - 1 }; moveTo('found'); moved = true; }
          }
        }
        draw(); checkWin(); return;
      }
      if (t.closest('[data-stock]')) {
        sel = null;
        if (stock.length) waste.push(...stock.splice(-3).reverse());
        else { stock = waste.reverse(); waste = []; }
        moves += 1; clockTimer.start();
        return draw();
      }
      const waste_ = t.closest('[data-waste]');
      const foundEl = t.closest('[data-found]');
      const colEl = t.closest('[data-col]');
      if (sel) {
        // Tapping the picked card again sends it to the suit piles.
        const same = (waste_ && sel.from === 'waste') || (colEl?.dataset.i !== undefined && sel.from === Number(colEl.dataset.col) && Number(colEl.dataset.i) === sel.index);
        if (same) { if (!moveTo('found')) sel = null; draw(); checkWin(); return; }
        if (foundEl && sel.from !== 'found') { if (!moveTo('found')) { sel = null; } draw(); checkWin(); return; }
        if (colEl) {
          const dest = Number(colEl.dataset.col);
          if (moveTo(dest)) { draw(); return; }
          if (sel.from === dest) { sel = null; return draw(); }
        }
        sel = null;
      }
      if (waste_) sel = { from: 'waste' };
      else if (foundEl && found[foundEl.dataset.found].length) sel = { from: 'found', suit: foundEl.dataset.found };
      else if (colEl?.dataset.i !== undefined) sel = { from: Number(colEl.dataset.col), index: Number(colEl.dataset.i) };
      draw();
    });
    draw();
    return () => clockTimer.stop();
  }
};
