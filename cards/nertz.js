// Nertz on the table: everyone drags cards at once. Nothing lights up to say what's playable.
// The server decides every drop; when two people race for one pile, the loser's card flies home
// and the table shows who beat them.
const $ = selector => document.querySelector(selector);
const FLIP = 3;

export function createNertz({ getRoom, call, status, cardHTML, backHTML, seatBack, esc, playerChip, seatRing, renderSpectate }) {
  let lastSeq = 0;
  let seqGame = null;
  let drag = null; // { from, card, els, ghost, x0, y0, dx, dy, started, tops, state }
  let lastView = null;
  let lastWatching = false;
  // While a card is in your hand, updates from the table redraw only the middle and the seats, at most once a
  // frame, and the rest catches up when you let go: rebuilding everything mid-drag made it stutter.
  let behind = false;
  let lightFrame = 0;
  const dragging = () => Boolean(drag?.started && drag.state === 'drag');
  let toastTimer = null;
  let stallTimer = null;

  const room = () => getRoom();
  const game = () => room().game;
  const mySeat = () => game().seat;
  const nameOf = seat => (seat === mySeat() ? 'You' : room().seats[seat]?.name || 'Someone');
  const suitSym = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const short = card => `${({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[Number(card.slice(1))] || card.slice(1)}${suitSym[card[0]]}`;

  /* ---------- Drawing ---------- */

  const slot = (attrs, inner, cls = '') => `<div class="nz-card ${cls}" ${attrs}>${inner}</div>`;

  function handHTML(h, watching, back) {
    const live = !watching && !lastView.paused;
    const dragAttr = from => (live ? `data-drag="${from}"` : '');
    const nertz = h.nertzTop
      ? slot(`${dragAttr('nertz')} data-zone="nertz" data-card="${h.nertzTop}"`, cardHTML(h.nertzTop))
      : '<div class="nz-empty" aria-hidden="true"></div>';
    const work = h.work.map((col, c) => `<div class="nz-col" data-col="${c}" style="--k:${col.length}" aria-label="Pile ${c + 1}${col.length ? `, top card ${esc(short(col[col.length - 1]))}` : ', empty'}">
        ${col.map((card, i) => slot(`${dragAttr('work')} data-zone="work" data-col="${c}" data-i="${i}" data-card="${card}" style="--i:${i}"`, cardHTML(card))).join('')}
      </div>`).join('');
    const waste = h.waste.map((card, i) => {
      const isTop = i === h.waste.length - 1;
      return slot(`${isTop ? `${dragAttr('waste')} data-zone="waste" data-card="${card}"` : ''} style="--i:${i}"`, cardHTML(card), isTop ? '' : 'under');
    }).join('');
    const flip = h.stock ? backHTML(back, h.stock) : `<span class="nz-empty nz-recycle" aria-hidden="true">${h.wasteCount ? '↺' : ''}</span>`;
    return `<div class="nz-me">
      <div class="nz-spot nz-nertz"><span class="nz-label">Nertz <b>${h.nertz}</b></span>${nertz}</div>
      <div class="nz-work">${work}</div>
      <div class="nz-spot nz-waste"><span class="nz-label">Waste</span><div class="nz-fan">${waste}</div></div>
      <div class="nz-spot nz-stock"><span class="nz-label">Stock</span>
        <button type="button" class="nz-flip" data-flip ${live && (h.stock || h.wasteCount) ? '' : 'disabled'} aria-label="${h.stock ? `Flip ${Math.min(FLIP, h.stock)} cards. ${h.stock} left` : 'Turn the waste over'}">${flip}</button></div>
    </div>`;
  }

  function centerHTML(v) {
    // Each pile sits where its ace was dropped, stored as fractions of the board.
    const piles = v.piles.map(p => `<div class="nz-pile ${landing.has(p.id) ? 'nz-incoming' : ''}" data-pile="${p.id}" data-top="${p.top}" data-seat="${p.by % 6}" style="--x:${p.x ?? 0.5};--y:${p.y ?? 0.5}" title="${esc(short(p.top))}, ${p.count} card${p.count === 1 ? '' : 's'}">${cardHTML(p.top)}</div>`).join('');
    const empty = !v.piles.length ? '<p class="nz-hint">Drop an ace anywhere here to start a pile. It stays where you put it.</p>' : '';
    return `<div class="nz-board" role="group" aria-label="Middle piles">${piles}${empty}</div>${v.paused && v.summary ? summaryHTML(v) : ''}<div class="nz-toasts" aria-live="polite"></div>`;
  }

  function summaryHTML(v) {
    const { caller, rows } = v.summary;
    const order = rows.map((r, seat) => ({ ...r, seat })).sort((a, b) => b.total - a.total);
    const title = caller === null ? 'Everyone was stuck.' : `${caller === mySeat() ? 'You' : esc(nameOf(caller))} called Nertz!`;
    const last = Math.max(...rows.map(r => r.total)) >= v.target;
    return `<div class="nz-summary" role="dialog" aria-label="Round ${v.round} scores">
      <h3>${title}</h3>
      <table><thead><tr><th scope="col">Player</th><th scope="col">Middle</th><th scope="col">Left</th><th scope="col">Round</th><th scope="col">Total</th></tr></thead>
      <tbody>${order.map(r => `<tr class="${r.seat === mySeat() ? 'me' : ''}"><th scope="row">${esc(nameOf(r.seat))}</th><td>+${r.played}</td><td>${r.left ? `−${r.left * 2}` : '0'}</td><td>${r.delta > 0 ? '+' : ''}${r.delta}</td><td><b>${r.total}</b></td></tr>`).join('')}</tbody></table>
      <p>${last ? 'Final scores coming up…' : `Round ${v.round + 1} deals in a moment. First to ${v.target} wins.`}</p>
    </div>`;
  }

  function render(v, watching) {
    lastView = v;
    lastWatching = watching;
    if (dragging()) {
      behind = true;
      lightFrame ||= requestAnimationFrame(() => {
        lightFrame = 0;
        if (dragging()) renderLight(lastView, lastWatching);
        else catchUp();
      });
      return;
    }
    behind = false;
    const r = room();
    const g = game();
    $('#table').classList.add('nz-on');
    $('#table').style.setProperty('--n', r.seats.length);
    const viewing = watching ? g.watching ?? 0 : g.seat;
    drawSeats(v, viewing);
    const flights = incomingPiles(v, watching);
    $('#center').innerHTML = centerHTML(v);
    const h = v.hand;
    $('#hand').innerHTML = h ? handHTML(h, watching, seatBack(viewing)) : '';
    $('#hand').setAttribute('aria-label', watching ? `${r.seats[viewing]?.name || 'Player'}’s cards` : 'Your cards');
    $('#hand').classList.remove('my-turn');
    $('#actions').innerHTML = '';
    if (watching) renderSpectate();
    const mine = v.scores[viewing];
    // When nobody can move, the server counts down and then shifts every stock one card.
    const stall = v.stallMs != null ? ` · Nobody can move. Stocks shift in ${Math.ceil(v.stallMs / 1000)}…` : '';
    $('#prompt').textContent = v.paused ? '' : `Round ${v.round} · ${watching ? `${r.seats[viewing]?.name} has` : 'You have'} ${mine} of ${v.target}${stall || ' · drag cards to play'}`;
    clearTimeout(stallTimer);
    if (v.stallMs != null) stallTimer = setTimeout(() => { if (lastView === v) { v.stallMs = Math.max(0, v.stallMs - 1000); render(v, watching); } }, 1000);
    $('#prompt').dataset.keep = '1';
    $('#score-strip').textContent = '';
    layout(v);
    flights.forEach(fly);
    // A card in your hand (or waiting on the server) keeps its old spot empty.
    if (drag?.started) relift();
    showFeed(v);
  }

  function drawSeats(v, viewing) {
    const r = room();
    // Everyone else in play order, starting with the seat after the one on screen.
    const others = r.seats.map((_, i) => (viewing + 1 + i) % r.seats.length).filter(i => i !== viewing);
    $('#opponents').innerHTML = seatRing(others, seat => {
      const p = v.players[seat];
      // Just their Nertz pile count and score: nobody needs to see anyone else's solitaire.
      const stack = `<span class="nz-stack" title="Cards left in ${esc(r.seats[seat]?.name || 'their')}’s Nertz pile">${p.nertz}<span class="sr"> cards left in Nertz pile</span></span>`;
      return playerChip(seat, `${stack}${v.scores[seat]} pts`);
    });
  }

  // Mid-drag: the middle piles (so you drop onto what's really there) and the seats. Your own cards wait.
  function renderLight(v, watching) {
    drawSeats(v, watching ? game().watching ?? 0 : game().seat);
    const flights = incomingPiles(v, watching);
    $('#center').innerHTML = centerHTML(v);
    layout(v, false);
    flights.forEach(fly);
    showFeed(v);
  }

  // The drag is over: draw whatever came in while it was going.
  function catchUp() {
    if (behind && lastView && room()?.game?.id === 'nertz') render(lastView, lastWatching);
  }

  function endDrag(d) {
    d.ghost?.remove();
    if (drag === d) drag = null;
    unlift();
    catchUp();
  }

  // Middle cards shrink as the table grows so every possible pile (4 per player) fits without scrolling.
  function layout(v = lastView, measureHand = true) {
    if (!v) return;
    const hand = measureHand && $('#hand .nz-me');
    if (hand) {
      const width = hand.clientWidth || window.innerWidth;
      const hw = Math.max(34, Math.min(78, Math.floor((width - 6 * 8) / (innerWidth <= 680 ? 6.9 : 8.6)), Math.floor(window.innerHeight * 0.11)));
      $('#table').style.setProperty('--hw', `${hw}px`);
    }
    const center = $('#center');
    const board = center.querySelector('.nz-board');
    if (!board) return;
    const W = board.clientWidth;
    const H = board.clientHeight;
    const slots = Math.max(v.slots, v.piles.length, 4);
    const gap = slots > 24 ? 4 : 8;
    let w = 84;
    for (; w > 18; w -= 1) {
      const cols = Math.max(1, Math.floor((W + gap) / (w + gap)));
      const rows = Math.ceil(slots / cols);
      if (rows * (w * 1.4 + gap) - gap <= H) break;
    }
    // Never bigger than one cell of the server's pile grid, so piles in neighboring cells don't cover each other.
    // (On narrow phones a small floor keeps cards big enough to grab.)
    if (v.cells) w = Math.max(Math.min(w, 34), Math.min(w, Math.floor(W / v.cells.cols) - 4, Math.floor((H / v.cells.rows - 4) / 1.4)));
    center.style.setProperty('--pw', `${w}px`);
    center.style.setProperty('--pg', `${gap}px`);
    center.classList.toggle('nz-tiny', w < 46);
    spreadPiles(board, w);
  }

  // Two aces dropped at almost the same moment can land close together, and boards differ in shape
  // from screen to screen. Keep every pile where it was put, unless it would cover an earlier pile:
  // then slide it to the nearest open spot so no two piles overlap.
  function spreadPiles(board, w) {
    const W = board.clientWidth;
    const H = board.clientHeight;
    const h = w * 1.4;
    const pad = 4;
    const placed = [];
    const hits = (x, y) => placed.some(p => Math.abs(p.x - x) < w + pad && Math.abs(p.y - y) < h + pad);
    const fit = (x, y) => [Math.min(Math.max(x, 0), Math.max(0, W - w)), Math.min(Math.max(y, 0), Math.max(0, H - h))];
    const piles = [...board.querySelectorAll('.nz-pile')].sort((a, b) => a.dataset.pile - b.dataset.pile);
    for (const el of piles) {
      const want = fit(parseFloat(el.style.getPropertyValue('--x')) * W - w / 2, parseFloat(el.style.getPropertyValue('--y')) * H - h / 2);
      let spot = want;
      if (hits(...want)) {
        spot = null;
        const step = Math.max(6, w / 3);
        for (let r = step; r < W + H && !spot; r += step) {
          for (let a = 0; a < 16; a++) {
            const [x, y] = fit(want[0] + r * Math.cos(a * Math.PI / 8), want[1] + r * Math.sin(a * Math.PI / 8));
            if (!hits(x, y)) { spot = [x, y]; break; }
          }
        }
        spot ||= want;
      }
      placed.push({ x: spot[0], y: spot[1] });
      el.style.left = `${spot[0]}px`;
      el.style.top = `${spot[1]}px`;
    }
  }
  addEventListener('resize', () => { if (room()?.game?.id === 'nertz') layout(); });

  /* ---------- Cards flying in ---------- */

  // Every card someone else puts in the middle flies from their seat to the pile.
  let seen = null; // { key, counts: Map(pileId -> count) }
  const landing = new Map(); // pileId -> { flyer, timer } while a card is in the air
  function incomingPiles(v, watching) {
    const key = `${game().gameNo}:${v.round}`;
    const counts = new Map(v.piles.map(p => [p.id, p.count]));
    const before = seen?.key === key ? seen.counts : null;
    seen = { key, counts };
    if (!before || matchMedia('(prefers-reduced-motion: reduce)').matches) return [];
    // Your own drops already land under your finger.
    return v.piles.filter(p => p.count > (before.get(p.id) || 0) && (watching || p.by !== mySeat()));
  }

  function fly(pile) {
    const target = document.querySelector(`#center [data-pile="${pile.id}"]`);
    if (!target) return;
    const who = room().seats[pile.by];
    const from = document.querySelector(`#opponents [data-player="${CSS.escape(who?.id || '')}"] .avatar`) || document.querySelector('#hand .nz-nertz');
    if (!from) return;
    const a = from.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const flyer = document.createElement('div');
    flyer.className = `nz-flyer ${b.width < 46 ? 'tiny' : ''}`;
    flyer.style.setProperty('--pw', `${b.width}px`);
    flyer.style.left = `${b.left}px`;
    flyer.style.top = `${b.top}px`;
    flyer.innerHTML = cardHTML(pile.top);
    document.body.append(flyer);
    // A newer card on the same pile replaces the one still in the air.
    const prior = landing.get(pile.id);
    if (prior) { clearTimeout(prior.timer); prior.flyer.remove(); }
    target.classList.add('nz-incoming');
    const dx = a.left + a.width / 2 - (b.left + b.width / 2);
    const dy = a.top + a.height / 2 - (b.top + b.height / 2);
    const ms = Math.min(520, 260 + Math.hypot(dx, dy) * 0.4);
    flyer.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(.45) rotate(${dx > 0 ? 18 : -18}deg)`, opacity: 0.6 },
      { transform: 'translate(0, 0) scale(1.12) rotate(0deg)', opacity: 1, offset: 0.85 },
      { transform: 'none', opacity: 1 }
    ], { duration: ms, easing: 'cubic-bezier(.25,.8,.35,1)' });
    landing.set(pile.id, { flyer, timer: setTimeout(() => {
      flyer.remove();
      landing.delete(pile.id);
      document.querySelector(`#center [data-pile="${pile.id}"]`)?.classList.remove('nz-incoming');
    }, ms) });
  }

  /* ---------- Callouts ---------- */

  function showFeed(v) {
    const g = game();
    if (seqGame !== g.gameNo) {
      // A new game, or the page just loaded: don't replay old news.
      seqGame = g.gameNo;
      lastSeq = v.feed.length ? v.feed[v.feed.length - 1].seq : 0;
      return;
    }
    for (const e of v.feed) {
      if (e.seq <= lastSeq) continue;
      lastSeq = e.seq;
      if (e.type === 'beat' && e.loser !== mySeat()) {
        const text = e.winner === mySeat() ? `You beat ${nameOf(e.loser)} to the ${short(e.onto)}!` : `${nameOf(e.winner)} beat ${nameOf(e.loser)} to the ${short(e.onto)}`;
        toastAtPile(e.pile, text, e.winner === mySeat() ? 'win' : '');
      }
      if (e.type === 'shift') banner('Everyone’s stuck. Stocks shift one card.');
    }
  }

  function toastAtPile(pileId, text, kind = '') {
    const layer = $('#center .nz-toasts');
    const pile = $(`#center [data-pile="${pileId}"]`);
    if (!layer) return;
    const el = document.createElement('p');
    el.className = `nz-toast ${kind}`;
    el.textContent = text;
    if (pile) {
      const c = $('#center').getBoundingClientRect();
      const p = pile.getBoundingClientRect();
      el.style.left = `${Math.min(Math.max(p.left + p.width / 2 - c.left, 80), c.width - 80)}px`;
      el.style.top = `${p.top - c.top}px`;
    }
    layer.append(el);
    setTimeout(() => el.remove(), 2600);
  }

  function banner(text, kind = '') {

    const old = document.querySelector('.nz-banner');
    old?.remove();
    const el = document.createElement('p');
    el.className = `nz-banner ${kind}`;
    el.textContent = text;
    $('#table .felt').append(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.remove(), 2600);
  }

  // The loser's own callout is big and sits where they tried to drop.
  function beatenCallout(text, x, y) {
    const el = document.createElement('p');
    el.className = 'nz-beaten';
    el.textContent = text;
    el.style.left = `${Math.min(Math.max(x, 110), innerWidth - 110)}px`;
    el.style.top = `${Math.max(y - 40, 60)}px`;
    document.body.append(el);
    setTimeout(() => el.remove(), 2400);
  }

  /* ---------- Dragging ---------- */

  const sourceEls = from => {
    if (from.zone === 'work') return [...document.querySelectorAll(`#hand [data-zone="work"][data-col="${from.col}"]`)].filter(el => Number(el.dataset.i) >= from.index);
    return [...document.querySelectorAll(`#hand [data-zone="${from.zone}"]`)];
  };
  const relift = () => sourceEls(drag.from).forEach(el => el.classList.add('nz-lifted'));
  const unlift = () => document.querySelectorAll('#hand .nz-lifted').forEach(el => el.classList.remove('nz-lifted'));

  function down(event) {
    const el = event.target.closest('[data-drag]');
    if (!el || drag || event.button > 0 || !lastView || lastView.paused) return;
    event.preventDefault();
    const from = { zone: el.dataset.zone };
    if (from.zone === 'work') { from.col = Number(el.dataset.col); from.index = Number(el.dataset.i); }
    const rect = el.getBoundingClientRect();
    // What the middle looked like when this card was picked up: if it changes before the drop, a race was lost.
    const tops = Object.fromEntries(lastView.piles.map(p => [p.id, p.top]));
    drag = { from, card: el.dataset.card, x0: event.clientX, y0: event.clientY, ox: event.clientX - rect.left, oy: event.clientY - rect.top, started: false, tops, state: 'drag', id: event.pointerId };
  }

  function startGhost() {
    const els = sourceEls(drag.from);
    if (!els.length) { drag = null; return; }
    const first = els[0].getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'nz-ghost';
    ghost.style.setProperty('--hw', getComputedStyle($('#table')).getPropertyValue('--hw'));
    for (const el of els) {
      const r = el.getBoundingClientRect();
      const copy = el.cloneNode(true);
      copy.removeAttribute('data-drag');
      copy.style.position = 'absolute';
      copy.style.left = '0';
      copy.style.top = `${r.top - first.top}px`;
      ghost.append(copy);
    }
    ghost.style.left = `${first.left}px`;
    ghost.style.top = `${first.top}px`;
    document.body.append(ghost);
    drag.ghost = ghost;
    drag.home = { left: first.left, top: first.top };
    drag.started = true;
    relift();
  }

  function move(event) {
    if (!drag || drag.state !== 'drag' || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x0;
    const dy = event.clientY - drag.y0;
    if (!drag.started) {
      if (Math.hypot(dx, dy) < 3) return;
      startGhost();
      if (!drag) return;
    }
    event.preventDefault();
    drag.dx = dx; drag.dy = dy;
    drag.ghost.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${Math.max(-6, Math.min(6, dx / 40))}deg)`;
    drag.x = event.clientX; drag.y = event.clientY;
  }

  // Where a drop lands: one of your work piles, a middle pile (forgiving on tiny cards), or open felt for an ace.
  function target(x, y) {
    const cardRect = drag.ghost.firstElementChild.getBoundingClientRect();
    const cx = cardRect.left + cardRect.width / 2;
    const cy = cardRect.top + cardRect.height / 2;
    for (const col of document.querySelectorAll('#hand .nz-col')) {
      const r = col.getBoundingClientRect();
      if (x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 20 && y <= r.bottom + 30) return { kind: 'work', col: Number(col.dataset.col) };
    }
    const board = $('#center .nz-board').getBoundingClientRect();
    if (cy < board.top - 10 || cy > board.bottom + 10 || cx < board.left - 10 || cx > board.right + 10) return null;
    // Touching a pile means playing on it: the one the card covers most, or the nearest if it's tiny.
    let best = null;
    let bestScore = 0;
    for (const pile of document.querySelectorAll('#center [data-pile]')) {
      const r = pile.getBoundingClientRect();
      const overlap = Math.max(0, Math.min(r.right, cardRect.right) - Math.max(r.left, cardRect.left)) * Math.max(0, Math.min(r.bottom, cardRect.bottom) - Math.max(r.top, cardRect.top));
      const reach = Math.max(r.width, 30) * 0.6;
      const close = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy) <= reach ? r.width * r.height : 0;
      const score = Math.max(overlap, close);
      if (score > bestScore) { bestScore = score; best = Number(pile.dataset.pile); }
    }
    if (best !== null) return { kind: 'center', pile: best };
    // Open felt: an ace starts a pile right here.
    const at = { x: (cx - board.left) / board.width, y: (cy - board.top) / board.height };
    return { kind: 'center', pile: 'new', at };
  }

  async function up(event) {
    if (!drag || drag.state !== 'drag' || event.pointerId !== drag.id) return;
    if (!drag.started) { drag = null; return; }
    const d = drag;
    d.state = 'pending';
    const t = target(event.clientX, event.clientY);
    const rank = Number(d.card.slice(1));
    if (!t || (t.kind === 'center' && t.pile === 'new' && rank !== 14) || (t.kind === 'center' && d.from.zone === 'work' && sourceEls(d.from).length > 1)) return flyHome(d);
    if (t.kind === 'work' && d.from.zone === 'work' && t.col === d.from.col) return flyHome(d);
    const action = t.kind === 'work'
      ? { type: 'work', from: d.from, card: d.card, col: t.col }
      : { type: 'center', from: d.from, card: d.card, pile: t.pile, at: t.at, top: t.pile === 'new' ? null : d.tops[t.pile] ?? null };
    snap(d, t);
    try {
      const res = await call('game:act', { action });
      if (res.beat) {
        const who = nameOf(res.beat.by);
        beatenCallout(`${who} beat you!`, event.clientX, event.clientY);
        return flyHome(d, true);
      }
      endDrag(d);
    } catch (error) {
      if (error.code !== 'illegal' && error.code !== 'stale') status(error.message, 'error');
      flyHome(d, error.code === 'illegal');
    }
  }

  // Settle the card onto where it was dropped straight away, instead of leaving it hanging while the server
  // answers. If the server says no, it flies home from there.
  function snap(d, t) {
    let spot = null;
    if (t.kind === 'center' && t.pile !== 'new') spot = document.querySelector(`#center [data-pile="${t.pile}"]`)?.getBoundingClientRect();
    if (t.kind === 'work') {
      const col = document.querySelector(`#hand .nz-col[data-col="${t.col}"]`);
      const cards = col ? [...col.querySelectorAll('.nz-card:not(.nz-lifted)')] : [];
      const last = cards.at(-1)?.getBoundingClientRect();
      const r = col?.getBoundingClientRect();
      if (r) spot = { left: r.left, top: last ? last.top + last.height * 0.3 : r.top, width: r.width };
    }
    if (!spot || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ghost = d.ghost;
    const card = ghost.firstElementChild.getBoundingClientRect();
    const scale = t.kind === 'center' && card.width ? spot.width / card.width : 1;
    ghost.classList.add('snap');
    ghost.style.transformOrigin = '0 0';
    ghost.style.transform = `translate3d(${spot.left - parseFloat(ghost.style.left)}px, ${spot.top - parseFloat(ghost.style.top)}px, 0) scale(${scale})`;
  }

  function flyHome(d, shake = false) {
    d.state = 'home';
    const home = sourceEls(d.from)[0]?.getBoundingClientRect() || d.home;
    const ghost = d.ghost;
    const left = parseFloat(ghost.style.left);
    const top = parseFloat(ghost.style.top);
    ghost.classList.remove('snap');
    ghost.classList.add('home');
    if (shake) ghost.classList.add('shake');
    requestAnimationFrame(() => { ghost.style.transform = `translate3d(${home.left - left}px, ${home.top - top}px, 0)`; });
    setTimeout(() => endDrag(d), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320);
  }

  function cancel() {
    if (!drag) return;
    if (drag.started && drag.state === 'drag') flyHome(drag);
    else if (!drag.started) drag = null;
  }

  $('#hand').addEventListener('pointerdown', event => { if (room()?.game?.id === 'nertz') down(event); });
  addEventListener('pointermove', move, { passive: false });
  addEventListener('pointerup', up);
  addEventListener('pointercancel', cancel);
  addEventListener('blur', cancel);
  $('#hand').addEventListener('click', event => {
    if (room()?.game?.id !== 'nertz' || !event.target.closest('[data-flip]')) return;
    call('game:act', { action: { type: 'flip' } }).catch(error => status(error.message, 'error'));
  });
  return { render, reset: () => { $('#table').classList.remove('nz-on'); } };
}
