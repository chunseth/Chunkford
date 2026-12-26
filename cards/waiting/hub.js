// Solo games for the lobby and spectators. A game draws into root and may return a cleanup function.
import yacht from './yacht.js';
import shutTheBox from './shut-the-box.js';
import klondike from './klondike.js';
import lightsOut from './lights-out.js';
import codeBreaker from './code-breaker.js';
import minesweeper from './minesweeper.js';
import nonogram from './nonogram.js';
import sudoku from './sudoku.js';
import logicGrid from './logic-grid.js';
import { clock } from './util.js';
import { fetchSoloLeaderboard, submitSoloScore } from '../account.js';

export const WAITING = [yacht, shutTheBox, klondike, logicGrid, lightsOut, codeBreaker, minesweeper, nonogram, sudoku];
export const FREE_WAITING = ['yacht', 'shut-the-box', 'klondike', 'logic-grid', 'lights-out', 'code-breaker'];

const KEY = 'chunkford.cards.waiting.v1';
const today = () => new Date().toLocaleDateString('en-CA');
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const findGame = id => WAITING.find(game => game.id === id);
const defaultBoard = game => game.levels?.[0].id ?? 'standard';
const recordKey = (game, board) => board === defaultBoard(game) ? game.id : `${game.id}:${board}`;

function loadRecords() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
const beats = (game, a, b) => b === undefined || (game.better === 'high' ? a > b : a < b);

export function record(game, value, board = defaultBoard(game)) {
  const all = loadRecords();
  const r = all[recordKey(game, board)] ||= {};
  const day = today();
  if (r.day !== day) { r.day = day; r.today = undefined; }
  const best = beats(game, value, r.best);
  const bestToday = beats(game, value, r.today);
  if (best) r.best = value;
  if (bestToday) r.today = value;
  r.played = (r.played || 0) + 1;
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { return {}; }
  return { best, bestToday };
}

export function records(game, board = defaultBoard(game)) {
  const r = loadRecords()[recordKey(game, board)] || {};
  return { best: r.best, today: r.day === today() ? r.today : undefined, played: r.played || 0 };
}

let dialog;
let cleanup = null;
let activeGame = null;
let opts = {};
let leaderboardRequest = 0;
const selectedBoards = new Map();
const part = selector => dialog.querySelector(selector);
const boardFor = game => selectedBoards.get(game.id) ?? defaultBoard(game);
const owned = id => FREE_WAITING.includes(id) || (opts.owned?.() || []).includes(id);

function header(title, { back = false, playing = false, scores = false } = {}) {
  part('.wg-title').textContent = title;
  part('.wg-back').hidden = !back;
  part('.wg-tools').hidden = scores;
  part('.wg-help').hidden = !playing;
  part('.wg-new').hidden = !playing;
  part('.wg-leaderboard').textContent = activeGame ? 'Leaderboard' : 'Leaderboards';
}

function showList() {
  const previous = activeGame;
  cleanup?.(); cleanup = null;
  activeGame = null;
  part('.wg-rules').hidden = true;
  part('.wg-help').setAttribute('aria-expanded', 'false');
  header('Solo games');
  const body = part('.wg-body');
  body.className = 'wg-body';
  body.innerHTML = `<ul class="wg-list">${WAITING.map(game => {
      const have = owned(game.id);
      const board = boardFor(game);
      const rec = records(game, board);
      const level = game.levels?.find(level => level.id === board);
      const best = rec.today !== undefined ? `Today ${game.format(rec.today)}` : rec.best !== undefined ? `Best ${game.format(rec.best)}` : '';
      const description = best ? [level?.name, best].filter(Boolean).join(' · ') : game.blurb;
      return `<li><button type="button" class="wg-tile ${have ? '' : 'locked'}" data-wg="${game.id}">
        <span class="wg-icon" aria-hidden="true">${game.icon}</span>
        <span class="wg-name">${esc(game.name)}</span>
        <span class="wg-sub">${have ? esc(description) : `Unlock for ${opts.price?.(game.id) ?? 25} chips`}</span>
      </button></li>`;
    }).join('')}</ul>
    <p class="wg-menu-note">Solo games close automatically when your table game starts.</p>`;
  body.scrollTop = 0;
  if (previous) body.querySelector(`[data-wg="${previous.id}"]`)?.focus();
}

function showBuy(game, note = '') {
  const price = opts.price?.(game.id) ?? 25;
  const chips = opts.chips?.() ?? 0;
  const body = part('.wg-body');
  body.className = 'wg-body';
  body.innerHTML = `<div class="wg-buy">
      <span class="wg-icon big" aria-hidden="true">${game.icon}</span>
      <p>${esc(game.blurb)}. Unlock it for good for <b>${price} chips</b>.</p>
      <p class="hint">You have ${chips} chips.${chips < price ? ' Claim daily chips or win games to earn more.' : ''}</p>
      ${note ? `<p class="wg-note" role="alert">${esc(note)}</p>` : ''}
      <button type="button" class="button primary" data-buy="${game.id}" ${chips < price ? 'disabled' : ''}>Unlock for ${price} chips</button>
    </div>`;
  body.scrollTop = 0;
}

function showGame(game) {
  cleanup?.(); cleanup = null;
  activeGame = game;
  const playing = owned(game.id);
  if (part('.wg-scores').hidden) header(game.name, { back: true, playing });
  if (!playing) return showBuy(game);
  const body = part('.wg-body');
  body.className = `wg-body wg-${game.id}`;
  body.innerHTML = '<div class="wg-game"></div><p class="wg-status" aria-live="polite"></p><div class="wg-score-note" hidden></div>';
  body.scrollTop = 0;
  const root = body.querySelector('.wg-game');
  const status = body.querySelector('.wg-status');
  const scoreNote = body.querySelector('.wg-score-note');
  const board = boardFor(game);
  const rec = records(game, board);
  status.textContent = [rec.today !== undefined && `Best today ${game.format(rec.today)}`, rec.best !== undefined && `Best ever ${game.format(rec.best)}`].filter(Boolean).join(' · ');
  const api = {
    level: game.levels?.find(level => level.id === board),
    changeLevel(id) {
      selectedBoards.set(game.id, id);
      showGame(game);
      part(`[data-ms-level="${id}"]`).focus();
    },
    status(text) { status.textContent = text; },
    finish(value, text) {
      const set = value === null ? {} : record(game, value, board);
      const tag = set.best ? ' New best!' : set.bestToday ? ' Best today!' : '';
      status.innerHTML = `<b>${esc(text)}${tag}</b> <button type="button" class="quiet wg-again">Play again</button>`;
      if (value === null) return;
      const name = opts.playerName?.();
      if (!name) {
        scoreNote.hidden = false;
        scoreNote.textContent = 'Choose a player name to post future scores.';
        return;
      }
      const submit = async () => {
        scoreNote.hidden = false;
        scoreNote.textContent = 'Posting score…';
        try {
          await submitSoloScore(name, game.id, board, value);
          scoreNote.hidden = true;
          if (dialog.open && !part('.wg-scores').hidden && part('.wg-score-game').value === game.id && part('.wg-score-board').value === (game.levels ? board : '')) loadLeaderboard();
        } catch {
          scoreNote.innerHTML = 'Couldn’t post your score. <button type="button" class="quiet">Retry</button>';
          scoreNote.querySelector('button').addEventListener('click', submit, { once: true });
        }
      };
      submit();
    }
  };
  cleanup = game.start(root, api) || null;
}

function selectLeaderboardGame(game) {
  part('.wg-score-game').value = game.id;
  const select = part('.wg-score-board');
  select.parentElement.hidden = !game.levels;
  select.innerHTML = game.levels?.map(level => `<option value="${level.id}">${level.name}</option>`).join('') ?? '';
  if (game.levels) select.value = boardFor(game);
  loadLeaderboard();
}

function leaderboardScore(game, score) {
  if (game.format !== clock) return game.format(score);
  const ms = score % 1000;
  return `${clock(score - ms)}.${String(ms).padStart(3, '0')}`;
}

async function loadLeaderboard() {
  const request = ++leaderboardRequest;
  const game = findGame(part('.wg-score-game').value);
  const board = part('.wg-score-board').value || defaultBoard(game);
  const results = part('.wg-score-results');
  results.innerHTML = '<p class="wg-score-message" role="status">Loading scores…</p>';
  try {
    const rows = await fetchSoloLeaderboard(game.id, board);
    if (request !== leaderboardRequest) return;
    if (!rows.length) {
      results.innerHTML = '<p class="wg-score-message" role="status">No scores yet. Finish a game to set the first one.</p>';
      return;
    }
    results.innerHTML = `<table class="wg-standings" aria-label="${esc(game.name)} rankings">
      <thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Best result</th></tr></thead>
      <tbody>${rows.map(row => `<tr><td>${esc(row.place)}</td><th scope="row"><bdi>${esc(row.name)}</bdi></th><td>${esc(leaderboardScore(game, row.score))}</td></tr>`).join('')}</tbody>
      </table>`;
  } catch {
    if (request !== leaderboardRequest) return;
    results.innerHTML = '<div class="wg-score-message"><p role="status">Couldn’t load scores.</p><button type="button" class="quiet wg-score-retry">Try again</button></div>';
  }
}

function showLeaderboard() {
  part('.wg-body').hidden = true;
  part('.wg-rules').hidden = true;
  header('Leaderboards', { back: true, scores: true });
  const scores = part('.wg-scores');
  scores.hidden = false;
  scores.scrollTop = 0;
  selectLeaderboardGame(activeGame || WAITING[0]);
  part('.wg-score-game').focus();
}

function hideLeaderboard() {
  leaderboardRequest++;
  part('.wg-scores').hidden = true;
  part('.wg-body').hidden = false;
  const playing = Boolean(activeGame && owned(activeGame.id));
  header(activeGame?.name ?? 'Solo games', { back: Boolean(activeGame), playing });
  part('.wg-help').setAttribute('aria-expanded', 'false');
  part('.wg-leaderboard').focus();
}

function ensureDialog() {
  if (dialog) return;
  dialog = document.createElement('dialog');
  dialog.className = 'waiting-dialog';
  dialog.setAttribute('aria-labelledby', 'wg-title');
  dialog.innerHTML = `<div class="dialog-inner">
      <div class="wg-header">
        <div class="wg-bar">
          <button type="button" class="quiet wg-back" aria-label="Go back" hidden>‹ Back</button>
          <h2 class="wg-title" id="wg-title" tabindex="-1"></h2>
          <button type="button" class="wg-close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
        </div>
        <div class="wg-tools">
          <button type="button" class="wg-help" aria-controls="wg-rules" aria-expanded="false">How to play</button>
          <button type="button" class="wg-new">New game</button>
          <button type="button" class="wg-leaderboard">Leaderboard</button>
        </div>
      </div>
      <div class="wg-rules" id="wg-rules" hidden></div>
      <div class="wg-body"></div>
      <div class="wg-scores" hidden>
        <div class="wg-score-filters">
          <label>Game<select class="wg-score-game">${WAITING.map(game => `<option value="${game.id}">${esc(game.name)}</option>`).join('')}</select></label>
          <label hidden>Difficulty<select class="wg-score-board"></select></label>
        </div>
        <p class="wg-score-intro">All time · Best result per player</p>
        <div class="wg-score-results"></div>
      </div>
    </div>`;
  (document.querySelector('.cr') || document.body).appendChild(dialog);
  part('.wg-score-game').addEventListener('change', event => selectLeaderboardGame(findGame(event.target.value)));
  part('.wg-score-board').addEventListener('change', loadLeaderboard);
  dialog.addEventListener('click', async event => {
    const tile = event.target.closest('[data-wg]');
    if (tile) {
      showGame(findGame(tile.dataset.wg));
      return part('.wg-title').focus();
    }
    const buy = event.target.closest('[data-buy]');
    if (buy && !buy.disabled) {
      const game = findGame(buy.dataset.buy);
      buy.disabled = true;
      try { await opts.buy(game.id); } catch (error) {
        if (dialog.open && buy.isConnected) showBuy(game, error.message);
        return;
      }
      if (dialog.open && buy.isConnected) showGame(game);
      return;
    }
    if (event.target.closest('.wg-back')) return part('.wg-scores').hidden ? showList() : hideLeaderboard();
    if (event.target.closest('.wg-leaderboard')) return showLeaderboard();
    if (event.target.closest('.wg-score-retry')) return loadLeaderboard();
    if (event.target.closest('.wg-new, .wg-again')) {
      showGame(activeGame);
      return part('.wg-title').focus();
    }
    if (event.target.closest('.wg-close')) return closeWaiting();
    if (event.target.closest('.wg-help')) {
      const rules = part('.wg-rules');
      rules.hidden = !rules.hidden;
      part('.wg-help').setAttribute('aria-expanded', String(!rules.hidden));
      rules.innerHTML = `<ol>${activeGame.rules.map(rule => `<li>${rule}</li>`).join('')}</ol>`;
    }
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    cleanup?.(); cleanup = null;
    leaderboardRequest++;
  });
}

// owned(), chips(), price(id) and buy(id) handle store unlocks. playerName() supplies the score owner.
export function openWaiting(options = {}) {
  opts = options;
  ensureDialog();
  activeGame = null;
  part('.wg-scores').hidden = true;
  part('.wg-body').hidden = false;
  showList();
  if (!dialog.open) dialog.showModal();
  part('.wg-title').focus();
}
export function closeWaiting() { if (dialog?.open) dialog.close(); }
export const waitingOpen = () => Boolean(dialog?.open);
