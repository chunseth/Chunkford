// Plays many bot-only games to check the engines never get stuck or break a rule.
import { games } from './games/index.js';
for (const game of Object.values(games)) {
  for (let g = 0; g < 400; g++) {
    const n = game.maxPlayers === 4 && game.minPlayers === 4 ? 4 : 2 + (g % 5);
    const state = game.setup(n, {});
    let steps = 0;
    while (!state.over) {
      if (state.pause) { game.advance(state); continue; }
      const seat = state.turn;
      const action = game.botAction(state, seat);
      const legal = game.legalActions(state, seat);
      if (!legal.some(a => a.type === action.type && a.card === action.card && a.target === action.target)) throw new Error(`${game.id}: bot chose illegal ${JSON.stringify(action)}`);
      game.apply(state, seat, action);
      if (++steps > 20000) throw new Error(`${game.id} stuck`);
    }
    if (g === 0) console.log(game.id, JSON.stringify(state.result));
  }
  console.log(game.id, 'ok');
}
