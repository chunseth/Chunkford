import { BADGES, levelOf, levelStart, load, save, record, buy, claimDaily, localDay, ownedEmotePacks, ownedAvatars, claimBadge, unclaimed, tierOf, openPack, hostable, betCap, placeBet, settleBet, forfeitBet, signIn, signOut, refresh, sync, setChips, recordWatch } from './progress.js';
import { RULES, rulesHTML } from './rules.js';
import { CARD_BACKS, STARTER_BACKS, STARTER_EMOTE_PACK, STORE_EMOTE_PACKS, STARTER_DICE, DICE_SKINS, STORE_GAMES, priceOf, describeReward, isLegendary } from './rewards/catalog.js';
import { ALLOWANCE } from './rewards/chips.js';
import { openWaiting, closeWaiting, waitingOpen } from './waiting/hub.js';
import * as imposter from './imposter.js';
import { renderChunkergories } from './chunkergories.js';
import { createNertz } from './nertz.js';
import { readSet, sortTiles, tileHTML, COLS, boardFrom, boardTable, boardLayout, boardRows, cloneBoard, dropTarget, dropTile, takeTile } from './tiles.js';

const $ = selector => document.querySelector(selector);
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const SUIT = { S: { sym: '♠', name: 'spades' }, H: { sym: '♥', name: 'hearts' }, D: { sym: '♦', name: 'diamonds' }, C: { sym: '♣', name: 'clubs' } };
const RANK = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const RANK_NAME = { 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
const rankOf = card => Number(card.slice(1));
const suitOf = card => card[0];
const cardLabel = card => `${RANK_NAME[rankOf(card)] || rankOf(card)} of ${SUIT[suitOf(card)].name}`;

// Chunk cards: color letter plus value, or W / W4 for wilds.
const COLOR = { O: 'orange', T: 'teal', P: 'plum', G: 'gold' };
// Skip and reverse are drawn as thick SVG icons so they read at small sizes.
const ICON = {
  S: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3.6"/><path d="M6.6 17.4 17.4 6.6" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/></svg>',
  R: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h14m-4.5-4.5L18 9l-4.5 4.5M20 15H6m4.5-4.5L6 15l4.5 4.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};
const ACTION = { S: { sym: ICON.S, name: 'skip' }, R: { sym: ICON.R, name: 'reverse' }, D: { sym: '+2', name: 'draw two' } };
const chunkKind = card => (card[0] === 'W' ? card : card.slice(1));
function chunkLabel(card) {
  if (card === 'W') return 'Wild';
  if (card === 'W4') return 'Wild draw four';
  const k = chunkKind(card);
  return `${COLOR[card[0]][0].toUpperCase() + COLOR[card[0]].slice(1)} ${ACTION[k]?.name || k}`;
}
function chunkHTML(card, { button = false, playable = true, attrs = '' } = {}) {
  const k = chunkKind(card);
  const wild = card[0] === 'W';
  const sym = card === 'W' ? '' : card === 'W4' ? '+4' : ACTION[k]?.sym || k;
  const type = wild ? 'wild' : ACTION[k] ? `action act-${k}` : 'number';
  const cls = `card chunk ${type} ${wild ? '' : `c-${COLOR[card[0]]}`}`;
  const corner = sym || '<i class="mini-wheel"></i>';
  const inner = `<span class="corner">${corner}</span><span class="corner end">${corner}</span><span class="face">${wild ? `<i class="wheel"></i>${sym ? `<b>${sym}</b>` : ''}` : `<b>${sym}</b>`}</span>`;
  if (!button) return `<span class="${cls}" ${attrs} role="img" aria-label="${chunkLabel(card)}">${inner}</span>`;
  return `<button type="button" class="${cls} ${playable ? 'can' : ''}" ${attrs} data-card="${card}" aria-label="${chunkLabel(card)}${playable ? '' : ', can’t play now'}" ${playable ? '' : 'aria-disabled="true"'}>${inner}</button>`;
}

// Which server to talk to: ?server= for testing, localhost when developing, otherwise the live one.
const params = new URLSearchParams(location.search);
const SERVER = params.get('server') || (['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:3002' : document.querySelector('meta[name="cards-server"]').content);
const invite = location.pathname.match(/^\/cards\/r\/([A-Za-z]{4})\/?$/)?.[1] || params.get('r');
const linked = /^[A-Za-z]{4}$/.test(invite || '') ? invite.toUpperCase() : '';
const ROOM_KEY = 'chunkford.cards.room';
const DEVICE_ROOM_KEY = `${ROOM_KEY}:${SERVER}`;
const cardPath = code => `/cards/${code ? `r/${code}` : ''}${params.has('server') ? `?server=${encodeURIComponent(SERVER)}` : ''}`;

function savedTable() {
  try {
    const code = sessionStorage.getItem(ROOM_KEY);
    if (code && (!linked || linked === code)) return code;
  } catch { /* The browser may block session storage. */ }
  try { if (linked && localStorage.getItem(DEVICE_ROOM_KEY) === linked) return linked; }
  catch { /* The browser may block local storage. */ }
  return '';
}

function playerId() {
  const key = 'chunkford.cards.id';
  let id;
  try { id = localStorage.getItem(key); } catch { /* Try this tab's storage instead. */ }
  try { id ||= sessionStorage.getItem(key); } catch { /* Storage may be blocked. */ }
  id ||= crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem(key, id); }
  catch { try { sessionStorage.setItem(key, id); } catch { /* Identity lasts for this visit. */ } }
  return id;
}

const profile = load();
const myId = playerId();

let socket = null;
let room = null;
let savedRoom = savedTable();
let roomSocketId = null;
let joining = false;
let resumeTask = null;
let resumeTimer;
let loadingSocket = null;
let connectionNotice = '';
let seenResult = 0;
let pendingWild = null;
let profileUpdatePending = false;
const results = new Map();

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const status = (text, kind = '') => { const el = $('#status'); el.textContent = text; el.dataset.kind = kind; };
const connectionError = () => new Error('Can’t reach the card server. It may be waking up.');

function rememberTable(code) {
  savedRoom = code;
  try { sessionStorage.setItem(ROOM_KEY, code); } catch { /* The room is still available this visit. */ }
  try { localStorage.setItem(DEVICE_ROOM_KEY, code); } catch { /* The room is still available in this tab. */ }
  history.replaceState(null, '', cardPath(code));
}

/* ---------- Connection ---------- */

function loadClient() {
  return new Promise((resolve, reject) => {
    if (window.io) return resolve();
    const script = document.createElement('script');
    script.src = `${SERVER}/socket.io/socket.io.min.js`;
    const fail = () => { clearTimeout(timer); script.remove(); reject(connectionError()); };
    const timer = setTimeout(fail, 12000);
    script.onload = () => { clearTimeout(timer); if (window.io) resolve(); else fail(); };
    script.onerror = fail;
    document.head.append(script);
  });
}

let joinedAt = 0; // When you came into the current room, for spectator XP.
function openSocket() {
  socket = window.io(SERVER, { auth: { id: myId }, autoConnect: false, transports: ['websocket', 'polling'], tryAllTransports: true });
  socket.on('room', next => {
    roomSocketId = socket.id;
    if (profile.pendingBet && profile.pendingBet.code !== next.code) forfeitBet(profile);
    if (room?.code !== next.code) {
      rememberTable(next.code);
      joinedAt = Date.now();
      seenResult = 0;
      results.clear();
      selectTab('play');
    }
    room = next;
    if (next.myBetResults?.length) announceBet(settleBet(profile, next.myBetResults, next.code));
    render();
  });
  socket.on('result', result => {
    announceBet(settleBet(profile, (result.bets || []).filter(b => b.id === myId), room?.code));
    results.set(result.gameNo, { result, earned: record(profile, result, myId) });
    const watched = recordWatch(profile, result, myId, joinedAt);
    if (watched?.xp) status(`Watched ${result.game}: +${watched.xp} XP${watched.left ? '' : ' (that’s today’s last one)'}${watched.levelUp ? `. Level ${watched.level}!` : ''}`, 'emote');
    renderProfile();
    if (watched?.levelUp) showPack();
    if (room?.game?.view.over && room.game.gameNo === result.gameNo) render();
  });
  socket.on('emote', ({ from, emoji }) => showEmote(from, emoji));
  socket.on('tip', showTip);
  // The chip bank's balance after a payout, bet or tip.
  socket.on('chips', ({ chips }) => { setChips(profile, chips); renderProfile(); });
  socket.on('bet', ({ from, target, stake }) => {
    const who = memberName(target)?.name || 'someone';
    floatEmote(from, '🪙', `${from === room?.you ? 'You' : memberName(from)?.name || 'Someone'} bet ${stake} on ${who}`);
  });
  socket.on('room:replaced', ({ code }) => {
    if (savedRoom === code) goHome(new Error('This table is open in another tab.'), { replaced: true });
  });
  socket.on('disconnect', () => {
    roomSocketId = null;
    if (savedRoom) resumeRoom();
  });
  socket.on('connect', resumeRoom);
}

async function connect() {
  if (!socket) {
    loadingSocket ||= loadClient().then(openSocket).finally(() => { loadingSocket = null; });
    await loadingSocket;
  }
  if (socket.connected) return;
  await new Promise((resolve, reject) => {
    const ready = () => { cleanup(); resolve(); };
    const failed = () => { cleanup(); reject(connectionError()); };
    const timer = setTimeout(failed, 12000);
    const cleanup = () => {
      clearTimeout(timer);
      socket.off('connect', ready);
      socket.off('connect_error', failed);
    };
    socket.once('connect', ready);
    socket.once('connect_error', failed);
    if (!socket.active) socket.connect();
  });
}

async function connectForEntry() {
  const retryUntil = Date.now() + 45000;
  while (true) {
    try { return await connect(); }
    catch (error) {
      if (Date.now() >= retryUntil) throw error;
      status('Waiting for the card server…', 'warn');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
}

function call(event, payload = {}) {
  const entering = event === 'room:create' || event === 'room:join' || event === 'room:resume';
  if (!socket?.connected || (!entering && roomSocketId !== socket.id)) return Promise.reject(new Error('Reconnecting to the table. Try again in a moment.'));
  return new Promise((resolve, reject) => {
    socket.timeout(8000).emit(event, payload, (timeout, res) => {
      if (timeout || !res) {
        const error = Object.assign(new Error(entering ? 'The card server didn’t answer. Try again in a moment.' : 'The server didn’t answer. Checking the table…'), { code: 'ack-timeout' });
        if (!entering) { connectionNotice = error.message; resumeRoom(); }
        return reject(error);
      }
      if (!res.ok) return reject(Object.assign(new Error(res.error), { code: res.code }));
      resolve(res);
    });
  });
}

function rejoining(code) {
  connectionNotice = `Reconnecting to table ${code}…`;
  status(connectionNotice, 'warn');
}

function resumeRoom() {
  if (!savedRoom || joining || resumeTask) return resumeTask;
  clearTimeout(resumeTimer);
  const code = savedRoom;
  if (!room || !socket?.connected || roomSocketId !== socket.id) rejoining(code);
  resumeTask = connect().then(async () => {
    if (savedRoom !== code) return;
    await call('room:resume', { code });
    if ($('#status').textContent === connectionNotice) status('');
    connectionNotice = '';
  }).catch(error => {
    if (savedRoom !== code) return;
    if (error.code === 'room-gone' || error.code === 'session-gone') { goHome(error); return; }
    rejoining(code);
    resumeTimer = setTimeout(resumeRoom, 2000);
    if (error.code === 'ack-timeout' && socket?.connected) socket.disconnect().connect();
  }).finally(() => { resumeTask = null; });
  return resumeTask;
}

const act = action => call('game:act', { action }).catch(error => status(error.message, 'error'));
const publicProfile = () => ({ name: profile.name, emoji: profile.emoji, back: profile.back });

function goHome(error, { replaced = false } = {}) {
  clearTimeout(resumeTimer);
  room = null;
  roomSocketId = null;
  if (!replaced) {
    forfeitBet(profile);
    try { if (localStorage.getItem(DEVICE_ROOM_KEY) === savedRoom) localStorage.removeItem(DEVICE_ROOM_KEY); } catch { /* Storage may be blocked. */ }
  }
  savedRoom = '';
  connectionNotice = '';
  try { sessionStorage.removeItem(ROOM_KEY); } catch { /* Storage may be blocked. */ }
  history.replaceState(null, '', cardPath(''));
  selectTab('play');
  render();
  status(error?.message || '', error ? 'error' : '');
}

/* ---------- Player and collection ---------- */

const compactScreen = matchMedia('(max-height: 700px)');
const shortScreen = matchMedia('(max-height: 500px)');

function paginate(selector, label, fullSize, compactSize = fullSize, shortSize = compactSize) {
  const list = $(selector);
  const controls = document.createElement('div');
  controls.className = 'pager';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', `${label} pages`);
  controls.innerHTML = `<button type="button" aria-label="Previous ${label} page" data-step="-1">‹</button>
    <span aria-live="polite"></span><button type="button" aria-label="Next ${label} page" data-step="1">›</button>`;
  list.after(controls);
  let page = 0;

  function update({ step = 0, reset = false, revealSelection = false } = {}) {
    const items = [...list.children];
    const size = shortScreen.matches ? shortSize : compactScreen.matches ? compactSize : fullSize;
    const pages = Math.max(1, Math.ceil(items.length / size));
    if (reset) page = 0;
    if (revealSelection) {
      const selected = items.findIndex(item => item.querySelector('input:checked'));
      if (selected >= 0) page = Math.floor(selected / size);
    }
    page = (Math.min(page, pages - 1) + step + pages) % pages;
    items.forEach((item, index) => { item.hidden = Math.floor(index / size) !== page; });
    controls.hidden = pages === 1;
    controls.querySelector('span').textContent = `${page + 1} / ${pages}`;
  }

  controls.addEventListener('click', event => {
    const button = event.target.closest('[data-step]');
    if (button) update({ step: Number(button.dataset.step) });
  });
  for (const screen of [compactScreen, shortScreen]) screen.addEventListener('change', () => update());
  return update;
}

const pageAvatars = paginate('#emoji-options', 'avatar emoji', 12, 12, 8);
const pageLobbyEntries = paginate('#lobby-entries', 'lobby details', 6, 4, 3);
const pageResultBadges = paginate('#result-badges', 'new badges', 2, 1);

const ownedBacks = () => [...STARTER_BACKS, ...CARD_BACKS.filter(back => profile.owned.backs.includes(back.id))];
const selectedEmoteSet = () => ownedEmotePacks(profile).find(set => set.id === profile.emoteSet) || STARTER_EMOTE_PACK;
const ownedDice = () => [...STARTER_DICE, ...DICE_SKINS.filter(skin => profile.owned.dice.includes(skin.id))];
const shopCatalog = { backs: CARD_BACKS, emotes: STORE_EMOTE_PACKS, dice: DICE_SKINS, games: STORE_GAMES };
const SHOP_KIND_NAMES = { backs: 'Card back', emotes: 'Emoji set', dice: 'Dice skin', games: 'Game' };
const dieFace = id => `<span class="die die-${id}" aria-hidden="true">${'<i></i>'.repeat(9)}</span>`;
const gameFace = item => `<span class="game-face" aria-hidden="true"><span class="rg">${GAME_ICONS[item.id] || '🃏'}</span><span class="game-name">${esc(item.name)}</span></span>`;
let shopKind = 'backs';

function renderDailyChips() {
  const button = $('#daily-chips');
  // The chip bank's day runs on Texas time.
  button.disabled = profile.allowanceDay === new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  button.textContent = button.disabled ? 'Claimed today' : `Claim ${ALLOWANCE} chips`;
}

const shopItemOf = id => shopCatalog[shopKind].find(entry => entry.id === id);
const shopPreview = (kind, item) => kind === 'backs'
  ? `<span class="back-preview back-${item.id}" aria-hidden="true"></span>`
  : kind === 'dice' ? dieFace(item.id)
  : kind === 'games' ? gameFace(item)
  : `<span class="shop-emojis" aria-hidden="true">${item.emotes.map(emoji => `<span>${esc(emoji)}</span>`).join('')}</span>`;

function renderShop(reset = false) {
  renderDailyChips();
  $('#shop-stock').classList.toggle('shop-stock-emotes', shopKind === 'emotes');
  $('#shop-stock').classList.toggle('shop-stock-dice', shopKind === 'dice');
  $('#shop-stock').classList.toggle('shop-stock-games', shopKind === 'games');
  $('#shop-stock').innerHTML = shopCatalog[shopKind].map(item => {
    const price = priceOf(shopKind, item.id);
    const owned = profile.owned[shopKind].includes(item.id);
    return `<li class="shop-item${owned ? ' owned' : ''}" data-item="${item.id}">
      <button type="button" class="shop-tile" data-open="${item.id}" aria-haspopup="dialog"
        aria-label="${esc(item.name)}, ${owned ? 'owned' : `${price} chips`}">
        <span class="shop-art">${shopPreview(shopKind, item)}</span>
        <span class="shop-price">${owned ? 'Owned' : `<i class="chip-coin" aria-hidden="true"></i>${price}`}</span>
      </button></li>`;
  }).join('');
  if (reset) $('#shop-stock').scrollTop = 0;
}

$('#shop-switch').addEventListener('click', event => {
  const button = event.target.closest('[data-shop-kind]');
  if (!button || button.dataset.shopKind === shopKind) return;
  shopKind = button.dataset.shopKind;
  $('#shop-switch').querySelectorAll('button').forEach(option => option.setAttribute('aria-pressed', String(option === button)));
  renderShop(true);
});

$('#daily-chips').addEventListener('click', async event => {
  const button = event.currentTarget;
  if (button.getAttribute('aria-busy') === 'true') return;
  button.setAttribute('aria-busy', 'true');
  try {
    const chips = await claimDaily(profile);
    renderProfile();
    $('#shop-feedback').textContent = chips ? `Claimed ${chips} chips.` : 'Daily chips already claimed today.';
  } catch (error) {
    $('#shop-feedback').textContent = error.message;
  } finally {
    button.removeAttribute('aria-busy');
  }
  $('#shop-page').focus({ preventScroll: true });
});
window.addEventListener('focus', renderDailyChips);

// Buying: tap an item to see it up close, then press its price to buy it.
let buying = null;

function openBuyDialog(id) {
  const item = shopItemOf(id);
  if (!item) return;
  buying = { kind: shopKind, item };
  const price = priceOf(shopKind, item.id);
  const owned = profile.owned[shopKind].includes(item.id);
  $('#buy-title').textContent = item.name;
  $('#buy-kind').textContent = SHOP_KIND_NAMES[shopKind];
  $('#buy-art').innerHTML = shopPreview(shopKind, item);
  $('#buy-art').classList.toggle('buy-art-emotes', shopKind === 'emotes');
  $('#buy-confirm').hidden = owned;
  $('#buy-confirm').innerHTML = `<i class="chip-coin" aria-hidden="true"></i>${price}<span class="sr"> chips, buy ${esc(item.name)}</span>`;
  const short = price > profile.chips;
  $('#buy-confirm').disabled = short;
  $('#buy-owned').hidden = !owned || shopKind === 'games';
  $('#buy-note').textContent = !owned ? (shopKind === 'games' ? 'Only the host needs it: your whole room can play.' : '')
    : shopKind === 'games' ? 'You own this. Pick it in your room’s game list when you host.' : 'You own this. Pick it on your Profile.';
  $('#buy-dialog').showModal();
  (owned && shopKind !== 'games' ? $('#buy-owned') : owned || short ? $('#buy-dialog .buy-close') : $('#buy-confirm')).focus();
}

$('#shop-stock').addEventListener('click', event => {
  const tile = event.target.closest('[data-open]');
  if (tile) openBuyDialog(tile.dataset.open);
});

// Tapping outside the dialog closes it.
$('#buy-dialog').addEventListener('click', event => { if (event.target === event.currentTarget) event.currentTarget.close(); });

$('#buy-owned').addEventListener('click', () => {
  $('#buy-dialog').close();
  selectTab('profile');
  const target = { emotes: 'emote-picker', dice: 'dice-picker' }[buying?.kind] || 'back-picker';
  $(`#profile-switch [aria-controls="${target}"]`)?.click();
});

$('#buy-confirm').addEventListener('click', async event => {
  const button = event.currentTarget;
  if (!buying || button.getAttribute('aria-busy') === 'true') return;
  const { kind, item } = buying;
  if (priceOf(kind, item.id) > profile.chips) return;
  button.setAttribute('aria-busy', 'true');
  $('#buy-note').textContent = 'Buying…';
  try {
    await buy(profile, kind, item.id);
  } catch (error) {
    $('#buy-note').textContent = error.message;
    renderProfile();
    return;
  } finally {
    button.removeAttribute('aria-busy');
  }
  if (!$('#buy-dialog').open) { renderProfile(); return; }
  const art = $('#buy-art').firstElementChild;
  const from = art.getBoundingClientRect();
  const flyer = art.cloneNode(true);
  flyer.style.fontSize = getComputedStyle(art).fontSize;
  $('#buy-dialog').close();
  renderProfile();
  $('#shop-feedback').textContent = `${item.name} added to your profile.`;
  flyToProfile(flyer, from);
  $(`#shop-stock [data-open="${item.id}"]`)?.focus({ preventScroll: true });
});

// The bought item flies down to the Profile tab, shrinking as it goes, then vanishes.
function flyToProfile(flyer, from) {
  const tab = $('#tab-profile');
  const label = tab.querySelector('svg') || tab;
  const to = label.getBoundingClientRect();
  const bump = () => {
    tab.classList.remove('tab-bump');
    void tab.offsetWidth;
    tab.classList.add('tab-bump');
  };
  if (reducedMotion()) return bump();
  flyer.classList.add('shop-flyer');
  Object.assign(flyer.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
  document.body.append(flyer);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const end = Math.max(0.08, Math.min(0.3, to.width / from.width));
  const flight = flyer.animate([
    { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
    { transform: `translate(${dx * 0.35}px,${dy * 0.15 - 60}px) scale(${(1 + end) / 1.6}) rotate(-8deg)`, opacity: 1, offset: 0.4 },
    { transform: `translate(${dx}px,${dy}px) scale(${end}) rotate(6deg)`, opacity: 0.9, offset: 0.92 },
    { transform: `translate(${dx}px,${dy}px) scale(0) rotate(6deg)`, opacity: 0 }
  ], { duration: 760, easing: 'cubic-bezier(.45,0,.3,1)' });
  flight.finished.catch(() => {}).finally(() => { flyer.remove(); bump(); });
}

function renderProfile() {
  const level = levelOf(profile.xp);
  const start = levelStart(level);
  const earned = profile.xp - start;
  const needed = levelStart(level + 1) - start;
  const meter = $('#player-meter');
  $('#edit-avatar').textContent = profile.emoji;
  $('#player-name').textContent = profile.name || 'Choose name';
  $('#sign-out').hidden = !profile.name;
  $('#player-level').textContent = `Level ${level}`;
  $('#player-xp').textContent = `${earned} / ${needed} XP`;
  $('#player-chips').textContent = profile.chips.toLocaleString();
  meter.setAttribute('aria-label', `Experience to level ${level + 1}`);
  meter.setAttribute('aria-valuenow', earned);
  meter.setAttribute('aria-valuemax', needed);
  meter.firstElementChild.style.width = `${earned / needed * 100}%`;
  $('#profile-stats').textContent = `${profile.xp.toLocaleString()} total XP · ${profile.games} ${profile.games === 1 ? 'game' : 'games'} · ${profile.wins} ${profile.wins === 1 ? 'win' : 'wins'}${profile.streak > 1 ? ` · ${profile.streak} win streak` : ''}`;

  const backs = ownedBacks();
  const activeBack = backs.find(back => back.id === profile.back) || backs[0];
  $('#back-options').innerHTML = backs.map(back => `<label class="back-choice">
    <input type="radio" name="back" value="${back.id}" ${back === activeBack ? 'checked' : ''}>
    <span class="back-preview back-${back.id}" aria-hidden="true"></span><b>${esc(back.name)}</b></label>`).join('');
  const activeSet = selectedEmoteSet();
  $('#emote-sets').innerHTML = ownedEmotePacks(profile).map(set => `<label class="emote-choice">
    <input type="radio" name="emote-set" value="${set.id}" ${set.id === activeSet.id ? 'checked' : ''}>
    <b>${esc(set.name)}</b><span>${set.emotes.map(esc).join(' ')}</span></label>`).join('');
  const activeDice = diceSkin();
  $('#dice-options').innerHTML = ownedDice().map(skin => `<label class="back-choice dice-choice">
    <input type="radio" name="dice" value="${skin.id}" ${skin.id === activeDice ? 'checked' : ''}>
    ${dieFace(skin.id)}<b>${esc(skin.name)}</b></label>`).join('');

  const have = BADGES.filter(b => profile.badges[b.id]).length;
  const toClaim = unclaimed(profile).length;
  $('#badge-count').textContent = `${have} / ${BADGES.length} earned${toClaim ? ` · ${toClaim} to claim` : ''}`;
  $('#badges').innerHTML = BADGES.map(b => {
    const tier = tierOf(b);
    const pay = `${tier.chips} chips, ${tier.xp} XP`;
    const claim = profile.badges[b.id] && !profile.claimed[b.id]
      ? `<button type="button" class="claim" data-claim="${b.id}">Claim ${pay}</button>`
      : `<small class="tier">${tier.name}${profile.claimed[b.id] ? ' · claimed' : ` · ${pay}`}</small>`;
    return `<li class="${profile.badges[b.id] ? 'earned' : ''}"><b>${esc(b.name)}</b><span>${esc(b.text)}</span>${claim}</li>`;
  }).join('');
  renderShop();
}

$('#badges').addEventListener('click', async event => {
  const button = event.target.closest('[data-claim]');
  if (!button || button.disabled) return;
  button.disabled = true;
  let paid;
  try { paid = await claimBadge(profile, button.dataset.claim); }
  catch (error) { button.disabled = false; return status(error.message, 'error'); }
  if (!paid) return;
  renderProfile();
  status(paid.chips ? `Claimed ${paid.chips} chips and ${paid.xp} XP.${paid.levelUp ? ` You reached level ${paid.level}!` : ''}` : 'Already claimed on another device.');
  if (paid.levelUp) showPack();
});

async function updatePlayer(changes) {
  if (profileUpdatePending) throw new Error('Already saving your profile.');
  if (room) {
    profileUpdatePending = true;
    try {
      await call('room:join', { code: room.code, profile: { ...publicProfile(), ...changes } });
    } finally {
      profileUpdatePending = false;
    }
  }
  Object.assign(profile, changes);
  save(profile);
  renderProfile();
}

function fieldError(id, text = '') {
  const message = $(`#${id}-error`);
  message.hidden = !text;
  message.textContent = text;
  if (id === 'name') $('#name').setAttribute('aria-invalid', String(Boolean(text)));
}

function openNameDialog(error) {
  $('#name-title').textContent = profile.name ? 'Switch player' : 'Sign in with your player name';
  $('#name').value = profile.name;
  $('#name-cancel').hidden = !profile.name;
  fieldError('name', error);
  if (!$('#name-dialog').open) $('#name-dialog').showModal();
  $('#name').select();
}

function bindPlayerDialog(id, update) {
  const form = $(`#${id}-form`);
  const dialog = $(`#${id}-dialog`);
  $(`#${id}-cancel`).addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (!profile.name || form.getAttribute('aria-busy') === 'true') event.preventDefault();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (form.getAttribute('aria-busy') === 'true') return;
    fieldError(id);
    form.setAttribute('aria-busy', 'true');
    const buttons = form.querySelectorAll('button');
    buttons.forEach(button => { button.disabled = true; });
    try {
      await update();
      dialog.close();
    } catch (error) {
      fieldError(id, error.message);
      if (id === 'name') $('#name').focus();
    } finally {
      form.removeAttribute('aria-busy');
      buttons.forEach(button => { button.disabled = false; });
    }
  });
}

$('#edit-name').addEventListener('click', () => openNameDialog());
$('#sign-out').addEventListener('click', async () => {
  if (room) { status('Leave the table before you sign out.', 'error'); return; }
  if (profileUpdatePending) return;
  const name = profile.name;
  const button = $('#sign-out');
  button.disabled = true;
  try { await signOut(profile); }
  catch (error) { status(error.message, 'error'); return; }
  finally { button.disabled = false; }
  renderProfile();
  status(`Signed out of ${name}. Type that name again to pick up where you left off.`);
  openNameDialog();
});
$('#name').addEventListener('input', () => fieldError('name'));
bindPlayerDialog('name', async () => {
  const name = $('#name').value.replace(/\s+/g, ' ').trim().slice(0, 20);
  if (!name) throw new Error('Enter the name your friends will see.');
  if (name.toLowerCase() === profile.name.toLowerCase() && profile.linked) return;
  if (profileUpdatePending) throw new Error('Already saving your profile.');
  let signedIn;
  try { signedIn = await signIn(profile, name); }
  catch { throw new Error('Couldn’t reach your saved progress. Check your connection and try again.'); }
  if (room) {
    profileUpdatePending = true;
    try { await call('room:join', { code: room.code, profile: publicProfile() }); }
    catch (error) { status(error.message, 'error'); }
    finally { profileUpdatePending = false; }
  }
  renderProfile();
  if (room?.game) render();
  status(signedIn.returning ? `Welcome back, ${profile.name}. You’re level ${levelOf(profile.xp)}.` : `Signed in as ${profile.name}. Use this name on any device to keep your progress.`);
  $('#name-dialog').addEventListener('close', showPack, { once: true });
});

// Pick up progress made on other devices when the page opens or comes back into view,
// and send unsaved progress before the page goes away.
async function pullAccount() {
  if (savedRoom || room || !profile.name) return;
  try { if (await refresh(profile) && !room) renderProfile(); }
  catch { /* Offline: keep playing on this browser's copy and save when back online. */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (savedRoom) resumeRoom();
    else pullAccount();
  }
  else sync(profile, { keepalive: true });
});
window.addEventListener('pagehide', () => sync(profile, { keepalive: true }));
window.addEventListener('pageshow', event => { if (event.persisted) resumeRoom(); });
window.addEventListener('online', resumeRoom);

$('#edit-avatar').addEventListener('click', () => {
  const avatars = ownedAvatars(profile);
  const active = avatars.includes(profile.emoji) ? profile.emoji : avatars[0];
  $('#emoji-options').innerHTML = avatars.map(emoji => `<label class="emoji-choice">
    <input type="radio" name="emoji" value="${esc(emoji)}" ${emoji === active ? 'checked' : ''}><span>${esc(emoji)}</span></label>`).join('');
  pageAvatars({ revealSelection: true });
  fieldError('avatar');
  $('#avatar-dialog').showModal();
  $('#emoji-options input:checked').focus();
});
bindPlayerDialog('avatar', async () => {
  const emoji = $('#avatar-form').elements.emoji.value;
  if (emoji !== profile.emoji && ownedAvatars(profile).includes(emoji)) await updatePlayer({ emoji });
});

$('#back-options').addEventListener('change', async event => {
  const back = event.target.value;
  if (!ownedBacks().some(item => item.id === back)) return;
  const options = [...$('#back-options').querySelectorAll('input')];
  options.forEach(input => { input.disabled = true; });
  try { await updatePlayer({ back }); }
  catch (error) { renderProfile(); status(error.message, 'error'); }
  $('#back-options input:checked')?.focus();
});
$('#emote-sets').addEventListener('change', event => {
  const emoteSet = event.target.value;
  if (ownedEmotePacks(profile).some(set => set.id === emoteSet)) {
    profile.emoteSet = emoteSet;
    save(profile);
  }
});

// Dice skins are only drawn on your own screen, so the choice just saves locally.
$('#dice-options').addEventListener('change', event => {
  const skin = event.target.value;
  if (ownedDice().some(item => item.id === skin)) {
    profile.diceSkin = skin;
    save(profile);
    if (room?.game) render();
  }
});

$('#profile-switch').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  $('#profile-switch').querySelectorAll('button').forEach(option => {
    option.setAttribute('aria-pressed', String(option === button));
    document.getElementById(option.getAttribute('aria-controls')).hidden = option !== button;
  });
});

/* ---------- Hosting and joining ---------- */

$('#code').addEventListener('input', event => { event.target.value = event.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });
$('#code').addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  $('#room-form').requestSubmit($('#join'));
});
$('#room-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (event.currentTarget.getAttribute('aria-busy') === 'true') return;
  const intent = event.submitter?.value || ($('#code').value ? 'join' : 'host');
  if (!profile.name) return openNameDialog();
  const code = $('#code').value;
  if (intent === 'join' && code.length !== 4) { status('Enter the 4-letter table code.', 'error'); return $('#code').focus(); }
  const form = event.currentTarget;
  form.setAttribute('aria-busy', 'true');
  joining = true;
  clearTimeout(resumeTimer);
  $('#host').disabled = $('#join').disabled = true;
  status(intent === 'join' ? 'Joining…' : 'Setting up your table…');
  try {
    await resumeTask;
    await connectForEntry();
    await call(intent === 'join' ? 'room:join' : 'room:create', { code, profile: publicProfile() });
    status('');
    if (!$('#play-page').hidden) $('#play-page').focus();
  } catch (error) {
    if (error.code === 'name-taken') { status(''); openNameDialog(error.message); }
    else status(error.message, 'error');
  } finally {
    joining = false;
    form.removeAttribute('aria-busy');
    $('#host').disabled = $('#join').disabled = false;
    if (savedRoom && (!socket?.connected || roomSocketId !== socket.id)) resumeRoom();
  }
});

/* ---------- Lobby ---------- */

const MAX_LOBBY = 20; // Matches MAX_PLAYERS in cards-server/rooms.js.
const isHost = () => room && room.hostId === room.you;
const memberName = id => [...(room.players || []), ...(room.watchers || []), ...(room.seats || [])].find(p => p.id === id);

function renderLobby() {
  const host = isHost();
  const current = room.games.find(game => game.id === room.gameId);
  $('#lobby-code').textContent = room.code;
  $('#copy-link').setAttribute('aria-label', `Copy invite link for table ${room.code}`);
  $('#player-count').textContent = `${room.players.length} / ${MAX_LOBBY}`;
  // Everyone who joins gets a tile; the list scrolls once it outgrows the column.
  const openSeats = Math.max(0, current.min - room.players.length);
  $('#players').innerHTML = room.players.map((player, index) => {
    const manage = host && room.players.length > 1;
    const tag = player.id === room.hostId ? 'Host' : player.bot ? 'Bot' : !player.connected ? 'Away' : '';
    const content = `<span class="avatar" aria-hidden="true">${esc(player.emoji)}</span>
      <span class="lobby-player"><b>${esc(player.name)}${player.id === room.you ? ' <small>(you)</small>' : ''}</b>${tag ? `<span>${tag}</span>` : ''}</span>`;
    return `<li data-seat="${index % 6}">${manage
      ? `<button class="lobby-seat" type="button" data-member="${esc(player.id)}" aria-haspopup="dialog">${content}</button>`
      : `<div class="lobby-seat">${content}</div>`}</li>`;
  }).join('') + '<li class="open"><div class="lobby-seat"><span class="avatar" aria-hidden="true"></span><span>Open seat</span></div></li>'.repeat(openSeats);
  const watching = room.watchers.filter(watcher => watcher.connected).length;
  $('#watchers').hidden = !watching;
  $('#watchers').textContent = `${watching} watching`;
  $('#add-bot').hidden = !host;
  $('#add-bot').disabled = room.players.length >= Math.max(...room.games.map(game => game.max));

  $('#current-game-icon').dataset.game = current.id;
  $('#current-game-icon').dataset.letter = current.name[0];
  $('#current-game-name').textContent = current.name;
  $('#current-game-seats').textContent = seatsText(current);
  $('#choose-game').disabled = !host;
  $('#choose-game').setAttribute('aria-label', host ? `Game: ${current.name}. Change game` : `Game: ${current.name}`);
  $('#choose-game-cue').hidden = !host;
  if (!host) $('#game-dialog').close();
  else if ($('#game-dialog').open) renderGameChoices();
  // A game can offer one number setting: Spades' target score or Chunkergories' number of rounds.
  // Imposter shows its own settings panel instead (imposter.renderSettings below).
  const [optionKey, choices] = current.id === 'imposter' ? [] : Object.entries(current.options).find(([, list]) => list.every(Number.isFinite)) || [];
  $('#target-field').hidden = !choices;
  if (choices) {
    const unit = n => (optionKey === 'rounds' ? (n === 1 ? 'round' : 'rounds') : 'pts');
    $('#target').dataset.key = optionKey;
    $('#target-field .sr').textContent = optionKey === 'rounds' ? 'Rounds' : 'Play to';
    $('#target').innerHTML = choices.map(choice => `<option value="${choice}" ${choice === room.options[optionKey] ? 'selected' : ''}>${choice} ${unit(choice)}</option>`).join('');
    $('#target').disabled = !host;
  }
  const bots = Math.max(0, current.min - room.players.length);
  const fill = bots ? `${bots} ${bots === 1 ? 'bot joins' : 'bots join'}.` : '';
  // More people than seats: bots step aside first, then the first ones in the list play and the rest watch.
  const over = Math.max(0, room.players.filter(p => !p.bot).length - current.max);
  const overflow = over ? `${current.name} seats ${current.max}, so the last ${over === 1 ? 'person' : `${over} people`} in the list will watch.` : '';
  const lockedCount = host ? lockedGames().length : 0;
  $('#seat-note').textContent = [room.gameId === 'spades' ? 'Partners sit across.' : room.gameId === 'chunknames' ? 'Teams alternate seats. The first two players give the clues.' : '', fill, overflow, lockedCount ? `${lockedCount} more game${lockedCount === 1 ? '' : 's'} unlock as you level up.` : ''].filter(Boolean).join(' ');
  imposter.renderSettings();
  $('#start').hidden = !host;
  $('#wait-note').hidden = host;
  $('#ask-host').hidden = host;
  $('#ask-host').disabled = room.hostRequest?.id === room.you;
  $('#ask-host').textContent = room.hostRequest?.id === room.you ? 'Asked to host' : 'Ask to host';
  if ($('#lobby-details').open) renderLobbyDetails();
  if ($('#seat-dialog').open) renderSeatActions();
}

const seatsText = game => (game.min === game.max ? `${game.max} players` : `${game.min}–${game.max} players`) + (game.tableMax ? `, up to ${game.tableMax} a table` : '');
// Chunk, Spades, Imposter and Chunkergories are free to host; the rest unlock through the shop or levelling up. The picked game always counts as open.
const isUnlocked = game => game.id === room.gameId || hostable(profile).includes(game.id);
const lockedGames = () => room.games.filter(game => !isUnlocked(game));

function renderGameChoices() {
  $('#game-options').innerHTML = room.games.filter(isUnlocked).map(game => {
    const checked = game.id === room.gameId;
    const note = game.available ? seatsText(game) : `Seats ${game.max}. ${room.players.length - game.max} will watch.`;
    return `<label class="game-option ${checked ? 'on' : ''}">
      <input type="radio" name="game" value="${game.id}" ${checked ? 'checked' : ''}>
      <span class="game-icon" data-game="${game.id}" data-letter="${esc(game.name[0])}" aria-hidden="true"></span>
      <span class="game-option-text"><b>${esc(game.name)}</b><small>${note}</small></span></label>`;
  }).join('');
  const locked = lockedGames();
  $('#locked-section').hidden = !locked.length;
  $('#locked-games').innerHTML = locked.map(game => `<li class="game-option locked">
      <span class="game-icon" data-game="${game.id}" data-letter="${esc(game.name[0])}" aria-hidden="true"></span>
      <span class="game-option-text"><b>${esc(game.name)}</b><small>${seatsText(game)}</small></span>
      <span class="sr">Locked.</span><i class="lock" aria-hidden="true">🔒</i></li>`).join('');
}

// Remember whether the last input was a tap or a key, so focus moved by code (the game card after the
// game picker closes, the page after hosting) only shows a ring for keyboard users.
addEventListener('pointerdown', () => { document.documentElement.dataset.input = 'pointer'; }, true);
addEventListener('keydown', () => { document.documentElement.dataset.input = 'keys'; }, true);

$('#choose-game').addEventListener('click', () => {
  if (!isHost()) return;
  renderGameChoices();
  $('#game-dialog').showModal();
  ($('#game-options input:checked') || $('#game-options input:not(:disabled)'))?.focus();
});

function renderLobbyDetails(reset = false) {
  const scores = $('#lobby-details').dataset.kind === 'scores';
  $('#details-title').textContent = scores ? 'Scoreboard' : 'Watching';
  const entries = scores ? [
    ...room.tally.map(row => `<li><b>${esc(row.name)}</b><span>${row.wins} wins · ${row.games} games</span></li>`),
    ...room.history.map(round => `<li>${esc(round.winners.join(' & '))} ${esc(round.summary)} in ${esc(round.game)}.</li>`)
  ] : room.watchers.filter(watcher => watcher.connected).map(watcher => `<li>${esc(watcher.emoji)} ${esc(watcher.name)}</li>`);
  $('#lobby-entries').innerHTML = entries.join('') || `<li>${scores ? 'No scores yet.' : 'No spectators.'}</li>`;
  pageLobbyEntries({ reset });
}

for (const [selector, kind] of [['#show-scores', 'scores'], ['#watchers', 'watchers']]) {
  $(selector).addEventListener('click', () => {
    $('#lobby-details').dataset.kind = kind;
    renderLobbyDetails(true);
    $('#lobby-details').showModal();
  });
}

function renderSeatActions() {
  const dialog = $('#seat-dialog');
  const index = room.players.findIndex(player => player.id === dialog.dataset.member);
  if (!isHost() || index < 0) { dialog.close(); return false; }
  const player = room.players[index];
  $('#seat-title').textContent = player.name;
  $('#seat-dialog [data-move="-1"]').disabled = index === 0;
  $('#seat-dialog [data-move="1"]').disabled = index + 1 === room.players.length;
  $('#remove-seat').hidden = player.id === room.you;
  return true;
}

$('#players').addEventListener('click', event => {
  const button = event.target.closest('[data-member]');
  if (!button) return;
  $('#seat-dialog').dataset.member = button.dataset.member;
  if (renderSeatActions()) $('#seat-dialog').showModal();
});
$('#seat-dialog').addEventListener('click', event => {
  const button = event.target.closest('[data-move], #remove-seat');
  if (!button) return;
  const target = $('#seat-dialog').dataset.member;
  $('#seat-dialog').close();
  const request = button.dataset.move ? call('room:move', { target, direction: Number(button.dataset.move) }) : call('room:remove', { target });
  request.catch(error => status(error.message, 'error'));
});
$('#game-options').addEventListener('change', event => {
  $('#game-dialog').close();
  call('room:game', { gameId: event.target.value, options: room.options }).catch(error => status(error.message, 'error'));
});
$('#target').addEventListener('change', event => call('room:game', { gameId: room.gameId, options: { [event.target.dataset.key || 'target']: Number(event.target.value) } }).catch(error => status(error.message, 'error')));
$('#add-bot').addEventListener('click', () => call('room:bot').catch(error => status(error.message, 'error')));
$('#start').addEventListener('click', () => call('room:start').catch(error => status(error.message, 'error')));
$('#copy-link').addEventListener('click', async () => {
  const link = `${location.origin}/cards/r/${room.code}`;
  try { await navigator.clipboard.writeText(link); status('Invite link copied.'); }
  catch { status(`Share this link: ${link}`); }
});
const leave = () => call('room:leave').catch(() => {}).then(() => goHome());
$('#leave-lobby').addEventListener('click', leave);
$('#leave-table').addEventListener('click', () => {
  // A bot takes over your seat, so leaving mid-game needs no confirmation.
  const midGame = room.playing && room.game?.seat >= 0;
  leave().then(() => { if (midGame) status('You left the table. A bot will play your seat.'); });
});

/* ---------- Table ---------- */

function cardHTML(card, { button = false, playable = true, small = false, index = null, picked: isPicked = false, attrs = '', cls: more = '' } = {}) {
  const s = suitOf(card), r = rankOf(card);
  const red = s === 'H' || s === 'D';
  const inner = `<span class="corner">${RANK[r] || r}<br>${SUIT[s].sym}</span><span class="pip">${SUIT[s].sym}</span>`;
  const cls = `card ${red ? 'red' : ''} ${small ? 'small' : ''} ${more}`;
  if (!button) return `<span class="${cls}" ${attrs} role="img" aria-label="${cardLabel(card)}">${inner}</span>`;
  const pick = index === null ? '' : ` data-i="${index}" aria-pressed="${isPicked}"`;
  return `<button type="button" class="${cls} ${playable ? 'can' : ''} ${isPicked ? 'picked' : ''}" ${attrs} data-card="${card}"${pick} aria-label="${cardLabel(card)}${playable ? '' : ', can’t play now'}" ${playable ? '' : 'aria-disabled="true"'}>${inner}</button>`;
}
// Shared piles (draw piles, spares, the BS pile) use the back you picked.
const myBack = () => (ownedBacks().some(back => back.id === profile.back) ? profile.back : 'red');
// A player's cards show their own back; bots borrow yours.
const seatBack = seat => { const s = room?.seats[seat]; return !s || s.bot ? myBack() : s.back || 'red'; };
const backHTML = (back, count) => `<span class="card back back-${esc(back)}" aria-hidden="true">${count != null ? `<b>${count}</b>` : ''}</span>`;

// The seat the table is drawn around: yours, or the player you follow as a spectator.
const viewSeat = () => (room.game.seat >= 0 ? room.game.seat : room.game.watching ?? 0);

function seatOrder() {
  // Seats around the table, starting with the player after you (or after the player you watch).
  // Dice games have no hand to follow, so spectators see every player up top.
  if (room.game.seat < 0 && (DICE_GAMES.has(room.game.id) || SHARED_TABLE.has(room.game.id))) return room.seats.map((_, i) => i);
  const me = viewSeat();
  return room.seats.map((_, i) => (me + 1 + i) % room.seats.length).filter(i => i !== me);
}

function playerChip(seat, extra = '') {
  const p = room.seats[seat];
  const v = room.game.view;
  const turn = v.turn === seat;
  return `<div class="seat ${turn ? 'turn' : ''} ${p.connected ? '' : 'away'}" data-player="${p.id}" data-seat="${seat % 6}">
    <span class="avatar" aria-hidden="true">${esc(p.emoji)}</span>
    <span class="seat-name">${esc(p.name)}${p.bot ? ' <small>bot</small>' : ''}${turn ? '<span class="sr"> (their turn)</span>' : ''}</span>
    <span class="seat-info">${extra}</span>
    <span class="bubble" aria-hidden="true"></span>
  </div>`;
}

// Upright phones: past three other players, one row of seats would scroll sideways and hide where cards
// come from. Every game with a row of players up top uses this, except the ones whose middle needs the
// full width (Chuggle's grid, Tile Rummy's board, Chunkergories' sheet, Yacht's score card). Instead the seats wrap around the felt: up the left side, across the top and down the right,
// in play order from the seat after yours.
const ringScreen = matchMedia('(max-width: 680px) and (orientation: portrait)');
function seatRing(seats, chip) {
  const ring = ringScreen.matches && seats.length > 3;
  $('#table .felt').classList.toggle('ring', ring);
  $('#opponents').classList.toggle('ring', ring);
  if (!ring) return seats.map(chip).join('');
  const side = Math.ceil((seats.length - 3) / 2);
  const group = (name, list) => `<div class="ring-${name}">${list.map(chip).join('')}</div>`;
  return group('top', seats.slice(side, seats.length - side)) + group('left', seats.slice(0, side).reverse()) + group('right', seats.slice(seats.length - side));
}
ringScreen.addEventListener('change', () => { if (room?.game && !$('#table').hidden) renderTable(); });

// Games where the whole table is on show and there's no hand to follow.
const SHARED_TABLE = new Set(['dutch', 'imposter', 'chunkergories', 'chuggle', 'chunknames']);
// Of those, games where the hand area never lights up for your turn.
const NO_TURN_GLOW = new Set(['dutch', 'chunkergories', 'chunknames']);

const nertz = createNertz({ getRoom: () => room, call, status, cardHTML, backHTML, seatBack, esc, playerChip, seatRing, renderSpectate: () => renderSpectate() });

// Cards and tiles fly between the hand, the seats and the board instead of popping in.
// Every element with data-fly="key" is measured before a redraw. Afterwards, an element whose key
// was in another part of the table glides over from there; a new key flies in from data-fly-from
// (keys to try, like the card that was in your hand) or data-fly-src (a selector, or seat:N for a player).
const flying = new Map();
let flyGame = null;
// Set by your own moves on the Tile Rummy board, so only those slide tiles around it. When someone
// else plays, tiles already on the board stay where they land and only the new ones fly in.
let flySlideBoard = false;
function flySnap() {
  const snap = new Map();
  if ($('#table').hidden || flyGame !== `${room?.game?.gameNo}:${room?.game?.id}`) return snap;
  for (const el of $('#table').querySelectorAll('[data-fly]')) {
    const rect = el.getBoundingClientRect();
    if (rect.width) snap.set(el.dataset.fly, { rect, area: el.closest('#hand,#center,#actions,#opponents')?.id });
  }
  return snap;
}
function flySource(el, snap) {
  for (const key of (el.dataset.flyFrom || '').split(' ')) if (key && snap.has(key)) return snap.get(key).rect;
  const src = el.dataset.flySrc;
  if (!src) return null;
  const node = src.startsWith('seat:')
    ? document.querySelector(`#opponents .seat[data-player="${CSS.escape(room.seats[Number(src.slice(5))]?.id || '')}"] .avatar`)
    : document.querySelector(src);
  return node?.getBoundingClientRect() ?? null;
}
function flyAfter(snap) {
  flyGame = `${room.game.gameNo}:${room.game.id}`;
  const slide = flySlideBoard;
  flySlideBoard = false;
  if (!snap.size || reducedMotion()) return trFlyFrom.clear();
  for (const el of $('#table').querySelectorAll('[data-fly]')) {
    const key = el.dataset.fly;
    if (flying.has(key)) { el.style.visibility = 'hidden'; continue; }
    const to = el.getBoundingClientRect();
    if (!to.width) continue;
    const before = snap.get(key);
    const area = el.closest('#hand,#center,#actions,#opponents')?.id;
    // Something that stayed put in its part of the table doesn't move, even if the layout shifted a little.
    // Tiles are the exception after your own Tile Rummy move or a re-sort: they slide to their new spots.
    const dropped = trFlyFrom.get(key);
    if (!dropped && before && before.area === area && !(slide && el.dataset.tile && (area === 'center' || area === 'hand'))) continue;
    const from = dropped || before?.rect || flySource(el, snap);
    if (!from) continue;
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    if (Math.hypot(dx, dy) < 3) continue;
    // A tile that only moved within the rack or the board (a re-sort, your own rearranging) glides there
    // in place, in a straight line, and stays visible the whole way. No copy, no arc.
    if (!dropped && before && before.area === area) {
      el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 280, easing: 'cubic-bezier(.3,.7,.25,1)' });
      continue;
    }
    // Something arriving from a seat or a pile starts near its own size, however big the source is.
    const scale = from.width / to.width;
    fly(el, key, dx, dy, before || dropped ? scale : Math.min(Math.max(scale, 0.5), 1.1), to, !before && !dropped);
  }
  trFlyFrom.clear();
}
function fly(el, key, dx, dy, scale, to, arriving) {
  const clone = el.cloneNode(true);
  clone.removeAttribute('data-fly');
  clone.removeAttribute('id');
  clone.classList.add('flyer');
  Object.assign(clone.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` });
  clone.style.setProperty('--w', `${to.width}px`);
  clone.style.setProperty('--tw', `${to.width}px`);
  $('#emote-layer').append(clone);
  el.style.visibility = 'hidden';
  // A played card lifts in an arc and lands with a small settle; a card sliding along the board just glides.
  // A card drawn into your hand slides straight off the pile, a beat after the card you played has left,
  // so the two never look like two cards being drawn.
  if (arriving && el.dataset.flyStyle === 'draw') {
    const anim = clone.animate([{ transform: `translate(${dx}px,${dy}px) scale(${scale})` }, { transform: 'none' }],
      { duration: 320, delay: 170, fill: 'backwards', easing: 'cubic-bezier(.25,.8,.3,1)' });
    return track(clone, key, anim);
  }
  const frames = arriving || Math.hypot(dx, dy) > 120
    ? [{ transform: `translate(${dx}px,${dy}px) scale(${scale}) rotate(-8deg)` },
      { transform: `translate(${dx * 0.45}px,${dy * 0.45 - 28}px) scale(${Math.max(scale, 1) * 1.12}) rotate(4deg)`, offset: 0.55 },
      { transform: 'scale(1.04) rotate(-1deg)', offset: 0.85 },
      { transform: 'none' }]
    : [{ transform: `translate(${dx}px,${dy}px) scale(${scale})` }, { transform: 'none' }];
  const anim = clone.animate(frames, { duration: frames.length > 2 ? 480 : 260, easing: 'cubic-bezier(.2,.7,.25,1)' });
  track(clone, key, anim);
}
function track(clone, key, anim) {
  flying.set(key, anim);
  const done = () => {
    clone.remove();
    flying.delete(key);
    const now = $('#table').querySelector(`[data-fly="${CSS.escape(key)}"]`);
    if (now) now.style.visibility = '';
  };
  anim.onfinish = done;
  anim.oncancel = done;
}

// A big hand (14 or more cards, or any hand too wide for the screen) splits into two overlapping rows,
// so every card stays big enough to read and tap instead of scrolling sideways or squeezing thin.
function splitHand() {
  const hand = $('#hand');
  hand.classList.remove('two-rows');
  const cards = [...hand.children].filter(el => el.classList.contains('card'));
  hand.style.setProperty('--n', Math.max(2, cards.length));
  if (cards.length < 4 || (cards.length < 14 && hand.scrollWidth <= hand.clientWidth + 2)) return;
  const top = Math.ceil(cards.length / 2);
  const gap = document.createElement('span');
  gap.className = 'hand-break';
  gap.setAttribute('aria-hidden', 'true');
  cards[top].before(gap);
  hand.classList.add('two-rows');
  hand.style.setProperty('--n', Math.max(2, top));
}

// Games that draw their own hand: Speed's cards and Tile Rummy's rack.
const OWN_HAND = new Set(['speed', 'tile-rummy']);

function renderTable() {
  const snap = flySnap();
  drawTable();
  flyAfter(snap);
}

function drawTable() {
  const { game } = room;
  const v = game.view;
  const gameName = room.games.find(g => g.id === game.id)?.name || '';
  $('#table-game').textContent = game.tables ? `${gameName} · Table ${game.table + 1} of ${game.tables.length}` : gameName;
  $('#table-code').textContent = room.code;
  $('#prompt').textContent = '';
  const watching = game.seat < 0;
  $('#table .felt').classList.remove('ring');
  $('#opponents').classList.remove('ring');
  renderReactBar(watching);
  if (game.id === 'nertz') {
    // Nertz is real time with drag and drop, so it draws its own table.
    nertz.render(v, watching);
    renderWatchers();
    return maybeShowResult();
  }
  nertz.reset();
  const myTurn = !watching && v.turn === game.seat && !v.over;
  const renderers = { spades: renderSpades, chunk: renderChunk, president: renderPresident, 'oh-hell': renderOhHell, bs: renderBS,
    'liars-dice': renderLiarsDice, bunco: renderBunco, 'pass-the-chunk': renderPassTheChunk, farkle: renderFarkle, yacht: renderYacht, dutch: renderDutch, imposter: imposter.renderTable, chuggle: renderChuggle, chunknames: renderChunknames,
    chunkergories: () => renderChunkergories({ room, $, esc, playerChip, act, setPrompt, scoreLine }),
    speed: renderSpeed, 'tile-rummy': renderTileRummy };
  $('#table').classList.toggle('dice-table', DICE_GAMES.has(game.id));
  $('#hand').classList.toggle('speed-hand', game.id === 'speed');
  $('#hand').classList.toggle('tile-rack', game.id === 'tile-rummy');
  if (DICE_GAMES.has(game.id)) startThrow(`${game.gameNo}:${v.rollNo}`);
  renderers[game.id](v, myTurn, watching);
  renderWatchers();
  if (OWN_HAND.has(game.id)) {
    const watched = watching ? room.seats[viewSeat()] : null;
    $('#hand').setAttribute('aria-label', watched ? `${watched.name}’s ${game.id === 'speed' ? 'hand' : 'rack'}` : `Your ${game.id === 'speed' ? 'hand' : 'rack'}`);
    $('#hand').classList.toggle('watched', watching);
    if (watching) renderSpectate();
    const turnName = v.turn != null && room.seats[v.turn] ? room.seats[v.turn].name : '';
    if (!myTurn && !v.over && turnName && !$('#prompt').dataset.keep) $('#prompt').textContent = watching ? `${turnName}’s turn.` : `Waiting for ${turnName}…`;
    delete $('#prompt').dataset.keep;
    return maybeShowResult();
  }
  if (DICE_GAMES.has(game.id) || SHARED_TABLE.has(game.id)) {
    // Dice games, Dutch and the word games show everyone's cards or dice on the table, so spectators get the bet row but no hand to follow.
    if (watching) renderSpectate({ follow: false });
    if (!NO_TURN_GLOW.has(game.id)) $('#hand').classList.toggle('my-turn', myTurn);
    const turnName = v.turn != null && room.seats[v.turn] ? room.seats[v.turn].name : '';
    if (!myTurn && !v.over && turnName && !$('#prompt').dataset.keep) $('#prompt').textContent = `Waiting for ${turnName}…`;
    delete $('#prompt').dataset.keep;
    return maybeShowResult();
  }
  const handKey = `${game.gameNo}:${(v.hand || []).join()}`;
  if (handKey !== pickedFor) { picked.clear(); pickedFor = handKey; }
  if (PICK_GAMES.has(game.id)) {
    // President and BS: tap cards to pick a set, then press Play.
    const can = !watching && (game.id === 'bs' ? v.myTurn : myTurn && v.plays.length > 0);
    // President's cards carry keys so a played set flies from your hand onto the pile (see presidentPile).
    const copies = {};
    const flyAttrs = card => (game.id === 'president' ? `data-fly="h-${card}-${(copies[card] = (copies[card] ?? -1) + 1)}"` : '');
    $('#hand').innerHTML = (v.hand || []).map((card, i) => cardHTML(card, { button: !watching, playable: can, index: i, picked: picked.has(i), attrs: flyAttrs(card) })).join('');
    $('#hand').classList.toggle('my-turn', Boolean(can));
  } else {
    const draw = game.id === 'chunk' ? chunkHTML : cardHTML;
    // Chunk has two of most cards, so each copy gets its own key. New cards fly in from the draw pile.
    const copies = {};
    const flyAttrs = card => (game.id === 'chunk' ? `data-fly="h-${card}-${(copies[card] = (copies[card] ?? -1) + 1)}" data-fly-src="#draw"` : '');
    $('#hand').innerHTML = (v.hand || []).map(card => draw(card, { button: !watching, playable: myTurn && v.playable.includes(card), attrs: flyAttrs(card) })).join('');
    $('#hand').classList.toggle('my-turn', myTurn);
  }
  splitHand();
  const watched = watching ? room.seats[viewSeat()] : null;
  $('#hand').setAttribute('aria-label', watched ? `${watched.name}’s hand` : 'Your hand');
  $('#hand').classList.toggle('watched', watching);
  renderTablePicker();
  if (watching) renderSpectate();
  const turnName = v.turn != null && room.seats[v.turn] ? room.seats[v.turn].name : '';
  if (!myTurn && !v.over && turnName && !$('#prompt').dataset.keep) $('#prompt').textContent = watching ? `${turnName}’s turn.` : `Waiting for ${turnName}…`;
  delete $('#prompt').dataset.keep;
  maybeShowResult();
}

function renderWatchers() {
  const watchers = room.watchers.filter(w => w.connected).length;
  $('#table-watchers').hidden = !watchers;
  $('#table-watchers').textContent = `👀 ${watchers}${room.betCount ? ` · 🪙 ${room.betCount}` : ''}`;
  $('#table-watchers').title = `${watchers} watching${room.betCount ? `, ${room.betCount} ${room.betCount === 1 ? 'bet' : 'bets'} on this game` : ''}`;
}

// The top card of the discard flies in from the hand that played it: yours (or the one you watch), or a seat.
function chunkTopAttrs(v) {
  const l = v.last;
  const by = l?.type === 'play' ? l.seat : null;
  const from = by === null || !v.played ? '' : by === viewSeat() ? `data-fly-from="h-${v.top}-0 h-${v.top}-1"` : `data-fly-src="seat:${by}"`;
  return `data-fly="top-${v.played}" ${from}`;
}

function renderChunk(v, myTurn) {
  $('#opponents').innerHTML = seatRing(seatOrder(), seat => {
    const n = v.handSizes[seat];
    const tag = n === 1 ? (v.called[seat] ? ' · Chunk!' : ' · last card') : '';
    const chip = playerChip(seat, `${n} card${n === 1 ? '' : 's'}${tag}`);
    return v.catchable.includes(seat) ? chip.replace('<span class="bubble"', `<button type="button" class="catch" data-catch="${seat}">Catch!</button><span class="bubble"`) : chip;
  });
  const colorName = COLOR[v.color];
  $('#center').innerHTML = `<div class="piles">
      <button type="button" class="pile" id="draw" ${myTurn && !v.drew && !v.pending && v.stock ? '' : 'disabled'} aria-label="Draw a card. ${v.stock} left">${backHTML(myBack(), v.stock)}<span>Draw</span></button>
      <div class="pile"><span class="stack">${v.under ? chunkHTML(v.under, { attrs: 'aria-hidden="true"' }).replace('class="card', 'class="under card') : ''}${chunkHTML(v.top, { attrs: chunkTopAttrs(v) })}</span><span>Color: <b class="swatch c-${colorName}">${colorName}</b></span></div>
      <p class="dir" aria-label="Play goes ${v.dir > 0 ? 'clockwise' : 'counterclockwise'}">${v.dir > 0 ? '↻' : '↺'}</p>
    </div>`;
  const name = seat => (seat === room.game.seat ? 'You' : room.seats[seat]?.name);
  const l = v.last;
  const lastText = !l ? '' : {
    play: () => `${name(l.seat)} played ${chunkLabel(l.card).toLowerCase()}${l.card[0] === 'W' ? ` and picked ${COLOR[l.color]}` : ''}.`,
    draw: () => `${name(l.seat)} drew a card.`,
    pass: () => `${name(l.seat)} passed.`,
    took: () => `${name(l.seat)} took ${l.count} card${l.count === 1 ? '' : 's'}.`,
    call: () => `${name(l.seat)} called Chunk!`,
    catch: () => `${name(l.seat)} caught ${name(l.target) === 'You' ? 'you' : name(l.target)}. Two cards for not calling Chunk!`
  }[l.type]?.() || '';
  if (myTurn) {
    const stack = v.pendingKind === 'W4' ? '+4' : '+2';
    const ask = v.pending
      ? v.playable.length ? `Stack a ${stack} or take ${v.pending} cards.` : `Take ${v.pending} cards.`
      : v.playable.length ? `Your turn: play a card${v.drew ? ' or pass' : ' or draw'}.` : v.drew || !v.stock ? 'Nothing matches. Pass.' : 'Nothing matches. Draw a card.';
    $('#prompt').textContent = `${lastText} ${ask}`.trim();
    $('#prompt').dataset.keep = '1';
  } else if (lastText) { $('#prompt').textContent = lastText; $('#prompt').dataset.keep = '1'; }
  const buttons = [];
  if (v.canCall) buttons.push('<button type="button" class="button primary chunk-call" id="call">Chunk!</button>');
  if (myTurn && v.pending) buttons.push(`<button type="button" class="button ghost" id="take">Take ${v.pending}</button>`);
  else if (myTurn && (v.drew || !v.stock)) buttons.push('<button type="button" class="button ghost" id="pass">Pass</button>');
  $('#actions').innerHTML = buttons.join('');
  $('#score-strip').textContent = '';
}

// Bids pick a number on a scroll wheel built into the page: flick or drag it, tap a number, or use the arrow keys.
// The number in the middle band is the bid. The wheel is only rebuilt when its numbers change, so a room
// update mid-scroll doesn't snap it back.
// A scroll wheel like a phone's picker: a column of options that snaps so one sits in the middle.
// options are { value, text, off }; an option that's off shows struck through and can't be bid.
function wheelHTML(id, options, label) {
  const items = options.map((o, i) => `<div class="bid-item" role="option" id="${id}-opt-${i}" data-value="${o.value}" aria-selected="false" ${o.off ? 'aria-disabled="true"' : ''}>${o.text}${o.off ? '<span class="sr"> (not allowed)</span>' : ''}</div>`).join('');
  return `<div class="bid-wheel" id="${id}" role="listbox" tabindex="0" aria-label="${label}"><div class="bid-pad" aria-hidden="true"></div>${items}<div class="bid-pad" aria-hidden="true"></div></div>`;
}
// Makes a wheel scroll, snap, click and use the arrow keys. onChange(option) runs whenever the middle option changes.
function bindWheel(wheel, start, onChange) {
  const options = [...wheel.querySelectorAll('.bid-item')];
  const last = options.length - 1;
  const row = () => options[0].offsetHeight || 1;
  let at = -1;
  const choose = index => {
    if (index === at) return;
    at = index;
    options.forEach((o, i) => o.setAttribute('aria-selected', String(i === index)));
    wheel.setAttribute('aria-activedescendant', options[index].id);
    onChange(options[index]);
  };
  const scrollTo = (index, smooth = true) => wheel.scrollTo({ top: index * row(), behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
  const current = () => Math.max(0, Math.min(last, Math.round(wheel.scrollTop / row())));
  scrollTo(start, false);
  choose(start);
  let frame = 0;
  wheel.addEventListener('scroll', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => choose(current())); });
  wheel.addEventListener('click', event => {
    const item = event.target.closest('.bid-item');
    if (item) scrollTo(options.indexOf(item));
  });
  wheel.addEventListener('keydown', event => {
    const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -3, PageDown: 3 }[event.key];
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? last : step ? Math.max(0, Math.min(last, current() + step)) : null;
    if (to === null) return;
    event.preventDefault();
    scrollTo(to);
    choose(to);
  });
}
const wheelOff = option => option.getAttribute('aria-disabled') === 'true';

// Spades and Oh Hell: how many tricks, 0 (or Nil) to max. Oh Hell's dealer can't make the bids add up.
function showBidWheel(max, { start = 0, nil = false, forbidden = null } = {}) {
  const key = `${max}:${forbidden}`;
  if ($('#bid-wheel')?.dataset.key === key) return;
  const options = Array.from({ length: max + 1 }, (_, n) => ({ value: n, text: n === 0 && nil ? 'Nil' : n, off: n === forbidden }));
  $('#actions').innerHTML = `<form id="bid-form" class="bids">
    <input type="hidden" id="bid" value="">
    ${wheelHTML('bid-wheel', options, 'Number of tricks')}
    <button class="button primary" type="submit">Bid</button></form>`;
  $('#bid-wheel').dataset.key = key;
  let first = Math.min(max, start);
  if (first === forbidden) first = first < max ? first + 1 : first - 1;
  bindWheel($('#bid-wheel'), first, option => {
    $('#bid').value = wheelOff(option) ? '' : option.dataset.value;
    $('#bid-form button[type=submit]').disabled = wheelOff(option);
  });
}

function renderSpades(v, myTurn, watching) {
  const me = viewSeat();
  const pos = seat => ['bottom', 'left', 'top', 'right'][(seat - me + 4) % 4];
  const bidText = seat => v.bids[seat] === null ? (v.phase === 'bid' ? 'bidding…' : '') : v.bids[seat] === 0 ? `Nil · took ${v.tricks[seat]}` : `Bid ${v.bids[seat]} · took ${v.tricks[seat]}`;
  $('#opponents').innerHTML = '';
  const shown = v.trick.length ? v.trick : [];
  $('#center').innerHTML = `<div class="spades-table">
    ${[0, 1, 2, 3].map(seat => `<div class="spot spot-${pos(seat)}">
      ${seat === me && !watching ? playerChip(seat, bidText(seat)).replace('class="seat', 'class="seat you') : playerChip(seat, bidText(seat) + (seat === (me + 2) % 4 ? ' · partner' : ''))}
      <div class="played">${(shown.find(p => p.seat === seat) && cardHTML(shown.find(p => p.seat === seat).card)) || ''}</div>
    </div>`).join('')}
    <div class="trick-note">${v.trickWinner != null ? `${esc(room.seats[v.trickWinner].name)} takes it` : v.broken ? 'Spades broken' : ''}</div>
  </div>`;
  if (v.phase === 'bid' && myTurn) {
    const partner = v.bids[(me + 2) % 4];
    $('#prompt').textContent = `Your bid: how many tricks will you take?${partner !== null ? ` Your partner bid ${partner === 0 ? 'nil' : partner}.` : ''}`;
    $('#prompt').dataset.keep = '1';
    showBidWheel(13, { start: 1, nil: true });
  } else {
    if (myTurn) { $('#prompt').textContent = v.trick.length ? 'Your turn. Follow suit if you can.' : v.broken ? 'Your lead.' : 'Your lead. Spades aren’t broken yet.'; $('#prompt').dataset.keep = '1'; }
    $('#actions').innerHTML = '';
  }
  if (v.phase === 'handOver' && v.handSummary) {
    $('#prompt').dataset.keep = '1';
    $('#prompt').textContent = v.handSummary.map(t => `${teamName(t.team)} ${t.delta >= 0 ? '+' : ''}${t.delta}${t.set ? ' (set)' : ''}${t.bagPenalty ? ' (bag penalty)' : ''}`).join(' · ');
  }
  $('#score-strip').innerHTML = `<p>Hand <b>${v.handNo}</b> · ${v.target} pts</p>
    ${[0, 1].map(t => {
      const mine = !watching && t === me % 2;
      const label = watching ? (mine ? `${room.seats[me].name}’s team` : 'Opponents') : mine ? 'Your team' : 'Opponents';
      return `<p class="${mine ? 'mine' : ''}" title="${esc(teamName(t))}"><b>${label} ${v.scores[t]}</b> <small>${v.bags[t]} bag${v.bags[t] === 1 ? '' : 's'}</small></p>`;
    }).join('')}`;
}


/* ---------- Speed ---------- */

// Speed is drag and drop: pick a card up and let go on a center pile. No highlights: every card looks
// the same. Dropping on a pile it doesn't fit sends it back and freezes your hand for a moment.
const SPEED_FREEZE_MS = 750;
const speedFits = (card, top) => Boolean(top) && [1, 12].includes(Math.abs(rankOf(card) - rankOf(top)));
let speedDrag = null; // { card, ghost, x0, y0, ox, oy, w, started, pointer, over }
let speedFrozenUntil = 0;
let speedFreezeTimer = 0;
let speedPending = null; // the card you dropped, waiting for the server to take it

// Your hand keeps its order on screen: a drawn card goes into the slot you just played from,
// whatever order the server lists the hand in.
let speedSlots = { key: '', slots: [] };
let speedLastSlot = -1;
function speedArrange(hand) {
  const key = `${room.game.gameNo}:${viewSeat()}`;
  if (speedSlots.key !== key) { speedSlots = { key, slots: [...hand] }; speedLastSlot = -1; }
  const slots = speedSlots.slots.map(card => (card && hand.includes(card) ? card : null));
  const fresh = hand.filter(card => !slots.includes(card));
  const gaps = slots.map((card, i) => (card ? -1 : i)).filter(i => i >= 0)
    .sort((a, b) => (b === speedLastSlot) - (a === speedLastSlot) || a - b);
  for (const card of fresh) {
    const gap = gaps.shift();
    if (gap === undefined) slots.push(card); else slots[gap] = card;
  }
  speedSlots.slots = slots;
  return slots;
}

function renderSpeed(v, myTurn, watching) {
  const me = viewSeat();
  const opp = 1 - me;
  const left = seat => v.handSizes[seat] + v.stocks[seat];
  $('#opponents').innerHTML = playerChip(opp, `${left(opp)} cards left`);
  const oppBack = room.seats[opp]?.back || 'blue';
  const myBack = room.seats[me]?.back || 'red';
  // Across the table: the other player's stock and their five cards, face down, like sitting opposite them.
  const oppHand = Array.from({ length: v.handSizes[opp] }, () => backHTML(oppBack)).join('');
  const side = p => `<div class="speed-side" id="speed-side-${p}" aria-label="Spare pile: ${v.sides[p]} cards">${v.sides[p] ? backHTML('blue', v.sides[p]) : '<span class="card slot" aria-hidden="true"></span>'}</div>`;
  const pile = p => {
    const top = v.centers[p];
    // A flipped card comes off the spare pile; a played one from the hand that played it.
    const src = v.by[p] < 0 ? `#speed-side-${p}` : v.by[p] === me ? '#speed-stock' : '#speed-opp-hand';
    const under = v.unders[p] ? cardHTML(v.unders[p], { cls: 'under', attrs: 'aria-hidden="true"' }) : '';
    const card = top ? cardHTML(top, { attrs: `data-fly="c-${top}" data-fly-src="${src}"` }) : '<span class="card slot" aria-hidden="true"></span>';
    return `<div class="speed-pile" data-pile="${p}" role="img" aria-label="Center pile ${p + 1}: ${top ? cardLabel(top) : 'empty'}"><span class="stack">${under}${card}</span></div>`;
  };
  $('#center').innerHTML = `<div class="speed-board">
    <div class="speed-opp" aria-label="${esc(room.seats[opp].name)}: ${v.handSizes[opp]} in hand, ${v.stocks[opp]} in stock">
      <div class="speed-stack-pile">${backHTML(oppBack, v.stocks[opp])}</div>
      <div class="speed-opp-hand" id="speed-opp-hand">${oppHand}</div>
    </div>
    <div class="speed-table">${side(0)}${pile(0)}${pile(1)}${side(1)}</div>
  </div>`;
  $('#actions').innerHTML = '';
  // Your side: your stock, then your five cards in the slots they keep.
  const slots = speedArrange(v.hand || []);
  const cards = slots.map(card => (card
    ? cardHTML(card, { button: !watching, cls: `speed-card ${card === speedPending || (speedDrag?.started && speedDrag.card === card) ? 'speed-lifted' : ''}`, attrs: `data-fly="c-${card}" data-fly-src="#speed-stock" data-fly-style="draw"` })
    : '<span class="card slot speed-gap" aria-hidden="true"></span>')).join('');
  $('#hand').innerHTML = `<div class="speed-stack-pile speed-stock" id="speed-stock" aria-label="${watching ? `${esc(room.seats[me].name)}’s` : 'Your'} stock: ${v.stocks[me]} cards">${v.stocks[me] ? backHTML(myBack, v.stocks[me]) : '<span class="card slot" aria-hidden="true"></span>'}</div>${cards}`;
  $('#hand').style.setProperty('--n', 6);
  $('#hand').classList.toggle('my-turn', false);
  $('#hand').classList.toggle('frozen', !watching && performance.now() < speedFrozenUntil);
  // The prompt only speaks up for a state change, so the table isn't covered in text.
  if (!watching && performance.now() < speedFrozenUntil) setPrompt('Wrong pile! Frozen…');
  else if (v.phase === 'ready') setPrompt('Ready… set…');
  else if (v.stuck) setPrompt('No moves. Flipping!');
  else setPrompt('');
  $('#score-strip').innerHTML = `<p>${esc(seatName(me))} <b>${left(me)}</b> left</p><p>${esc(seatName(opp))} <b>${left(opp)}</b> left</p>`;
}

function shake(el, text) {
  if (text) status(text, 'error');
  if (!el || reducedMotion()) return;
  el.animate([{ translate: '0' }, { translate: '-7px' }, { translate: '6px' }, { translate: '-4px' }, { translate: '2px' }, { translate: '0' }], { duration: 300, easing: 'ease-out' });
}

const speedLive = () => room?.game?.id === 'speed' && room.game.seat >= 0 && !room.game.view.over;

function speedFreeze() {
  speedFrozenUntil = performance.now() + SPEED_FREEZE_MS;
  clearTimeout(speedFreezeTimer);
  speedFreezeTimer = setTimeout(() => { if (speedLive()) renderTable(); }, SPEED_FREEZE_MS + 10);
}

// Sends a card to a pile. A card that doesn't fit there is a miss: it goes back and your hand freezes.
function speedPlay(card, pile, from) {
  const v = room.game.view;
  if (v.phase === 'ready' || v.stuck) {
    if (from) trFlyFrom.set(`c-${card}`, from);
    renderTable();
    return shake($(`#hand [data-card="${card}"]`), v.phase === 'ready' ? 'Get ready. The center cards flip in a moment.' : 'Hold on. New center cards are flipping.');
  }
  if (!speedFits(card, v.centers[pile])) {
    if (from) trFlyFrom.set(`c-${card}`, from);
    speedFreeze();
    renderTable();
    return shake($(`#hand [data-card="${card}"]`));
  }
  status('');
  speedLastSlot = speedSlots.slots.indexOf(card);
  speedPending = card;
  // The card lands on the pile from wherever you let go of it.
  if (from) trFlyFrom.set(`c-${card}`, from);
  call('game:act', { action: { type: 'play', card, pile } }).catch(error => {
    // The other player covered that pile a moment earlier: no penalty, the card just comes back.
    speedPending = null;
    renderTable();
    shake($(`#hand [data-card="${card}"]`), /can’t go|isn't in/.test(error.message) ? '' : error.message);
  }).finally(() => { if (speedPending === card) speedPending = null; });
}

function speedDown(event) {
  if (!speedLive() || speedDrag || event.button > 0) return;
  const el = event.target.closest('button[data-card]');
  if (!el) return;
  event.preventDefault();
  if (performance.now() < speedFrozenUntil) return shake(el);
  const r = el.getBoundingClientRect();
  speedDrag = { card: el.dataset.card, x0: event.clientX, y0: event.clientY, ox: event.clientX - r.left, oy: event.clientY - r.top, w: r.width, started: false, pointer: event.pointerId };
}

function speedPileAt(x, y) {
  const piles = [...document.querySelectorAll('#center .speed-pile')];
  // Generous drop zones: the pile's box plus a margin, so a quick fling still counts.
  const hit = piles.find(p => { const b = p.getBoundingClientRect(); return x > b.left - 14 && x < b.right + 14 && y > b.top - 18 && y < b.bottom + 18; });
  return hit ? Number(hit.dataset.pile) : null;
}

function speedMove(event) {
  const d = speedDrag;
  if (!d || event.pointerId !== d.pointer) return;
  const dx = event.clientX - d.x0, dy = event.clientY - d.y0;
  if (!d.started) {
    if (Math.hypot(dx, dy) < 4) return;
    const el = $(`#hand [data-card="${d.card}"]`);
    if (!el) { speedDrag = null; return; }
    const ghost = el.cloneNode(true);
    ghost.removeAttribute('data-fly');
    ghost.classList.add('speed-ghost');
    ghost.style.setProperty('--w', `${d.w}px`);
    ghost.style.left = `${d.x0 - d.ox}px`;
    ghost.style.top = `${d.y0 - d.oy}px`;
    document.body.append(ghost);
    el.classList.add('speed-lifted');
    Object.assign(d, { ghost, started: true });
  }
  event.preventDefault();
  d.ghost.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.08) rotate(${Math.max(-8, Math.min(8, dx / 30))}deg)`;
  const over = speedPileAt(event.clientX, event.clientY);
  if (over !== d.over) {
    d.over = over;
    document.querySelectorAll('#center .speed-pile').forEach(p => p.classList.toggle('drop-over', Number(p.dataset.pile) === over));
  }
}

function speedUp(event) {
  const d = speedDrag;
  if (!d || event.pointerId !== d.pointer) return;
  speedDrag = null;
  document.querySelectorAll('#center .speed-pile.drop-over').forEach(p => p.classList.remove('drop-over'));
  if (!d.started) return shake($(`#hand [data-card="${d.card}"]`), speedLive() ? 'Drag the card onto a center pile.' : '');
  const from = d.ghost.getBoundingClientRect();
  d.ghost.remove();
  if (!speedLive()) return;
  const pile = event.type === 'pointerup' ? speedPileAt(event.clientX, event.clientY) : null;
  if (pile === null) {
    // Let go away from the piles: the card glides back, no penalty.
    trFlyFrom.set(`c-${d.card}`, from);
    return renderTable();
  }
  speedPlay(d.card, pile, from);
}

$('#hand').addEventListener('pointerdown', speedDown);
addEventListener('pointermove', speedMove, { passive: false });
addEventListener('pointerup', speedUp);
addEventListener('pointercancel', speedUp);

// Keyboard players can't drag: Enter or Space on a card plays it on the first pile it fits, and a miss still freezes.
function playSpeed(button, event) {
  if (event?.detail !== 0) return;
  const v = room.game.view;
  if (v.over) return;
  if (performance.now() < speedFrozenUntil) return shake(button);
  const card = button.dataset.card;
  const pile = [0, 1].find(p => speedFits(card, v.centers[p]));
  speedPlay(card, pile ?? 0, null);
}

/* ---------- Tile Rummy ---------- */

// While it's your turn you move tiles on a copy of the board; Done sends the whole board to be checked.
// The board is a grid (see tiles.js): sets stay where they're put, and only the sets that need room slide.
let trWork = null;
// The rack sorts by color (runs side by side) or by number (groups side by side); the choice is kept.
let trSortBy = 'color';
try { if (localStorage.getItem('chunkford.cards.trSort') === 'number') trSortBy = 'number'; } catch { /* Use the default sort. */ }
let trDrag = null; // { id, el, ghost, x0, y0, ox, oy, started, pointer }
let trDragEnd = 0;
const trFlyFrom = new Map(); // tile fly key -> rect it should glide from (where you let go of it)

function trState(v) {
  const key = `${room.game.gameNo}:${v.moves}`;
  if (!trWork || trWork.key !== key) trWork = { key, sets: boardFrom(v.table, v.layout), rack: [...v.hand], sel: null };
  return trWork;
}

function trSummary(v, w) {
  const table = boardTable(w.sets);
  const before = new Set(v.table.flat());
  const added = table.flat().filter(id => !before.has(id));
  const bad = table.filter(set => !readSet(set)).length;
  const fresh = table.filter(set => set.every(id => !before.has(id)) && readSet(set));
  const value = fresh.reduce((sum, set) => sum + readSet(set).value, 0);
  return { before, added, bad, value, changed: added.length > 0 || !trSame(table.map(s => [...s].sort()).sort(), v.table.map(s => [...s].sort()).sort()) };
}
const trSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function renderTileRummy(v, myTurn, watching) {
  const me = viewSeat();
  const opened = v.opened[me];
  $('#opponents').innerHTML = seatOrder().map(seat => playerChip(seat, `${v.handSizes[seat]} tiles${v.opened[seat] ? '' : ' · not out yet'}`)).join('');
  const w = myTurn ? trState(v) : { sets: boardFrom(v.table, v.layout), rack: v.hand || [], sel: null };
  const sum = trSummary(v, w);
  // Tiles new to the board fly in from the player who laid them down.
  const by = v.last?.type === 'play' ? v.last.seat : null;
  const src = by === null || by === me ? '' : `seat:${by}`;
  const lifted = id => (trDrag?.started && trDrag.id === id ? ' tr-lifted' : '');
  const tile = id => tileHTML(id, { button: myTurn, selected: w.sel === id, where: 'set' })
    .replace('class="ntile', `class="ntile${lifted(id)}`)
    .replace('data-fly=', `${src ? `data-fly-src="${src}" ` : ''}data-fly=`);
  const sets = w.sets.map((s, i) => {
    const read = readSet(s.tiles);
    const label = read ? `${read.kind === 'run' ? 'Run' : 'Group'} worth ${read.value}` : 'Not a valid set yet';
    return `<div class="tr-set ${read ? '' : 'bad'}" data-set="${i}" role="group" aria-label="${label}" style="--r:${s.row};--c:${s.col};--len:${s.tiles.length}">${s.tiles.map(tile).join('')}</div>`;
  }).join('');
  const rows = Math.max(boardRows(w.sets) + (myTurn ? 2 : 1), 4);
  const empty = !w.sets.length && !myTurn ? '<p class="pile-note">No sets on the table yet.</p>' : '';
  $('#center').innerHTML = `<div class="tr-board">
    <div class="tr-scroll"><div class="tr-grid ${myTurn ? 'live' : ''}" id="tr-grid" style="--rows:${rows}" data-rows="${rows}">${sets}${empty}</div></div>
    <div class="tr-pool" id="tr-pool" aria-label="${v.stock} tiles left in the pool"><span class="ntile back" aria-hidden="true"></span><span>${v.stock} left</span></div>
  </div>`;
  trFill();
  $('#hand').innerHTML = sortTiles(w.rack, trSortBy).map(id => tileHTML(id, { button: myTurn, selected: w.sel === id, where: 'rack' })
    .replace('class="ntile', `class="ntile${lifted(id)}`)
    .replace('data-fly=', 'data-fly-src="#tr-pool .ntile" data-fly=')).join('')
    || '<p class="hint">Rack empty</p>';
  $('#hand').classList.toggle('my-turn', myTurn);
  const buttons = [];
  if (myTurn) {
    const ready = sum.added.length && !sum.bad && (opened || sum.value >= v.firstMeld);
    if (sum.changed) {
      buttons.push(`<button type="button" class="button primary" id="tr-done" ${ready ? '' : 'aria-disabled="true"'}>Done</button>`);
      buttons.push('<button type="button" class="button ghost" id="tr-reset">Undo all</button>');
    } else buttons.push(`<button type="button" class="button ghost" id="tr-draw">${v.stock ? 'Draw a tile' : 'Pass'}</button>`);
    const first = opened ? '' : ` First play: new sets from your rack worth ${v.firstMeld}+ (yours: ${sum.value}).`;
    setPrompt(w.sel ? 'Tap a spot on the board to put the tile there.'
      : sum.bad ? `Sets outlined in red aren’t runs or groups yet.${first}`
      : sum.changed ? `Press Done to play ${sum.added.length} tile${sum.added.length === 1 ? '' : 's'}.${first}`
      : `Your turn: drag tiles onto the board. Or ${v.stock ? 'draw' : 'pass'}.${first}`);
  } else if (v.last) {
    const l = v.last;
    setPrompt(`${seatName(l.seat)} ${l.type === 'play' ? `played ${l.tiles.length} tile${l.tiles.length === 1 ? '' : 's'}` : l.type === 'draw' ? 'drew a tile' : 'passed'}.${v.turn != null && !v.over ? ` ${seatName(v.turn) === 'You' ? 'Your' : `${seatName(v.turn)}’s`} turn.` : ''}`);
  }
  if (!watching && w.rack.length > 1) {
    const next = trSortBy === 'color' ? 'number' : 'color';
    buttons.push(`<button type="button" class="button ghost" id="tr-sort" aria-label="Sort rack by ${next}, now by ${trSortBy}">Sort by ${next}</button>`);
  }
  $('#actions').innerHTML = buttons.join('');
  $('#score-strip').innerHTML = `<p>${opened ? 'You’re out on the table' : `First play needs ${v.firstMeld}+`}</p><p>${v.stock} tiles in the pool</p>`;
  if (watching) $('#score-strip').innerHTML = `<p>${v.stock} tiles in the pool</p>`;
}

// The grid gets at least enough rows to fill the space it has, so there's always felt to drop on.
function trFill() {
  const grid = $('#tr-grid');
  const scroll = grid?.parentElement;
  if (!grid || !scroll.clientHeight) return;
  const rowH = grid.offsetHeight / Number(grid.dataset.rows);
  const need = Math.floor((scroll.clientHeight - 8) / rowH);
  if (need > Number(grid.dataset.rows)) { grid.dataset.rows = need; grid.style.setProperty('--rows', need); }
}
addEventListener('resize', () => { if (room?.game?.id === 'tile-rummy') trFill(); });

// Where a point on screen is on the grid: the row, and the column in cells (fractional).
function trCell(x, y) {
  const grid = $('#tr-grid');
  if (!grid) return null;
  const r = grid.getBoundingClientRect();
  const rows = Number(grid.dataset.rows);
  const cell = r.width / COLS;
  const rowH = r.height / rows;
  if (x < r.left - cell * 0.5 || x > r.right + cell * 0.5 || y < r.top - rowH * 0.5 || y > r.bottom + rowH) return null;
  return { row: Math.max(0, Math.min(rows, Math.floor((y - r.top) / rowH))), x: Math.max(0, Math.min(COLS - 0.01, (x - r.left) / cell)) };
}

// Moves a tile to the rack or a spot on the board. Returns false (and says why) if that move isn't allowed.
function trMove(v, w, id, dest) {
  const before = new Set(v.table.flat());
  const opened = v.opened[room.game.seat];
  if (dest === 'rack') {
    if (!v.hand.includes(id)) { status('Tiles from the table have to stay on the table.', 'error'); return false; }
    if (w.rack.includes(id)) return false;
    takeTile(w.sets, id);
    w.rack.push(id);
  } else {
    if (!opened && before.has(id)) { status('On your first play, build new sets from your own rack.', 'error'); return false; }
    const trial = cloneBoard(w.sets);
    takeTile(trial, id);
    const target = dropTarget(trial, dest.row, dest.x);
    if (!opened && target?.set.tiles.some(t => before.has(t))) { status('On your first play, build new sets from your own rack.', 'error'); return false; }
    dropTile(trial, id, dest.row, dest.x);
    w.sets = trial;
    if (w.rack.includes(id)) w.rack.splice(w.rack.indexOf(id), 1);
  }
  w.sel = null;
  status('');
  flySlideBoard = true;
  return true;
}

function trMyTurn() {
  const v = room?.game?.view;
  return room?.game?.id === 'tile-rummy' && v && v.turn === room.game.seat && !v.over;
}

// Taps still work: tap a tile, then a spot on the board (or the rack to take it back).
function trTap(event) {
  if (room?.game?.id !== 'tile-rummy') return false;
  if (performance.now() - trDragEnd < 400) return true; // the click that ends a drag
  if (!trMyTurn()) return false;
  const v = room.game.view;
  const tile = event.target.closest('[data-tile]');
  const inRack = event.currentTarget.id === 'hand';
  const w = trState(v);
  const id = tile?.dataset.tile;
  if (w.sel && id === w.sel) { w.sel = null; renderTable(); return true; }
  if (w.sel) {
    if (inRack) { if (trMove(v, w, w.sel, 'rack')) renderTable(); return true; }
    const at = trCell(event.clientX, event.clientY);
    if (at) { if (trMove(v, w, w.sel, at)) renderTable(); return true; }
  }
  if (!id) return Boolean(event.target.closest('#tr-grid'));
  if (!v.opened[room.game.seat] && new Set(v.table.flat()).has(id)) { status('On your first play, build new sets from your own rack.', 'error'); return true; }
  w.sel = id;
  status('');
  renderTable();
  return true;
}

/* Dragging tiles. The tile follows your finger; where you let go is where it lands. */
function trDown(event) {
  if (!trMyTurn() || trDrag || event.button > 0) return;
  const el = event.target.closest('button[data-tile]');
  if (!el) return;
  const r = el.getBoundingClientRect();
  trDrag = { id: el.dataset.tile, x0: event.clientX, y0: event.clientY, ox: event.clientX - r.left, oy: event.clientY - r.top, w: r.width, h: r.height, started: false, pointer: event.pointerId };
}

function trMoveEvent(event) {
  const d = trDrag;
  if (!d || event.pointerId !== d.pointer) return;
  const dx = event.clientX - d.x0;
  const dy = event.clientY - d.y0;
  if (!d.started) {
    if (Math.hypot(dx, dy) < 4) return;
    const el = document.querySelector(`#table [data-tile="${CSS.escape(d.id)}"]`);
    if (!el) { trDrag = null; return; }
    const ghost = el.cloneNode(true);
    ghost.classList.add('tr-ghost');
    ghost.classList.remove('selected');
    ghost.style.setProperty('--tw', `${d.w}px`);
    ghost.style.left = `${d.x0 - d.ox}px`;
    ghost.style.top = `${d.y0 - d.oy}px`;
    document.body.append(ghost);
    el.classList.add('tr-lifted');
    d.ghost = ghost;
    d.started = true;
    trWork && (trWork.sel = null);
    document.querySelectorAll('#table .ntile.selected').forEach(t => t.classList.remove('selected'));
  }
  event.preventDefault();
  d.ghost.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.08)`;
  d.x = event.clientX; d.y = event.clientY;
  if (!d.frame) d.frame = requestAnimationFrame(() => { d.frame = 0; trMark(d); });
}

// Shows where the tile will land: a highlight on the cell under it.
function trMark(d) {
  const grid = $('#tr-grid');
  if (!grid || trDrag !== d) return;
  const at = trCell(d.x - d.ox + d.w / 2, d.y - d.oy + d.h / 2);
  let mark = grid.querySelector('.tr-mark');
  if (!at || at.row >= Number(grid.dataset.rows)) { mark?.remove(); return; }
  if (!mark) { mark = document.createElement('div'); mark.className = 'tr-mark'; grid.append(mark); }
  mark.style.setProperty('--r', at.row);
  mark.style.setProperty('--c', Math.floor(at.x));
}

function trUp(event) {
  const d = trDrag;
  if (!d || event.pointerId !== d.pointer) return;
  cancelAnimationFrame(d.frame);
  trDrag = null;
  if (!d.started) return; // a tap: the click handler takes it
  trDragEnd = performance.now();
  const from = d.ghost.getBoundingClientRect();
  d.ghost.remove();
  const v = room.game.view;
  const w = trState(v);
  const cx = event.clientX - d.ox + d.w / 2;
  const cy = event.clientY - d.oy + d.h / 2;
  // The rack's tiles can stick up above its box, so its top is whichever is higher.
  const rackTop = Math.min($('#hand').getBoundingClientRect().top, ...[...$('#hand').children].map(el => el.getBoundingClientRect().top));
  const overRack = cy >= rackTop - 8;
  const at = !overRack && trCell(cx, cy);
  let moved = false;
  if (overRack) moved = w.rack.includes(d.id) || trMove(v, w, d.id, 'rack');
  else if (at) moved = trMove(v, w, d.id, at);
  // The tile glides the last bit from where you let go into its spot (or back where it came from).
  trFlyFrom.set(`t-${d.id}`, from);
  renderTable();
  if (!moved && !overRack && !at) status('');
}

function trCancel() {
  const d = trDrag;
  if (!d) return;
  trDrag = null;
  if (!d.started) return;
  trFlyFrom.set(`t-${d.id}`, d.ghost.getBoundingClientRect());
  d.ghost.remove();
  renderTable();
}

for (const zone of ['#hand', '#center']) $(zone).addEventListener('pointerdown', trDown);
addEventListener('pointermove', trMoveEvent, { passive: false });
addEventListener('pointerup', trUp);
addEventListener('pointercancel', trCancel);

/* ---------- President, Oh Hell and BS ---------- */

const PICK_GAMES = new Set(['president', 'bs']);
const picked = new Set();
let pickedFor = '';
const RANK_WORD = { 14: 'Aces', 13: 'Kings', 12: 'Queens', 11: 'Jacks' };
const COUNT_WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const claimText = (count, r) => `${COUNT_WORD[count] || count} ${count === 1 ? (RANK_NAME[r] || String(r)) : rankWord(r)}`;
const rankWord = (r, count = 2) => (count === 1 ? (RANK_NAME[r] || String(r)) : RANK_WORD[r] || `${r}s`);
const TITLE = { president: 'President', vp: 'VP', citizen: 'Citizen', 'vice-scum': 'Vice-Scum', scum: 'Scum' };
const seatName = seat => (seat === room.game.seat ? 'You' : room.seats[seat]?.name || 'Someone');
const setPrompt = text => { $('#prompt').textContent = text; $('#prompt').dataset.keep = '1'; };

function togglePick(button, v) {
  if (button.getAttribute('aria-disabled')) { status('Wait for your turn.'); return; }
  const i = Number(button.dataset.i);
  if (picked.has(i)) picked.delete(i);
  else {
    if (room.game.id === 'president') {
      // A President play is one rank, so picking another rank starts over.
      const r = rankOf(v.hand[i]);
      for (const j of [...picked]) if (rankOf(v.hand[j]) !== r) picked.delete(j);
    }
    if (room.game.id === 'bs' && picked.size >= 4) { status('You can play up to 4 cards.'); return; }
    picked.add(i);
  }
  status('');
  renderTable();
}

function pickedCards(v) { return [...picked].map(i => v.hand[i]); }

function renderPresident(v, myTurn) {
  $('#opponents').innerHTML = seatRing(seatOrder(), seat => {
    const out = v.finished.indexOf(seat);
    const title = v.ranks ? TITLE[v.ranks[seat]] : '';
    const info = out >= 0 ? `Out #${out + 1}` : `${v.handSizes[seat]} cards${v.passed[seat] ? ' · passed' : ''}`;
    return playerChip(seat, [title, info].filter(Boolean).join(' · '));
  });
  const pile = v.pile;
  $('#center').innerHTML = `<div class="pile-row">${pile ? `<div class="fan">${presidentPile(pile)}</div><p class="pile-note">${esc(seatName(pile.seat))} played ${describeSet(pile.cards)}</p>` : '<p class="pile-note">New pile. The leader plays any set.</p>'}</div>`;
  const me = room.game.seat;
  if (v.phase === 'handOver' && v.lastOrder) {
    setPrompt(`Hand ${v.handNo} done: ${v.lastOrder.map((seat, i) => `${i + 1}. ${seatName(seat)}`).join(', ')}`);
  } else if (myTurn) {
    const sel = pickedCards(v);
    const valid = v.plays.some(play => play.length === sel.length && play.every(c => rankOf(c) === rankOf(sel[0] || 'X0')));
    const need = pile && (pile.cards.length === 1 ? 'one higher card' : `${pile.cards.length} higher cards of one rank`);
    setPrompt(pile ? (v.plays.length ? `Beat ${describeSet(pile.cards)} with ${need}, or pass.` : `You can’t beat ${describeSet(pile.cards)}. Pass.`) : 'Your lead: tap 1–4 cards of one rank, then Play.');
    const playButton = v.plays.length ? `<button type="button" class="button primary" id="play-picked" ${valid ? '' : 'disabled'}>Play${sel.length ? ` ${sel.length}` : ''}</button>` : '';
    $('#actions').innerHTML = `${playButton}${pile ? '<button type="button" class="button ghost" id="pass">Pass</button>' : ''}`;
  }
  if (!myTurn) $('#actions').innerHTML = '';
  const swap = (v.swaps || [])[0];
  const swapText = swap && v.handNo > 1 && me >= 0 ? (swap.from === me ? ` · You gave ${swap.gave.map(cardShort).join(' ')} and got ${swap.got.map(cardShort).join(' ')}` : ` · You got ${swap.gave.map(cardShort).join(' ')} and gave ${swap.got.map(cardShort).join(' ')}`) : '';
  $('#score-strip').innerHTML = `<p>Hand <b>${v.handNo}</b> of ${v.totalHands}${me >= 0 && v.ranks ? ` · You’re ${TITLE[v.ranks[me]]}` : ''}${swapText}</p><p>${scoreLine(v.scores)}</p>`;
}

// The set on the pile flies in from whoever played it: from your hand if it was you (or the player you
// watch), otherwise from their seat. Each play gets its own keys, so cards already down stay put.
function presidentPile(pile) {
  const mine = pile.seat === viewSeat();
  const copies = {};
  return pile.cards.map((card, i) => {
    const copy = (copies[card] = (copies[card] ?? -1) + 1);
    const from = mine ? `data-fly-from="h-${card}-${copy} h-${card}-${copy ? 0 : 1}"` : `data-fly-src="seat:${pile.seat}"`;
    return cardHTML(card, { attrs: `data-fly="pile-${pile.seat}-${pile.cards.join('.')}-${i}" ${from}` });
  }).join('');
}

// "a 7", "a pair of 7s", "three Kings", "four Aces"
function describeSet(cards) {
  const r = rankOf(cards[0]);
  const one = RANK_NAME[r] || String(r);
  if (cards.length === 1) return `${/^[AE8]/.test(one) ? 'an' : 'a'} ${one}`;
  return `${cards.length === 2 ? 'a pair of' : ['', '', '', 'three', 'four'][cards.length] || cards.length} ${rankWord(r)}`;
}
const cardShort = card => `${RANK[rankOf(card)] || rankOf(card)}${SUIT[suitOf(card)].sym}`;
const scoreLine = scores => scores.map((score, seat) => ({ score, seat })).sort((a, b) => b.score - a.score).slice(0, 4).map(({ score, seat }) => `${esc(seatName(seat))} <b>${score}</b>`).join(' · ');

function renderOhHell(v, myTurn, watching) {
  const bidText = seat => (v.bids[seat] === null ? (v.phase === 'bid' ? 'bidding…' : '') : `Bid ${v.bids[seat]} · took ${v.tricks[seat]}`);
  $('#opponents').innerHTML = seatRing(seatOrder(), seat => playerChip(seat, `${bidText(seat)}${seat === v.dealer ? ' · dealer' : ''}`));
  const trumpName = SUIT[v.trump].name;
  $('#center').innerHTML = `<div class="pile-row">
      <div class="trump"><span class="pile-note">Trump</span>${cardHTML(v.trumpCard, { small: true })}</div>
      <div class="trick-row">${v.trick.map(p => `<figure>${cardHTML(p.card)}<figcaption>${esc(seatName(p.seat))}</figcaption></figure>`).join('') || `<p class="pile-note">${v.phase === 'bid' ? `${v.size} card${v.size === 1 ? '' : 's'} each this hand` : 'Waiting for the lead'}</p>`}</div>
    </div>`;
  const me = room.game.seat;
  if (v.trickWinner != null) setPrompt(`${seatName(v.trickWinner)} ${v.trickWinner === me ? 'take' : 'takes'} the trick.`);
  if (v.phase === 'handOver' && v.handSummary) setPrompt(v.handSummary.map(h => `${seatName(h.seat)} ${h.made ? `+${h.delta}` : 'missed'}`).join(' · '));
  if (v.phase === 'bid' && myTurn) {
    setPrompt(`Trump is ${trumpName}. How many tricks will you take?${v.forbidden !== null && v.forbidden >= 0 && v.forbidden <= v.size ? ` As dealer you can’t bid ${v.forbidden}.` : ''}`);
    showBidWheel(v.size, { start: 0, forbidden: v.forbidden });
  } else {
    if (myTurn) setPrompt(v.trick.length ? `Your turn. Follow ${SUIT[suitOf(v.trick[0].card)].name} if you can.` : `Your lead. Trump is ${trumpName}.`);
    $('#actions').innerHTML = '';
  }
  const mine = me >= 0 && v.bids[me] !== null ? ` · You bid ${v.bids[me]}, took ${v.tricks[me]}` : '';
  $('#score-strip').innerHTML = `<p>Hand <b>${v.handNo}</b> of ${v.totalHands} · ${v.size} card${v.size === 1 ? '' : 's'}${mine}</p><p>${scoreLine(v.scores)}</p>`;
}

let bsTimer = null;
function renderBS(v, myTurn, watching) {
  $('#opponents').innerHTML = seatRing(seatOrder(), seat => playerChip(seat, `${v.handSizes[seat]} card${v.handSizes[seat] === 1 ? '' : 's'}`));
  const claim = v.claim;
  const reveal = v.reveal;
  $('#center').innerHTML = `<div class="pile-row">
      <div class="pile">${backHTML(myBack(), v.pile || (reveal ? 0 : null))}<span>${v.pile} in the pile</span></div>
      ${reveal ? `<div class="fan">${reveal.cards.map(c => cardHTML(c)).join('')}</div>` : claim ? `<p class="claim"><b>${esc(seatName(claim.seat))}</b> ${claim.seat === room.game.seat ? 'say' : 'says'} ${claimText(claim.count, claim.rank)}</p>` : `<p class="claim">Next claim: <b>${rankWord(v.rank)}</b></p>`}
    </div>`;
  clearInterval(bsTimer);
  const buttons = [];
  if (reveal) {
    setPrompt(reveal.lie ? `BS! ${seatName(reveal.caller)} caught ${seatName(claim.seat) === 'You' ? 'you' : seatName(claim.seat)}. ${seatName(reveal.loser)} ${reveal.loser === room.game.seat ? 'take' : 'takes'} ${reveal.taken} cards.` : `It was true. ${seatName(reveal.caller)} ${reveal.caller === room.game.seat ? 'take' : 'takes'} ${reveal.taken} cards.`);
  } else if (claim) {
    const ends = Date.now() + claim.closesIn;
    const tick = () => { const left = Math.max(0, Math.ceil((ends - Date.now()) / 1000)); const el = $('#bs-count'); if (el) el.textContent = left; };
    if (v.canCall) {
      setPrompt(`Call BS on ${seatName(claim.seat)}?`);
      buttons.push(`<button type="button" class="button bs-call" id="call-bs">BS! <span class="bs-count" id="bs-count" aria-hidden="true"></span></button>`);
      if (!v.allowed) buttons.push('<button type="button" class="button ghost" id="allow">Let it go</button>');
    } else setPrompt(claim.seat === room.game.seat ? 'Waiting to see if anyone calls BS… ' : `Waiting for calls… `);
    if (!v.canCall) buttons.push('<span class="countdown" id="bs-count"></span>');
    queueMicrotask(() => { tick(); bsTimer = setInterval(tick, 250); });
  } else if (v.myTurn) {
    const n = picked.size;
    setPrompt(`Your turn: play 1–4 cards as ${rankWord(v.rank).toLowerCase()}. True or not, it’s up to you.`);
    buttons.push(`<button type="button" class="button primary" id="play-picked" ${n ? '' : 'disabled'}>Play ${n || ''} as ${rankWord(v.rank, n || 2).toLowerCase()}</button>`);
  }
  $('#actions').innerHTML = buttons.join('');
  $('#score-strip').innerHTML = `<p>Claims go A, 2, 3 … K, then back to A.${v.decks > 1 ? ' Two decks: up to 8 of each rank.' : ''}</p>`;
}

// A big room plays at several tables at once. Spectators, and players whose table has finished,
// switch between tables here; a player can always come back to their own table.
function renderTablePicker() {
  const { game } = room;
  if (!game.tables || game.over) return;
  const mine = game.seat >= 0 ? game.table : game.myTable ?? -1;
  if (mine >= 0 && !game.tables[mine].over) return;
  if (mine === game.table && !$('#prompt').dataset.keep) {
    $('#prompt').textContent = 'Your table is done. Watch the other tables while they finish.';
    $('#prompt').dataset.keep = '1';
  }
  $('#actions').insertAdjacentHTML('beforeend', `<div class="spectate" role="group" aria-label="Choose a table to watch">
    <span class="spectate-label">Table</span>
    ${game.tables.map((table, t) => {
      const people = table.players.filter(p => !p.bot).map(p => p.name);
      const who = people.length ? people.join(', ') : 'Bots';
      return `<button type="button" class="spectate-pick table-pick" data-table="${t}" aria-pressed="${t === game.table}" title="${esc(who)}">
        ${t === mine ? 'Yours' : `Table ${t + 1}`}<small>${table.over ? 'done' : esc(who)}</small></button>`;
    }).join('')}
  </div>`);
}

// Spectators pick whose hand to follow. It sits where a player's action buttons would go.
function renderSpectate({ follow = true } = {}) {
  const me = viewSeat();
  if (!follow) {
    $('#actions').insertAdjacentHTML('beforeend', `<div class="spectate">${betRow()}</div>`);
    if ($('#bet-dialog').open && (room.myBet || !room.betsOpen)) $('#bet-dialog').close();
    return;
  }
  $('#actions').insertAdjacentHTML('beforeend', `<div class="spectate" role="group" aria-label="Choose whose hand to watch">
    <span class="spectate-label">Watching</span>
    ${room.seats.map((p, seat) => `<button type="button" class="spectate-pick" data-follow="${esc(p.id)}" data-player="${esc(p.id)}" data-seat="${seat % 6}" aria-pressed="${seat === me}">
      <span aria-hidden="true">${esc(p.emoji)}</span>${esc(p.name)}${p.bot ? ' <small>bot</small>' : ''}</button>`).join('')}
  </div>${betRow()}`);
  if ($('#bet-dialog').open && (room.myBet || !room.betsOpen)) $('#bet-dialog').close();
}

/* ---------- Spectator bets ---------- */

function betRow() {
  const bet = room.myBet;
  if (bet) return `<p class="bet-row"><span class="bet-chip">🪙 ${bet.stake}</span> on <b>${esc(memberName(bet.target)?.name || 'someone')}</b>. Win ${bet.stake * 2} back if they win.</p>`;
  if (!room.betsOpen) return '<p class="bet-row">Bets are closed for this game.</p>';
  const cap = betCap(profile);
  if (cap < 1) return `<p class="bet-row">You need 4 chips to bet. You have ${profile.chips}.</p>`;
  return `<p class="bet-row"><button type="button" class="button ghost bet-open" id="bet-open">🪙 Bet up to ${cap} chips</button></p>`;
}

function stakeError(value, cap) {
  if (!/^\d+$/.test(value)) return 'Enter a whole number of chips.';
  const stake = Number(value);
  if (stake < 1) return 'Bet at least 1 chip.';
  if (stake > cap) return `You can bet up to ${cap} chips.`;
  return '';
}

function openBetDialog() {
  const cap = betCap(profile);
  const follow = viewSeat();
  $('#bet-players').innerHTML = room.seats.map((p, seat) => `<label class="bet-player">
    <input type="radio" name="bet-target" value="${esc(p.id)}" ${seat === follow ? 'checked' : ''}>
    <span><span aria-hidden="true">${esc(p.emoji)}</span> ${esc(p.name)}${p.bot ? ' <small>bot</small>' : ''}</span></label>`).join('');
  const stake = $('#bet-stake');
  stake.max = cap;
  stake.value = Math.min(cap, Math.max(1, Math.floor(cap / 2)));
  $('#bet-note').textContent = `Up to ${cap} chips: 25% of your ${profile.chips}, and never more than 25. Win and you get double back. Lose and the chips are gone.`;
  fieldError('bet');
  updateBetButton();
  $('#bet-dialog').showModal();
  $('#bet-players input:checked')?.focus();
}

function updateBetButton() {
  const value = $('#bet-stake').value;
  const stake = Number(value);
  $('#bet-submit').textContent = /^\d+$/.test(value) && stake >= 1 ? `Bet ${stake} chip${stake === 1 ? '' : 's'}` : 'Place bet';
}

$('#actions').addEventListener('click', event => { if (event.target.closest('#bet-open')) openBetDialog(); });
$('#bet-stake').addEventListener('input', () => { fieldError('bet'); updateBetButton(); });
$('#bet-cancel').addEventListener('click', () => $('#bet-dialog').close());
$('#bet-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.getAttribute('aria-busy') === 'true') return;
  const cap = betCap(profile);
  const value = $('#bet-stake').value.trim();
  const problem = stakeError(value, cap);
  if (problem) { fieldError('bet', problem); $('#bet-stake').focus(); return; }
  const target = form.elements['bet-target'].value;
  const stake = Number(value);
  form.setAttribute('aria-busy', 'true');
  $('#bet-submit').disabled = true;
  try {
    const { gameNo, chips } = await call('bet:place', { target, stake });
    placeBet(profile, { code: room.code, gameNo, target, stake }, chips);
    renderProfile();
    $('#bet-dialog').close();
    if (room?.playing) renderTable();
  } catch (error) {
    fieldError('bet', error.message);
  } finally {
    form.removeAttribute('aria-busy');
    $('#bet-submit').disabled = false;
  }
});

function announceBet(settled) {
  if (!settled) return;
  const name = memberName(settled.target)?.name || 'Your pick';
  renderProfile();
  status(settled.won ? `${name} won! Your bet paid ${settled.stake * 2} chips.` : `${name} didn’t win. You lost ${settled.stake} chips.`, settled.won ? '' : 'warn');
  floatEmote(room?.you, settled.won ? '🤑' : '💸', settled.won ? `+${settled.stake}` : `−${settled.stake}`);
}

/* ---------- Dutch ---------- */

const dutchValue = card => { const r = rankOf(card); return r === 13 ? 0 : r === 14 ? 1 : r >= 11 ? 10 : r; };
let dutchTimer = null;
let dutchFlipShown = '';

// One card of a grid: face up if the view shows it, otherwise the owner's card back.
// attrs carries the animation keys (data-fly…) from dutchFly.
function dutchSlotHTML(seat, slot, card, { small = false, can = false, attrs = '', flip = false } = {}) {
  const back = seatBack(seat);
  const face = card ? cardHTML(card, { small, cls: flip ? 'dutch-flip' : '' }) : `<span class="card back back-${esc(back)} ${small ? 'small' : ''}" aria-hidden="true"></span>`;
  const where = `${seat === room.game.seat ? 'Your' : `${seatName(seat)}’s`} ${slot < 2 ? 'top' : 'bottom'} ${slot % 2 ? 'right' : 'left'} card`;
  const label = card ? `${where}: ${cardLabel(card)}` : `${where}, face down`;
  if (!can) return `<span class="dutch-slot" ${attrs} role="img" aria-label="${label}">${face}</span>`;
  return `<button type="button" class="dutch-slot can" ${attrs} data-dslot="${slot}" aria-label="${label}">${face}</button>`;
}

// Keep the last draw in view while the card it replaced flies to the discard. A direct discard
// flies from the draw spot with its face already showing.
function dutchFly(v) {
  const l = v.last;
  const done = v.turns - 1; // the turn the last move ended
  const slotKey = (seat, slot) => `data-fly="dg-${seat}-${slot}"`;
  let top = '';
  if (l?.type === 'swap') top = `data-fly="dtop-${done}" data-fly-from="dg-${l.seat}-${l.slot}"`;
  else if (l?.type === 'discard') top = `data-fly="dtop-${done}" data-fly-from="dheld-${done}"`;
  // A card swapped out of a grid turns face up as it lands. A drawn card thrown away was already face up for everyone.
  const flipKey = `${room.game.gameNo}:${done}`;
  const flips = l?.type === 'swap' && flipKey !== dutchFlipShown && !reducedMotion();
  if (flips) dutchFlipShown = flipKey;
  const held = v.holding ? `data-fly="dheld-${v.turns}"` : '';
  return { slotKey, top, held, flips };
}

function renderDutch(v, myTurn, watching) {
  const me = room.game.seat;
  const acting = myTurn && !v.over;
  const mineClickable = acting && v.phase === 'hold';
  const fly = dutchFly(v);
  // At the end, the board being shown turns its cards face up once.
  const revealKey = `${room.game.gameNo}:${v.revealing}`;
  const flipSeat = v.revealing !== null && v.revealing !== undefined && revealKey !== dutchFlipShown && !reducedMotion() ? v.revealing : null;
  if (flipSeat !== null) dutchFlipShown = revealKey;

  $('#opponents').innerHTML = seatOrder().map(seat => {
    const grid = `<span class="dutch-mini">${v.grids[seat].map((card, slot) => dutchSlotHTML(seat, slot, card, { small: true, attrs: fly.slotKey(seat, slot), flip: flipSeat === seat })).join('')}</span>`;
    // Every seat keeps a line for its tag, so seats stay the same size whatever is in them.
    const tag = `<b class="dutch-tag">${v.totals?.[seat] != null ? `${v.totals[seat]} pts` : v.dutch === seat ? 'Dutch!' : ''}</b>`;
    const chip = playerChip(seat, `${grid}${tag}`);
    return v.revealing === seat ? chip.replace('class="seat ', 'class="seat dutch-revealing ') : chip;
  }).join('');

  const emptyPile = '<span class="card empty-pile" aria-hidden="true"></span>';
  const shown = v.publicDraw ?? (v.drawn ? { seat: v.turn, card: v.drawn, from: v.drawnFrom } : null);
  const drawer = shown ? esc(seatName(shown.seat)) : '';
  const drawCaption = shown ? `<span class="dutch-drawer" title="${drawer}">${drawer}</span> ${shown.from === 'discard' ? 'took' : 'drew'}` : 'Latest draw';
  const drawnCard = shown ? cardHTML(shown.card) : emptyPile;
  const topCard = v.top ? cardHTML(v.top, { attrs: fly.top, cls: fly.flips ? 'dutch-flip' : '' }) : emptyPile;
  $('#center').innerHTML = `<div class="piles dutch-piles">
      <button type="button" class="pile" id="dutch-draw" ${acting && v.phase === 'draw' && v.stock ? '' : 'disabled'} aria-label="Draw from the stock. ${v.stock} left">${backHTML(myBack(), v.stock)}<span>Draw</span></button>
      <button type="button" class="pile" id="dutch-take" ${acting && v.phase === 'draw' && v.top ? '' : 'disabled'} aria-label="${v.top ? `Take the ${cardLabel(v.top)}` : 'The discard pile is empty'}">${topCard}<span>Discard${v.top ? ` <span class="dutch-points">· ${dutchValue(v.top)}</span>` : ''}</span></button>
      <div class="pile dutch-held"><span class="dutch-held-card" ${fly.held}>${drawnCard}</span><span class="dutch-draw-caption">${drawCaption}</span></div>
    </div>`;

  if (watching && !v.over) $('#hand').innerHTML = `<div class="dutch-watch"><p class="hint">You’re watching this game. You’ll get a seat in the next one.</p></div>`;
  else {
    const mine = v.totals?.[me] != null ? `<p class="dutch-total">${v.totals[me]} pts</p>` : '';
    $('#hand').innerHTML = `<div class="dutch-grid ${v.revealing === me ? 'dutch-revealing' : ''}">${(v.grids[me] || []).map((card, slot) => dutchSlotHTML(me, slot, card, { can: mineClickable, attrs: fly.slotKey(me, slot), flip: flipSeat === me })).join('')}</div>${mine}`;
  }

  const name = seat => seatName(seat);
  const spot = slot => `${slot < 2 ? 'top' : 'bottom'} ${slot % 2 ? 'right' : 'left'}`;
  const l = v.last;
  const lastText = !l ? '' : {
    draw: () => `${name(l.seat)} drew ${l.card ? `the ${cardLabel(l.card)} ` : ''}from the stock.`,
    take: () => `${name(l.seat)} took the ${cardLabel(l.card)}.`,
    swap: () => `${name(l.seat)} swapped a card into the ${spot(l.slot)} and threw away the ${cardLabel(l.card)}.`,
    discard: () => `${name(l.seat)} discarded the ${cardLabel(l.card)}.`,
    dutch: () => `${name(l.seat)} called Dutch! Everyone else gets one more turn.`
  }[l.type]?.() || '';

  clearInterval(dutchTimer);
  const buttons = [];
  if (v.over) setPrompt('Cards up!');
  else if (v.phase === 'reveal') setPrompt(v.revealing === null ? 'Cards up! Here’s everyone’s board…' : `${v.revealing === me ? 'Your' : `${seatName(v.revealing)}’s`} board: ${v.totals[v.revealing]} ${v.totals[v.revealing] === 1 ? 'point' : 'points'}.`);
  else if (v.phase === 'memorize') {
    if (watching) setPrompt('Everyone is memorizing their bottom two cards…');
    else {
      setPrompt('Memorize your bottom two cards. They flip back over in ');
      const count = document.createElement('b');
      count.id = 'dutch-count';
      count.setAttribute('role', 'timer');
      $('#prompt').append(count, ' seconds.');
      const ends = Date.now() + v.memorizeMs;
      const tick = () => {
        if (!count.isConnected) { clearInterval(dutchTimer); return; }
        const left = String(Math.max(0, Math.ceil((ends - Date.now()) / 1000)));
        if (count.textContent !== left) count.textContent = left;
      };
      tick();
      dutchTimer = setInterval(tick, 250);
    }
  } else if (acting && v.phase === 'draw') {
    setPrompt(`${lastText} Your turn: draw from the stock or take the discard.${v.canDutch ? ' Or call Dutch if you think you’re lowest.' : ''}`.trim());
    if (v.canDutch) buttons.push('<button type="button" class="button primary dutch-call" id="dutch-call">Dutch!</button>');
  } else if (acting && v.phase === 'hold') {
    setPrompt(v.drawnFrom === 'discard' ? 'Tap one of your cards to swap it out.' : `Tap one of your cards to swap it out, or discard the ${cardLabel(v.drawn)}.`);
    if (v.drawnFrom === 'stock') buttons.push('<button type="button" class="button ghost" id="dutch-discard">Discard</button>');
  } else if (lastText) setPrompt(lastText);
  $('#actions').innerHTML = buttons.join('');
  $('#hand').classList.toggle('my-turn', mineClickable);
  $('#score-strip').innerHTML = `<p>Lowest wins · K 0 · A 1 · J Q 10${v.dutch != null && !v.over ? ` <b>${esc(seatName(v.dutch))} called Dutch.</b>` : ''}</p>`;
}

function dutchSlotClick(event) {
  const button = event.target.closest('[data-dslot]');
  if (!button || room?.game?.id !== 'dutch') return;
  if (room.game.view.phase === 'hold') act({ type: 'swap', slot: Number(button.dataset.dslot) });
}
$('#hand').addEventListener('click', dutchSlotClick);
$('#opponents').addEventListener('click', dutchSlotClick);
$('#center').addEventListener('click', event => {
  if (event.target.closest('#dutch-draw')) act({ type: 'draw' });
  if (event.target.closest('#dutch-take')) act({ type: 'take' });
});
$('#actions').addEventListener('click', event => {
  if (event.target.closest('#dutch-call')) act({ type: 'dutch' });
  if (event.target.closest('#dutch-discard')) act({ type: 'discard' });
});

const teamName = t => `${room.seats[t].name} & ${room.seats[t + 2].name}`;

/* ---------- Chuggle ---------- */

// Trace touching letters with a finger or the mouse (or tap them one by one, then tap the last one again).
// The grid is only rebuilt when the board changes, so a trace in progress survives the updates that arrive
// while you play. The other players sit below the grid, where they can't cover the clock.
const chug = { key: '', path: [], tracing: false, dragged: false, endsAt: 0, timer: null };
const chugTile = face => face.toLowerCase();
const chugWord = (board, path) => path.map(i => chugTile(board[i])).join('');
const chugNear = (size, a, b) => a !== b && Math.abs(Math.floor(a / size) - Math.floor(b / size)) <= 1 && Math.abs((a % size) - (b % size)) <= 1;

const chugPoints = n => (n <= 4 ? 1 : n === 5 ? 2 : n === 6 ? 3 : n === 7 ? 5 : 11);
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function renderChuggle(v, myTurn, watching) {
  const me = room.game.seat;
  const playing = v.phase === 'play';
  const board = playing ? v.board : v.review?.board || v.board;
  const key = `${room.game.gameNo}:${v.round}:${v.phase}`;
  const fresh = chug.key !== key || !$('#center .chug');
  if (fresh) Object.assign(chug, { key, path: [], tracing: false });

  $('#opponents').innerHTML = '';
  $('#actions').innerHTML = '';
  $('#hand').innerHTML = watching && playing ? '<p class="hint">You’re watching. You’ll get a seat in the next game.</p>' : '';
  $('#hand').insertAdjacentHTML('beforeend', `<div class="chug-seats">${seatOrder().map(seat => {
    const extra = playing ? `${v.counts[seat]} word${v.counts[seat] === 1 ? '' : 's'}` : `${v.scores[seat]} pts${v.review ? ` · +${v.review.roundPoints[seat]}` : ''}`;
    return playerChip(seat, extra);
  }).join('')}</div>`);

  if (fresh) {
    $('#center').innerHTML = `<div class="chug ${playing ? '' : 'done'}">
      <p class="chug-clock"><span id="chug-time" class="countdown"></span> <small id="chug-when"></small></p>
      <div class="chug-grid" style="--size:${v.size}" role="group" aria-label="Letter grid">
        ${board.map((face, i) => `<button type="button" class="chug-tile${face.length > 1 ? ' two' : ''}" data-tile="${i}" ${playing && !watching ? '' : 'disabled'} aria-label="${esc(face)}">${esc(face)}</button>`).join('')}
      </div>
      <p class="chug-word" id="chug-word" aria-live="polite"></p>
      ${playing ? '' : `<div class="chug-review" id="chug-review"></div>`}
    </div>`;
  }
  chugPaint(board);

  // The clock counts down on this device between updates from the server.
  chug.endsAt = Date.now() + v.msLeft;
  $('#chug-when').textContent = playing ? `left in round ${v.round} of ${v.rounds}` : v.phase === 'over' ? '' : v.round < v.rounds ? 'until the next round' : 'until final scores';
  clearInterval(chug.timer);
  const tick = () => { const el = $('#chug-time'); if (!el) return clearInterval(chug.timer); el.textContent = v.phase === 'over' ? 'Final' : clock(chug.endsAt - Date.now()); el.classList.toggle('low', playing && chug.endsAt - Date.now() < 20000); };
  tick();
  if (v.phase !== 'over') chug.timer = setInterval(tick, 250);

  if (playing) {
    const mine = v.mine || [];
    const pts = mine.reduce((s, x) => s + x.pts, 0);
    if (!watching && mine.length) setPrompt(`${mine.length} word${mine.length === 1 ? '' : 's'} · ${pts} point${pts === 1 ? '' : 's'}`);
  } else {
    const r = v.review;
    const order = room.seats.map((_, seat) => seat).sort((a, b) => r.roundPoints[b] - r.roundPoints[a]);
    $('#chug-review').innerHTML = `<h3>Round ${r.round} results</h3><ol>${order.map(seat => `<li class="${seat === me ? 'mine' : ''}"><b>${esc(seatName(seat))} +${r.roundPoints[seat]}</b>
        <span>${r.words[seat].map(x => (x.shared ? `<s title="Someone else found it too">${esc(x.w)}</s>` : `${esc(x.w)}<sup>${x.pts}</sup>`)).join(' ') || '<i>no words</i>'}</span></li>`).join('')}</ol>
      ${r.missed.length ? `<p class="hint">Nobody found: ${r.missed.map(esc).join(', ')} (${r.total} words on the board)</p>` : ''}`;
    if (v.phase !== 'over') setPrompt(v.round < v.rounds ? `Round ${v.round} done. A new grid is coming.` : 'That was the last round.');
  }
  $('#score-strip').innerHTML = `<p>Round <b>${v.round}</b> of ${v.rounds} · ${v.size}×${v.size}</p><p>${scoreLine(v.scores)}</p>`;
}

function chugPaint(board) {
  const word = chugWord(board, chug.path);
  const lit = chug.path;
  document.querySelectorAll('.chug-tile').forEach(el => {
    const i = Number(el.dataset.tile);
    const at = lit.indexOf(i);
    el.classList.toggle('on', at >= 0);
    el.classList.toggle('last', at >= 0 && at === lit.length - 1);
  });
  const out = $('#chug-word');
  if (out) out.textContent = word.toUpperCase();
}

function chugSubmit(word) {
  const v = room?.game?.view;
  if (!v || v.phase !== 'play' || room.game.seat < 0) return;
  word = word.toLowerCase().replace(/[^a-z]/g, '');
  const path = chug.path.slice();
  chug.path = [];
  chugPaint(v.board);
  if (!word) return;
  if (word.length < v.minLen) return chugFlash(path, 'bad', `Words need at least ${v.minLen} letters.`);
  call('game:act', { action: { type: 'word', word } })
    .then(() => chugFlash(path, 'good', `${word.toUpperCase()} +${chugPoints(word.length)}`))
    .catch(error => chugFlash(path, 'bad', error.message));
}

function chugFlash(path, kind, text) {
  status(text, kind === 'bad' ? 'error' : '');
  for (const i of path) {
    const el = document.querySelector(`.chug-tile[data-tile="${i}"]`);
    if (!el) continue;
    el.classList.remove('good', 'bad');
    void el.offsetWidth;
    el.classList.add(kind);
    setTimeout(() => el.classList.remove(kind), 450);
  }
}

// Feedback as a swipe picks up a tile: it gets pushed a little the way the finger is moving, then settles.
// The first tile of a trace is pressed down instead. Going back a tile nudges the one you return to.
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
function chugNudge(size, from, to) {
  const el = document.querySelector(`.chug-tile[data-tile="${to}"]`);
  if (!el) return;
  navigator.vibrate?.(6);
  if (calmMotion.matches || !el.animate) return;
  const settle = chug.path.includes(to) ? 'scale(.94)' : 'none';
  if (from === null) return el.animate([{ transform: 'scale(1)' }, { transform: 'scale(.84)', offset: 0.45 }, { transform: settle }], { duration: 200, easing: 'ease-out' });
  const dx = (to % size) - (from % size), dy = Math.floor(to / size) - Math.floor(from / size);
  const push = Math.max(4, el.offsetWidth * 0.14);
  el.animate([
    { transform: `translate(${-dx * push * 0.5}px, ${-dy * push * 0.5}px) scale(.96)` },
    { transform: `translate(${dx * push}px, ${dy * push}px) scale(.9)`, offset: 0.4 },
    { transform: settle }
  ], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1.2)' });
}

// The tile under the pointer, only when it's near the tile's middle, so diagonal swipes don't clip a neighbor.
function chugTileAt(x, y) {
  const el = document.elementFromPoint(x, y)?.closest('.chug-tile');
  if (!el) return null;
  const box = el.getBoundingClientRect();
  const dx = x - (box.left + box.width / 2), dy = y - (box.top + box.height / 2);
  return Math.hypot(dx, dy) <= box.width * 0.42 ? Number(el.dataset.tile) : null;
}

$('#center').addEventListener('pointerdown', event => {
  const el = event.target.closest('.chug-tile');
  const v = room?.game?.view;
  if (!el || el.disabled || room.game.id !== 'chuggle' || v.phase !== 'play') return;
  event.preventDefault();
  const i = Number(el.dataset.tile);
  const size = Math.sqrt(v.board.length);
  const last = chug.path[chug.path.length - 1];
  if (chug.path.length && i === last) return chugSubmit(chugWord(v.board, chug.path));
  if (chug.path.length && chugNear(size, last, i) && !chug.path.includes(i)) { chug.path.push(i); chugNudge(size, last, i); }
  else { chug.path = [i]; chugNudge(size, null, i); }
  Object.assign(chug, { tracing: true, dragged: false });
  // Touch screens hold the pointer on the first tile; let go so the swipe can reach the others.
  if (el.hasPointerCapture?.(event.pointerId)) el.releasePointerCapture(event.pointerId);
  chugPaint(v.board);
});
window.addEventListener('pointermove', event => {
  if (!chug.tracing || room?.game?.id !== 'chuggle') return;
  const v = room.game.view;
  const i = chugTileAt(event.clientX, event.clientY);
  if (i === null) return;
  const size = Math.sqrt(v.board.length);
  const last = chug.path[chug.path.length - 1];
  if (i === chug.path[chug.path.length - 2]) { chug.path.pop(); chugNudge(size, last, i); }
  else if (chugNear(size, last, i) && !chug.path.includes(i)) { chug.path.push(i); chugNudge(size, last, i); }
  else return;
  chug.dragged = true;
  chugPaint(v.board);
});
window.addEventListener('pointerup', () => {
  if (!chug.tracing) return;
  chug.tracing = false;
  const v = room?.game?.view;
  if (chug.dragged && chug.path.length > 1 && v) chugSubmit(chugWord(v.board, chug.path));
});
window.addEventListener('pointercancel', () => { chug.tracing = false; });
/* ---------- Chunknames ---------- */

// Two teams find their words on a 5×5 grid. Clue givers see the key; teammates tap words.
const CN_TEAMS = ['Orange', 'Teal'];
const CN_KINDS = ['Orange word', 'Teal word', 'blank', 'trap word'];
const cnTeamOf = seat => seat % 2;

function cnTile(v, word, i) {
  const owner = v.revealed[i];
  const tapped = v.uncovered[i];
  const hint = owner === null && v.key ? v.key[i] : null;
  const cls = ['cn-tile', owner !== null ? `cn-o${owner}` : '', owner !== null && !tapped ? 'cn-late' : '', hint !== null ? `cn-k${hint}` : ''].filter(Boolean).join(' ');
  const state = tapped ? `, ${CN_KINDS[owner]}` : hint !== null ? `, key: ${CN_KINDS[hint]}` : owner !== null ? `, was ${CN_KINDS[owner]}` : '';
  const face = `<span>${esc(word)}</span>${owner === 3 || hint === 3 ? '<i aria-hidden="true">💣</i>' : ''}`;
  if (v.canGuess && !tapped) return `<button type="button" class="${cls} can" data-cn="${i}" aria-label="Guess ${esc(word)}${state}">${face}</button>`;
  return `<span class="${cls}" role="img" aria-label="${esc(word)}${state}">${face}</span>`;
}

function renderChunknames(v, myTurn, watching) {
  const me = room.game.seat;
  const team = t => CN_TEAMS[t];
  const playing = !v.over;
  $('#opponents').innerHTML = [0, 1].map(t => `<div class="cn-team cn-t${t} ${playing && v.turnTeam === t ? 'on' : ''}" role="group" aria-label="Team ${team(t)}">
      <p class="cn-team-name"><b>${team(t)}</b> ${v.left[t]} left</p>
      ${v.teams[t].map(seat => {
        const chip = playerChip(seat, `${seat === v.givers[t] ? 'Clue giver' : 'Guesser'}${seat === me ? ' · you' : ''}`);
        return seat === me ? chip.replace('class="seat', 'class="seat you') : chip;
      }).join('')}
    </div>`).join('');

  const clue = v.clue && playing ? `<p class="cn-clue cn-t${v.clue.team}"><span>${team(v.clue.team)}’s clue</span> <b>${esc(v.clue.word)}</b> <b>${v.clue.count}</b></p>` : '';
  $('#center').innerHTML = `<div class="cn-board ${v.key ? 'keyed' : ''} ${v.canGuess ? 'guessing' : ''}">${clue}
      <div class="cn-grid">${v.words.map((word, i) => cnTile(v, word, i)).join('')}</div>
    </div>`;

  // The clue form keeps what someone is typing when the table refreshes for other reasons.
  const formKey = `${room.game.gameNo}:${v.log.length}:${v.turnTeam}`;
  const form = $('#cn-clue-form');
  if (v.canClue) {
    if (!form || form.dataset.key !== formKey) {
      $('#hand').innerHTML = `<form class="cn-clue-form" id="cn-clue-form" data-key="${formKey}">
          <label class="sr" for="cn-word">Clue word</label>
          <input id="cn-word" name="word" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="24" required placeholder="One word">
          <input type="hidden" id="cn-count" name="count" value="2">
          ${wheelHTML('cn-count-wheel', Array.from({ length: 9 }, (_, i) => ({ value: i + 1, text: i + 1 })), 'How many words')}
          <button class="button primary" type="submit">Give clue</button>
        </form>`;
      bindWheel($('#cn-count-wheel'), 1, option => { $('#cn-count').value = option.dataset.value; });
    }
  } else {
    const clues = v.log.filter(l => l.type === 'clue').slice(-4);
    $('#hand').innerHTML = clues.length
      ? `<ol class="cn-log" aria-label="Recent clues">${clues.map(l => `<li class="cn-t${l.team}"><span>${team(l.team)}</span> <b>${esc(l.word)}</b> ${l.count}</li>`).join('')}</ol>`
      : `<p class="hint">${watching ? 'You’re watching this game.' : v.key ? 'You see the key. Your team sees only the words.' : 'Your clue giver sees which words are yours.'}</p>`;
  }
  $('#hand').classList.toggle('my-turn', Boolean(v.canClue || v.canGuess));

  const name = seat => seatName(seat);
  const l = v.log[v.log.length - 1];
  const lastText = !l ? '' : {
    clue: () => `${name(l.seat)} gave ${team(l.team)} the clue ${l.word.toUpperCase()} ${l.count}.`,
    guess: () => `${name(l.seat)} tapped ${l.word.toUpperCase()}: ${l.owner === l.team ? 'a hit!' : l.owner === 3 ? 'the trap word!' : l.owner === 2 ? 'a blank.' : `a ${team(l.owner)} word.`}`,
    pass: () => `${name(l.seat)} stopped guessing for ${team(l.team)}.`
  }[l.type]?.() || '';
  const giverName = name(v.givers[v.turnTeam]);
  const mine = v.myTeam === v.turnTeam;
  let ask;
  if (v.over) ask = `${team(v.winner)} wins! ${v.how === 'trap' ? `${team(1 - v.winner)} tapped the trap word.` : 'They found all their words.'}`;
  else if (v.phase === 'clue') ask = v.canClue ? `Give ${team(v.turnTeam)} a one-word clue and a number.` : mine ? `Waiting for ${giverName} to give your team a clue…` : `${giverName} is thinking of a clue for ${team(v.turnTeam)}…`;
  else if (v.canGuess) ask = `Tap a word. ${v.guessesLeft} guess${v.guessesLeft === 1 ? '' : 'es'} left${v.canPass ? ', or stop guessing' : ''}.`;
  else ask = mine ? 'Your team is guessing…' : `${team(v.turnTeam)} is guessing…`;
  setPrompt(v.over ? ask : `${lastText} ${ask}`.trim());

  $('#actions').innerHTML = v.canPass ? '<button type="button" class="button ghost" id="cn-pass">Stop guessing</button>' : '';
  $('#score-strip').innerHTML = [0, 1].map(t => `<p class="${v.myTeam === t ? 'mine' : ''}"><b>${team(t)}</b> ${v.counts[t] - v.left[t]} of ${v.counts[t]}</p>`).join('')
    + `<p>${team(v.first)} went first · 💣 one trap word</p>`;
}

$('#center').addEventListener('click', event => {
  const tile = event.target.closest('[data-cn]');
  if (tile && room?.game?.id === 'chunknames') act({ type: 'guess', index: Number(tile.dataset.cn) });
});
$('#hand').addEventListener('submit', event => {
  if (event.target.id !== 'cn-clue-form') return;
  event.preventDefault();
  const data = new FormData(event.target);
  act({ type: 'clue', word: String(data.get('word') || '').trim(), count: Number(data.get('count')) });
});
$('#actions').addEventListener('click', event => {
  if (event.target.closest('#cn-pass')) act({ type: 'pass' });
});

/* ---------- Dice games ---------- */

const DICE_GAMES = new Set(['liars-dice', 'bunco', 'pass-the-chunk', 'farkle', 'yacht']);
// Games that draw their own table with no hand of cards to follow.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const FACE_WORD = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
const facesWord = (count, face) => `${COUNT_WORD[count] || count} ${face}${count === 1 ? '' : 's'}`;
function diceSkin() { return profile.owned?.dice?.includes(profile.diceSkin) ? profile.diceSkin : 'ivory'; }
const diceSel = new Set();
let diceSelFor = '';

// One die. With index it's a button you can tap to pick or hold it.
// Throw animation: each new roll (view.rollNo) tumbles in, flickers through faces, then lands.
// Re-renders during the throw pick up where it left off, so table updates don't restart it.
const THROW_MS = 760;
const THROW_STAGGER = 80;
const LAND_AT = 0.72;
let throwKey = '';
let throwAt = 0;
let throwElapsed = null;
function startThrow(key) {
  if (key !== throwKey) { throwKey = key; throwAt = performance.now(); requestAnimationFrame(tumble); }
  const elapsed = performance.now() - throwAt;
  throwElapsed = !reducedMotion() && elapsed < THROW_MS + 6 * THROW_STAGGER ? elapsed : null;
}
const pipsFor = face => Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[face]?.includes(i) ? 'on' : ''}"></i>`).join('');
// Until a die lands it shows random faces, then its real one.
function tumble() {
  const elapsed = performance.now() - throwAt;
  const flying = document.querySelectorAll('.die.throw');
  for (const el of flying) {
    const lands = Number(el.style.getPropertyValue('--i')) * THROW_STAGGER + THROW_MS * LAND_AT;
    const face = elapsed < lands ? 1 + Math.floor(Math.random() * 6) : Number(el.dataset.face);
    if (el.dataset.showing !== String(face) && (elapsed >= lands || Math.random() < 0.45)) { el.innerHTML = pipsFor(face); el.dataset.showing = face; }
  }
  if (flying.length && elapsed < THROW_MS + 6 * THROW_STAGGER) requestAnimationFrame(tumble);
}

// One die. With index it's a button you can tap to pick or hold it. With thrown (its place in the roll)
// it plays the throw animation for the current roll.
function dieHTML(face, { index, on = false, disabled = false, small = false, hit = false, hidden = false, thrown } = {}) {
  const pips = Array.from({ length: 9 }, (_, i) => `<i class="${!hidden && PIPS[face]?.includes(i) ? 'on' : ''}"></i>`).join('');
  const flying = thrown !== undefined && throwElapsed !== null && !hidden;
  const throwAttrs = flying ? ` data-face="${face}" style="--i:${thrown};--dir:${thrown % 2 ? 1 : -1};animation-delay:${Math.round(thrown * THROW_STAGGER - throwElapsed)}ms"` : '';
  const cls = `die dv die-${diceSkin()} ${small ? 'small' : ''} ${on ? 'on' : ''} ${hit ? 'hit' : ''} ${hidden ? 'hidden' : ''} ${flying ? 'throw' : ''}`;
  const label = hidden ? 'Hidden die' : `Die showing ${face}`;
  if (index === undefined) return `<span class="${cls}" role="img" aria-label="${label}"${throwAttrs}>${pips}</span>`;
  return `<button type="button" class="${cls}" data-die="${index}" aria-pressed="${on}" ${disabled ? 'aria-disabled="true"' : ''} aria-label="${label}"${throwAttrs}>${pips}</button>`;
}
const diceRow = (dice, opts = {}) => `<div class="dice-row">${dice.map((d, i) => dieHTML(d, typeof opts === 'function' ? opts(d, i) : opts)).join('')}</div>`;

// Farkle scoring, the same as the server's, so the buttons can show what a pick is worth.
function farkleScore(dice) {
  if (!dice.length) return null;
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dice) c[d] += 1;
  if (dice.length === 6) {
    if (c.includes(6)) return 3000;
    if ([1, 2, 3, 4, 5, 6].every(f => c[f] === 1)) return 1500;
    if (c.filter(n => n === 3).length === 2) return 2500;
    if (c.filter(n => n === 2).length === 3 || (c.includes(4) && c.includes(2))) return 1500;
  }
  let score = 0;
  for (let f = 1; f <= 6; f++) {
    const n = c[f];
    if (n >= 3) score += n === 5 ? 2000 : n === 4 ? 1000 : f === 1 ? 1000 : f * 100;
    else if (f === 1) score += n * 100;
    else if (f === 5) score += n * 50;
    else if (n) return null;
  }
  return score;
}

function resetDiceSel(key, keep = []) {
  if (key !== diceSelFor) { diceSel.clear(); keep.forEach(i => diceSel.add(i)); diceSelFor = key; }
}

function renderLiarsDice(v, myTurn, watching) {
  const me = room.game.seat;
  const lastBid = seat => [...v.bids].reverse().find(b => b.seat === seat);
  $('#opponents').innerHTML = seatRing(seatOrder(), seat => {
    const n = v.diceCounts[seat];
    const b = lastBid(seat);
    return playerChip(seat, n ? `${n} ${n === 1 ? 'die' : 'dice'}${b ? ` · bid ${b.count}×${b.face}` : ''}` : 'out');
  });
  const r = v.reveal;
  if (r) {
    const hit = d => d === r.face || d === 1;
    $('#center').innerHTML = `<div class="reveal-grid">${v.diceCounts.map((_, seat) => r.dice[seat].length ? `<div class="reveal-row"><span>${esc(seatName(seat))}</span>${diceRow(r.dice[seat], d => ({ small: true, hit: hit(d) }))}</div>` : '').join('')}</div>
      <p class="pile-note"><b>${r.actual}</b> ${r.actual === 1 ? 'die counts' : 'dice count'} as ${r.face}s (1s are wild). The bid was ${r.count}.</p>`;
    const who = s => (s === me ? 'You' : seatName(s));
    const loses = r.loser === null ? `${who(r.gainer)} ${r.gainer === me ? 'win' : 'wins'} a die back` : `${who(r.loser)} ${r.loser === me ? 'lose' : 'loses'} a die`;
    setPrompt(`${who(r.caller)} called ${r.call === 'exact' ? 'spot on' : 'liar'}. ${loses}.`);
  } else {
    $('#center').innerHTML = `<div class="pile-row">${v.bid
      ? `<p class="claim"><b>${esc(seatName(v.bid.seat))}</b> ${v.bid.seat === me ? 'bid' : 'bids'} ${facesWord(v.bid.count, v.bid.face)} ${dieHTML(v.bid.face, { small: true })}</p>`
      : '<p class="claim">New round. Waiting for the first bid.</p>'}</div>`;
  }
  $('#hand').innerHTML = v.myDice ? (v.myDice.length ? diceRow(v.myDice, (d, i) => ({ hit: v.bid && (d === v.bid.face || d === 1), thrown: i })) : '<p class="hint">You’re out of dice. Watch the rest play out.</p>') : '<p class="hint">You’re watching this game. You’ll get a seat in the next one.</p>';
  if (myTurn) {
    setPrompt(v.bid ? `Raise the bid, or call it. There are ${v.totalDice} dice on the table.` : `You open. There are ${v.totalDice} dice on the table.`);
    showDiceWheels(v);
  } else $('#actions').innerHTML = '';
  $('#score-strip').innerHTML = `<p>Round <b>${v.round}</b> · ${v.totalDice} dice on the table · 1s are wild</p>`;
}

// Liar's Dice bids: one wheel for how many dice, one for which face. A raise needs more dice, or the
// same number of a higher face, so faces that wouldn't beat the bid strike through as you scroll.
function showDiceWheels(v) {
  const key = `${room.game.gameNo}:${v.round}:${v.bids.length}:${v.totalDice}`;
  if ($('#ld-form')?.dataset.key === key) return;
  const min = v.bid ? (v.bid.face < 6 ? v.bid.count : v.bid.count + 1) : 1;
  const counts = Array.from({ length: Math.max(1, v.totalDice - min + 1) }, (_, i) => ({ value: min + i, text: min + i }));
  const faces = [2, 3, 4, 5, 6].map(f => ({ value: f, text: `${f}s` }));
  $('#actions').innerHTML = `<form id="ld-form" class="bids ld-form" data-key="${key}">
      <input type="hidden" id="ld-count"><input type="hidden" id="ld-face">
      ${wheelHTML('ld-count-wheel', counts, 'How many dice')}<span class="ld-times" aria-hidden="true">×</span>${wheelHTML('ld-face-wheel', faces, 'Face')}
      <button class="button primary" type="submit">Bid</button>
    </form>${v.bid ? '<button type="button" class="button bs-call" id="ld-liar">Liar!</button><button type="button" class="button ghost" id="ld-exact">Spot on</button>' : ''}`;
  const faceItems = [...$('#ld-face-wheel').querySelectorAll('.bid-item')];
  const check = () => {
    const count = Number($('#ld-count').value);
    const face = Number($('#ld-face').value);
    // Only the bid's own count limits the face: any face goes with more dice.
    faceItems.forEach(item => {
      const off = Boolean(v.bid) && count === v.bid.count && Number(item.dataset.value) <= v.bid.face;
      item.setAttribute('aria-disabled', String(off));
    });
    // No raise is left when the bid already claims every die on the table as 6s: call it instead.
    $('#ld-form button[type=submit]').disabled = count > v.totalDice || (Boolean(v.bid) && count === v.bid.count && face <= v.bid.face);
  };
  bindWheel($('#ld-count-wheel'), 0, option => { $('#ld-count').value = option.dataset.value; check(); });
  const firstFace = v.bid && min === v.bid.count ? v.bid.face + 1 : 2;
  bindWheel($('#ld-face-wheel'), firstFace - 2, option => { $('#ld-face').value = option.dataset.value; check(); });
}

function renderPassTheChunk(v, myTurn) {
  const moves = planChips(v);
  const shown = shownChips(v);
  const chips = n => (n ? `${'●'.repeat(Math.min(n, 6))}${n > 6 ? ` ${n}` : ''}` : 'no chips');
  $('#opponents').innerHTML = seatRing(seatOrder(), seat => playerChip(seat, chips(shown.chips[seat])));
  const l = v.last;
  const OUT = d => (d <= 2 ? '← left' : d <= 4 ? 'right →' : d === 5 ? 'middle' : 'keep');
  $('#center').innerHTML = `<div class="pile-row">
      <div class="pot"><span class="pot-chips">${shown.middle}</span><span>in the middle</span></div>
      ${l ? `<div class="last-roll"><p class="pile-note">${esc(seatName(l.seat))} rolled</p><div class="dice-row">${l.dice.map((d, i) => `<figure>${dieHTML(d, { small: true, thrown: i })}<figcaption>${OUT(d)}</figcaption></figure>`).join('')}</div></div>` : ''}
    </div>`;
  const me = room.game.seat;
  $('#hand').innerHTML = me >= 0 ? `<p class="my-chips"><b>${shown.chips[me]}</b> chip${shown.chips[me] === 1 ? '' : 's'}</p>` : '';
  if (myTurn) setPrompt(`Your turn: roll ${Math.min(3, v.chips[me])} ${Math.min(3, v.chips[me]) === 1 ? 'die' : 'dice'}.`);
  $('#actions').innerHTML = myTurn ? '<button type="button" class="button primary" id="roll-dice">Roll</button>' : '';
  $('#score-strip').innerHTML = '<p>1–2 left · 3–4 right · 5 middle · 6 keep</p>';
  launchChips(moves);
}

// After every Pass the Chunk roll, a chip flies from the roller to the left or right neighbour or into the
// middle, one per die, each leaving as its die lands. The counts follow the chips: the roller's goes down
// as a chip leaves and the receiver's goes up as it lands, so the numbers on screen run a beat behind the
// server's until every chip is home.
let chipRollShown = '';
let chipGame = null;
let chipMoves = []; // chips still on their way: { from, to (a seat or 'middle'), launched }
function planChips(v) {
  if (chipGame !== room.game.gameNo) { chipGame = room.game.gameNo; chipMoves = []; chipRollShown = ''; }
  const key = `${room.game.gameNo}:${v.rollNo}`;
  if (!v.last || key === chipRollShown) return [];
  chipRollShown = key;
  if (reducedMotion()) return [];
  const { seat, dice, left, right } = v.last;
  const moves = dice.map((d, i) => ({ from: seat, to: d <= 2 ? left : d <= 4 ? right : d === 5 ? 'middle' : null, i, launched: false })).filter(m => m.to !== null);
  chipMoves.push(...moves);
  return moves;
}
function shownChips(v) {
  const chips = v.chips.slice();
  let middle = v.middle;
  for (const m of chipMoves) {
    if (m.to === 'middle') middle -= 1;
    else chips[m.to] -= 1;
    if (!m.launched) chips[m.from] += 1;
  }
  return { chips: chips.map(c => Math.max(0, c)), middle: Math.max(0, middle) };
}
const redrawChips = () => { if (room?.game?.id === 'pass-the-chunk' && !$('#table').hidden) renderTable(); };
function launchChips(moves) {
  const spot = s => (s === 'middle' ? $('#center .pot') : s === room.game.seat ? $('#hand .my-chips')
    : document.querySelector(`#opponents [data-player="${CSS.escape(room.seats[s]?.id || '')}"] .avatar`));
  const fresh = throwElapsed !== null;
  for (const m of moves) {
    const delay = fresh ? Math.max(0, m.i * THROW_STAGGER + THROW_MS * LAND_AT - throwElapsed) : m.i * 120;
    const done = () => { chipMoves = chipMoves.filter(x => x !== m); redrawChips(); };
    const flown = flyChip(spot(m.from), spot(m.to), delay, {
      leave: () => { m.launched = true; redrawChips(); },
      land: done
    });
    if (!flown) done();
  }
}
function flyChip(from, to, delay, { leave, land }) {
  const a = from?.getBoundingClientRect();
  const b = to?.getBoundingClientRect();
  if (!a?.width || !b?.width) return false;
  const x = a.left + a.width / 2;
  const y = a.top + a.height / 2;
  const dx = b.left + b.width / 2 - x;
  const dy = b.top + b.height / 2 - y;
  const lift = Math.min(90, 30 + Math.hypot(dx, dy) * 0.25);
  const chip = document.createElement('span');
  chip.className = 'fly-chip';
  Object.assign(chip.style, { left: `${x}px`, top: `${y}px` });
  $('#emote-layer').append(chip);
  const anim = chip.animate([
    { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 },
    { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.12 },
    { transform: `translate(calc(-50% + ${dx / 2}px),calc(-50% + ${dy / 2 - lift}px)) scale(1.2)`, opacity: 1, offset: 0.55 },
    { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.85)`, opacity: 1 }
  ], { duration: 700, delay, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'backwards' });
  const leaving = setTimeout(leave, delay);
  anim.onfinish = () => {
    chip.remove();
    land();
    // The table redraws as counts change, so bump whatever now stands where the chip landed.
    const landed = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('.avatar,.pot,.my-chips');
    landed?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }], { duration: 280, easing: 'ease-out' });
  };
  anim.oncancel = () => { clearTimeout(leaving); chip.remove(); land(); };
  return true;
}

function renderFarkle(v, myTurn) {
  const me = room.game.seat;
  $('#opponents').innerHTML = seatRing(seatOrder(), seat => playerChip(seat, `${v.scores[seat].toLocaleString('en-US')}`));
  resetDiceSel(`${room.game.gameNo}:${v.turn}:${v.roll.join()}:${v.turnPoints}`);
  const waiting = v.toRoll && !v.paused;
  const live = myTurn && !v.paused && !v.toRoll;
  const sel = [...diceSel].sort((a, b) => a - b);
  const pick = farkleScore(sel.map(i => v.roll[i]));
  const l = v.last;
  const name = seatName(v.turn);
  let note = '';
  if (v.farkle) note = `Farkle! ${name} ${v.turn === me ? 'lose' : 'loses'} ${v.turnPoints ? v.turnPoints.toLocaleString('en-US') + ' points' : 'the turn'}.`;
  else if (v.banked && l) note = `${seatName(l.seat)} banked ${l.points.toLocaleString('en-US')}.`;
  else if (l?.type === 'hot' && l.seat === v.turn) note = 'Hot dice! All six roll again.';
  else if (waiting && v.turn !== me) note = `Waiting for ${name} to roll.`;
  $('#center').innerHTML = `<div class="farkle">
      <p class="turn-points">${v.turn === me ? 'Your' : `${esc(name)}’s`} turn: <b>${v.turnPoints.toLocaleString('en-US')}</b></p>
      ${v.kept.length ? `<div class="kept"><span class="pile-note">Kept</span>${diceRow(v.kept, { small: true })}</div>` : ''}
      ${live || waiting ? '' : diceRow(v.roll, (d, i) => ({ thrown: i }))}
      ${note ? `<p class="pile-note big">${note}</p>` : ''}
    </div>`;
  $('#hand').innerHTML = live ? `<div class="dice-row">${v.roll.map((d, i) => dieHTML(d, { index: i, on: diceSel.has(i), thrown: i })).join('')}</div>` : '';
  if (waiting && myTurn) {
    setPrompt('Your turn: roll all six dice.');
    $('#actions').innerHTML = '<button type="button" class="button primary" id="roll-dice">Roll 6</button>';
  } else if (live) {
    const left = v.roll.length - sel.length;
    const total = v.turnPoints + (pick || 0);
    const canBank = pick !== null && (v.scores[me] > 0 || total >= v.entry) && left > 0;
    setPrompt(pick === null ? (sel.length ? 'Every die you keep has to score.' : 'Tap the scoring dice you want to keep.') : `Keep ${sel.length} for +${pick.toLocaleString('en-US')}.${!v.scores[me] && total < v.entry ? ` You need ${v.entry} to get on the board.` : ''}`);
    $('#actions').innerHTML = `<button type="button" class="button primary" id="farkle-roll" ${pick === null ? 'disabled' : ''}>${left === 0 ? 'Roll all 6 (hot dice)' : `Roll ${left}`}</button>
      <button type="button" class="button ghost" id="farkle-bank" ${canBank ? '' : 'disabled'}>Bank ${pick === null ? '' : total.toLocaleString('en-US')}</button>`;
  } else {
    $('#actions').innerHTML = '';
    if (note) setPrompt(note);
  }
  const final = v.finalFrom !== null ? ` · Last round: ${esc(seatName(v.finalFrom))} reached ${v.goal.toLocaleString('en-US')}` : '';
  $('#score-strip').innerHTML = `<p>${me >= 0 ? `You <b>${v.scores[me].toLocaleString('en-US')}</b> · ` : ''}to ${v.goal.toLocaleString('en-US')}${final}</p><p>${scoreLine(v.scores)}</p>`;
}

const YACHT_CATS = [['ones', 'Ones'], ['twos', 'Twos'], ['threes', 'Threes'], ['fours', 'Fours'], ['fives', 'Fives'], ['sixes', 'Sixes'],
  ['choice', 'Choice'], ['fourKind', 'Four of a kind'], ['fullHouse', 'Full house'], ['smallStraight', 'Small straight'], ['bigStraight', 'Big straight'], ['yacht', 'Yacht']];

function renderYacht(v, myTurn, watching) {
  const me = room.game.seat;
  $('#opponents').innerHTML = seatOrder().map(seat => playerChip(seat, `${v.totals[seat]} pts`)).join('');
  // Dice you held stay held after the roll, so you only tap the ones you want to change.
  resetDiceSel(`${room.game.gameNo}:${v.turn}:${v.rollsLeft}`, v.held);
  const shown = me >= 0 ? me : v.turn ?? 0;
  const card = v.cards[shown];
  const l = v.last;
  const cell = ([cat, label]) => {
    const has = card[cat] !== undefined;
    const preview = v.preview?.[cat];
    const inner = `<span>${label}</span><b>${has ? card[cat] : preview !== undefined ? preview : ''}</b>`;
    if (!has && preview !== undefined) return `<button type="button" class="ycell open ${preview ? '' : 'zero'}" data-cat="${cat}" aria-label="Score ${preview} in ${label}">${inner}</button>`;
    return `<div class="ycell ${has ? 'filled' : ''} ${l && l.seat === shown && l.cat === cat ? 'just' : ''}">${inner}</div>`;
  };
  const upper = v.uppers[shown];
  $('#center').innerHTML = `<div class="ycard" aria-label="${esc(seatName(shown))} score card">
      <div class="ycol">${YACHT_CATS.slice(0, 6).map(cell).join('')}<div class="ycell bonus"><span>Bonus (63+)</span><b>${upper >= 63 ? 35 : `${upper}/63`}</b></div></div>
      <div class="ycol">${YACHT_CATS.slice(6).map(cell).join('')}<div class="ycell total"><span>Total</span><b>${v.totals[shown]}</b></div></div>
    </div>
    ${!myTurn && v.turn !== null && v.turn !== me ? `<div class="their-roll">${v.toRoll ? `<span class="pile-note">Waiting for ${esc(seatName(v.turn))} to roll.</span>` : `<span class="pile-note">${esc(seatName(v.turn))}’s roll</span>${diceRow(v.dice, (d, i) => ({ small: true, thrown: v.held.includes(i) ? undefined : i }))}`}</div>` : ''}`;
  if (myTurn && v.toRoll) {
    $('#hand').innerHTML = '';
    setPrompt('Your turn: roll all five dice.');
    $('#actions').innerHTML = '<button type="button" class="button primary" id="yacht-roll">Roll 5</button>';
  } else if (myTurn) {
    $('#hand').innerHTML = `<div class="dice-row">${v.dice.map((d, i) => dieHTML(d, { index: i, on: diceSel.has(i), disabled: !v.rollsLeft, thrown: v.held.includes(i) ? undefined : i })).join('')}</div>`;
    setPrompt(v.rollsLeft ? `Tap dice to hold them, then roll (${v.rollsLeft} left). Or pick a box to score.` : 'Pick a box to score.');
    $('#actions').innerHTML = v.rollsLeft ? `<button type="button" class="button primary" id="yacht-roll">Roll ${5 - diceSel.size}${diceSel.size ? `, hold ${diceSel.size}` : ''}</button>` : '';
  } else {
    $('#hand').innerHTML = '';
    $('#actions').innerHTML = '';
    if (l && v.turn === null) setPrompt(`${seatName(l.seat)} scored ${l.points} in ${YACHT_CATS.find(c => c[0] === l.cat)[1]}.`);
  }
  $('#score-strip').innerHTML = `<p>Turn <b>${v.round}</b> of 12</p><p>${scoreLine(v.totals)}</p>`;
}

function renderBunco(v, myTurn, watching) {
  const me = room.game.seat;
  const t = v.myTable >= 0 ? v.myTable : 0;
  const table = v.tables[t];
  const myPos = table.indexOf(me);
  const pos = p => ['bottom', 'left', 'top', 'right'][(p - Math.max(0, myPos) + 4) % 4];
  const [a, b] = v.teamPoints[t];
  const l = v.last;
  $('#opponents').innerHTML = '';
  const others = v.tables.map((tbl, i) => (i === t ? '' : `<li>${i === 0 ? 'Head table' : `Table ${i + 1}`}: <b>${v.teamPoints[i][0]}–${v.teamPoints[i][1]}</b></li>`)).join('');
  $('#center').innerHTML = `<div class="spades-table bunco">
      ${table.map((seat, p) => `<div class="spot spot-${pos(p)}">${playerChip(seat, `${p % 2 === myPos % 2 && myPos >= 0 ? 'your team' : 'team ' + (p % 2 ? 'B' : 'A')} · ${v.wins[seat]} won`).replace('class="seat', seat === me ? 'class="seat you' : 'class="seat')}</div>`).join('')}
      <div class="trick-note bunco-mid">
        <p class="round-no">Round <b>${v.round}</b>: roll ${v.round}s</p>
        <p class="bunco-score"><span>${p0Label(myPos)} <b>${myPos % 2 === 1 ? b : a}</b></span> <span>${p1Label(myPos)} <b>${myPos % 2 === 1 ? a : b}</b></span></p>
        ${l && l.table === t ? `${diceRow(l.dice, (d, i) => ({ small: true, hit: d === v.round, thrown: i }))}<p class="pile-note">${l.bunco ? `<b>Bunco!</b> ${esc(seatName(l.seat))} +21` : l.points ? `${esc(seatName(l.seat))} +${l.points}` : `${esc(seatName(l.seat))} scored nothing`}</p>` : ''}
      </div>
    </div>
    ${others ? `<ul class="other-tables">${others}</ul>` : ''}`;
  $('#hand').innerHTML = '';
  if (v.roundSummary) {
    const mine = v.roundSummary[t];
    setPrompt(`Round ${v.round} over. ${mine.winners.includes(me) ? 'Your team won' : `${mine.winners.map(seatName).join(' and ')} won`} ${t === 0 ? 'at the head table' : `table ${t + 1}`}${v.round < v.rounds ? '. Winners move up and partners switch.' : '.'}`);
  } else if (myTurn) setPrompt(l && l.seat === me && l.points ? 'You scored. Roll again!' : `Your roll. Each ${v.round} is a point.`);
  $('#actions').innerHTML = myTurn ? '<button type="button" class="button primary" id="roll-dice">Roll</button>' : '';
  $('#score-strip').innerHTML = `<p>Round <b>${v.round}</b> of ${v.rounds} · ${t === 0 ? 'You’re at the head table' : `Table ${t + 1}`} · Head table to ${v.goal}</p><p>${scoreLine(v.wins)} rounds</p>`;
}
const p0Label = myPos => (myPos >= 0 ? 'You' : 'Team A');
const p1Label = myPos => (myPos >= 0 ? 'Them' : 'Team B');

$('#hand').addEventListener('click', event => {
  const button = event.target.closest('button[data-die]');
  if (!button) return;
  if (button.getAttribute('aria-disabled')) { status('No rolls left. Pick a box to score.'); return; }
  const i = Number(button.dataset.die);
  if (diceSel.has(i)) diceSel.delete(i); else diceSel.add(i);
  status('');
  renderTable();
});
$('#center').addEventListener('click', event => {
  const cell = event.target.closest('[data-cat]');
  if (cell) act({ type: 'score', cat: cell.dataset.cat });
});
$('#actions').addEventListener('click', event => {
  if (event.target.closest('#roll-dice')) act({ type: 'roll' });
  if (event.target.closest('#ld-liar')) act({ type: 'liar' });
  if (event.target.closest('#ld-exact')) act({ type: 'exact' });
  const keep = [...diceSel].sort((a, b) => a - b);
  if (event.target.closest('#farkle-roll')) act({ type: 'roll', keep });
  if (event.target.closest('#farkle-bank')) act({ type: 'bank', keep });
  if (event.target.closest('#yacht-roll')) act({ type: 'roll', hold: keep });
});
$('#actions').addEventListener('submit', event => {
  if (event.target.id !== 'ld-form') return;
  event.preventDefault();
  act({ type: 'bid', count: Number($('#ld-count').value), face: Number($('#ld-face').value) });
});

$('#hand').addEventListener('click', event => {
  if (trTap(event)) return;
  const button = event.target.closest('button[data-card]');
  if (!button) return;
  if (room.game.id === 'speed') return playSpeed(button, event);
  const card = button.dataset.card;
  const v = room.game.view;
  if (PICK_GAMES.has(room.game.id)) return togglePick(button, v);
  if (button.getAttribute('aria-disabled')) {
    status(v.turn !== room.game.seat ? 'Wait for your turn.' : room.game.id === 'spades' ? (v.trick.length ? 'Follow the suit that was led.' : 'Spades aren’t broken yet. Lead another suit.') : v.pending ? `Only a ${v.pendingKind === 'W4' ? '+4' : '+2'} can stack. Otherwise take the cards.` : 'That card doesn’t match the color or symbol.');
    return;
  }
  status('');
  if (room.game.id === 'chunk' && card[0] === 'W') {
    pendingWild = card;
    $('#suit-grid').innerHTML = Object.entries(COLOR).map(([c, name]) => `<button type="button" class="color-pick c-${name}" data-suit="${c}"><span>${name}</span></button>`).join('');
    return $('#suit-dialog').showModal();
  }
  act({ type: 'play', card });
});
$('#suit-grid').addEventListener('click', event => {
  const button = event.target.closest('[data-suit]');
  if (!button) return;
  $('#suit-dialog').close();
  act({ type: 'play', card: pendingWild, color: button.dataset.suit });
});
$('#suit-cancel').addEventListener('click', () => $('#suit-dialog').close());
$('#center').addEventListener('click', event => {
  if (trTap(event)) return;
  if (event.target.closest('#draw')) act({ type: 'draw' });
});
$('#opponents').addEventListener('click', event => {
  const button = event.target.closest('[data-catch]');
  if (button) act({ type: 'catch', target: Number(button.dataset.catch) });
});
$('#actions').addEventListener('click', event => {
  const table = event.target.closest('[data-table]');
  if (table && table.getAttribute('aria-pressed') !== 'true') {
    table.parentElement.querySelectorAll('[data-table]').forEach(b => b.setAttribute('aria-pressed', String(b === table)));
    call('room:table', { table: Number(table.dataset.table) }).catch(error => status(error.message, 'error'));
  }
  const follow = event.target.closest('[data-follow]');
  if (follow && follow.getAttribute('aria-pressed') !== 'true') {
    follow.parentElement.querySelectorAll('[data-follow]').forEach(b => b.setAttribute('aria-pressed', String(b === follow)));
    call('room:follow', { target: follow.dataset.follow }).catch(error => status(error.message, 'error'));
  }
  if (event.target.closest('#pass')) act({ type: 'pass' });
  if (event.target.closest('#take')) act({ type: 'take' });
  if (event.target.closest('#call')) act({ type: 'call' });
  if (event.target.closest('#call-bs')) act({ type: 'call' });
  if (event.target.closest('#allow')) act({ type: 'allow' });
  if (event.target.closest('#tr-draw')) act({ type: room.game.view.stock ? 'draw' : 'pass' });
  if (event.target.closest('#tr-reset')) { trWork = null; status(''); flySlideBoard = true; renderTable(); }
  if (event.target.closest('#tr-sort')) {
    trSortBy = trSortBy === 'color' ? 'number' : 'color';
    try { localStorage.setItem('chunkford.cards.trSort', trSortBy); } catch { /* Fine for one visit. */ }
    flySlideBoard = true;
    renderTable();
  }
  const done = event.target.closest('#tr-done');
  if (done && done.getAttribute('aria-disabled')) {
    const v = room.game.view;
    const sum = trSummary(v, trState(v));
    status(sum.bad ? 'Every set needs 3 or more tiles in a run or a group.' : !sum.added.length ? 'Add at least one tile from your rack.' : `Your first play needs ${v.firstMeld} or more. These sets are worth ${sum.value}.`, 'error');
  } else if (done) act({ type: 'play', table: boardTable(trWork.sets), layout: boardLayout(trWork.sets) });
  if (event.target.closest('#play-picked')) {
    const cards = [...picked].sort((a, b) => a - b).map(i => room.game.view.hand[i]);
    picked.clear();
    act({ type: 'play', cards });
  }
});
$('#actions').addEventListener('submit', event => {
  if (event.target.id !== 'bid-form') return;
  event.preventDefault();
  const button = event.target.querySelector('button[type=submit]');
  if ($('#bid').value === '' || button.disabled) return;
  button.disabled = true;
  act({ type: 'bid', bid: Number($('#bid').value) }).finally(() => { button.disabled = false; });
});
imposter.setup({ room: () => room, isHost, call, act, status, playerChip, seatOrder, seatRing, setPrompt, mySeat: () => room.game.seat });

function showRules(id) {
  $('#rules-title').textContent = `How to play ${RULES[id]?.name || ''}`.trim();
  $('#rules-body').innerHTML = rulesHTML(id);
  $('#rules-dialog').showModal();
  $('#rules-body').scrollTop = 0;
}
$('#table-help').addEventListener('click', () => showRules(room.game.id));
$('#lobby-rules').addEventListener('click', () => showRules(room.gameId));
$('#show-reactions').addEventListener('click', () => {
  $('#emotes').innerHTML = selectedEmoteSet().emotes.map(emoji => `<button class="emoji-choice" type="button" data-emote="${esc(emoji)}" aria-label="Send ${esc(emoji)}">${esc(emoji)}</button>`).join('');
  renderTipBox();
  $('#reaction-dialog').showModal();
});

// Spectators keep their six reactions on screen in a row at the bottom, so they can react as often as they like.
function renderReactBar(watching) {
  const bar = $('#react-bar');
  bar.hidden = !watching;
  $('#show-reactions').hidden = watching;
  if (!watching) return;
  const emotes = selectedEmoteSet().emotes;
  if (bar.dataset.set === emotes.join()) return;
  bar.dataset.set = emotes.join();
  bar.innerHTML = emotes.map(emoji => `<button type="button" data-emote="${esc(emoji)}" aria-label="Send ${esc(emoji)}">${esc(emoji)}</button>`).join('');
}
$('#react-bar').addEventListener('click', event => {
  const button = event.target.closest('[data-emote]');
  if (button) call('emote', { emoji: button.dataset.emote }).catch(error => status(error.message, 'error'));
});

// Tipping: a player in the current game sends another player chips for a bad beat or a good play.
// The server checks it's allowed, moves the chips in the chip bank, and sends both people their new balance.
const TIP_REASONS = { 'bad-beat': 'bad beat', 'good-play': 'good play' };
let tipTo = null;
let tipAmount = 10;
const tipPeople = () => (room?.seats || []).filter(p => p.id !== room.you && !p.bot && p.connected);

function renderTipBox() {
  const seated = Boolean(room?.game && room.seats?.some(p => p.id === room.you));
  const people = seated ? tipPeople() : [];
  $('#tip-box').hidden = !people.length;
  if (!people.length) return;
  if (!people.some(p => p.id === tipTo)) tipTo = people.length === 1 ? people[0].id : null;
  $('#tip-people').innerHTML = people.map(p => `<button type="button" data-tip-to="${esc(p.id)}" aria-pressed="${p.id === tipTo}">
    <span aria-hidden="true">${esc(p.emoji || '🙂')}</span>${esc(p.name)}</button>`).join('');
  $('#tip-amounts').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.tipAmount) === tipAmount)));
  const short = profile.chips < tipAmount;
  $('#tip-box').querySelectorAll('[data-tip-reason]').forEach(b => { b.disabled = !tipTo || short; });
  $('#tip-note').textContent = short ? `You have ${profile.chips} chips.` : tipTo ? '' : 'Pick who to tip.';
}

$('#tip-box').addEventListener('click', async event => {
  const person = event.target.closest('[data-tip-to]');
  const amount = event.target.closest('[data-tip-amount]');
  const reason = event.target.closest('[data-tip-reason]');
  if (person) tipTo = person.dataset.tipTo;
  if (amount) tipAmount = Number(amount.dataset.tipAmount);
  if (!reason) return renderTipBox();
  if (!tipTo || profile.chips < tipAmount) return;
  const sent = { to: tipTo, amount: tipAmount, reason: reason.dataset.tipReason };
  $('#reaction-dialog').close();
  try {
    await call('tip', sent);
  } catch (error) {
    status(error.message, 'error');
  }
});

function showTip({ from, to, amount, reason }) {
  const giver = from === room?.you ? 'You' : memberName(from)?.name || 'Someone';
  const taker = to === room?.you ? 'you' : memberName(to)?.name || 'someone';
  floatEmote(from, '💸', `${giver} tipped ${taker} ${amount}`);
  status(`${giver} tipped ${taker} ${amount} chips for a ${TIP_REASONS[reason] || 'good play'}.`, 'emote');
}
$('#emotes').addEventListener('click', event => {
  const button = event.target.closest('[data-emote]');
  if (!button) return;
  $('#reaction-dialog').close();
  call('emote', { emoji: button.dataset.emote }).catch(error => status(error.message, 'error'));
});

// Emotes float up the screen for everyone in the room, players and spectators alike.
// They start from the sender's seat when it's on screen, from your hand when you sent it, or from a random spot.
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function emoteOrigin(from) {
  const visible = el => el && el.getClientRects().length && !el.closest('[hidden]');
  const seat = [...document.querySelectorAll(`[data-player="${CSS.escape(from)}"]`)].find(visible);
  const mine = from === room?.you && room?.game?.seat >= 0 ? $('#hand') : null;
  const box = (seat || (visible(mine) ? mine : null))?.getBoundingClientRect();
  const width = innerWidth;
  if (box) return { x: box.left + box.width / 2, y: box.top + Math.min(box.height / 2, 40) };
  return { x: width * (0.2 + Math.random() * 0.6), y: innerHeight - 90 };
}

function floatEmote(from, emoji, label) {
  const layer = $('#emote-layer');
  if (layer.childElementCount > 24) layer.firstElementChild.remove();
  const sender = memberName(from);
  const { x, y } = emoteOrigin(from);
  const el = document.createElement('div');
  el.className = `float-emote${emoji.length > 2 && !/\p{Extended_Pictographic}/u.test(emoji) ? ' word' : ''}`;
  const caption = label ?? sender?.name;
  el.innerHTML = `<b>${esc(emoji)}</b>${caption ? `<small>${esc(caption)}</small>` : ''}`;
  el.style.left = `${Math.min(Math.max(x, 32), innerWidth - 32)}px`;
  el.style.top = `${y}px`;
  layer.append(el);
  const rise = Math.max(160, y - 40);
  const sway = (Math.random() - 0.5) * 80;
  const animation = reduceMotion.matches
    ? el.animate({ opacity: [0, 1, 1, 0] }, { duration: 1800, easing: 'linear' })
    : el.animate([
      { transform: 'translate(-50%, 0) scale(.4)', opacity: 0 },
      { transform: `translate(calc(-50% + ${sway * -0.4}px), -${rise * 0.15}px) scale(1.15)`, opacity: 1, offset: 0.12 },
      { transform: `translate(calc(-50% + ${sway}px), -${rise * 0.6}px) scale(1)`, opacity: 1, offset: 0.65 },
      { transform: `translate(calc(-50% + ${sway * 0.3}px), -${rise}px) scale(.9)`, opacity: 0 }
    ], { duration: 2800 + Math.random() * 600, easing: 'cubic-bezier(.2,.7,.4,1)' });
  animation.onfinish = () => el.remove();
}

function showEmote(from, emoji) {
  const name = memberName(from)?.name || 'Someone';
  floatEmote(from, emoji);
  if (from !== room?.you) status(`${name}: ${emoji}`, 'emote');
}

/* ---------- Results ---------- */

function maybeShowResult() {
  const { game } = room;
  if (!game.view.over || seenResult === game.gameNo) return;
  const entry = results.get(game.gameNo);
  if (!entry) return;
  seenResult = game.gameNo;
  const { result, earned } = entry;
  const won = result.winners.includes(room.you);
  const names = result.players.filter(p => p.won).map(p => p.name).join(' & ');
  $('#result-title').textContent = won ? 'You won!' : 'Game over';
  $('#result-summary').textContent = `${names} ${result.summary} in ${result.game}.`;
  $('#result-xp').innerHTML = earned ? `<p class="xp-line"><b>+${earned.xp} XP</b> ${earned.gained.map(g => `<span>${g.label} +${g.xp}</span>`).join('')}</p>
    ${earned.levelUp ? `<p class="level-up">Level ${earned.level}! ${earned.rewards.length === 1 ? 'You got a card pack.' : `You got ${earned.rewards.length} card packs.`}</p>` : ''}` : '';
  $('#result-badges').innerHTML = (earned?.badges || []).map(b => `<p class="new-badge"><b>New badge: ${esc(b.name)}</b> ${esc(b.text)}</p>`).join('');
  pageResultBadges({ reset: true });
  imposter.renderResult();
  $('#again').hidden = !isHost();
  $('#to-lobby').textContent = isHost() ? 'Change game' : 'Back to lobby';
  $('#result-dialog').showModal();
}
$('#again').addEventListener('click', () => { $('#result-dialog').close(); call('room:start').catch(error => status(error.message, 'error')); });
$('#to-lobby').addEventListener('click', () => { $('#result-dialog').close(); render(); });
$('#result-dialog').addEventListener('close', () => { render(); showPack(); });

/* ---------- Level-up card packs ---------- */

// Every level-up leaves a pack on the profile. Drag across its top strip to tear it open and the reward slides out.
// Once the tear passes 20% it finishes on its own, whatever the finger does next.
const packDialog = $('#pack-dialog');
const pack = $('#pack');
const strip = $('#pack-strip');
const fiber = pack.querySelector('.pack-fiber');
const tear = $('#pack-tear');
const SLICES = 16;
const GAME_ICONS = { president: '👑', 'oh-hell': '😈', bs: '🤥', 'liars-dice': '🎲', bunco: '🎯', 'pass-the-chunk': '🥔', farkle: '🎲', yacht: '⛵', dutch: '🧀', chuggle: '🔠', chunknames: '🔑', nertz: '⚡', speed: '💨', 'tile-rummy': '🔢' };
let tearState = null;

// Crimped edges: a zigzag along the bottom of the pack, and small teeth along the top of each strip slice.
const zigzag = (teeth = 21, depth = 6) => {
  const pts = [];
  for (let i = teeth * 2; i >= 0; i--) pts.push(`${(i / (teeth * 2)) * 100}% calc(100% - ${i % 2 ? depth : 0}px)`);
  return `polygon(0 0,100% 0,${pts.join(',')})`;
};
$('.pack-body').style.clipPath = zigzag();
strip.innerHTML = Array.from({ length: SLICES }, (_, i) => `<i style="background-position:${-i * 168 / SLICES}px 0"></i>`).join('');
const slices = [...strip.children];
// Each slice gets its own ragged bottom edge once it's torn, so the tear line isn't straight.
const ragged = slices.map((_, i) => {
  const a = 78 + ((i * 37) % 11), b = 82 + ((i * 53) % 13), c = 76 + ((i * 29) % 12);
  return `polygon(0 0,25% 5px,50% 0,75% 5px,100% 0,100% ${b}%,66% ${c}%,33% ${a}%,0 ${b}%)`;
});
const whole = 'polygon(0 0,25% 5px,50% 0,75% 5px,100% 0,100% 100%,0 100%)';
const hand = document.createElement('span');
hand.className = 'pack-hand';
hand.textContent = '👆';
hand.setAttribute('aria-hidden', 'true');
pack.append(hand);

// The first time, a finger shows the move: it drags across the top and the strip starts to peel, then springs back.
// It loops until the player touches the pack, and never shows again once they've opened one.
let demo = 0;
function playDemo() {
  if (profile.packHintSeen || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const width = pack.offsetWidth;
  const start = performance.now();
  const frame = now => {
    if (!demo) return;
    const t = ((now - start) / 2600) % 1;
    const drag = Math.min(1, Math.max(0, (t - 0.15) / 0.45));
    const ease = drag * drag * (3 - 2 * drag);
    hand.style.opacity = t < 0.1 ? t / 0.1 : t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.12);
    hand.style.transform = `translate(${4 + ease * width * 0.55}px, ${t > 0.12 && t < 0.62 ? 4 : 0}px) rotate(-12deg)`;
    drawTear(t < 0.66 ? ease * 0.32 : Math.max(0, 0.32 - (t - 0.66) * 2), 1);
    demo = requestAnimationFrame(frame);
  };
  demo = requestAnimationFrame(frame);
}
function stopDemo() {
  if (!demo) return;
  cancelAnimationFrame(demo);
  demo = 0;
  hand.style.opacity = 0;
  drawTear(0, 1);
}

function drawTear(p, dir) {
  // The torn part curls up as one flap: each slice hangs off the one nearer the tear, bent a little more.
  const n = p * SLICES;
  const w = pack.offsetWidth / SLICES;
  let jx = 0, jy = 0, angle = 0, j = 0;
  const order = dir > 0 ? [...slices.keys()].reverse() : [...slices.keys()];
  for (const i of order) {
    const k = dir > 0 ? i : SLICES - 1 - i;
    const slice = slices[i];
    if (n <= k + 0.3) {
      slice.style.transform = '';
      slice.style.clipPath = whole;
      continue;
    }
    if (!j) jx = (dir > 0 ? (i + 1) : i) * w;
    const front = (dir > 0 ? i + 1 : i) * w;
    angle = Math.min(60, 6 + j * 3.2);
    slice.style.transformOrigin = dir > 0 ? '100% 100%' : '0 100%';
    slice.style.transform = `translate(${jx - front}px, ${jy - 2}px) rotate(${dir * angle}deg)`;
    slice.style.clipPath = ragged[i];
    const rad = angle * Math.PI / 180;
    jx -= dir * w * Math.cos(rad);
    jy -= w * Math.sin(rad);
    j++;
  }
  slices.forEach(slice => { slice.style.opacity = p >= 1 ? '0' : ''; });
  strip.classList.toggle('going', p > 0);
  fiber.style.width = `${p * 100}%`;
  fiber.style.left = dir > 0 ? '0' : `${(1 - p) * 100}%`;
}

function resetPack() {
  tearState = null;
  pack.classList.remove('live');
  slices.forEach(slice => { slice.style.transform = ''; slice.style.opacity = ''; slice.style.clipPath = whole; });
  strip.classList.remove('going');
  fiber.style.width = '0';
}

function rewardFace(reward) {
  const r = describeReward(reward);
  const art = r.kind === 'backs' ? `<span class="back-preview back-${r.id}"></span>`
    : r.kind === 'emotes' ? `<span class="re">${r.emotes.map(e => `<span>${esc(e)}</span>`).join('')}</span>`
    : r.kind === 'dice' ? `<span class="die die-${r.id}">${'<i></i>'.repeat(9)}</span>`
    : r.kind === 'titles' ? `<span class="rt">“${esc(r.name)}”</span>`
    : `<span class="rg">${GAME_ICONS[r.id] || '🃏'}</span>`;
  return { r, html: `<span class="rk">${esc(r.label)}</span>${art}${r.kind === 'titles' ? '' : `<span class="rn">${esc(r.name)}</span>`}<span class="ru">Unlocked</span>` };
}

function showPack() {
  const next = profile.packs[0];
  if (!next || document.querySelector('dialog[open]')) return;
  resetPack();
  $('#pack-stage').classList.remove('torn', 'legendary');
  packDialog.classList.remove('flash');
  $('#reward-card').innerHTML = rewardFace(next).html;
  $('#pack-title').textContent = `Level ${next.level} reward`;
  $('#pack-level').textContent = `Level ${next.level}`;
  $('#reward-text').textContent = '';
  $('#pack-next').hidden = true;
  packDialog.showModal();
  packDialog.focus();
  playDemo();
}

function revealPack() {
  if ($('#pack-stage').classList.contains('torn')) return;
  const reward = openPack(profile);
  if (!reward) { packDialog.close(); return; }
  const { r } = rewardFace(reward);
  const legendary = isLegendary(reward);
  $('#pack-stage').classList.toggle('legendary', legendary);
  packDialog.classList.toggle('flash', legendary);
  $('#pack-stage').classList.add('torn');
  profile.packHintSeen = true;
  save(profile);
  navigator.vibrate?.(legendary ? [20, 60, 20, 60, 20, 300, 120] : 12);
  renderProfile();
  setTimeout(() => {
    $('#reward-text').textContent = `${legendary ? 'Legendary! ' : ''}${r.label}: ${r.name}. Unlocked.`;
    const left = profile.packs.length;
    $('#pack-next').textContent = left ? `Open next pack (${left} left)` : 'Done';
    $('#pack-next').hidden = false;
    $('#pack-next').focus();
  }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : legendary ? 2700 : 1500);
}

// Past 20% the tear runs itself to the end, at least this fast, so stopping or turning back doesn't matter.
function autoTear() {
  const state = tearState;
  if (!state || state.auto) return;
  state.auto = true;
  let last = performance.now();
  const step = now => {
    if (tearState !== state) return;
    state.p = Math.min(1, state.p + (now - last) / 650);
    last = now;
    drawTear(state.p, state.dir);
    if (state.p < 1) requestAnimationFrame(step);
    else setTimeout(revealPack, 120);
  };
  requestAnimationFrame(step);
}

tear.addEventListener('pointerdown', event => {
  stopDemo();
  if (tearState?.auto) return;
  tearState = { x: event.clientX, dir: 0, p: 0, width: pack.offsetWidth };
  pack.classList.add('live');
  tear.setPointerCapture(event.pointerId);
});
tear.addEventListener('pointermove', event => {
  const rect = pack.getBoundingClientRect();
  const gx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  pack.style.setProperty('--gx', `${Math.round(gx * 100)}%`);
  pack.style.setProperty('--tilt', `${(gx - 0.5) * 14}deg`);
  const state = tearState;
  if (!state || state.auto) return;
  const dx = event.clientX - state.x;
  if (!state.dir) {
    if (Math.abs(dx) < 4) return;
    state.dir = Math.sign(dx);
  }
  state.p = Math.max(state.p, Math.min(1, (dx * state.dir) / state.width));
  drawTear(state.p, state.dir);
  if (state.p >= 0.2) autoTear();
});
const endTear = () => {
  if (!tearState || tearState.auto) return;
  resetPack();
};
tear.addEventListener('pointerup', endTear);
tear.addEventListener('pointercancel', endTear);
// Keyboard users tear it with Enter or Space; a mouse or finger has to drag.
tear.addEventListener('click', event => {
  if (event.detail !== 0 || tearState?.auto) return;
  stopDemo();
  tearState = { dir: 1, p: 0.2, width: pack.offsetWidth };
  pack.classList.add('live');
  autoTear();
});
$('#pack-next').addEventListener('click', () => { packDialog.close(); showPack(); });
packDialog.addEventListener('close', stopDemo);

/* ---------- View switching ---------- */

const tabs = [...$('#game-dock').querySelectorAll('[role="tab"]')];
let activeTab = tabs.findIndex(tab => tab.id === 'tab-play');

function selectTab(name, focus = false) {
  const next = tabs.findIndex(tab => tab.id === `tab-${name}`);
  if (next !== activeTab) {
    activeTab = next;
    status('');
    tabs.forEach((tab, index) => {
      const selected = index === activeTab;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
    });
    if (name === 'shop') renderDailyChips();
  }
  if (focus) tabs[activeTab].focus();
}

function selectTabAt(index, focus) {
  selectTab(tabs[index].id.slice(4), focus);
}

$('#game-dock').addEventListener('click', event => {
  const tab = event.target.closest('[role="tab"]');
  if (tab) selectTab(tab.id.slice(4));
});
$('#game-dock').addEventListener('keydown', event => {
  if (!event.target.matches('[role="tab"]')) return;
  const last = tabs.length - 1;
  const next = { ArrowLeft: activeTab === 0 ? last : activeTab - 1,
    ArrowRight: activeTab === last ? 0 : activeTab + 1, Home: 0, End: last }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  selectTabAt(next, true);
});

const menuPages = $('#menu-pages');
const pageAt = index => document.getElementById(tabs[index].getAttribute('aria-controls'));

// Swipe between tabs: the page follows your finger, with the next page sliding in beside it.
let drag = null;
let swallowClick = false;

function placePages(dx) {
  drag.page.style.transform = `translate3d(${dx}px,0,0)`;
  if (drag.peek) drag.peek.style.transform = `translate3d(${drag.dir * drag.width + dx}px,0,0)`;
}

function setPeek(dir) {
  if (drag.dir === dir) return;
  if (drag.peek) clearPage(drag.peek, true);
  drag.dir = dir;
  const index = activeTab + dir;
  drag.peek = index >= 0 && index < tabs.length ? pageAt(index) : null;
  drag.peekIndex = index;
  if (drag.peek) {
    drag.peek.hidden = false;
    drag.peek.inert = true;
    drag.peek.classList.add('page-peek');
  }
}

function clearPage(page, hide) {
  page.style.transform = page.style.transition = '';
  page.classList.remove('page-peek', 'page-dragging');
  page.inert = false;
  if (hide) page.hidden = true;
}

function settle(commit) {
  const current = drag;
  current.settling = true;
  const to = commit ? -current.dir * current.width : 0;
  const duration = reducedMotion() ? 0 : Math.round(Math.min(320, Math.max(160, Math.abs(to - current.dx) * 0.6)));
  const finish = () => {
    if (current.done) return;
    current.done = true;
    clearPage(current.page, false);
    if (current.peek) clearPage(current.peek, !commit);
    if (commit) selectTabAt(current.peekIndex);
    if (drag === current) drag = null;
  };
  if (!duration) return finish();
  for (const page of [current.page, current.peek].filter(Boolean)) page.style.transition = `transform ${duration}ms cubic-bezier(.22,.8,.26,1)`;
  current.dx = to;
  requestAnimationFrame(() => placePages(to));
  setTimeout(finish, duration + 40);
}

menuPages.addEventListener('touchstart', event => {
  if (drag || event.touches.length !== 1 || event.target.closest('input, select, textarea, [contenteditable]')) return;
  const { identifier, clientX, clientY } = event.touches[0];
  drag = { identifier, x0: clientX, y0: clientY, dx: 0, axis: null, dir: 0, peek: null, page: pageAt(activeTab),
    width: menuPages.clientWidth, lastX: clientX, lastT: event.timeStamp, velocity: 0 };
}, { passive: true });

menuPages.addEventListener('touchmove', event => {
  if (!drag || drag.settling || drag.axis === 'y') return;
  const touch = [...event.changedTouches].find(t => t.identifier === drag.identifier);
  if (!touch) return;
  const dx = touch.clientX - drag.x0;
  const dy = touch.clientY - drag.y0;
  if (!drag.axis) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
    drag.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
    if (drag.axis === 'y') return;
    drag.page.classList.add('page-dragging');
  }
  const dt = event.timeStamp - drag.lastT;
  if (dt > 0) drag.velocity = 0.8 * ((touch.clientX - drag.lastX) / dt) + 0.2 * drag.velocity;
  drag.lastX = touch.clientX;
  drag.lastT = event.timeStamp;
  if (dx) setPeek(dx < 0 ? 1 : -1);
  // Past the first or last tab the page only gives a little.
  drag.dx = drag.peek ? Math.max(-drag.width, Math.min(drag.width, dx)) : dx * 0.25;
  placePages(drag.dx);
}, { passive: true });

function endDrag(event, cancelled) {
  if (!drag || drag.settling) return;
  const touch = [...event.changedTouches].find(t => t.identifier === drag.identifier);
  if (!touch && !cancelled) return;
  if (drag.axis !== 'x') { drag = null; return; }
  swallowClick = true;
  setTimeout(() => { swallowClick = false; }, 350);
  const flick = Math.abs(drag.velocity) > 0.45 && Math.sign(drag.velocity) === Math.sign(drag.dx);
  settle(!cancelled && Boolean(drag.peek) && (Math.abs(drag.dx) > drag.width * 0.3 || flick));
}
menuPages.addEventListener('touchend', event => endDrag(event, false), { passive: true });
menuPages.addEventListener('touchcancel', event => endDrag(event, true), { passive: true });
// A drag that ends on a button shouldn't also press it.
menuPages.addEventListener('click', event => {
  if (!swallowClick) return;
  swallowClick = false;
  event.preventDefault();
  event.stopPropagation();
}, true);

// Waiting games: open from the lobby, or from the table while watching. They close when your next game starts.
const waitingOptions = {
  owned: () => profile.owned.waiting || [],
  chips: () => profile.chips,
  price: id => priceOf('waiting', id),
  playerName: () => profile.name,
  buy: async id => { await buy(profile, 'waiting', id); renderProfile(); }
};
$('#lobby-waiting').addEventListener('click', () => openWaiting(waitingOptions));
$('#table-waiting').addEventListener('click', () => openWaiting(waitingOptions));
let seatedGame = null;
function closeWaitingForGame() {
  const game = room?.playing ? room.game : null;
  const seated = game && game.seat >= 0 ? game.gameNo : null;
  if (seated !== null && seated !== seatedGame && waitingOpen()) {
    closeWaiting();
    status('Your game is starting.');
  }
  seatedGame = seated;
  $('#table-waiting').hidden = !(game && game.seat < 0);
}

// Sitting out frees your seat for the next game; you watch until you sit back in.
const sittingOut = () => Boolean(memberName(room?.you)?.sitOut);
function renderSeatControls() {
  const out = sittingOut();
  for (const [id, label] of [['#sit-out', out ? 'Play next game' : 'Sit out next game'], ['#table-sit-out', out ? 'Play next' : 'Sit out next']]) {
    $(id).textContent = label;
    $(id).setAttribute('aria-pressed', String(out));
  }
  // Someone asked the host to hand over hosting. Only the host sees the prompt.
  const request = isHost() ? room.hostRequest : null;
  $('#host-request').hidden = !request;
  if (request) $('#host-request-text').textContent = `${request.name} wants to host. Hand it over?`;
}
for (const id of ['#sit-out', '#table-sit-out']) {
  $(id).addEventListener('click', () => call('room:sit-out', { on: !sittingOut() }).catch(error => status(error.message, 'error')));
}
$('#ask-host').addEventListener('click', () => call('host:request').then(() => status('Asked the host to hand over hosting.')).catch(error => status(error.message, 'error')));
for (const [selector, accept] of [['#host-yes', true], ['#host-no', false]]) {
  $(selector).addEventListener('click', () => call('host:answer', { accept, target: room?.hostRequest?.id }).catch(error => status(error.message, 'error')));
}

function render() {
  closeWaitingForGame();
  if (room) renderSeatControls();
  else $('#host-request').hidden = true;
  const game = room?.game;
  const pendingResult = game?.view.over && results.has(game.gameNo) && seenResult !== game.gameNo;
  const atTable = Boolean(room?.playing || pendingResult);
  if (atTable) {
    selectTab('play');
    for (const id of ['lobby-details', 'seat-dialog', 'game-dialog']) $(`#${id}`).close();
  } else {
    for (const id of ['reaction-dialog', 'suit-dialog', 'rules-dialog']) $(`#${id}`).close();
  }
  menuPages.hidden = $('#game-dock').hidden = atTable;
  $('#table').hidden = !atTable;
  $('#lobby').hidden = !room;
  $('#room-form').hidden = Boolean(room);
  document.body.dataset.view = atTable ? 'table' : 'menu';
  if (atTable) renderTable();
  else if (room) renderLobby();
}

if (linked) {
  $('#code').value = linked;
  if (!savedRoom) status(`Invitation to table ${linked}`);
}
renderProfile();
$('.player-header').hidden = false;
render();
pullAccount();
if (savedRoom) resumeRoom();
else if (!profile.name) {
  if (linked) $('#name-dialog').addEventListener('close', () => $('#join').focus(), { once: true });
  openNameDialog();
} else if (linked) $('#join').focus();
if (profile.name) showPack();
else $('#name-dialog').addEventListener('close', showPack, { once: true });
