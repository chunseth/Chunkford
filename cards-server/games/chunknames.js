import { randomInt } from 'node:crypto';
import { WORDS, TAGS, THEMES } from './chunknames-words.js';

// Chunknames: two teams race to find their words on a 5×5 grid.
// Seats alternate teams (0, 2, 4… are Orange; 1, 3, 5… are Teal). The first seat of each team gives the clues
// and sees the key: which words are Orange, Teal, blank, and the one trap word that loses on the spot.
// A clue is one word and a number. Teammates then guess up to that number. A blank or the other
// team's word ends the turn. The first team to find all its words wins, and a team that taps the trap loses.
const SIZE = 25;
const NEUTRAL = 2;
const TRAP = 3;
export const TEAM_NAMES = ['Orange', 'Teal'];
const team = seat => seat % 2;

const shuffled = list => {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = randomInt(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
};

// Is one word the other with a common ending, like "rocket" and "rockets" or "dance" and "dancing"?
const ENDINGS = ['s', 'es', 'd', 'ed', 'ing', 'er', 'ers'];
const related = (a, b) => a === b || ENDINGS.some(end => a === b + end || b === a + end
  || (b.endsWith('e') && a === b.slice(0, -1) + end) || (a.endsWith('e') && b === a.slice(0, -1) + end));

// Why a clue can't be used, or null if it's fine. A clue can't be a word still on the board, or that word with an ending.
export function clueProblem(state, word) {
  if (typeof word !== 'string' || !/^[a-z][a-z'-]{0,23}$/i.test(word.trim())) return 'Give a single word as your clue.';
  const clue = word.trim().toLowerCase();
  const clash = state.words.find((w, i) => state.revealed[i] === null && related(w, clue));
  return clash ? `“${clash.toUpperCase()}” is still on the board. Pick another clue.` : null;
}

function givers(n) { return [0, 1].filter(seat => seat < n); }
function guessers(state, t) { return state.teams[t].filter(seat => seat !== state.givers[t]); }

// Whose turn it is while a team guesses: the first person on the team who isn't the clue giver, else the first guesser.
// Any guesser on the team can tap a word; this seat is the one a bot plays for if nobody acts.
function leadGuesser(state, t) {
  const list = guessers(state, t);
  return list.find(seat => state.people.includes(seat)) ?? list[0];
}

function startTurn(state, t) {
  state.turnTeam = t;
  state.phase = 'clue';
  state.clue = null;
  state.guessed = 0;
  state.turn = state.givers[t];
}

function finish(state, winner, how) {
  state.over = true;
  state.winner = winner;
  state.how = how;
  state.turn = null;
  const found = [0, 1].map(t => state.counts[t] - state.left[t]);
  state.result = {
    winners: state.teams[winner].slice(),
    points: Array.from({ length: state.n }, (_, seat) => found[team(seat)]),
    stats: Array.from({ length: state.n }, (_, seat) => ({
      place: team(seat) === winner ? 1 : 2,
      team: TEAM_NAMES[team(seat)],
      clueGiver: state.givers.includes(seat),
      found: state.stats[seat].found,
      hitTrap: state.stats[seat].hitTrap
    })),
    summary: how === 'trap' ? 'won when the other team hit the trap word' : 'found all their words'
  };
}

const unrevealed = state => state.words.map((_, i) => i).filter(i => state.revealed[i] === null);

export default {
  id: 'chunknames',
  name: 'Chunknames',
  minPlayers: 4,
  maxPlayers: 16,

  // options.people lists the seats held by people, so the guessing turn goes to a person when a team has one.
  setup(n, options = {}) {
    const words = shuffled(WORDS).slice(0, SIZE);
    const first = randomInt(2);
    // The team that starts has one more word to find.
    const key = shuffled([
      ...Array(9).fill(first), ...Array(8).fill(1 - first), ...Array(7).fill(NEUTRAL), TRAP
    ]);
    const teams = [0, 1].map(t => Array.from({ length: n }, (_, s) => s).filter(s => team(s) === t));
    const counts = [0, 1].map(t => key.filter(k => k === t).length);
    const state = {
      n, words, key, revealed: Array(SIZE).fill(null), teams, givers: givers(n),
      people: Array.isArray(options.people) ? options.people.filter(s => Number.isInteger(s) && s >= 0 && s < n) : [],
      counts, left: counts.slice(), first, turnTeam: first, phase: 'clue', clue: null, guessed: 0, turn: null,
      log: [], over: false, pause: null, winner: null, how: null,
      stats: Array.from({ length: n }, () => ({ found: 0, hitTrap: false }))
    };
    startTurn(state, first);
    return state;
  },

  legalActions(state, seat) {
    if (state.over) return [];
    const t = state.turnTeam;
    if (state.phase === 'clue') return seat === state.givers[t] ? [{ type: 'clue' }] : [];
    if (team(seat) !== t || seat === state.givers[t]) return [];
    const guesses = unrevealed(state).map(index => ({ type: 'guess', index }));
    return state.guessed > 0 ? [...guesses, { type: 'pass' }] : guesses;
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    const t = state.turnTeam;
    if (action.type === 'clue') {
      if (state.phase !== 'clue' || seat !== state.givers[t]) throw new Error("It isn't your turn to give a clue.");
      const problem = clueProblem(state, action.word);
      if (problem) throw new Error(problem);
      const count = Number(action.count);
      if (!Number.isInteger(count) || count < 1 || count > 9) throw new Error('Pick a number from 1 to 9.');
      state.clue = { word: action.word.trim().toLowerCase(), count, team: t, seat };
      state.phase = 'guess';
      state.guessed = 0;
      state.turn = leadGuesser(state, t);
      state.log.push({ type: 'clue', seat, team: t, word: state.clue.word, count });
      return;
    }
    if (state.phase !== 'guess' || team(seat) !== t) throw new Error("It isn't your team's turn to guess.");
    if (seat === state.givers[t]) throw new Error('Clue givers don’t guess. Your team taps the words.');
    if (action.type === 'pass') {
      if (!state.guessed) throw new Error('Make at least one guess before you stop.');
      state.log.push({ type: 'pass', seat, team: t });
      return startTurn(state, 1 - t);
    }
    if (action.type !== 'guess') throw new Error('Tap a word to guess it.');
    const index = Number(action.index);
    if (!Number.isInteger(index) || index < 0 || index >= SIZE) throw new Error('Tap a word on the board.');
    if (state.revealed[index] !== null) throw new Error('That word is already uncovered.');
    const owner = state.key[index];
    state.revealed[index] = owner;
    state.guessed += 1;
    state.log.push({ type: 'guess', seat, team: t, index, word: state.words[index], owner });
    if (owner === TRAP) {
      state.stats[seat].hitTrap = true;
      return finish(state, 1 - t, 'trap');
    }
    if (owner === 0 || owner === 1) {
      state.left[owner] -= 1;
      if (owner === t) state.stats[seat].found += 1;
      if (!state.left[owner]) return finish(state, owner, 'found');
    }
    if (owner !== t) return startTurn(state, 1 - t);
    if (state.guessed >= state.clue.count) startTurn(state, 1 - t);
  },

  // The room tells us which people are away. Any guesser can tap a word, so when the guesser the turn waits on
  // is away, it moves to a teammate who is here, and a bot never guesses over a team that is still talking.
  presence(state, idle) {
    if (state.over || state.phase !== 'guess' || !idle.includes(state.turn)) return false;
    const here = guessers(state, state.turnTeam).find(seat => state.people.includes(seat) && !idle.includes(seat));
    if (here === undefined || here === state.turn) return false;
    state.turn = here;
    return true;
  },

  botAction(state, seat) {
    const t = state.turnTeam;
    if (state.phase === 'clue') {
      // Pick the theme that covers the most of our words and the fewest of theirs, never the trap.
      const open = unrevealed(state);
      let best = null;
      for (const theme of THEMES) {
        if (clueProblem(state, theme.name)) continue;
        let ours = 0, score = 0;
        for (const i of open) {
          if (!theme.words.includes(state.words[i])) continue;
          const owner = state.key[i];
          if (owner === TRAP) { score -= 100; continue; }
          if (owner === t) { ours += 1; score += 3; }
          else score -= owner === NEUTRAL ? 1 : 2;
        }
        score += Math.random();
        if (ours && (!best || score > best.score)) best = { word: theme.name, count: Math.min(ours, 4), score };
      }
      return best ? { type: 'clue', word: best.word, count: best.count } : { type: 'clue', word: 'anything', count: 1 };
    }
    // Guess words that fit the clue: words listed under a theme of that name, or sharing a theme with the clue word.
    const clue = state.clue?.word || '';
    const themes = TAGS.has(clue) ? TAGS.get(clue) : THEMES.some(th => th.name === clue) ? [clue] : [];
    const open = unrevealed(state);
    const fits = open.filter(i => TAGS.get(state.words[i])?.some(name => themes.includes(name)));
    if (state.guessed > 0 && (state.guessed >= state.clue.count || !fits.length)) return { type: 'pass' };
    const pool = fits.length ? fits : open;
    return { type: 'guess', index: pool[randomInt(pool.length)] };
  },

  view(state, seat) {
    const t = state.turnTeam;
    const giver = state.givers.includes(seat);
    const guesser = seat >= 0 && team(seat) === t && !giver && state.phase === 'guess' && !state.over;
    return {
      hand: null,
      words: state.words,
      // Uncovered words show their owner: 0 Orange, 1 Teal, 2 blank, 3 trap. Everything shows once the game ends.
      revealed: state.over ? state.key.slice() : state.revealed.slice(),
      uncovered: state.revealed.map(r => r !== null),
      key: giver ? state.key.slice() : null,
      teams: state.teams,
      givers: state.givers,
      myTeam: seat >= 0 ? team(seat) : null,
      turnTeam: t,
      first: state.first,
      phase: state.phase,
      clue: state.clue,
      guessed: state.guessed,
      guessesLeft: state.clue ? state.clue.count - state.guessed : 0,
      left: state.left,
      counts: state.counts,
      log: state.log.slice(-8),
      turn: state.over ? null : state.turn,
      canClue: !state.over && state.phase === 'clue' && seat === state.givers[t],
      canGuess: guesser,
      canPass: guesser && state.guessed > 0,
      over: state.over,
      winner: state.winner,
      how: state.how
    };
  }
};
