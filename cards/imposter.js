// Imposter: the lobby settings (word list, clue rounds, decoy word) and the table.
// app.js hands in the helpers it already has, so this file only knows about Imposter.

const $ = selector => document.querySelector(selector);
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CUSTOM = 'Custom';
const categoryName = c => (c === CUSTOM ? 'Custom words' : c === 'Mixed' ? 'Any category' : c);

let app = null;

/* ---------- Lobby settings ---------- */

function buildSettings() {
  const box = document.createElement('div');
  box.id = 'imposter-settings';
  box.className = 'imposter-settings';
  box.innerHTML = `<label class="field"><span>Words</span><select id="imp-category"></select></label>
    <label class="field"><span>Clue rounds</span><select id="imp-rounds"></select></label>
    <label class="imp-check"><input type="checkbox" id="imp-decoy"><span>Decoy word<small>The imposter gets a related word and doesn’t know they’re the imposter.</small></span></label>
    <p class="imp-custom"><span id="imp-count" class="hint"></span><button class="quiet" id="imp-edit" type="button" aria-haspopup="dialog">Edit custom words</button></p>`;
  document.querySelector('.lobby-game').after(box);

  const dialog = document.createElement('dialog');
  dialog.id = 'imp-words-dialog';
  dialog.className = 'player-dialog';
  dialog.setAttribute('aria-labelledby', 'imp-words-title');
  dialog.innerHTML = `<form id="imp-words-form" class="dialog-inner" novalidate>
      <h2 id="imp-words-title">Custom words</h2>
      <p class="dialog-note" id="imp-words-note">One word or short phrase per line. Only you can see this list. Saving switches the table to your words.</p>
      <label class="field"><span class="sr">Words</span>
        <textarea id="imp-words" rows="8" maxlength="6000" aria-describedby="imp-words-note imp-words-error" placeholder="pizza&#10;grandma’s house&#10;road trip"></textarea>
      </label>
      <p class="field-error" id="imp-words-error" role="alert"></p>
      <div class="dialog-buttons">
        <button class="button ghost" type="button" id="imp-words-cancel">Cancel</button>
        <button class="button primary" type="submit">Save words</button>
      </div>
    </form>`;
  document.body.append(dialog);

  const send = options => app.call('room:game', { gameId: 'imposter', options }).catch(error => app.status(error.message, 'error'));
  $('#imp-category').addEventListener('change', event => {
    if (event.target.value === CUSTOM && !(app.room().options.wordCount >= 2)) openWords();
    else send({ category: event.target.value });
  });
  $('#imp-rounds').addEventListener('change', event => send({ rounds: Number(event.target.value) }));
  $('#imp-decoy').addEventListener('change', event => send({ decoy: event.target.checked }));
  $('#imp-edit').addEventListener('click', openWords);
  $('#imp-words-cancel').addEventListener('click', () => { dialog.close(); renderSettings(); });
  $('#imp-words-form').addEventListener('submit', async event => {
    event.preventDefault();
    const text = $('#imp-words').value;
    const count = new Set(text.split(/[\n,]/).map(w => w.trim().toLowerCase()).filter(Boolean)).size;
    if (count < 2) {
      $('#imp-words-error').textContent = 'Add at least 2 words, one per line.';
      $('#imp-words').setAttribute('aria-invalid', 'true');
      return;
    }
    try {
      await app.call('room:game', { gameId: 'imposter', options: { words: text, category: CUSTOM } });
      dialog.close();
      app.status(`Saved ${count} custom words.`);
    } catch (error) { $('#imp-words-error').textContent = error.message; }
  });
}

function openWords() {
  $('#imp-words').value = (app.room().customWords || []).join('\n');
  $('#imp-words-error').textContent = '';
  $('#imp-words').removeAttribute('aria-invalid');
  $('#imp-words-dialog').showModal();
}

// Shows Imposter's settings under the game list when Imposter is picked. Only the host can change them.
export function renderSettings() {
  const room = app.room();
  if (!$('#imposter-settings')) buildSettings();
  const box = $('#imposter-settings');
  const game = room.games.find(g => g.id === 'imposter');
  box.hidden = room.gameId !== 'imposter' || !game;
  if (box.hidden) return;
  const host = app.isHost();
  const { category = 'Mixed', rounds = 2, decoy = false, wordCount = 0 } = room.options;
  const pickCategory = $('#imp-category');
  pickCategory.innerHTML = game.options.categories.map(c => `<option value="${esc(c)}" ${c === category ? 'selected' : ''}>${esc(categoryName(c))}</option>`).join('');
  $('#imp-rounds').innerHTML = game.options.rounds.map(r => `<option value="${r}" ${r === rounds ? 'selected' : ''}>${r} ${r === 1 ? 'round' : 'rounds'}</option>`).join('');
  $('#imp-decoy').checked = decoy;
  for (const input of [pickCategory, $('#imp-rounds'), $('#imp-decoy')]) input.disabled = !host;
  $('#imp-edit').hidden = !host;
  $('#imp-count').textContent = wordCount ? `${wordCount} custom ${wordCount === 1 ? 'word' : 'words'}` : host ? 'No custom words yet.' : '';
}

/* ---------- Table ---------- */

function bindTable() {
  $('#actions').addEventListener('submit', event => {
    const form = event.target;
    if (form.id !== 'imp-clue-form' && form.id !== 'imp-guess-form') return;
    event.preventDefault();
    const input = form.querySelector('input');
    const word = input.value.trim();
    if (!word) { input.focus(); return; }
    const button = form.querySelector('button');
    button.disabled = true;
    app.act({ type: form.id === 'imp-clue-form' ? 'clue' : 'guess', word }).finally(() => { button.disabled = false; });
  });
  $('#actions').addEventListener('click', event => {
    const button = event.target.closest('[data-imp-vote]');
    if (!button) return;
    $('#actions').querySelectorAll('[data-imp-vote]').forEach(b => { b.disabled = true; });
    app.act({ type: 'vote', target: Number(button.dataset.impVote) }).finally(() => {
      $('#actions').querySelectorAll('[data-imp-vote]').forEach(b => { b.disabled = false; });
    });
  });
}

function outcome(v, who) {
  if (v.accused === null) return 'The vote was a tie, so nobody was caught.';
  const you = v.accused === app.mySeat();
  if (v.imposter === v.accused) return you ? 'The table voted you out, and you’re the imposter!' : `The table voted out ${who(v.accused)}, and they’re the imposter!`;
  return you ? 'The table voted you out, but you’re not the imposter.' : `The table voted out ${who(v.accused)}, who isn’t the imposter.`;
}

export function renderTable(v, myTurn, watching) {
  const room = app.room();
  const me = room.game.seat;
  const who = seat => (seat === me ? 'you' : esc(room.seats[seat]?.name || 'someone'));
  const Who = seat => (seat === me ? 'You' : esc(room.seats[seat]?.name || 'Someone'));
  const voteCount = seat => (v.votes ? v.votes.filter(t => t === seat).length : 0);

  $('#opponents').innerHTML = app.seatRing(app.seatOrder(), seat => {
    const clues = v.clues[seat];
    let info = clues.length ? clues.map(esc).join(' · ') : 'no clue yet';
    if (v.phase === 'vote' && !v.votes) info += v.voted[seat] ? ' · voted' : ' · voting';
    if (v.votes) info = `${voteCount(seat)} ${voteCount(seat) === 1 ? 'vote' : 'votes'} · ${info}`;
    if (v.imposter === seat) info = `imposter · ${info}`;
    return app.playerChip(seat, info);
  });

  // The middle of the table: your word (or that you're the imposter), then what happened.
  let card;
  if (watching) card = `<p class="imp-label">Category</p><p class="imp-word">${esc(v.category)}</p><p class="imp-sub">Only players see the secret word.</p>`;
  else if (v.youAreImposter) card = `<p class="imp-label">You’re the imposter</p><p class="imp-word imp-secret">?</p><p class="imp-sub">Category: <b>${esc(v.category)}</b>. Blend in and work out the word.</p>`;
  else card = `<p class="imp-label">Your word</p><p class="imp-word">${esc(v.myWord)}</p><p class="imp-sub">Category: <b>${esc(v.category)}</b>${v.decoyMode ? '. Someone has a different word and may not know it.' : '. One player doesn’t have it.'}</p>`;
  let news = '';
  if (v.phase === 'done' || v.over) {
    const decoy = v.decoy ? ` Their decoy word was <b>${esc(v.decoy)}</b>.` : '';
    const guess = v.guess ? ` ${Who(v.imposter)} guessed <b>${esc(v.guess)}</b>${v.guessRight ? ', which steals the win!' : ', which is wrong.'}` : '';
    news = `<p class="imp-news">The word was <b>${esc(v.word)}</b>. ${Who(v.imposter)} ${v.imposter === me ? 'were' : 'was'} the imposter.${decoy}${guess}</p>`;
  } else if (v.votes) news = `<p class="imp-news">${outcome(v, who)}</p>`;
  $('#center').innerHTML = `<div class="imp-card ${v.youAreImposter ? 'imp-is-imposter' : ''}">${card}</div>${news}`;

  const mine = me >= 0 ? v.clues[me] : [];
  $('#hand').innerHTML = watching ? '<p class="hint">You’re watching this round. You’ll get a seat in the next one.</p>'
    : `<p class="imp-mine">${mine.length ? `Your clues: <b>${mine.map(esc).join(' · ')}</b>` : 'You haven’t given a clue yet.'}</p>`;

  // Actions are rebuilt only when the step changes, so typing isn't wiped by updates from the table.
  const key = `${room.game.gameNo}:${me}:${myTurn}:${v.phase}:${v.turn}:${v.clueRound}:${v.canVote}:${v.canGuess}:${v.reveal}`;
  if ($('#actions').dataset.imp !== key || !$('#actions').innerHTML) {
    $('#actions').dataset.imp = key;
    if (myTurn && v.phase === 'clue') {
      $('#actions').innerHTML = `<form id="imp-clue-form" class="bids imp-form">
        <label class="field"><span class="sr">Your clue</span><input id="imp-clue" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="One-word clue" enterkeyhint="send"></label>
        <button class="button primary" type="submit">Give clue</button></form>`;
      $('#imp-clue').focus({ preventScroll: true });
    } else if (v.canVote) {
      $('#actions').innerHTML = `<div class="imp-votes" role="group" aria-label="Vote for the imposter">${room.seats.map((p, seat) => (seat === me ? ''
        : `<button type="button" class="button ghost" data-imp-vote="${seat}">${esc(p.emoji)} ${esc(p.name)}</button>`)).join('')}</div>`;
    } else if (v.canGuess) {
      $('#actions').innerHTML = `<form id="imp-guess-form" class="bids imp-form">
        <label class="field"><span class="sr">Your guess</span><input id="imp-guess" maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="The secret word" enterkeyhint="send"></label>
        <button class="button primary" type="submit">Guess</button></form>`;
      $('#imp-guess').focus({ preventScroll: true });
    } else $('#actions').innerHTML = '';
  }

  const turnName = v.turn != null ? Who(v.turn) : '';
  let prompt = '';
  if (v.phase === 'clue') prompt = myTurn ? 'Your turn. Give a one-word clue that proves you know the word, without giving it away.' : `${turnName} is thinking of a clue…`;
  else if (v.phase === 'vote' && !v.votes) {
    const left = v.voted.filter(x => !x).length;
    prompt = v.canVote ? 'Who’s the imposter? Tap a player to vote.' : `Waiting on ${left} ${left === 1 ? 'vote' : 'votes'}…`;
  } else if (v.phase === 'guess') prompt = v.canGuess ? 'You’re caught! Guess the secret word to steal the win.' : `${Who(v.imposter)} gets one guess at the word…`;
  else if (v.votes && v.phase === 'vote') prompt = 'The votes are in.';
  app.setPrompt(prompt);
  $('#score-strip').innerHTML = `<p>${v.phase === 'clue' ? `Clue round <b>${v.clueRound}</b> of ${v.rounds}` : v.phase === 'vote' ? 'Voting' : v.phase === 'guess' ? 'Last chance' : 'Round over'} · ${esc(categoryName(v.category))}${v.decoyMode ? ' · decoy word on' : ''}</p>`;
}

/* ---------- End of a round: suggest a word ---------- */

// Adds "suggest a word for a future round" to the result dialog after an Imposter round.
// Everyone can type one word or phrase, or skip. Suggestions are saved for future games.
export function renderResult() {
  const room = app.room();
  let box = $('#imp-suggest');
  if (!box) {
    box = document.createElement('form');
    box.id = 'imp-suggest';
    box.className = 'imp-suggest';
    box.noValidate = true;
    box.innerHTML = `<label class="field"><span>Suggest a word for a future round</span>
        <input id="imp-suggest-word" maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="A word or short phrase" enterkeyhint="send"></label>
      <div class="imp-suggest-buttons"><button class="button primary" type="submit">Add word</button><button class="button ghost" type="button" id="imp-suggest-skip">Skip</button></div>
      <p class="hint" id="imp-suggest-note" role="status"></p>`;
    $('#result-dialog .cr-actions').before(box);
    const done = text => {
      box.querySelector('label').hidden = true;
      box.querySelector('.imp-suggest-buttons').hidden = true;
      $('#imp-suggest-note').textContent = text;
    };
    $('#imp-suggest-skip').addEventListener('click', () => { box.hidden = true; });
    box.addEventListener('submit', async event => {
      event.preventDefault();
      const word = $('#imp-suggest-word').value.trim();
      if (!word) { $('#imp-suggest-word').focus(); return; }
      const button = box.querySelector('button[type=submit]');
      button.disabled = true;
      try {
        const res = await app.call('imposter:suggest', { word });
        done(`Added “${res.word}”. It may come up in a future round.`);
      } catch (error) { $('#imp-suggest-note').textContent = error.message; }
      finally { button.disabled = false; }
    });
  }
  const show = room.game?.id === 'imposter';
  box.hidden = !show;
  if (!show) return;
  box.querySelector('label').hidden = false;
  box.querySelector('.imp-suggest-buttons').hidden = false;
  $('#imp-suggest-word').value = '';
  $('#imp-suggest-note').textContent = '';
}

// helpers: room(), isHost(), call(), act(), status(), playerChip(), seatOrder(), setPrompt(), mySeat()
export function setup(helpers) {
  app = helpers;
  bindTable();
}
