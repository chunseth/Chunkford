// Waiting games: short solo games to play in the lobby or while watching a table.
// Each game module exports { id, name, icon, blurb, rules, better, format, start(root, api) }.
// start draws the game into root and returns an optional cleanup function.
import yacht from './yacht.js';
import shutTheBox from './shut-the-box.js';
import klondike from './klondike.js';
import lightsOut from './lights-out.js';
import codeBreaker from './code-breaker.js';
import minesweeper from './minesweeper.js';
import nonogram from './nonogram.js';
import sudoku from './sudoku.js';
import logicGrid from './logic-grid.js';

export const WAITING = [yacht, shutTheBox, klondike, logicGrid, lightsOut, codeBreaker, minesweeper, nonogram, sudoku];
// Everyone has these. Minesweeper, Picture puzzles and Sudoku come from the store (profile.owned.waiting).
export const FREE_WAITING = ['yacht', 'shut-the-box', 'klondike', 'logic-grid', 'lights-out', 'code-breaker'];

const KEY = 'chunkford.cards.waiting.v1';
const today = () => new Date().toLocaleDateString('en-CA');
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function loadRecords() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
const beats = (game, a, b) => b === undefined || (game.better === 'high' ? a > b : a < b);

// Saves a finished game's result. Returns which records it set.
export function record(game, value) {
  const all = loadRecords();
  const r = all[game.id] ||= {};
  const day = today();
  if (r.day !== day) { r.day = day; r.today = undefined; }
  const best = beats(game, value, r.best);
  const bestToday = beats(game, value, r.today);
  if (best) r.best = value;
  if (bestToday) r.today = value;
  r.played = (r.played || 0) + 1;
  localStorage.setItem(KEY, JSON.stringify(all));
  return { best, bestToday };
}

export function records(game) {
  const r = loadRecords()[game.id] || {};
  return { best: r.best, today: r.day === today() ? r.today : undefined, played: r.played || 0 };
}

let dialog;
let cleanup = null;
let opts = {};

function owned(id) { return FREE_WAITING.includes(id) || (opts.owned?.() || []).includes(id); }

function showList() {
  cleanup?.(); cleanup = null;
  dialog.querySelector('.wg-title').textContent = 'Play while you wait';
  dialog.querySelector('.wg-back').hidden = true;
  dialog.querySelector('.wg-new').hidden = true;
  dialog.querySelector('.wg-help').hidden = true;
  const body = dialog.querySelector('.wg-body');
  body.className = 'wg-body';
  body.innerHTML = `<p class="hint">Quick solo games. They close on their own when your next game starts.</p>
    <ul class="wg-list">${WAITING.map(g => {
      const have = owned(g.id);
      const rec = records(g);
      const best = rec.today !== undefined ? `Today: ${g.format(rec.today)}` : rec.best !== undefined ? `Best: ${g.format(rec.best)}` : g.blurb;
      return `<li><button type="button" class="wg-tile ${have ? '' : 'locked'}" data-wg="${g.id}">
        <span class="wg-icon" aria-hidden="true">${g.icon}</span>
        <span class="wg-name">${esc(g.name)}</span>
        <span class="wg-sub">${have ? esc(best) : `🔒 Unlock for ${opts.price?.(g.id) ?? 25} chips`}</span>
      </button></li>`;
    }).join('')}</ul>`;
}

// A store game you don't own yet: buy it here with chips.
function showBuy(game, note = '') {
  const price = opts.price?.(game.id) ?? 25;
  const chips = opts.chips?.() ?? 0;
  const body = dialog.querySelector('.wg-body');
  dialog.querySelector('.wg-title').textContent = game.name;
  dialog.querySelector('.wg-back').hidden = false;
  dialog.querySelector('.wg-new').hidden = true;
  dialog.querySelector('.wg-help').hidden = true;
  body.className = 'wg-body';
  body.innerHTML = `<div class="wg-buy">
      <span class="wg-icon big" aria-hidden="true">${game.icon}</span>
      <p>${esc(game.blurb)}. Unlock it for good for <b>${price} chips</b>.</p>
      <p class="hint">You have ${chips} chips.${chips < price ? ' Claim daily chips or win games to earn more.' : ''}</p>
      ${note ? `<p class="wg-note" role="alert">${esc(note)}</p>` : ''}
      <button type="button" class="button primary" data-buy="${game.id}" ${chips < price ? 'disabled' : ''}>Unlock for ${price} chips</button>
    </div>`;
}

function showGame(game) {
  if (!owned(game.id)) return showBuy(game);
  cleanup?.();
  dialog.querySelector('.wg-title').textContent = game.name;
  dialog.querySelector('.wg-back').hidden = false;
  dialog.querySelector('.wg-new').hidden = false;
  dialog.querySelector('.wg-help').hidden = false;
  const body = dialog.querySelector('.wg-body');
  body.className = `wg-body wg-${game.id}`;
  body.innerHTML = '<div class="wg-game"></div><p class="wg-status" aria-live="polite"></p>';
  const root = body.querySelector('.wg-game');
  const status = body.querySelector('.wg-status');
  const recordLine = () => {
    const rec = records(game);
    return [rec.today !== undefined && `Best today ${game.format(rec.today)}`, rec.best !== undefined && `Best ever ${game.format(rec.best)}`].filter(Boolean).join(' · ');
  };
  status.textContent = recordLine();
  const api = {
    status(text) { status.textContent = text; },
    finish(value, text) {
      const set = value === null ? {} : record(game, value);
      const tag = set.best ? ' New best!' : set.bestToday ? ' Best today!' : '';
      status.innerHTML = `<b>${esc(text)}${tag}</b> <button type="button" class="quiet wg-again">Play again</button>`;
    }
  };
  dialog.dataset.game = game.id;
  cleanup = game.start(root, api) || null;
}

function ensureDialog() {
  if (dialog) return;
  dialog = document.createElement('dialog');
  dialog.className = 'waiting-dialog';
  dialog.setAttribute('aria-labelledby', 'wg-title');
  dialog.innerHTML = `<div class="dialog-inner">
      <div class="wg-bar">
        <button type="button" class="quiet wg-back" aria-label="All waiting games">‹ Games</button>
        <h2 class="wg-title" id="wg-title"></h2>
        <button type="button" class="quiet wg-help">How to play</button>
        <button type="button" class="quiet wg-new">New</button>
        <button type="button" class="wg-close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="wg-rules" hidden></div>
      <div class="wg-body"></div>
    </div>`;
  document.querySelector('.cr')?.appendChild(dialog) || document.body.appendChild(dialog);
  const current = () => WAITING.find(g => g.id === dialog.dataset.game);
  dialog.addEventListener('click', event => {
    const tile = event.target.closest('[data-wg]');
    if (tile) return showGame(WAITING.find(g => g.id === tile.dataset.wg));
    const buy = event.target.closest('[data-buy]');
    if (buy) {
      const game = WAITING.find(g => g.id === buy.dataset.buy);
      try { opts.buy(game.id); } catch (error) { return showBuy(game, error.message); }
      return showGame(game);
    }
    if (event.target.closest('.wg-back')) { dialog.querySelector('.wg-rules').hidden = true; delete dialog.dataset.game; return showList(); }
    if (event.target.closest('.wg-new, .wg-again')) return showGame(current());
    if (event.target.closest('.wg-close')) return closeWaiting();
    if (event.target.closest('.wg-help')) {
      const rules = dialog.querySelector('.wg-rules');
      rules.hidden = !rules.hidden;
      rules.innerHTML = `<ol>${current().rules.map(r => `<li>${r}</li>`).join('')}</ol>`;
    }
  });
  dialog.addEventListener('close', () => { cleanup?.(); cleanup = null; });
}

// owned(): the store's waiting games this player has. chips(), price(id) and buy(id) unlock the others;
// buy throws a message to show if it can't.
export function openWaiting(options = {}) {
  opts = options;
  ensureDialog();
  dialog.querySelector('.wg-rules').hidden = true;
  delete dialog.dataset.game;
  showList();
  if (!dialog.open) dialog.showModal();
}
export function closeWaiting() { if (dialog?.open) dialog.close(); }
export const waitingOpen = () => Boolean(dialog?.open);

