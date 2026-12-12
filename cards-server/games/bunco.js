import { roll, placesFrom } from '../dice.js';

// Bunco: tables of four, partners sit across. Six rounds, one for each number 1–6.
// Roll three dice: each die showing the round's number scores 1, three of a kind scores 5,
// and three of the round's number is a Bunco worth 21. Keep rolling while you score.
// The round ends when a team at the head table reaches 21. Winning teams move up a table and
// everyone switches partners. Most rounds won takes the game.
const ROUNDS = 6;
const HEAD_GOAL = 21;
// A breather after every roll so everyone sees the dice land before the next roll.
const BETWEEN_ROLLS = 2500;

export function rollScore(dice, number) {
  if (dice.every(d => d === number)) return { points: 21, bunco: true };
  if (dice.every(d => d === dice[0])) return { points: 5, bunco: false };
  return { points: dice.filter(d => d === number).length, bunco: false };
}

const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };

function startRound(state) {
  state.teamPoints = state.tables.map(() => [0, 0]);
  state.roller = state.tables.map((_, t) => (t + state.round) % 4);
  state.at = 0;
  state.turn = state.tables[0][state.roller[0]];
  state.roundSummary = null;
}

export default {
  id: 'bunco',
  name: 'Bunco',
  dice: true,
  minPlayers: 4,
  maxPlayers: 20,
  // Bunco needs full tables of four, so the room adds bots up to the next multiple of 4.
  seatsFor: n => Math.max(4, Math.ceil(n / 4) * 4),

  setup(n) {
    if (n % 4) throw new Error('Bunco needs tables of four.');
    const seats = shuffle([...Array(n).keys()]);
    const tables = Array.from({ length: n / 4 }, (_, t) => seats.slice(t * 4, t * 4 + 4));
    const state = { n, tables, round: 1, wins: Array(n).fill(0), points: Array(n).fill(0), over: false, pause: null, last: null,
      stats: Array.from({ length: n }, () => ({ buncos: 0, headWin: false })) };
    startRound(state);
    return state;
  },

  legalActions(state, seat) {
    return state.over || state.pause || state.turn !== seat ? [] : [{ type: 'roll' }];
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.pause || state.turn !== seat) throw new Error("It isn't your turn.");
    if (action.type !== 'roll') throw new Error('Roll the dice.');
    const t = state.at;
    const table = state.tables[t];
    const pos = state.roller[t];
    const dice = roll(3);
    state.rollNo = (state.rollNo || 0) + 1;
    const { points, bunco } = rollScore(dice, state.round);
    state.teamPoints[t][pos % 2] += points;
    state.points[seat] += points;
    if (bunco) state.stats[seat].buncos += 1;
    state.last = { seat, table: t, dice, points, bunco };
    if (!points) state.roller[t] = (pos + 1) % 4;
    if (state.teamPoints[0].some(p => p >= HEAD_GOAL)) {
      state.pause = { ms: 3600 };
      state.roundSummary = state.tables.map((tbl, i) => {
        const [a, b] = state.teamPoints[i];
        const team = a === b ? (Math.random() < 0.5 ? 0 : 1) : a > b ? 0 : 1;
        return { table: i, team, winners: [tbl[team], tbl[team + 2]], points: state.teamPoints[i].slice() };
      });
      state.turn = null;
      return;
    }
    state.at = (t + 1) % state.tables.length;
    state.turn = state.tables[state.at][state.roller[state.at]];
    state.pause = { ms: BETWEEN_ROLLS, next: true };
  },

  advance(state) {
    const { next } = state.pause || {};
    state.pause = null;
    if (next) return;
    const results = state.roundSummary;
    for (const r of results) for (const seat of r.winners) {
      state.wins[seat] += 1;
      if (r.table === 0) state.stats[seat].headWin = true;
    }
    if (state.round >= ROUNDS) {
      const score = state.wins.map((w, i) => w * 10000 + state.stats[i].buncos * 100 + state.points[i]);
      const top = Math.max(...score);
      const places = placesFrom(score);
      state.over = true;
      state.result = {
        winners: score.map((s, i) => (s === top ? i : -1)).filter(i => i >= 0),
        points: state.wins.slice(),
        stats: state.stats.map((st, seat) => ({ ...st, place: places[seat] })),
        summary: `won ${state.wins[score.indexOf(top)]} of ${ROUNDS} rounds`
      };
      return;
    }
    // Winners move up a table (head table winners stay); head table losers go to the last table.
    // Newcomers sit beside the stayers, so everyone gets a new partner.
    const T = state.tables.length;
    const win = i => results[i].winners;
    const lose = i => state.tables[i].filter(s => !results[i].winners.includes(s));
    state.tables = state.tables.map((_, i) => {
      const stay = T === 1 ? win(0) : i === 0 ? win(0) : lose(i);
      const come = T === 1 ? lose(0) : i === T - 1 ? lose(0) : win(i + 1);
      return [stay[0], stay[1], come[0], come[1]];
    });
    state.round += 1;
    startRound(state);
  },

  // Bots at a table with no people roll quickly, so a big room isn't waiting on them.
  botDelay(state, people) {
    return state.tables[state.at].some(seat => people.includes(seat)) ? 850 : 120;
  },

  botAction() { return { type: 'roll' }; },

  view(state, seat) {
    const myTable = state.tables.findIndex(t => t.includes(seat));
    return {
      // Goes up by one with every roll, so the page knows when to play the throw animation.
      rollNo: state.rollNo || 0,
      round: state.round,
      rounds: ROUNDS,
      goal: HEAD_GOAL,
      tables: state.tables,
      teamPoints: state.teamPoints,
      myTable,
      wins: state.wins,
      buncos: state.stats.map(s => s.buncos),
      last: state.last,
      roundSummary: state.pause ? state.roundSummary : null,
      turn: state.over || state.pause ? null : state.turn,
      over: state.over
    };
  }
};
