// Chunkergories on the table: everyone writes a list at once, then reads every answer and votes out bad ones.
// The page redraws on every room update, so the writing sheet is only rebuilt when a new list starts.
// That keeps what you're typing, and where your cursor is, while other players' progress updates around it.

const MARK = { ok: '✓', dup: 'Match', letter: 'Wrong letter', out: 'Voted out' };
const MARK_LONG = { ok: 'counts', dup: 'matches someone else, so it scores nothing', letter: 'doesn’t start with the letter', out: 'was voted out' };

let ctx = null;
let sheetKey = '';
let draft = [];
let sendTimer = null;
let clockTimer = null;
let endsAt = 0;
let bound = false;

const send = () => {
  clearTimeout(sendTimer);
  sendTimer = null;
  ctx.act({ type: 'answers', answers: draft.slice() });
};
const sendSoon = () => { clearTimeout(sendTimer); sendTimer = setTimeout(send, 350); };

function clockText() {
  const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

function tick() {
  const el = document.getElementById('ck-clock');
  if (!el) { clearInterval(clockTimer); clockTimer = null; return; }
  el.textContent = clockText();
  const left = endsAt - Date.now();
  el.classList.toggle('low', left < 15000);
  // Send anything still waiting just before time runs out.
  if (sendTimer && left < 1500) send();
}

function startClock(ms) {
  endsAt = Date.now() + ms;
  if (!clockTimer) clockTimer = setInterval(tick, 250);
  queueMicrotask(tick);
}

function bind() {
  if (bound) return;
  bound = true;
  const center = document.getElementById('center');
  center.addEventListener('input', event => {
    const input = event.target.closest('[data-ck-answer]');
    if (!input) return;
    draft[Number(input.dataset.ckAnswer)] = input.value;
    sendSoon();
  });
  center.addEventListener('keydown', event => {
    const input = event.target.closest('[data-ck-answer]');
    if (!input || event.key !== 'Enter') return;
    event.preventDefault();
    const next = center.querySelector(`[data-ck-answer="${Number(input.dataset.ckAnswer) + 1}"]`) || document.getElementById('ck-done');
    next?.focus();
  });
  center.addEventListener('focusout', event => { if (event.target.closest('[data-ck-answer]') && sendTimer) send(); });
  center.addEventListener('click', event => {
    const button = event.target.closest('[data-ck-vote]');
    if (!button) return;
    const [cat, target] = button.dataset.ckVote.split(':').map(Number);
    ctx.act({ type: 'vote', cat, target, out: button.getAttribute('aria-pressed') !== 'true' });
  });
  document.getElementById('actions').addEventListener('click', event => {
    const button = event.target.closest('#ck-done');
    if (!button || !ctx) return;
    const on = button.getAttribute('aria-pressed') !== 'true';
    const v = ctx.room.game.view;
    if (v.phase === 'write') ctx.act({ type: 'done', done: on, answers: draft.slice() });
    else if (v.phase === 'review') ctx.act({ type: 'reviewed', done: on });
  });
}

const people = v => v.done.map((_, seat) => seat).filter(seat => !v.bots.includes(seat));

function seatInfo(v, seat) {
  if (v.phase === 'write') return `${v.filled[seat]}/${v.cats.length}${v.done[seat] ? ' · done' : ''}`;
  if (v.phase === 'review') return `${v.totals[seat]} pts${!v.bots.includes(seat) && v.reviewed[seat] ? ' · done' : ''}`;
  return `${v.roundPoints ? `+${v.roundPoints[seat]} · ` : ''}${v.totals[seat]} pts`;
}

// Draws the review lists, keeping the scroll position and the focused vote button across redraws.
function renderAnswers(v, me, canVote) {
  const { room, esc } = ctx;
  const order = [me, ...v.done.map((_, s) => s).filter(s => s !== me)].filter(s => s >= 0);
  const name = seat => (seat === me ? 'You' : room.seats[seat]?.name || 'Someone');
  const humans = people(v);
  return v.cats.map((cat, c) => {
    const rows = order.filter(seat => v.marks[c][seat] !== 'blank').map(seat => {
      const mark = v.marks[c][seat];
      const answer = v.sheets[seat][c];
      const against = v.against[c][seat];
      const others = humans.filter(h => h !== seat).length;
      const voteable = canVote && seat !== me && mark !== 'letter';
      const pressed = Boolean(v.myVotes?.[c][seat]);
      const label = `Vote out ${answer} by ${name(seat)}. ${against} of ${others} vote${others === 1 ? '' : 's'} so far`;
      const vote = voteable
        ? `<button type="button" class="ck-vote" data-ck-vote="${c}:${seat}" aria-pressed="${pressed}" aria-label="${esc(label)}">👎<b>${against}</b></button>`
        : against ? `<span class="ck-vote" aria-label="${against} vote${against === 1 ? '' : 's'} against">👎<b>${against}</b></span>` : '';
      return `<li class="ck-row mark-${mark}" data-seat="${seat % 6}">
        <span class="ck-who">${esc(room.seats[seat]?.emoji || '')} ${esc(name(seat))}</span>
        <span class="ck-answer">${esc(answer)}</span>
        <span class="ck-mark" title="${esc(MARK_LONG[mark])}">${MARK[mark]}</span>${vote}</li>`;
    }).join('');
    return `<section class="ck-cat"><h3><span>${c + 1}.</span> ${esc(cat)}</h3>${rows ? `<ul>${rows}</ul>` : '<p class="hint">Nobody wrote anything.</p>'}</section>`;
  }).join('');
}

export function renderChunkergories(helpers) {
  ctx = helpers;
  bind();
  const { room, $, esc, playerChip, setPrompt, scoreLine } = ctx;
  const v = room.game.view;
  const me = room.game.seat;
  const watching = me < 0;
  const phase = v.phase;
  const order = watching ? v.done.map((_, s) => s) : v.done.map((_, s) => (me + 1 + s) % v.done.length).filter(s => s !== me);
  $('#opponents').innerHTML = order.map(seat => playerChip(seat, seatInfo(v, seat))).join('');
  $('#hand').innerHTML = '';
  const humans = people(v);
  const head = `<div class="ck-head"><span class="ck-letter" aria-label="Letter ${esc(v.letter)}">${esc(v.letter)}</span>
    <span class="ck-round">Round ${v.round} of ${v.rounds}</span>${phase === 'over' ? '' : `<span class="ck-clock" id="ck-clock" role="timer" aria-label="Time left">${clockText()}</span>`}</div>`;

  if (phase === 'write' && !watching) {
    const key = `${room.game.gameNo}:${v.round}:${me}`;
    if (key !== sheetKey || !$('#center .ck-sheet')) {
      // A new list, or the page came back: start from what the server has for you.
      sheetKey = key;
      draft = v.mine.slice();
      $('#center').innerHTML = `<div class="ck">${head}<ol class="ck-sheet ck-scroll">${v.cats.map((cat, c) => `<li><label><span>${esc(cat)}</span>
        <input type="text" data-ck-answer="${c}" maxlength="40" autocomplete="off" autocapitalize="words" enterkeyhint="${c + 1 < v.cats.length ? 'next' : 'done'}" value="${esc(draft[c])}" placeholder="${esc(v.letter)}…"></label></li>`).join('')}</ol></div>`;
    }
    const done = v.done[me];
    $('#center .ck-sheet').classList.toggle('locked', done);
    $('#center').querySelectorAll('[data-ck-answer]').forEach(input => { input.readOnly = done; });
    $('#actions').innerHTML = `<button type="button" class="button ${done ? 'ghost' : 'primary'}" id="ck-done" aria-pressed="${done}">${done ? 'Keep writing' : 'I’m done'}</button>`;
    const doneCount = humans.filter(s => v.done[s]).length;
    setPrompt(done ? `You’re done. Waiting on ${humans.length - doneCount} more…` : `Everything starts with ${v.letter}. ${doneCount ? `${doneCount} of ${humans.length} done.` : 'Matching someone else scores nothing.'}`);
  } else if (phase === 'write') {
    sheetKey = '';
    $('#center').innerHTML = `<div class="ck">${head}<ol class="ck-sheet ck-scroll watch">${v.cats.map(cat => `<li>${esc(cat)}</li>`).join('')}</ol></div>`;
    $('#actions').innerHTML = '';
    setPrompt('Everyone is writing their lists…');
  } else {
    sheetKey = '';
    clearTimeout(sendTimer);
    sendTimer = null;
    const top = $('#center .ck-scroll')?.scrollTop || 0;
    const focused = document.activeElement?.dataset?.ckVote;
    const canVote = phase === 'review' && !watching && !v.bots.includes(me);
    const scores = phase === 'scores' || phase === 'over'
      ? `<ol class="ck-scores">${v.totals.map((total, seat) => ({ total, seat })).sort((a, b) => b.total - a.total)
        .map(({ total, seat }) => `<li data-seat="${seat % 6}"><span>${esc(room.seats[seat]?.emoji || '')} ${esc(seat === me ? 'You' : room.seats[seat]?.name || 'Someone')}</span><b>+${v.roundPoints?.[seat] ?? 0}</b><b>${total}</b></li>`).join('')}</ol>`
      : '';
    $('#center').innerHTML = `<div class="ck">${head}<div class="ck-scroll">${scores}<div class="ck-review">${renderAnswers(v, me, canVote)}</div></div></div>`;
    if (phase === 'review') $('#center .ck-scroll').scrollTop = top;
    if (focused) $(`#center [data-ck-vote="${focused}"]`)?.focus();
    const reviewed = !watching && v.reviewed[me];
    $('#actions').innerHTML = canVote ? `<button type="button" class="button ${reviewed ? 'ghost' : 'primary'}" id="ck-done" aria-pressed="${reviewed}">${reviewed ? 'Still looking' : 'Done voting'}</button>` : '';
    if (phase === 'review') {
      const doneCount = humans.filter(s => v.reviewed[s]).length;
      setPrompt(canVote ? `Tap 👎 on answers that don’t fit. More than half of the other players votes one out.${doneCount ? ` ${doneCount} of ${humans.length} done.` : ''}` : 'Players are checking the answers…');
    } else if (phase === 'scores') setPrompt(`Round ${v.round} scores. Round ${v.round + 1} starts in a moment.`);
    else setPrompt('Final lists.');
  }
  if (phase !== 'over') startClock(v.endsIn);
  $('#score-strip').innerHTML = `<p>Round <b>${v.round}</b> of ${v.rounds} · Letter <b>${esc(v.letter)}</b></p><p>${scoreLine(v.totals)}</p>`;
}
