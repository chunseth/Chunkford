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
  $('#opponents').addEventListener('click', event => {
    const button = event.target.closest('[data-imp-vote]');
    if (!button || button.disabled) return;
    const all = $('#opponents').querySelectorAll('[data-imp-vote]');
    all.forEach(b => { b.disabled = true; });
    app.act({ type: 'vote', target: Number(button.dataset.impVote) }).finally(() => all.forEach(b => { b.disabled = false; }));
  });
}

// "Alice", "Alice and Bob", "Alice, Bob and Cara".
const listOf = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

// What this round's vote did, and what it means for the rest of the game.
function outcome(v, who, Who) {
  const many = v.imposterCount > 1;
  const leftCount = v.imposterCount - v.caught.length;
  const roundsLeft = v.voteRounds - v.voteRound;
  const tail = !leftCount ? '' : leftCount > roundsLeft ? ` That leaves ${leftCount} ${leftCount === 1 ? 'imposter' : 'imposters'} and no ${roundsLeft ? 'more' : ''} votes to spare, so the imposters win.`
    : ` ${leftCount} ${leftCount === 1 ? 'imposter' : 'imposters'} left to find in ${roundsLeft} ${roundsLeft === 1 ? 'round' : 'rounds'}.`;
  if (v.accused === null) return `The vote was a tie, so nobody is out.${many ? tail : ' The imposter gets away.'}`;
  const you = v.accused === app.mySeat();
  if (v.caught.includes(v.accused)) return `${Who(v.accused)} ${you ? 'are' : 'is'} out, and ${you ? 'you’re' : 'they’re'} ${many ? 'an' : 'the'} imposter!`;
  return `${Who(v.accused)} ${you ? 'are' : 'is'} out, but ${you ? 'you’re' : 'they’re'} not ${many ? 'an' : 'the'} imposter.${many ? tail : ''}`;
}

// The order voters were revealed in this vote, so each player's pile of voter emojis grows one at a time.
let revealKey = '';
let revealed = [];
function revealOrder(v, gameNo) {
  const key = `${gameNo}:${v.voteRound}`;
  if (key !== revealKey) { revealKey = key; revealed = []; }
  if (!v.votes) return revealed;
  // Anyone shown that we haven't seen yet (on a fresh page that's everyone shown so far, in seat order), newest last.
  const shown = v.votes.map((t, s) => (t !== null ? s : -1)).filter(s => s >= 0 && !revealed.includes(s));
  const last = shown.indexOf(v.lastVoter);
  if (last >= 0) shown.push(shown.splice(last, 1)[0]);
  revealed.push(...shown);
  return revealed;
}

export function renderTable(v, myTurn, watching) {
  const room = app.room();
  const me = room.game.seat;
  const who = seat => (seat === me ? 'you' : esc(room.seats[seat]?.name || 'someone'));
  const Who = seat => (seat === me ? 'You' : esc(room.seats[seat]?.name || 'Someone'));
  const voteCount = seat => (v.votes ? v.votes.filter(t => t === seat).length : 0);
  const many = v.imposterCount > 1;
  const order = revealOrder(v, room.game.gameNo);
  // Each player's votes as the emojis of who voted for them, in the order they came in. The newest one pops in.
  const voterPile = seat => {
    const from = order.filter(s => v.votes?.[s] === seat);
    if (!from.length) return '';
    const label = `${from.length} ${from.length === 1 ? 'vote' : 'votes'}: ${from.map(s => (s === me ? 'you' : room.seats[s]?.name || 'someone')).join(', ')}`;
    return `<span class="imp-voters" role="img" aria-label="${esc(label)}">${from.map(s => `<i class="${s === v.lastVoter && v.reveal === 'votes' ? 'imp-new' : ''}" title="${esc(room.seats[s]?.name || '')}">${esc(room.seats[s]?.emoji || '🙂')}</i>`).join('')}<b>${from.length}</b></span>`;
  };

  // Everyone at the table, you included, in a grid that wraps so nobody is off screen.
  // While you vote, the seats are the buttons.
  $('#table .felt').classList.remove('ring');
  $('#opponents').classList.remove('ring');
  $('#opponents').innerHTML = room.seats.map((p, seat) => {
    const clues = v.clues[seat];
    const bits = [];
    if (v.imposters.includes(seat)) bits.push('<b class="imp-tag">imposter</b>');
    else if (v.out.includes(seat)) bits.push('<b class="imp-tag">out</b>');
    if (v.votes && v.votes[seat] !== null) bits.push(`voted <b>${who(v.votes[seat])}</b>`);
    if (v.phase === 'vote' && !v.votes) bits.push(v.voted[seat] ? 'voted' : 'voting');
    if (v.guesses[seat]) bits.push(`guessed <b>${esc(v.guesses[seat])}</b>`);
    bits.push(clues.length ? clues.map(esc).join(' · ') : 'no clue yet');
    let chip = app.playerChip(seat, bits.join(' · '));
    if (v.votes && voteCount(seat)) chip = chip.replace('<span class="bubble"', `${voterPile(seat)}<span class="bubble"`);
    const marks = [seat === me ? 'imp-me' : '', seat === v.lastVoter ? 'imp-voting' : '', v.myVote === seat ? 'imp-picked' : '', v.accused === seat ? 'imp-accused' : '', v.out.includes(seat) ? 'imp-gone' : ''].filter(Boolean).join(' ');
    if (marks) chip = chip.replace('class="seat ', `class="seat ${marks} `);
    return v.canVote && seat !== me && !v.out.includes(seat) ? `<button type="button" class="imp-pick" data-imp-vote="${seat}" aria-label="Vote for ${esc(p.name)}">${chip}</button>` : chip;
  }).join('');
  $('#opponents').classList.toggle('imp-voting-now', Boolean(v.canVote));

  // The middle of the table: your word (or that you're an imposter), then what happened.
  const someone = many ? `${v.imposterCount} players have` : 'Someone has';
  let card;
  if (watching) card = `<p class="imp-label">Category</p><p class="imp-word">${esc(v.category)}</p><p class="imp-sub">${many ? `${v.imposterCount} imposters this round. ` : ''}Only players see the secret word.</p>`;
  else if (v.youAreImposter) card = `<p class="imp-label">You’re ${many ? 'an' : 'the'} imposter</p><p class="imp-word imp-secret">?</p><p class="imp-sub">Category: <b>${esc(v.category)}</b>. ${many ? `There are ${v.imposterCount} imposters, and you don’t know the others. ` : ''}Blend in and work out the word.</p>`;
  else card = `<p class="imp-label">Your word</p><p class="imp-word">${esc(v.myWord)}</p><p class="imp-sub">Category: <b>${esc(v.category)}</b>${v.decoyMode ? `. ${someone} a different word and may not know it.` : many ? `. ${v.imposterCount} players don’t have it.` : '. One player doesn’t have it.'}</p>`;
  let news = '';
  if (v.phase === 'done' || v.over) {
    const names = listOf(v.imposters.map(Who));
    const decoy = v.decoy ? ` ${many ? 'Their' : 'The'} decoy word was <b>${esc(v.decoy)}</b>.` : '';
    const guessed = v.imposters.filter(s => v.guesses[s]);
    const guess = guessed.length ? ` ${guessed.map(s => `${Who(s)} guessed <b>${esc(v.guesses[s])}</b>`).join(', ')}${v.guessRight ? ', which steals the win!' : guessed.length > 1 ? ', all wrong.' : ', which is wrong.'}` : '';
    news = `<p class="imp-news">The word was <b>${esc(v.word)}</b>. ${names} ${v.imposters.length > 1 ? 'were the imposters' : v.imposters[0] === me ? 'were the imposter' : 'was the imposter'}.${decoy}${guess}</p>`;
  } else if (v.phase === 'guess' || (v.tallied && v.reveal !== 'guessed')) news = `<p class="imp-news">${outcome(v, who, Who)}</p>`;
  else if (v.reveal === 'guessed') {
    const g = v.caught[v.caught.length - 1];
    news = `<p class="imp-news">${Who(g)} guessed <b>${esc(v.guesses[g])}</b>${v.guessRight ? ', and that’s the word! The imposters win.' : ', which is wrong.'}</p>`;
  }
  else if (v.lastVoter !== null) news = `<p class="imp-news imp-vote-news">${Who(v.lastVoter)} voted for <b>${who(v.votes[v.lastVoter])}</b></p>`;
  $('#center').innerHTML = `<div class="imp-card ${v.youAreImposter ? 'imp-is-imposter' : ''}">${card}</div>${news}`;

  const mine = me >= 0 ? v.clues[me] : [];
  $('#hand').innerHTML = watching ? '<p class="hint">You’re watching this round. You’ll get a seat in the next one.</p>'
    : v.youAreOut && !v.over && v.phase !== 'done' ? '<p class="imp-mine">You’re out. Watch the rest of the game.</p>'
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
    } else if (v.canGuess) {
      $('#actions').innerHTML = `<form id="imp-guess-form" class="bids imp-form">
        <label class="field"><span class="sr">Your guess</span><input id="imp-guess" maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="The secret word" enterkeyhint="send"></label>
        <button class="button primary" type="submit">Guess</button></form>`;
      $('#imp-guess').focus({ preventScroll: true });
    } else $('#actions').innerHTML = '';
  }

  const turnName = v.turn != null ? Who(v.turn) : '';
  let prompt = '';
  if (v.phase === 'clue' && v.voteRound > 1 && !myTurn) prompt = `Round ${v.voteRound}: one more clue each. ${turnName} is thinking…`;
  else if (v.phase === 'clue') prompt = myTurn ? 'Your turn. Give a one-word clue that proves you know the word, without giving it away.' : `${turnName} is thinking of a clue…`;
  else if (v.phase === 'vote' && !v.votes) {
    const left = v.voted.filter((x, s) => !x && !v.out.includes(s)).length;
    prompt = v.canVote ? `Who’s ${many ? 'an' : 'the'} imposter? Tap a player to vote.` : v.youAreOut ? 'The players still in are voting…' : `Waiting on ${left} ${left === 1 ? 'vote' : 'votes'}…`;
  } else if (v.phase === 'guess') prompt = v.canGuess ? 'You’re caught! Guess the secret word to steal the win.' : `${Who(v.turn)} gets one guess at the word…`;
  else if (v.votes && !v.accused) prompt = 'The votes are in. Here’s who everyone picked…';
  app.setPrompt(prompt);
  const roundTag = v.voteRounds > 1 ? `Round <b>${v.voteRound}</b> of ${v.voteRounds} · ${v.caught.length} of ${v.imposterCount} caught · ` : '';
  $('#score-strip').innerHTML = `<p>${roundTag}${v.phase === 'clue' ? `Clues <b>${v.clueRound}</b> of ${v.rounds}` : v.phase === 'vote' ? 'Voting' : v.phase === 'guess' ? 'Last chance' : 'Game over'} · ${esc(categoryName(v.category))}${many ? ` · ${v.imposterCount} imposters` : ''}${v.decoyMode ? ' · decoy word on' : ''}</p>`;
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
