// Plays many bot-only games to check the engines never get stuck or break a rule.
import { games } from './games/index.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
for (const game of Object.values(games)) {
  if (game.realtime) continue;
  const rounds = game.id === 'president' || game.id === 'oh-hell' ? 150 : game.dice ? 120 : 400;
  for (let g = 0; g < rounds; g++) {
    const raw = game.minPlayers + (g % (game.maxPlayers - game.minPlayers + 1));
    const n = game.seatsFor ? Math.min(game.maxPlayers, game.seatsFor(raw)) : raw;
    const state = game.setup(n, {});
    let steps = 0;
    while (!state.over) {
      if (++steps > 50000) throw new Error(`${game.id} stuck with ${n} players`);
      if (state.pause) {
        const call = game.botCall?.(state, [...Array(n).keys()]);
        if (call) game.apply(state, call.seat, { type: 'call' });
        else game.advance(state);
        if (call) game.advance(state);
        continue;
      }
      if (game.realtime) {
        // No turns: a random bot that has a play makes it.
        const moves = [...Array(n).keys()].map(seat => [seat, game.botAction(state, seat)]).filter(([, a]) => a);
        if (!moves.length) throw new Error(`${game.id}: stuck without a pause`);
        const [seat, action] = moves[Math.floor(Math.random() * moves.length)];
        game.apply(state, seat, action);
        continue;
      }
      const seat = state.turn;
      const action = game.botAction(state, seat);
      const legal = game.legalActions(state, seat);
      // Tile Rummy plays are whole tables; apply checks them and throws on anything illegal.
      const ok = game.id === 'tile-rummy' ? true : game.dice ? legal.some(a => same(a, action)) : Array.isArray(action.cards)
        ? legal.some(a => a.type === action.type) || legal.length === 0
        : legal.some(a => a.type === action.type && a.card === action.card && a.target === action.target && (a.bid === undefined || a.bid === action.bid));
      if (!ok) throw new Error(`${game.id}: bot chose illegal ${JSON.stringify(action)}`);
      game.apply(state, seat, action);
    }
    if (g === 0) console.log(game.id, n, JSON.stringify(state.result).slice(0, 300));
    const { result } = state;
    if (!result.winners.length || result.stats.length !== n || result.points.length !== n) throw new Error(`${game.id}: bad result`);
  }
  console.log(game.id, 'ok');
}

// The first discard is always a number card, so it always has a color.
for (let i = 0; i < 3000; i++) {
  const s = games.chunk.setup(2 + (i % 5));
  if (!/^[OTPG]\d$/.test(s.discard[0]) || !s.color) throw new Error(`chunk started on ${s.discard[0]}`);
}
console.log('chunk start ok');

// +4 waits for the next player to take it, like +2.
{
  const s = games.chunk.setup(3);
  s.turn = 0; s.hands[0] = ['W4', 'O1']; s.hands[1] = ['W4', 'T2'];
  games.chunk.apply(s, 0, { type: 'play', card: 'W4', color: 'T' });
  if (s.pending !== 4 || s.turn !== 1) throw new Error('+4 should wait for the next player');
  const v = games.chunk.view(s, 1);
  if (!v.playable.includes('W4')) throw new Error('+4 should stack on +4');
  games.chunk.apply(s, 1, { type: 'take' });
  if (s.hands[1].length !== 6 || s.pending !== 0 || s.turn !== 2) throw new Error('take 4 failed');
  console.log('chunk +4 ok');
}

// Dutch: kings 0, aces 1, 2–10 face value, jacks and queens 10. Calling Dutch gives everyone else one more turn.
{
  const { value } = await import('./games/dutch.js');
  if (['S13', 'H13', 'D14', 'C2', 'S10', 'H11', 'D12'].map(value).join() !== '0,0,1,2,10,10,10') throw new Error('dutch card values wrong');
  const d = games.dutch;
  const s = d.setup(3);
  if (!d.view(s, 0).grids[0][2] || d.view(s, 0).grids[0][0] || d.view(s, 1).grids[0][2]) throw new Error('dutch should show only your bottom two while memorizing');
  d.advance(s);
  if (d.view(s, 0).grids[0][2]) throw new Error('dutch bottom row should hide after memorizing');
  s.turns = 3;
  d.apply(s, 0, { type: 'dutch' });
  d.apply(s, 1, { type: 'draw' });
  const drawn = s.drawn;
  const viewers = [0, 1, 2, -1];
  if (!drawn || viewers.some(viewer => {
    const v = d.view(s, viewer);
    return v.drawn !== drawn || !same(v.publicDraw, { seat: 1, card: drawn, from: 'stock' });
  })) throw new Error('dutch should show a stock draw to everyone immediately');
  d.apply(s, 1, { type: 'swap', slot: 0 });
  if (s.known[0][1][0] !== drawn || s.known[2][1][0] !== drawn) throw new Error('dutch players should know the drawn card that was swapped in');
  if (viewers.some(viewer => d.view(s, viewer).publicDraw?.card !== drawn)) throw new Error('dutch should keep the draw public after a swap');
  if (s.over) throw new Error('dutch ended too early');
  const top = d.view(s, -1).top;
  d.apply(s, 2, { type: 'take' });
  if (viewers.some(viewer => !same(d.view(s, viewer).publicDraw, { seat: 2, card: top, from: 'discard' }))) throw new Error('dutch should show a discard pickup in place of the previous draw');
  d.apply(s, 2, { type: 'swap', slot: 1 });
  // Then every board turns face up one at a time, caller first, before the result.
  if (s.over || s.phase !== 'reveal' || s.revealOrder[0] !== 0) throw new Error('dutch should reveal the boards before ending');
  const shownAt = [];
  while (!s.over) { d.advance(s); if (!s.over) shownAt.push(d.view(s, 1).grids.map(g => Boolean(g[0])).filter(Boolean).length + ':' + s.pause.ms); }
  if (shownAt.join() !== '1:3000,2:3000,3:4000' || d.view(s, 1).totals.some(t => t === null)) throw new Error(`dutch reveal steps ${shownAt}`);
  if (!s.over || s.result.stats[0].calledDutch !== true) throw new Error('dutch should end after one more turn each');
  const discard = d.setup(2);
  d.advance(discard);
  d.apply(discard, 0, { type: 'draw' });
  const stockCard = discard.drawn;
  d.apply(discard, 0, { type: 'discard' });
  if (d.view(discard, -1).publicDraw?.card !== stockCard) throw new Error('dutch should keep a directly discarded draw public');
  console.log('dutch rules ok');
}

// Chunkergories: same letter and list for everyone, matches score nothing, other players vote out bad answers.
{
  const { sameKey, fitsLetter, markAnswers } = await import('./games/chunkergories.js');
  const { CATEGORIES, LETTERS, firstLetter } = await import('./games/chunkergories-lists.js');
  if (!fitsLetter('The Rock', 'R') || !fitsLetter('an Owl', 'O') || !fitsLetter('Éclair', 'E') || fitsLetter('Rock', 'T')) throw new Error('chunkergories letter check wrong');
  if (sameKey('The Apples!') !== sameKey('apple') || sameKey('Dogs') !== sameKey('dog') || sameKey('Bus') === sameKey('Bu')) throw new Error('chunkergories matching wrong');
  if (CATEGORIES.length < 50) throw new Error('chunkergories needs at least 50 categories for 5 rounds');
  for (const cat of CATEGORIES) for (const [letter, words] of Object.entries(cat.byLetter)) {
    if (words.some(w => firstLetter(w) !== letter)) throw new Error(`chunkergories bot word filed under the wrong letter in ${cat.name}`);
  }
  if (new Set(CATEGORIES.map(c => c.name)).size !== CATEGORIES.length) throw new Error('chunkergories has a repeated category');
  const k = games.chunkergories;
  const s = k.setup(5, { rounds: 3 }, { bots: [3, 4] });
  if (s.rounds !== 3 || s.cats.length !== 10 || !LETTERS.includes(s.letter)) throw new Error('chunkergories setup wrong');
  const L = s.letter;
  const sheet = words => s.cats.map((_, c) => words[c] ?? '');
  k.apply(s, 0, { type: 'answers', answers: sheet([`${L}aaa`, `${L}bbb`, `Q${L}`, `${L}ddd`]) });
  k.apply(s, 1, { type: 'answers', answers: sheet([`the ${L}aaa`, `${L}xyz`, '', `${L}ddd!`]) });
  k.apply(s, 2, { type: 'answers', answers: sheet([`${L}zzz`, `${L}yyy`]) });
  if (k.view(s, 1).sheets || k.view(s, 1).mine[1] !== `${L}xyz`) throw new Error('chunkergories should hide other lists while writing');
  k.apply(s, 0, { type: 'done' }); k.apply(s, 1, { type: 'done' });
  if (s.pause.ms < 5000) throw new Error('chunkergories closed early before everyone was done');
  k.apply(s, 2, { type: 'done' });
  if (s.pause.ms > 5000) throw new Error('chunkergories should close early once every person is done');
  for (const seat of [3, 4]) s.answers[seat] = s.answers[seat].map(() => '');
  k.advance(s);
  for (const seat of [3, 4]) if (s.answers[seat].some(a => a && !fitsLetter(a, L))) throw new Error('a bot answered with the wrong letter');
  s.answers[3] = sheet([]); s.answers[4] = sheet([]);
  // Two of the other people vote out seat 2's second answer; one vote on seat 1's isn't enough.
  k.apply(s, 0, { type: 'vote', cat: 1, target: 2 });
  k.apply(s, 1, { type: 'vote', cat: 1, target: 2 });
  k.apply(s, 0, { type: 'vote', cat: 1, target: 1 });
  let refused = false;
  try { k.apply(s, 0, { type: 'vote', cat: 0, target: 0 }); } catch { refused = true; }
  if (!refused) throw new Error('chunkergories let someone vote out their own answer');
  const m = markAnswers(s);
  const want = [['dup', 'dup', 'ok'], ['ok', 'ok', 'out'], ['letter', 'blank', 'blank'], ['dup', 'dup', 'blank']];
  for (let c = 0; c < 4; c++) for (let seat = 0; seat < 3; seat++) if (m[c][seat] !== want[c][seat]) throw new Error(`chunkergories mark for category ${c} seat ${seat} is ${m[c][seat]}, wanted ${want[c][seat]}`);
  k.advance(s);
  if (s.roundPoints.join() !== '1,1,1,0,0' || s.phase !== 'scores') throw new Error(`chunkergories round points wrong: ${s.roundPoints}`);
  k.advance(s);
  if (s.round !== 2 || s.letter === L || s.cats.some(c => s.usedCats.indexOf(c) < 10)) throw new Error('chunkergories round 2 should bring a new letter and new categories');
  console.log('chunkergories rules ok');
}

// Chunknames: 9, 8 and 7 words plus one trap; clue rules; wrong guesses end the turn; the trap loses.
{
  const c = games.chunknames;
  const s = c.setup(6, { people: [0, 3, 4] });
  const count = k => s.key.filter(x => x === k).length;
  if (new Set(s.words).size !== 25 || count(s.first) !== 9 || count(1 - s.first) !== 8 || count(2) !== 7 || count(3) !== 1) throw new Error('chunknames board wrong');
  if (s.turn !== s.givers[s.first] || s.phase !== 'clue') throw new Error('chunknames should open on a clue');
  if (!c.view(s, 0).key || !c.view(s, 1).key || c.view(s, 2).key || c.view(s, -1).key) throw new Error('only clue givers see the key');
  const t = s.first, giver = s.givers[t];
  const onBoard = s.words[0];
  for (const bad of [onBoard, onBoard.toUpperCase(), onBoard + 's', 'two words', '']) {
    try { c.apply(s, giver, { type: 'clue', word: bad, count: 2 }); throw new Error(`clue ${bad} allowed`); } catch (e) { if (/allowed/.test(e.message)) throw e; }
  }
  try { c.apply(s, 1 - giver, { type: 'clue', word: 'zebra', count: 1 }); throw new Error('wrong giver'); } catch (e) { if (e.message === 'wrong giver') throw e; }
  c.apply(s, giver, { type: 'clue', word: 'zebra', count: 3 });
  // Team 0 people are seats 0 and 4, team 1 people are seat 3: the guessing turn goes to a person who isn't the giver.
  if (s.turn !== (t === 0 ? 4 : 3)) throw new Error(`chunknames lead guesser should be a person, got ${s.turn}`);
  try { c.apply(s, giver, { type: 'guess', index: 0 }); throw new Error('giver guessed'); } catch (e) { if (e.message === 'giver guessed') throw e; }
  try { c.apply(s, s.turn, { type: 'pass' }); throw new Error('passed before guessing'); } catch (e) { if (e.message === 'passed before guessing') throw e; }
  // Any guesser on the team can tap, not only the lead.
  const mate = s.teams[t].find(seat => seat !== giver && seat !== s.turn);
  const own = s.key.findIndex(k => k === t);
  c.apply(s, mate, { type: 'guess', index: own });
  if (s.left[t] !== s.counts[t] - 1 || s.phase !== 'guess' || c.view(s, mate).guessesLeft !== 2) throw new Error('a right guess should leave two more guesses');
  const blank = s.key.findIndex(k => k === 2);
  c.apply(s, mate, { type: 'guess', index: blank });
  if (s.turnTeam !== 1 - t || s.phase !== 'clue') throw new Error('a blank should end the turn');
  c.apply(s, s.givers[1 - t], { type: 'clue', word: 'zebra', count: 1 });
  c.apply(s, s.turn, { type: 'guess', index: s.key.indexOf(3) });
  if (!s.over || s.winner !== t || s.result.summary !== 'won when the other team hit the trap word') throw new Error('the trap should lose the game');
  if (s.result.winners.join() !== s.teams[t].join() || !s.result.stats.some(st => st.hitTrap)) throw new Error('chunknames result wrong');
  // The turn passes as soon as the team uses all the guesses in the clue.
  const r = c.setup(4);
  c.apply(r, r.givers[r.first], { type: 'clue', word: 'zebra', count: 1 });
  c.apply(r, r.turn, { type: 'guess', index: r.key.indexOf(r.first) });
  if (r.turnTeam !== 1 - r.first || r.phase !== 'clue') throw new Error('one correct guess should use up a clue of one');
  // Bots never pick a clue that's on the board, and a bot giver steers clear of the trap.
  for (let i = 0; i < 300; i++) {
    const b = c.setup(4);
    const clue = c.botAction(b, b.turn);
    if (/board/.test(String((await import('./games/chunknames.js')).clueProblem(b, clue.word)))) throw new Error(`bot clue ${clue.word} is on the board`);
  }
  console.log('chunknames rules ok');
}

// Nertz is real time: bots take moves in a shuffled order until someone reaches the target.
{
  const nertz = games.nertz;
  const { fitsCenter, fitsWork } = await import('./games/nertz.js');
  if (!fitsCenter('H2', 'H14') || !fitsCenter('H13', 'H14') || !fitsCenter('S6', 'S7') || !fitsCenter('S8', 'S7')) throw new Error('nertz: up or down, aces wrap');
  if (fitsCenter('H3', 'H14') || fitsCenter('D6', 'S7') || !fitsCenter('C14') || fitsCenter('C5')) throw new Error('nertz: center rules');
  if (!fitsWork('H6', 'S7') || fitsWork('D6', 'H7') || !fitsWork('S13') || !fitsWork('H14', 'C2')) throw new Error('nertz: work pile rules');
  let rounds = 0;
  for (let g = 0; g < 60; g++) {
    const n = 1 + (g % 10);
    const state = nertz.setup(n, {});
    let steps = 0;
    while (!state.over) {
      if (++steps > 400000) throw new Error(`nertz stuck with ${n} players`);
      if (state.pause) { nertz.advance(state); rounds++; continue; }
      const seat = [...Array(n).keys()].sort(() => Math.random() - 0.5).find(s => nertz.botAction(state, s));
      if (seat === undefined) {
        // Nobody can move: the countdown runs out and every stock shifts (or the round ends).
        nertz.presence(state, [], Date.now());
        if (!state.pause) { if (!state.stallSince) throw new Error('nertz: bots idle but table not stalled'); nertz.presence(state, [], state.stallSince + 5000); }
        continue;
      }
      const action = nertz.botAction(state, seat);
      if (action) {
        const before = JSON.stringify(state.players[seat]);
        nertz.apply(state, seat, action);
        const total = [...state.players[seat].nertz, ...state.players[seat].stock, ...state.players[seat].waste, ...state.players[seat].work.flat()].length;
        if (state.players[seat].played + total !== 52 && !state.pause) throw new Error(`nertz: cards lost ${before}`);
      }
    }
    const { result } = state;
    if (!result.winners.length || result.stats.length !== n || result.points.length !== n) throw new Error('nertz: bad result');
    if (Math.max(...result.points) < 50) throw new Error('nertz: ended early');
    if (g === 0) console.log('nertz', n, JSON.stringify(result).slice(0, 300));
  }
  console.log('nertz ok', rounds, 'rounds');

  // Two players race for the same pile: the second drop is told who beat them, and their card stays put.
  const s = nertz.setup(2, {});
  s.piles.push({ id: 0, cards: ['H14', 'H2'], by: 0, at: Date.now() });
  s.players[0].nertz.push('H3');
  s.players[1].nertz.push('H3');
  nertz.apply(s, 0, { type: 'center', from: { zone: 'nertz' }, card: 'H3', pile: 0, top: 'H2' });
  const left = s.players[1].nertz.length;
  const out = nertz.apply(s, 1, { type: 'center', from: { zone: 'nertz' }, card: 'H3', pile: 0, top: 'H2' });
  if (out.beat?.by !== 0 || s.players[1].nertz.length !== left || s.feed.at(-1).type !== 'beat') throw new Error('nertz: race not reported');
  // The same card still fits after someone went down, so it plays: H3 on H2 then H2... a 2 on a 3 is fine.
  s.players[1].nertz.push('H2');
  nertz.apply(s, 1, { type: 'center', from: { zone: 'nertz' }, card: 'H2', pile: 0, top: 'H2' });
  if (s.piles[0].cards.at(-1) !== 'H2') throw new Error('nertz: a card that still fits should play');
  console.log('nertz race ok');

  // An ace stays where it's dropped; a second ace dropped on the same spot slides to open space.
  const t = nertz.setup(3, {});
  t.players[0].nertz.push('S14');
  t.players[1].nertz.push('D14');
  nertz.apply(t, 0, { type: 'center', from: { zone: 'nertz' }, card: 'S14', pile: 'new', at: { x: 0.3, y: 0.7 } });
  nertz.apply(t, 1, { type: 'center', from: { zone: 'nertz' }, card: 'D14', pile: 'new', at: { x: 0.3, y: 0.7 } });
  const [a, b] = t.piles;
  if (a.x !== 0.3 || a.y !== 0.7) throw new Error('nertz: ace should stay where it was dropped');
  if (Math.hypot(a.x - b.x, a.y - b.y) < 0.05) throw new Error('nertz: second ace should not cover the first');
  console.log('nertz ace spots ok');
}

// Speed: ranks wrap (ace next to 2 and King), no turns, and a stuck table flips new center cards.
{
  const { fits } = await import('./games/speed.js');
  if (!fits('S14', 'H2') || !fits('S14', 'H13') || !fits('S7', 'D8') || fits('S7', 'D9') || fits('S7', 'D7')) throw new Error('speed adjacency wrong');
  const s = games.speed.setup(2);
  games.speed.advance(s);
  if (s.centers.some(p => p.length !== 1) || s.pause && !s.stuck) throw new Error('speed should flip two center cards');
  s.pause = null;
  s.centers = [['S5'], ['H9']];
  s.hands = [['C6', 'D2'], ['C12', 'D12']];
  games.speed.apply(s, 0, { type: 'play', card: 'C6', pile: 0 });
  let refused = false;
  s.pause = null;
  try { games.speed.apply(s, 1, { type: 'play', card: 'C12', pile: 1 }); } catch (e) { refused = /can’t go/.test(e.message); }
  if (!refused) throw new Error('speed allowed an illegal card');
  // The drawn card takes the played card's spot; the rest of the hand doesn't move.
  if (s.centers[0].at(-1) !== 'C6' || s.hands[0].length !== 2 || s.hands[0][0] === 'C6' || s.hands[0][1] !== 'D2') throw new Error('speed draw should take the played card’s spot');
  // Nobody can move after this play, so the table pauses and then flips.
  s.hands = [['C10', 'D2'], ['H2', 'S2']]; s.stocks = [[], []]; s.centers = [['S9'], ['H9']]; s.sides = [['D7'], ['C7']]; s.pause = null; s.stuck = false;
  games.speed.apply(s, 0, { type: 'play', card: 'C10', pile: 0 });
  if (!s.stuck || !s.pause) throw new Error('speed should pause when both players are stuck');
  games.speed.advance(s);
  if (s.centers[0].at(-1) !== 'D7' || s.centers[1].at(-1) !== 'C7') throw new Error('speed should flip the side piles');
  console.log('speed rules ok');
}

// Tile Rummy: runs and groups with jokers, the 30-point first play, and keeping table tiles on the table.
{
  const { readSet } = await import('./games/tile-rummy.js');
  const ok = (ids, kind, value) => { const r = readSet(ids); if (!r || r.kind !== kind || r.value !== value) throw new Error(`readSet ${ids} gave ${JSON.stringify(r)}`); };
  ok(['O4a', 'O5a', 'O6b'], 'run', 15);
  ok(['O4a', 'Ja', 'O6b'], 'run', 15);
  ok(['O12a', 'O13a', 'Jb'], 'run', 36);
  ok(['T7a', 'P7a', 'G7b', 'Ja'], 'group', 28);
  for (const bad of [['O4a', 'O5a'], ['O4a', 'O5a', 'T6a'], ['T7a', 'T7b', 'P7a'], ['O1a', 'O3a', 'O5a', 'Ja'], ['T7a', 'P7a', 'G7b', 'O7a', 'Ja']]) {
    if (readSet(bad)) throw new Error(`readSet allowed ${bad}`);
  }
  if (readSet(['O1a', 'O2a', 'Ja']).tiles.join() !== 'O1a,O2a,Ja') throw new Error('joker should extend a run upward');
  const g = games['tile-rummy'];
  const s = g.setup(2);
  s.racks[0] = ['O10a', 'O11a', 'O12a', 'T1a', 'T2a', 'T3a', 'G5a'];
  const refuse = (action, pattern) => { try { g.apply(s, 0, action); } catch (e) { if (pattern.test(e.message)) return; throw e; } throw new Error(`tile rummy allowed ${JSON.stringify(action)}`); };
  refuse({ type: 'play', table: [['T1a', 'T2a', 'T3a']] }, /30 or more/);
  refuse({ type: 'play', table: [['T1a', 'T2a', 'G5a']] }, /isn’t a run or a group/);
  g.apply(s, 0, { type: 'play', table: [['O10a', 'O11a', 'O12a']] });
  if (!s.opened[0] || s.racks[0].length !== 4 || s.turn !== 1) throw new Error('first play should open');
  s.turn = 0;
  refuse({ type: 'play', table: [['O10a', 'O11a'], ['T1a', 'T2a', 'T3a']] }, /stay on the table|isn’t a run/);
  refuse({ type: 'play', table: [['O10a', 'O11a', 'O12a']] }, /at least one tile/);
  // Once open, rearranging is fine: split the run and add to both parts.
  s.racks[0].push('O8a', 'O9a', 'O13a');
  g.apply(s, 0, { type: 'play', table: [['O8a', 'O9a', 'O10a'], ['O11a', 'O12a', 'O13a']] });
  if (s.table.length !== 2) throw new Error('rearranged table should stick');
  console.log('tile rummy rules ok');
}
