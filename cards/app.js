import { EMOJIS, BADGES, levelOf, levelStart, load, save, record } from './progress.js';
import { CARD_BACKS, EMOTE_PACKS, STARTER_BACKS } from './rewards/catalog.js';

const $ = selector => document.querySelector(selector);
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const SUIT = { S: { sym: '♠', name: 'spades' }, H: { sym: '♥', name: 'hearts' }, D: { sym: '♦', name: 'diamonds' }, C: { sym: '♣', name: 'clubs' } };
const RANK = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const RANK_NAME = { 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
const STARTER_EMOTES = { id: 'starter', name: 'Starter', emotes: ['👍', '😂', '😮', '😤', '🔥', '👏', 'GG', '🙈'] };
const rankOf = card => Number(card.slice(1));
const suitOf = card => card[0];
const cardLabel = card => `${RANK_NAME[rankOf(card)] || rankOf(card)} of ${SUIT[suitOf(card)].name}`;

// Chunk cards: color letter plus value, or W / W4 for wilds.
const COLOR = { O: 'orange', T: 'teal', P: 'plum', G: 'gold' };
const ACTION = { S: { sym: '⊘', name: 'skip' }, R: { sym: '⇄', name: 'reverse' }, D: { sym: '+2', name: 'draw two' } };
const chunkKind = card => (card[0] === 'W' ? card : card.slice(1));
function chunkLabel(card) {
  if (card === 'W') return 'Wild';
  if (card === 'W4') return 'Wild draw four';
  const k = chunkKind(card);
  return `${COLOR[card[0]][0].toUpperCase() + COLOR[card[0]].slice(1)} ${ACTION[k]?.name || k}`;
}
function chunkHTML(card, { button = false, playable = true } = {}) {
  const k = chunkKind(card);
  const sym = card === 'W' ? '' : card === 'W4' ? '+4' : ACTION[k]?.sym || k;
  const cls = `card chunk ${card[0] === 'W' ? 'wild' : `c-${COLOR[card[0]]}`} ${k.length > 1 || ACTION[k] ? 'action' : ''}`;
  const inner = `<span class="corner">${sym || '✱'}</span><span class="face">${card[0] === 'W' ? `<i class="wheel"></i>${sym ? `<b>${sym}</b>` : ''}` : `<b>${sym}</b>`}</span>`;
  if (!button) return `<span class="${cls}" role="img" aria-label="${chunkLabel(card)}">${inner}</span>`;
  return `<button type="button" class="${cls} ${playable ? 'can' : ''}" data-card="${card}" aria-label="${chunkLabel(card)}${playable ? '' : ', can’t play now'}" ${playable ? '' : 'aria-disabled="true"'}>${inner}</button>`;
}

// Which server to talk to: ?server= for testing, localhost when developing, otherwise the live one.
const params = new URLSearchParams(location.search);
const SERVER = params.get('server') || (['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:3002' : document.querySelector('meta[name="cards-server"]').content);

const profile = load();
const myId = localStorage.getItem('chunkford.cards.id') || crypto.randomUUID();
try { localStorage.setItem('chunkford.cards.id', myId); } catch { /* Fine for one visit. */ }

let socket = null;
let room = null;
let seenResult = 0;
let pendingWild = null;
let profileUpdatePending = false;
const results = new Map();

const status = (text, kind = '') => { const el = $('#status'); el.textContent = text; el.dataset.kind = kind; };

/* ---------- Connection ---------- */

function loadClient() {
  return new Promise((resolve, reject) => {
    if (window.io) return resolve();
    const script = document.createElement('script');
    script.src = `${SERVER}/socket.io/socket.io.min.js`;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Can’t reach the card server. It may be waking up, so try again in a minute.'));
    document.head.append(script);
  });
}

async function connect() {
  if (socket) return socket;
  await loadClient();
  socket = window.io(SERVER, { auth: { id: myId }, transports: ['websocket', 'polling'] });
  socket.on('room', next => {
    if (room?.code !== next.code) selectTab('play');
    room = next;
    render();
  });
  socket.on('result', result => {
    results.set(result.gameNo, { result, earned: record(profile, result, myId) });
    renderProfile();
    if (room?.game?.view.over && room.game.gameNo === result.gameNo) render();
  });
  socket.on('emote', ({ from, emoji }) => showEmote(from, emoji));
  socket.on('disconnect', () => { if (room) status('Connection lost. Reconnecting…', 'warn'); });
  socket.on('connect', () => {
    const code = sessionStorage.getItem('chunkford.cards.room');
    if (room && code) call('room:join', { code, profile: publicProfile() }).then(() => status('')).catch(goHome);
  });
  await new Promise((resolve, reject) => {
    if (socket.connected) return resolve();
    socket.once('connect', resolve);
    socket.once('connect_error', () => reject(new Error('Can’t reach the card server. It may be waking up, so try again in a minute.')));
  });
  return socket;
}

function call(event, payload = {}) {
  return new Promise((resolve, reject) => {
    socket.timeout(8000).emit(event, payload, (timeout, res) => {
      if (timeout) return reject(new Error('The server didn’t answer. Try again.'));
      if (!res.ok) return reject(Object.assign(new Error(res.error), { code: res.code }));
      resolve(res);
    });
  });
}

const act = action => call('game:act', { action }).catch(error => status(error.message, 'error'));
const publicProfile = () => ({ name: profile.name, emoji: profile.emoji, back: profile.back });

function goHome(error) {
  room = null;
  sessionStorage.removeItem('chunkford.cards.room');
  history.replaceState(null, '', '/cards/');
  selectTab('menu');
  render();
  status(error?.message || '', error ? 'error' : '');
}

/* ---------- Player and collection ---------- */

const ownedPacks = () => EMOTE_PACKS.filter(pack => profile.owned.emotes.includes(pack.id));
const ownedBacks = () => [...STARTER_BACKS, ...CARD_BACKS.filter(back => profile.owned.backs.includes(back.id))];
const emoteSets = () => [STARTER_EMOTES, ...ownedPacks()];
const selectedEmoteSet = () => emoteSets().find(set => set.id === profile.emoteSet) || STARTER_EMOTES;
const ownedAvatars = () => [...new Set([...EMOJIS, ...ownedPacks().flatMap(pack => pack.emotes)])];

function renderProfile() {
  const level = levelOf(profile.xp);
  const start = levelStart(level);
  const earned = profile.xp - start;
  const needed = levelStart(level + 1) - start;
  const meter = $('#player-meter');
  $('#edit-avatar').textContent = profile.emoji;
  $('#player-name').textContent = profile.name || 'Choose name';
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
  $('#emote-sets').innerHTML = emoteSets().map(set => `<label class="emote-choice">
    <input type="radio" name="emote-set" value="${set.id}" ${set.id === activeSet.id ? 'checked' : ''}>
    <b>${esc(set.name)}</b><span>${set.emotes.map(esc).join(' ')}</span></label>`).join('');

  const have = BADGES.filter(b => profile.badges[b.id]).length;
  $('#badge-count').textContent = `${have} / ${BADGES.length} earned`;
  $('#badges').innerHTML = BADGES.map(b => `<li class="${profile.badges[b.id] ? 'earned' : ''}"><b>${esc(b.name)}</b><span>${esc(b.text)}</span></li>`).join('');
}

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
  $('#name-title').textContent = profile.name ? 'Change your player name' : 'Choose your player name';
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
$('#name').addEventListener('input', () => fieldError('name'));
bindPlayerDialog('name', async () => {
  const name = $('#name').value.replace(/\s+/g, ' ').trim().slice(0, 20);
  if (!name) throw new Error('Enter the name your friends will see.');
  if (name !== profile.name) await updatePlayer({ name });
});

$('#edit-avatar').addEventListener('click', () => {
  const avatars = ownedAvatars();
  const active = avatars.includes(profile.emoji) ? profile.emoji : avatars[0];
  $('#emoji-options').innerHTML = avatars.map(emoji => `<label class="emoji-choice">
    <input type="radio" name="emoji" value="${esc(emoji)}" ${emoji === active ? 'checked' : ''}><span>${esc(emoji)}</span></label>`).join('');
  fieldError('avatar');
  $('#avatar-dialog').showModal();
  $('#emoji-options input:checked').focus();
});
bindPlayerDialog('avatar', async () => {
  const emoji = $('#avatar-form').elements.emoji.value;
  if (emoji !== profile.emoji && ownedAvatars().includes(emoji)) await updatePlayer({ emoji });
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
  if (emoteSets().some(set => set.id === emoteSet)) {
    profile.emoteSet = emoteSet;
    save(profile);
  }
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
  $('#host').disabled = $('#join').disabled = true;
  status(intent === 'host' ? 'Setting up your table…' : 'Joining…');
  try {
    await connect();
    const res = await call(intent === 'host' ? 'room:create' : 'room:join', { code, profile: publicProfile() });
    sessionStorage.setItem('chunkford.cards.room', res.code);
    history.replaceState(null, '', `/cards/r/${res.code}`);
    status('');
    if (!$('#play-page').hidden) $('#play-page').focus();
  } catch (error) {
    if (error.code === 'name-taken') { status(''); openNameDialog(error.message); }
    else status(error.message, 'error');
  } finally {
    form.removeAttribute('aria-busy');
    $('#host').disabled = $('#join').disabled = false;
  }
});

/* ---------- Lobby ---------- */

const isHost = () => room && room.hostId === room.you;
const memberName = id => [...(room.players || []), ...(room.watchers || []), ...(room.seats || [])].find(p => p.id === id);

function renderLobby() {
  const host = isHost();
  $('#lobby-code').textContent = room.code;
  $('#player-count').textContent = `${room.players.length} of 6`;
  const current = room.games.find(g => g.id === room.gameId);
  const openSeats = Math.max(0, Math.min(6, current.max) - room.players.length);
  $('#players').innerHTML = room.players.map((p, i) => `<li class="${p.connected ? '' : 'away'}" data-seat="${i % 6}">
      <span class="avatar" aria-hidden="true">${esc(p.emoji)}</span>
      <span class="pname">${esc(p.name)}${p.id === room.you ? ' <small>(you)</small>' : ''}</span>
      <span class="tags">${p.id === room.hostId ? '<i>Host</i>' : ''}${p.bot ? '<i>Bot</i>' : ''}${p.connected ? '' : '<i>Away</i>'}</span>
      ${host ? `<span class="row-tools">
        <button type="button" data-move="-1" data-id="${p.id}" aria-label="Move ${esc(p.name)} up" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" data-move="1" data-id="${p.id}" aria-label="Move ${esc(p.name)} down" ${i === room.players.length - 1 ? 'disabled' : ''}>↓</button>
        ${p.id !== room.you ? `<button type="button" data-remove="${p.id}" aria-label="Remove ${esc(p.name)}">Remove</button>` : ''}</span>` : ''}
    </li>`).join('') + '<li class="open"><span class="avatar" aria-hidden="true"></span><span class="pname">Open seat</span></li>'.repeat(openSeats);
  const watchers = room.watchers.filter(w => w.connected);
  $('#watchers').hidden = !watchers.length;
  $('#watchers').textContent = watchers.length ? `Watching: ${watchers.map(w => w.name).join(', ')}` : '';
  $('#add-bot').hidden = !host;
  $('#add-bot').disabled = room.players.length >= 6;

  $('#game-options').innerHTML = room.games.map(g => {
    const checked = g.id === room.gameId;
    const why = g.available ? `${g.min === g.max ? g.max : `${g.min}–${g.max}`} players` : `Seats ${g.max}. Too many at the table.`;
    return `<label class="game-option ${checked ? 'on' : ''} ${g.available ? '' : 'off'}">
      <input type="radio" name="game" value="${g.id}" ${checked ? 'checked' : ''} ${!host || !g.available ? 'disabled' : ''}>
      <b>${g.name}</b><span>${why}</span></label>`;
  }).join('');
  const targets = current.options.target;
  $('#target-field').hidden = !targets;
  if (targets) {
    $('#target').innerHTML = targets.map(t => `<option value="${t}" ${t === room.options.target ? 'selected' : ''}>${t} points</option>`).join('');
    $('#target').disabled = !host;
  }
  const bots = Math.max(0, current.min - room.players.length);
  $('#seat-note').textContent = room.gameId === 'spades'
    ? `Partners sit across: seats 1 and 3 play seats 2 and 4.${bots ? ` ${bots} bot${bots > 1 ? 's' : ''} will fill the empty seats.` : ''}`
    : bots ? `A bot will join so there are at least ${current.min} players.` : 'Everyone at the table plays.';
  $('#start').hidden = !host;
  $('#wait-note').hidden = host;

  $('#tally').innerHTML = room.tally.length
    ? `<table class="tally"><thead><tr><th scope="col">Player</th><th scope="col">Wins</th><th scope="col">Games</th></tr></thead><tbody>
      ${room.tally.map((t, i) => `<tr><td>${i === 0 && t.wins ? '👑 ' : ''}${esc(t.name)}${t.bot ? ' <small>bot</small>' : ''}</td><td>${t.wins}</td><td>${t.games}</td></tr>`).join('')}</tbody></table>`
    : '<p class="hint">No games yet. Wins at this table are counted here.</p>';
  $('#history').innerHTML = room.history.map(h => `<li>${esc(h.winners.join(' & '))} ${esc(h.summary)} in ${esc(h.game)}</li>`).join('');
}

$('#players').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const request = button.dataset.remove ? call('room:remove', { target: button.dataset.remove }) : call('room:move', { target: button.dataset.id, direction: Number(button.dataset.move) });
  request.catch(error => status(error.message, 'error'));
});
$('#game-options').addEventListener('change', event => call('room:game', { gameId: event.target.value, options: room.options }).catch(error => status(error.message, 'error')));
$('#target').addEventListener('change', event => call('room:game', { gameId: room.gameId, options: { target: Number(event.target.value) } }).catch(error => status(error.message, 'error')));
$('#add-bot').addEventListener('click', () => call('room:bot').catch(error => status(error.message, 'error')));
$('#start').addEventListener('click', () => call('room:start').catch(error => status(error.message, 'error')));
$('#copy-link').addEventListener('click', async () => {
  const link = `${location.origin}/cards/r/${room.code}`;
  try { await navigator.clipboard.writeText(link); status('Invite link copied.'); }
  catch { status(`Share this link: ${link}`); }
});
const leave = () => call('room:leave').finally(() => goHome());
$('#leave-lobby').addEventListener('click', leave);
$('#leave-table').addEventListener('click', () => {
  // A bot takes over your seat, so leaving mid-game needs no confirmation.
  const midGame = room.playing && room.game?.seat >= 0;
  leave().then(() => { if (midGame) status('You left the table. A bot will play your seat.'); });
});

/* ---------- Table ---------- */

function cardHTML(card, { button = false, playable = true, small = false } = {}) {
  const s = suitOf(card), r = rankOf(card);
  const red = s === 'H' || s === 'D';
  const inner = `<span class="corner">${RANK[r] || r}<br>${SUIT[s].sym}</span><span class="pip">${SUIT[s].sym}</span>`;
  const cls = `card ${red ? 'red' : ''} ${small ? 'small' : ''}`;
  if (!button) return `<span class="${cls}" role="img" aria-label="${cardLabel(card)}">${inner}</span>`;
  return `<button type="button" class="${cls} ${playable ? 'can' : ''}" data-card="${card}" aria-label="${cardLabel(card)}${playable ? '' : ', can’t play now'}" ${playable ? '' : 'aria-disabled="true"'}>${inner}</button>`;
}
const backHTML = (back, count) => `<span class="card back back-${esc(back)}" aria-hidden="true">${count != null ? `<b>${count}</b>` : ''}</span>`;

function seatOrder() {
  // Seats around the table, starting with the player after you.
  const { seats, game } = room;
  const me = Math.max(0, game.seat);
  return seats.map((_, i) => (me + 1 + i) % seats.length).filter(i => i !== game.seat);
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

function renderTable() {
  const { game } = room;
  const v = game.view;
  $('#table-game').textContent = game.id === 'spades' ? 'Spades' : 'Chunk';
  $('#table-code').textContent = room.code;
  $('#emotes').innerHTML = selectedEmoteSet().emotes.map(e => `<button type="button" data-emote="${esc(e)}" aria-label="Send ${esc(e)}">${esc(e)}</button>`).join('');
  const watching = game.seat < 0;
  const myTurn = !watching && v.turn === game.seat && !v.over;
  if (game.id === 'spades') renderSpades(v, myTurn, watching);
  else renderChunk(v, myTurn, watching);
  const draw = game.id === 'chunk' ? chunkHTML : cardHTML;
  $('#hand').innerHTML = v.hand ? v.hand.map(card => draw(card, { button: true, playable: myTurn && v.playable.includes(card) })).join('') : '<p class="hint">You’re watching this game. You’ll get a seat in the next one.</p>';
  $('#hand').classList.toggle('my-turn', myTurn);
  const turnName = v.turn != null && room.seats[v.turn] ? room.seats[v.turn].name : '';
  if (!myTurn && !v.over && turnName && !$('#prompt').dataset.keep) $('#prompt').textContent = `Waiting for ${turnName}…`;
  delete $('#prompt').dataset.keep;
  maybeShowResult();
}

function renderChunk(v, myTurn) {
  $('#opponents').innerHTML = seatOrder().map(seat => {
    const n = v.handSizes[seat];
    const tag = n === 1 ? (v.called[seat] ? ' · Chunk!' : ' · last card') : '';
    const chip = playerChip(seat, `${n} card${n === 1 ? '' : 's'}${tag}`);
    return v.catchable.includes(seat) ? chip.replace('<span class="bubble"', `<button type="button" class="catch" data-catch="${seat}">Catch!</button><span class="bubble"`) : chip;
  }).join('');
  const colorName = COLOR[v.color];
  $('#center').innerHTML = `<div class="piles">
      <button type="button" class="pile" id="draw" ${myTurn && !v.drew && !v.pending && v.stock ? '' : 'disabled'} aria-label="Draw a card. ${v.stock} left">${backHTML('blue', v.stock)}<span>Draw</span></button>
      <div class="pile">${chunkHTML(v.top)}<span>Color: <b class="swatch c-${colorName}">${colorName}</b></span></div>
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
    const ask = v.pending
      ? v.playable.length ? `Stack a draw two or take ${v.pending} cards.` : `Take ${v.pending} cards.`
      : v.playable.length ? `Your turn: play a card${v.drew ? ' or pass' : ' or draw'}.` : v.drew || !v.stock ? 'Nothing matches. Pass.' : 'Nothing matches. Draw a card.';
    $('#prompt').textContent = `${lastText} ${ask}`.trim();
    $('#prompt').dataset.keep = '1';
  } else if (lastText) { $('#prompt').textContent = lastText; $('#prompt').dataset.keep = '1'; }
  const buttons = [];
  if (v.canCall) buttons.push('<button type="button" class="button primary chunk-call" id="call">Chunk!</button>');
  if (myTurn && v.pending) buttons.push(`<button type="button" class="button ghost" id="take">Take ${v.pending}</button>`);
  else if (myTurn && (v.drew || !v.stock)) buttons.push('<button type="button" class="button ghost" id="pass">Pass</button>');
  $('#actions').innerHTML = buttons.join('');
  $('#score-strip').innerHTML = '<p class="hint">Down to two cards? Press <b>Chunk!</b> before you play. Anyone who catches you first makes you draw two. Draw twos stack up to +8.</p>';
}

function renderSpades(v, myTurn, watching) {
  const me = Math.max(0, room.game.seat);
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
    $('#actions').innerHTML = `<div class="bids" role="group" aria-label="Bid">${Array.from({ length: 14 }, (_, n) => `<button type="button" data-bid="${n}">${n === 0 ? 'Nil' : n}</button>`).join('')}</div>`;
  } else {
    if (myTurn) { $('#prompt').textContent = v.trick.length ? 'Your turn. Follow suit if you can.' : v.broken ? 'Your lead.' : 'Your lead. Spades aren’t broken yet.'; $('#prompt').dataset.keep = '1'; }
    $('#actions').innerHTML = '';
  }
  if (v.phase === 'handOver' && v.handSummary) {
    $('#prompt').dataset.keep = '1';
    $('#prompt').textContent = v.handSummary.map(t => `${teamName(t.team)} ${t.delta >= 0 ? '+' : ''}${t.delta}${t.set ? ' (set)' : ''}${t.bagPenalty ? ' (bag penalty)' : ''}`).join(' · ');
  }
  $('#score-strip').innerHTML = `<p><b>Hand ${v.handNo}</b> · playing to ${v.target}</p>
    ${[0, 1].map(t => `<p class="${t === me % 2 ? 'mine' : ''}"><b>${teamName(t)}</b> ${v.scores[t]} <small>${v.bags[t]} bag${v.bags[t] === 1 ? '' : 's'}</small></p>`).join('')}`;
}

const teamName = t => `${room.seats[t].name} & ${room.seats[t + 2].name}`;

$('#hand').addEventListener('click', event => {
  const button = event.target.closest('button[data-card]');
  if (!button) return;
  const card = button.dataset.card;
  const v = room.game.view;
  if (button.getAttribute('aria-disabled')) {
    status(v.turn !== room.game.seat ? 'Wait for your turn.' : room.game.id === 'spades' ? (v.trick.length ? 'Follow the suit that was led.' : 'Spades aren’t broken yet. Lead another suit.') : v.pending ? 'Only a draw two can stack. Otherwise take the cards.' : 'That card doesn’t match the color or symbol.');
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
$('#center').addEventListener('click', event => { if (event.target.closest('#draw')) act({ type: 'draw' }); });
$('#opponents').addEventListener('click', event => {
  const button = event.target.closest('[data-catch]');
  if (button) act({ type: 'catch', target: Number(button.dataset.catch) });
});
$('#actions').addEventListener('click', event => {
  if (event.target.closest('#pass')) act({ type: 'pass' });
  if (event.target.closest('#take')) act({ type: 'take' });
  if (event.target.closest('#call')) act({ type: 'call' });
  const bid = event.target.closest('[data-bid]');
  if (bid) act({ type: 'bid', bid: Number(bid.dataset.bid) });
});
$('#emotes').addEventListener('click', event => {
  const button = event.target.closest('[data-emote]');
  if (button) call('emote', { emoji: button.dataset.emote }).catch(() => {});
});

function showEmote(from, emoji) {
  const name = memberName(from)?.name || 'Someone';
  const bubble = document.querySelector(`[data-player="${CSS.escape(from)}"] .bubble`);
  if (bubble) {
    bubble.textContent = emoji;
    bubble.classList.remove('pop');
    void bubble.offsetWidth;
    bubble.classList.add('pop');
  }
  if (from !== room?.you) status(`${name}: ${emoji}`);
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
  $('#result-title').textContent = won ? 'You won!' : `${names} won`;
  $('#result-summary').textContent = `${names} ${result.summary} in ${result.game}.`;
  $('#result-xp').innerHTML = earned ? `<p class="xp-line"><b>+${earned.xp} XP</b> ${earned.gained.map(g => `<span>${g.label} +${g.xp}</span>`).join('')}</p>
      ${earned.levelUp ? `<p class="level-up">Level ${earned.level}!${earned.unlocked.length ? ` New card back: ${earned.unlocked.map(b => b.name).join(', ')}.` : ''}</p>` : ''}
      ${earned.badges.map(b => `<p class="new-badge"><b>New badge: ${b.name}</b> ${b.text}</p>`).join('')}` : '';
  $('#again').hidden = !isHost();
  $('#to-lobby').textContent = isHost() ? 'Change game' : 'Back to lobby';
  $('#result-dialog').showModal();
}
$('#again').addEventListener('click', () => { $('#result-dialog').close(); call('room:start').catch(error => status(error.message, 'error')); });
$('#to-lobby').addEventListener('click', () => { $('#result-dialog').close(); render(); });
$('#result-dialog').addEventListener('close', render);

/* ---------- View switching ---------- */

const tabs = [...$('#game-dock').querySelectorAll('[role="tab"]')];
let activeTab = tabs.findIndex(tab => tab.id === 'tab-menu');

function selectTab(name, focus = false) {
  const next = tabs.findIndex(tab => tab.id === `tab-${name}`);
  if (next !== activeTab) {
    activeTab = next;
    tabs.forEach((tab, index) => {
      const selected = index === activeTab;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
    });
    window.scrollTo(0, 0);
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
let swipe = null;
menuPages.addEventListener('touchstart', event => {
  swipe = null;
  if (event.touches.length !== 1 || event.target.closest('input, select, button, a, label')) return;
  const { identifier, clientX, clientY } = event.touches[0];
  swipe = { identifier, clientX, clientY };
}, { passive: true });
menuPages.addEventListener('touchcancel', () => { swipe = null; }, { passive: true });
menuPages.addEventListener('touchend', event => {
  if (!swipe) return;
  const start = swipe;
  swipe = null;
  const end = [...event.changedTouches].find(touch => touch.identifier === start.identifier);
  if (!end) return;
  const dx = end.clientX - start.clientX;
  const dy = end.clientY - start.clientY;
  if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
  const next = activeTab - Math.sign(dx);
  if (next < 0 || next >= tabs.length) return;
  selectTabAt(next);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const page = document.getElementById(tabs[next].getAttribute('aria-controls'));
    page.animate({ transform: [`translateX(${-Math.sign(dx) * 20}px)`, 'none'] }, { duration: 150, easing: 'ease-out' });
  }
}, { passive: true });

$('#go-to-menu').addEventListener('click', () => selectTab('menu', true));
$('#return-to-play').addEventListener('click', () => selectTab('play', true));

function render() {
  const game = room?.game;
  const pendingResult = game?.view.over && results.has(game.gameNo) && seenResult !== game.gameNo;
  const atTable = Boolean(room?.playing || pendingResult);
  if (atTable) selectTab('play');
  menuPages.hidden = $('#game-dock').hidden = atTable;
  $('#table').hidden = !atTable;
  $('#lobby').hidden = !room;
  $('#return-to-play').hidden = !room;
  $('#empty-lobby').hidden = Boolean(room);
  $('#room-form').hidden = Boolean(room);
  document.body.dataset.view = atTable ? 'table' : 'menu';
  if (atTable) renderTable();
  else if (room) renderLobby();
}

const invite = location.pathname.match(/^\/cards\/r\/([A-Za-z]{4})\/?$/)?.[1] || params.get('r');
const linked = /^[A-Za-z]{4}$/.test(invite || '') ? invite.toUpperCase() : '';
if (linked) {
  $('#code').value = linked;
  status(`Invitation to table ${linked}`);
}
renderProfile();
$('.player-header').hidden = false;
render();
if (!profile.name) {
  if (linked) $('#name-dialog').addEventListener('close', () => $('#join').focus(), { once: true });
  openNameDialog();
} else if (linked) $('#join').focus();
