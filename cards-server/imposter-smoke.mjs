// Imposter with real people: three players and a spectator on a local server.
// Checks the custom word list stays with the host, the secret word reaches the right people,
// clue rules, voting, the caught imposter's guess, decoy mode and a tie.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { io } from 'socket.io-client';

// With "Any category", the family's names and pets come up in about 1 round in 10.
{
  const { default: game } = await import('./games/imposter.js');
  const { FAMILY } = await import('./games/imposter-words.js');
  const options = { category: 'Mixed' };
  let family = 0;
  for (let i = 0; i < 5000; i++) if (FAMILY[game.setup(4, options).category]) family++;
  if (family < 350 || family > 650) throw new Error(`family words came up ${family} times in 5000`);
  const pets = game.setup(4, { category: 'Family pets', decoy: true });
  if (!FAMILY['Family pets'].includes(pets.word) || !FAMILY['Family pets'].includes(pets.decoy) || pets.word === pets.decoy) throw new Error('family pets round');
  console.log('imposter words ok: family share', family / 5000);

  // With suggested words waiting: about 10% family, 60% suggested, 30% everyday, and whoever
  // suggested the word is never the imposter for it.
  const ideas = [{ word: 'Grandpa’s truck', seat: 2 }, { word: 'snow day', seat: -1 }];
  const library = [{ word: 'Saved word', seat: 1 }];
  const seen = { family: 0, suggested: 0, everyday: 0 };
  for (let i = 0; i < 5000; i++) {
    const st = game.setup(4, { category: 'Mixed', decoy: i % 2 === 0 }, { ideas, library });
    const kind = FAMILY[st.category] ? 'family' : st.category === 'Your words' ? 'suggested' : 'everyday';
    seen[kind]++;
    if (kind === 'suggested') {
      if (!['Grandpa’s truck', 'snow day'].includes(st.word)) throw new Error('this table’s new words come before saved ones');
      if (st.word === 'Grandpa’s truck' && st.imposter === 2) throw new Error('the suggester was made the imposter');
      if (st.decoy === st.word) throw new Error('decoy same as word');
    }
  }
  const share = k => seen[k] / 5000;
  if (Math.abs(share('family') - 0.1) > 0.03 || Math.abs(share('suggested') - 0.6) > 0.04 || Math.abs(share('everyday') - 0.3) > 0.04) throw new Error(`shares ${JSON.stringify(seen)}`);
  console.log('imposter suggestions ok:', JSON.stringify(seen));
}

// A stand-in for the Supabase functions: one saved word to start, and a record of words saved.
const savedWords = [];
const bankServer = createServer((req, res) => {
  let body = '';
  req.on('data', c => { body += c; });
  req.on('end', () => {
    const fn = req.url.split('/').pop();
    const a = JSON.parse(body || '{}');
    const send = out => { res.writeHead(a.p_secret === 'smoke-secret' ? 200 : 400, { 'content-type': 'application/json' }); res.end(JSON.stringify(out)); };
    if (fn === 'card_srv_imposter_words') return send([{ word: 'Saved word', by: 'Zed' }]);
    if (fn === 'card_srv_imposter_add') { savedWords.push([a.p_word, a.p_name]); return send(null); }
    send({});
  });
}).listen(0);
await new Promise(r => bankServer.once('listening', r));

const port = 3998;
const server = spawn('node', ['index.js'], { env: { ...process.env, PORT: port, TIME_SCALE: '0.02', CHIPS_SECRET: 'smoke-secret',
  SUPABASE_URL: `http://localhost:${bankServer.address().port}` }, stdio: 'inherit' });
await new Promise(r => setTimeout(r, 600));
const connect = id => io(`http://localhost:${port}`, { auth: { id }, transports: ['websocket'] });
const call = (s, event, payload) => new Promise((resolve, reject) => s.emit(event, payload, res => (res.ok ? resolve(res) : reject(new Error(`${event}: ${res.error}`)))));
const refuse = (p, pattern) => p.then(() => { throw new Error(`allowed: ${pattern}`); }, e => { if (!pattern.test(e.message)) throw e; });
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (test, what) => { for (let i = 0; i < 200; i++) { if (test()) return; await wait(25); } throw new Error(`timed out waiting for ${what}`); };

const people = ['alice', 'bob', 'carol'].map(name => ({ name, id: `${name}-imposter-0000000000`, s: connect(`${name}-imposter-0000000000`), room: null }));
const results = [];
for (const p of people) {
  p.s.on('room', room => { p.room = room; });
  p.s.on('result', r => results.push({ to: p.name, ...r }));
}
const [alice, bob, carol] = people;
const { code } = await call(alice.s, 'room:create', { profile: { name: 'Alice' } });
await call(bob.s, 'room:join', { code, profile: { name: 'Bob' } });
await call(carol.s, 'room:join', { code, profile: { name: 'Carol' } });

// Settings: only the host changes them, and only the host sees the custom words.
await call(alice.s, 'room:game', { gameId: 'imposter', options: { category: 'Custom' } });
await refuse(call(alice.s, 'room:start'), /at least 2 custom words/);
await refuse(call(bob.s, 'room:game', { gameId: 'imposter', options: { decoy: true } }), /Only the host/);
await call(alice.s, 'room:game', { gameId: 'imposter', options: { words: 'Grandma’s house\nroad trip, Road Trip\n\nlake', rounds: 1 } });
await wait(60);
if (alice.room.customWords.join('|') !== 'Grandma’s house|road trip|lake') throw new Error(`host words ${alice.room.customWords}`);
if (bob.room.customWords !== null || bob.room.options.words !== undefined || bob.room.options.wordCount !== 3) throw new Error('custom words leaked to a guest');
if (bob.room.options.category !== 'Custom' || bob.room.options.rounds !== 1) throw new Error('settings not shared');
// Changing the game list keeps the words.
await call(alice.s, 'room:game', { gameId: 'chunk', options: {} });
await call(alice.s, 'room:game', { gameId: 'imposter', options: alice.room.options });
await wait(60);
if (alice.room.customWords.length !== 3) throw new Error('words lost when switching games');

const seatOf = p => p.room.game.seat;
const view = p => p.room.game.view;
async function playRound({ decoy, voteFor }) {
  await call(alice.s, 'room:game', { gameId: 'imposter', options: { decoy } });
  await call(alice.s, 'room:start');
  await until(() => people.every(p => p.room?.playing && p.room.game?.view.phase === 'clue'), 'deal');
  const words = people.map(p => view(p).myWord);
  const flagged = people.filter(p => view(p).youAreImposter);
  let imp;
  if (!decoy) {
    if (flagged.length !== 1 || view(flagged[0]).myWord !== null) throw new Error('one plain imposter with no word');
    imp = flagged[0];
    if (new Set(words.filter(Boolean)).size !== 1) throw new Error('the others should share one word');
  } else {
    if (flagged.length) throw new Error('a decoy imposter should not be told');
    const counts = words.reduce((m, w) => m.set(w, (m.get(w) || 0) + 1), new Map());
    imp = people.find(p => counts.get(view(p).myWord) === 1);
    if (!imp || counts.size !== 2) throw new Error(`decoy words ${words}`);
  }
  const secret = people.find(p => p !== imp).room.game.view.myWord;
  if (!['Grandma’s house', 'road trip', 'lake'].includes(secret)) throw new Error(`word ${secret} not from the custom list`);
  // A spectator sees the category but never the word.
  const dave = connect('dave-imposter-00000000000');
  let watched = null;
  dave.on('room', r => { watched = r; });
  await call(dave, 'room:join', { code, profile: { name: 'Dave' } });
  await until(() => watched?.game, 'spectator view');
  if (watched.game.seat !== -1 || watched.game.view.myWord !== null || watched.game.view.word !== null || JSON.stringify(watched).includes(secret)) throw new Error('spectator saw the word');
  if (!decoy && JSON.stringify(imp.room.game).includes(secret)) throw new Error('imposter was sent the word');
  await call(dave, 'room:leave'); dave.close();

  // Clues, in turn order. Your own word, two words and repeats are refused.
  const order = () => people.find(p => view(p).turn === seatOf(p));
  const first = order();
  if (first === imp) throw new Error('the imposter went first');
  const own = view(first).myWord.split(' ')[0];
  await refuse(call(first.s, 'game:act', { action: { type: 'clue', word: own } }), /your word/);
  await refuse(call(first.s, 'game:act', { action: { type: 'clue', word: 'two words' } }), /one word/);
  await refuse(call(people.find(p => p !== first).s, 'game:act', { action: { type: 'clue', word: 'early' } }), /turn/);
  for (let i = 0; i < 3; i++) {
    const p = order();
    await call(p.s, 'game:act', { action: { type: 'clue', word: `clue${i}` } });
    await wait(40);
  }
  await until(() => view(alice).phase === 'vote', 'voting');
  if (!people.every(p => view(p).canVote) || view(alice).turn !== null) throw new Error('everyone votes at once');
  await refuse(call(alice.s, 'game:act', { action: { type: 'vote', target: seatOf(alice) } }), /another player/);
  for (const p of people) await call(p.s, 'game:act', { action: { type: 'vote', target: voteFor(p, imp) } });
  await refuse(call(bob.s, 'game:act', { action: { type: 'vote', target: seatOf(imp) } }), /moment|voted/);
  return { imp, secret };
}

// Game 1: plain imposter, everyone else votes them out, they guess right and steal the win.
let { imp, secret } = await playRound({ decoy: false, voteFor: (p, imp) => (p === imp ? (seatOf(p) + 1) % 3 : seatOf(imp)) });
await until(() => view(imp).canGuess, 'guess');
if (view(alice).imposter !== seatOf(imp) || view(alice).accused !== seatOf(imp)) throw new Error('caught imposter not shown');
await refuse(call(people.find(p => p !== imp).s, 'game:act', { action: { type: 'guess', word: 'x' } }), /Only the imposter/);
await call(imp.s, 'game:act', { action: { type: 'guess', word: ` ${secret.toUpperCase()}s ` } });
await until(() => view(alice).phase === 'done' && view(alice).word === secret, 'end reveal');
await until(() => !alice.room.playing, 'game end');
await until(() => results.length === 3, 'results');
if (results.some(r => r.winners.length !== 1 || r.winners[0] !== imp.id || !/guessed the word/.test(r.summary))) throw new Error(`game 1 result ${JSON.stringify(results[0])}`);
console.log('imposter game 1 ok: caught, guessed', secret);

// End of the round: everyone may suggest one word for later, or skip. Words are saved to the bank.
await call(alice.s, 'imposter:suggest', { word: '  Uncle  Jon’s   boat ' });
await refuse(call(alice.s, 'imposter:suggest', { word: 'again' }), /already suggested/);
await refuse(call(bob.s, 'imposter:suggest', { word: '!!!' }), /word or short phrase/);
await call(bob.s, 'imposter:suggest', { word: 'pickleball' });
await wait(100);
if (JSON.stringify(savedWords) !== JSON.stringify([['Uncle Jon’s boat', 'Alice'], ['pickleball', 'Bob']])) throw new Error(`saved ${JSON.stringify(savedWords)}`);
console.log('imposter suggest ok');

// Game 2: decoy mode and a three-way tie, so the imposter gets away.
({ imp } = await playRound({ decoy: true, voteFor: p => (seatOf(p) + 1) % 3 }));
await until(() => view(alice).reveal === 'end', 'tie reveal');
if (view(alice).accused !== null || !view(alice).decoy) throw new Error('tie should catch nobody and show the decoy');
await until(() => results.length === 6, 'results 2');
if (results.slice(3).some(r => r.winners[0] !== imp.id || !/fooled/.test(r.summary))) throw new Error('game 2 result');
console.log('imposter game 2 ok: decoy, tie');

// Game 3: Bob and Carol leave the table to bots, so bots give clues and vote; the game still finishes.
await call(alice.s, 'room:game', { gameId: 'imposter', options: { category: 'Food', decoy: false, rounds: 2 } });
for (const p of [bob, carol]) { await call(p.s, 'room:leave'); }
await call(alice.s, 'room:start');
await until(() => alice.room.seats.length === 3 && alice.room.seats.filter(s => s.bot).length === 2, 'bots seated');
await refuse(call(alice.s, 'imposter:suggest', { word: 'mid game' }), /round ends/);
for (let i = 0; i < 400 && alice.room.playing; i++) {
  const v = view(alice);
  if (v.turn === seatOf(alice) && v.phase === 'clue') await call(alice.s, 'game:act', { action: { type: 'clue', word: `word${v.clues[seatOf(alice)].length}` } });
  else if (v.canVote) await call(alice.s, 'game:act', { action: { type: 'vote', target: (seatOf(alice) + 1) % 3 } });
  else if (v.canGuess) await call(alice.s, 'game:act', { action: { type: 'guess', word: 'pizza' } });
  await wait(25);
}
if (alice.room.playing) throw new Error('game with bots did not finish');
console.log('imposter game 3 ok: with bots,', alice.room.history[0].winners.join(' & '), alice.room.history[0].summary);
for (const p of people) p.s.close();
server.kill();
bankServer.close();
console.log('imposter smoke ok');
process.exit(0);
