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
  if (s.centers[0].at(-1) !== 'C6' || s.hands[0].length !== 5) throw new Error('speed play should refill the hand');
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
