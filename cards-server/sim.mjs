// Plays many bot-only games to check the engines never get stuck or break a rule.
import { games } from './games/index.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
for (const game of Object.values(games)) {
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
      const seat = state.turn;
      const action = game.botAction(state, seat);
      const legal = game.legalActions(state, seat);
      const ok = game.dice ? legal.some(a => same(a, action)) : Array.isArray(action.cards)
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
  d.apply(s, 1, { type: 'draw' }); d.apply(s, 1, { type: 'swap', slot: 0 });
  if (s.over) throw new Error('dutch ended too early');
  d.apply(s, 2, { type: 'take' }); d.apply(s, 2, { type: 'swap', slot: 1 });
  if (!s.over || s.result.stats[0].calledDutch !== true) throw new Error('dutch should end after one more turn each');
  console.log('dutch rules ok');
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
  c.apply(s, giver, { type: 'clue', word: 'zebra', count: 1 });
  // Team 0 people are seats 0 and 4, team 1 people are seat 3: the guessing turn goes to a person who isn't the giver.
  if (s.turn !== (t === 0 ? 4 : 3)) throw new Error(`chunknames lead guesser should be a person, got ${s.turn}`);
  try { c.apply(s, giver, { type: 'guess', index: 0 }); throw new Error('giver guessed'); } catch (e) { if (e.message === 'giver guessed') throw e; }
  try { c.apply(s, s.turn, { type: 'pass' }); throw new Error('passed before guessing'); } catch (e) { if (e.message === 'passed before guessing') throw e; }
  // Any guesser on the team can tap, not only the lead.
  const mate = s.teams[t].find(seat => seat !== giver && seat !== s.turn);
  const own = s.key.findIndex(k => k === t);
  c.apply(s, mate, { type: 'guess', index: own });
  if (s.left[t] !== s.counts[t] - 1 || s.phase !== 'guess') throw new Error('a right guess should keep guessing');
  const blank = s.key.findIndex(k => k === 2);
  c.apply(s, mate, { type: 'guess', index: blank });
  if (s.turnTeam !== 1 - t || s.phase !== 'clue') throw new Error('a blank should end the turn');
  c.apply(s, s.givers[1 - t], { type: 'clue', word: 'zebra', count: 1 });
  c.apply(s, s.turn, { type: 'guess', index: s.key.indexOf(3) });
  if (!s.over || s.winner !== t || s.result.summary !== 'won when the other team hit the trap word') throw new Error('the trap should lose the game');
  if (s.result.winners.join() !== s.teams[t].join() || !s.result.stats.some(st => st.hitTrap)) throw new Error('chunknames result wrong');
  // Count plus one: after the extra guess the turn passes.
  const r = c.setup(4);
  c.apply(r, r.givers[r.first], { type: 'clue', word: 'zebra', count: 1 });
  const mine = r.key.map((k, i) => (k === r.first ? i : -1)).filter(i => i >= 0);
  c.apply(r, r.turn, { type: 'guess', index: mine[0] });
  c.apply(r, r.turn, { type: 'guess', index: mine[1] });
  if (r.turnTeam === r.first) throw new Error('count plus one should end the turn');
  // Bots never pick a clue that's on the board, and a bot giver steers clear of the trap.
  for (let i = 0; i < 300; i++) {
    const b = c.setup(4);
    const clue = c.botAction(b, b.turn);
    if (/board/.test(String((await import('./games/chunknames.js')).clueProblem(b, clue.word)))) throw new Error(`bot clue ${clue.word} is on the board`);
  }
  console.log('chunknames rules ok');
}
