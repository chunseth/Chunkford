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
