import { WORDS, FAMILY_WORDS, EVERYDAY_WORDS, FAMILY_SHARE, SUGGESTED_SHARE, VAGUE_CLUES } from './imposter-words.js';

// Imposter: everyone gets the same secret word except one imposter, who only knows the category
// (or, in decoy mode, gets a related word and doesn't know they're the imposter). Players take
// turns giving one-word clues for a few rounds, then everyone votes on who the imposter is.
// If the table catches the imposter, the imposter gets one guess at the word to steal the win.
// One round is one game, so the scoreboard counts who won each round.

export const CUSTOM = 'Custom';
export const MIXED = 'Mixed';
export const SUGGESTED = 'Your words';
const ROUNDS = [1, 2, 3];
const MAX_CUSTOM = 200;
const RECENT = 30;

const pick = list => list[Math.floor(Math.random() * list.length)];
const norm = text => String(text ?? '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
const sameWord = (a, b) => { const x = norm(a), y = norm(b); return Boolean(x) && (x === y || x.replace(/s$/, '') === y.replace(/s$/, '')); };
const tidy = (text, max) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Custom words come in as text (one per line or comma separated) or a list.
export function parseWords(input) {
  const list = Array.isArray(input) ? input : String(input ?? '').split(/[\n,]/);
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const word = tidy(raw, 30);
    if (!word || seen.has(norm(word)) || !norm(word)) continue;
    seen.add(norm(word));
    out.push(word);
    if (out.length >= MAX_CUSTOM) break;
  }
  return out;
}

// A word players suggested: this table's new ones first, then saved ones. Each is { word, seat },
// where seat is who suggested it if they're at the table (-1 if not).
function suggested(ideas, library, recent) {
  const fresh = list => list.filter(w => w.word && !recent.has(norm(w.word)));
  const from = fresh(ideas).length ? fresh(ideas) : fresh(library);
  if (!from.length) return null;
  const pickd = pick(from);
  const seen = new Set();
  const words = [...ideas, ...library].filter(w => w.word && !seen.has(norm(w.word)) && seen.add(norm(w.word))).map(w => ({ word: w.word, hints: [] }));
  return { category: SUGGESTED, secret: { word: pickd.word, hints: [] }, words, seat: pickd.seat ?? -1, fresh: ideas.includes(pickd) };
}

// Picks the secret word, skipping this table's recent words where it can. Returns the word and
// its category's list (the decoy and the bots' guesses come from the same list).
function deal(options, recent, ideas = [], library = []) {
  let groups;
  if (options.category === CUSTOM) groups = { [CUSTOM]: (options.words || []).map(word => ({ word, hints: [] })) };
  else if (WORDS[options.category]) groups = { [options.category]: WORDS[options.category] };
  else {
    // Any category: family words about 1 round in 10, then suggested words, then everyday words.
    const roll = Math.random();
    if (Object.keys(FAMILY_WORDS).length && roll < FAMILY_SHARE) groups = FAMILY_WORDS;
    else {
      const idea = roll < FAMILY_SHARE + SUGGESTED_SHARE ? suggested(ideas, library, recent) : null;
      if (idea) return idea;
      groups = EVERYDAY_WORDS;
    }
  }
  const all = Object.entries(groups).flatMap(([category, words]) => words.map(w => ({ category, w })));
  const fresh = all.filter(({ w }) => !recent.has(norm(w.word)));
  const { category, w } = pick(fresh.length ? fresh : all);
  return { category, secret: w, words: groups[category], seat: -1, fresh: false };
}

const seatsFrom = (state, from) => Array.from({ length: state.n }, (_, i) => (from + i) % state.n);
const wordFor = (state, seat) => (seat === state.imposter ? state.decoy : state.word);
const hintsOf = (state, word) => state.pool.find(w => w.word === word)?.hints || [];
const allClues = state => state.clues.flat().map(c => c.toLowerCase());

function nextVoter(state) {
  const waiting = seatsFrom(state, state.start).filter(seat => state.votes[seat] === null);
  // Bots vote first, so the table only ever waits on people.
  return waiting.find(seat => state.bots[seat]) ?? waiting[0] ?? null;
}

function finish(state) {
  const imposterWins = !state.caught || state.guessRight;
  const winners = imposterWins ? [state.imposter] : seatsFrom(state, 0).filter(seat => seat !== state.imposter);
  state.over = true;
  state.turn = null;
  state.result = {
    winners,
    points: seatsFrom(state, 0).map(seat => (winners.includes(seat) ? 1 : 0)),
    stats: seatsFrom(state, 0).map(seat => ({ place: winners.includes(seat) ? 1 : 0, imposter: seat === state.imposter, caught: seat === state.imposter && state.caught,
      votedRight: state.caught && state.votes[seat] === state.imposter, wronglyAccused: state.accused === seat && seat !== state.imposter })),
    summary: !state.caught ? 'fooled the table' : state.guessRight ? 'got caught but guessed the word' : 'caught the imposter'
  };
}

export default {
  id: 'imposter',
  name: 'Imposter',
  words: true,
  minPlayers: 3,
  maxPlayers: 12,
  options: { categories: [MIXED, ...Object.keys(WORDS), CUSTOM], rounds: ROUNDS },
  defaults: { category: MIXED, rounds: 2, decoy: false, words: [] },

  // Keeps the room's Imposter settings tidy. Words left out of a change stay as they were.
  cleanOptions(input = {}, current = {}) {
    const out = {};
    if (input.category !== undefined) out.category = this.options.categories.includes(input.category) ? input.category : MIXED;
    if (input.rounds !== undefined) out.rounds = ROUNDS.includes(Number(input.rounds)) ? Number(input.rounds) : 2;
    if (input.decoy !== undefined) out.decoy = Boolean(input.decoy);
    if (input.words !== undefined) out.words = parseWords(input.words);
    return { ...this.defaults, ...current, ...out };
  },

  // Why a game can't start with these settings, or nothing.
  checkOptions(options = {}) {
    if (options.category === CUSTOM && (options.words || []).length < 2) return 'Add at least 2 custom words, or pick a category.';
    return null;
  },

  // options.used remembers this table's recent words so they don't come straight back.
  // ideas and library are suggested words ({ word, seat }): this table's new ones and saved ones.
  setup(n, options = {}, { bots = [], ideas = [], library = [] } = {}) {
    const settings = this.cleanOptions({}, options);
    const { category, secret, words, seat: suggester, fresh } = deal(settings, new Set((options.used || []).map(norm)), ideas, library);
    const others = words.filter(w => norm(w.word) !== norm(secret.word));
    // A suggested word with nothing else suggested borrows a decoy from the everyday lists.
    const decoy = settings.decoy ? pick(others.length ? others : Object.values(EVERYDAY_WORDS).flat()).word : null;
    if (Array.isArray(options.used)) {
      options.used.push(secret.word);
      options.used.splice(0, Math.max(0, options.used.length - RECENT));
    } else options.used = [secret.word];
    // Whoever suggested the word already knows it, so they're never the imposter for it.
    const imposter = pick(seatsFrom({ n }, 0).filter(seat => seat !== suggester));
    // The imposter never goes first: opening with no word is too hard.
    const start = pick(seatsFrom({ n }, 0).filter(seat => seat !== imposter));
    return {
      n, category, pool: words, word: secret.word, decoy, imposter, start,
      dealt: { word: secret.word, fresh },
      bots: seatsFrom({ n }, 0).map(seat => Boolean(bots[seat])),
      rounds: settings.rounds, clueRound: 1, phase: 'clue', turn: start,
      clues: Array.from({ length: n }, () => []), votes: Array(n).fill(null),
      accused: null, caught: false, guess: null, guessRight: false, reveal: null,
      pause: null, over: false
    };
  },

  legalActions(state, seat) {
    if (state.over || state.pause) return [];
    if (state.phase === 'clue') return state.turn === seat ? [{ type: 'clue' }] : [];
    if (state.phase === 'vote') return state.votes[seat] === null ? seatsFrom(state, 0).filter(t => t !== seat).map(target => ({ type: 'vote', target })) : [];
    if (state.phase === 'guess') return seat === state.imposter ? [{ type: 'guess' }] : [];
    return [];
  },

  apply(state, seat, action) {
    if (state.over) throw new Error('This game is over.');
    if (state.pause) throw new Error('Hang on a moment.');
    if (state.phase === 'clue') {
      if (state.turn !== seat) throw new Error("It isn't your turn.");
      if (action.type !== 'clue') throw new Error('Give a one-word clue.');
      const clue = tidy(action.word, 24);
      if (!clue) throw new Error('Type a clue first.');
      if (!/^[\p{L}\p{N}'’-]+$/u.test(clue)) throw new Error('Clues are one word, with no spaces.');
      const mine = wordFor(state, seat);
      if (mine && [mine, ...mine.split(/[\s-]+/)].some(part => sameWord(part, clue))) throw new Error('That’s your word. Give a clue for it instead.');
      if (state.clues[seat].some(c => sameWord(c, clue))) throw new Error('You already said that. Pick another word.');
      state.clues[seat].push(clue);
      state.turn = (seat + 1) % state.n;
      if (state.turn === state.start) state.clueRound += 1;
      if (state.clueRound > state.rounds) {
        state.phase = 'vote';
        state.turn = nextVoter(state);
      }
      return;
    }
    if (state.phase === 'vote') {
      if (action.type !== 'vote') throw new Error('Vote for who you think the imposter is.');
      if (state.votes[seat] !== null) throw new Error('You already voted.');
      const target = action.target;
      if (!Number.isInteger(target) || target < 0 || target >= state.n || target === seat) throw new Error('Vote for another player.');
      state.votes[seat] = target;
      state.turn = nextVoter(state);
      if (state.turn !== null) return;
      const counts = Array(state.n).fill(0);
      state.votes.forEach(t => { counts[t] += 1; });
      const top = Math.max(...counts);
      const leaders = counts.map((c, s) => (c === top ? s : -1)).filter(s => s >= 0);
      // A tie means nobody is caught, and the imposter gets away.
      state.accused = leaders.length === 1 ? leaders[0] : null;
      state.caught = state.accused === state.imposter;
      state.reveal = 'votes';
      state.pause = { ms: 5000 };
      return;
    }
    if (state.phase === 'guess') {
      if (seat !== state.imposter) throw new Error('Only the imposter guesses.');
      if (action.type !== 'guess') throw new Error('Guess the secret word.');
      const guess = tidy(action.word, 30);
      if (!guess) throw new Error('Type a guess first.');
      state.guess = guess;
      state.guessRight = sameWord(guess, state.word);
      state.phase = 'done';
      state.turn = null;
      state.reveal = 'end';
      state.pause = { ms: 5000 };
      return;
    }
    throw new Error('Wait for the next step.');
  },

  advance(state) {
    state.pause = null;
    if (state.reveal === 'votes' && state.caught) {
      state.phase = 'guess';
      state.turn = state.imposter;
      state.reveal = null;
      return;
    }
    if (state.reveal === 'votes') {
      state.phase = 'done';
      state.turn = null;
      state.reveal = 'end';
      state.pause = { ms: 5000 };
      return;
    }
    finish(state);
  },

  botAction(state, seat) {
    const said = allClues(state);
    if (state.phase === 'clue') {
      const mine = wordFor(state, seat);
      let options;
      if (mine) options = hintsOf(state, mine);
      else {
        // An imposter with no word echoes a word whose clue words match what the table has said.
        const scored = state.pool.map(w => ({ w, score: w.hints.filter(h => said.includes(h)).length + Math.random() }));
        const best = scored.sort((a, b) => b.score - a.score)[0];
        // Bots aren't perfect bluffers: about half the time they play it safe with a vague clue.
        options = best && best.score >= 1 && Math.random() < 0.5 ? best.w.hints : [];
      }
      // Never the bot's own word, never a repeat, and one word only, the same rules people follow.
      const parts = mine ? [mine, ...mine.split(/[\s-]+/)] : [];
      const usable = list => list.filter(c => !said.includes(c) && /^[\p{L}\p{N}'’-]+$/u.test(c) && !parts.some(p => sameWord(p, c)));
      const word = pick(usable(options)) || pick(usable(VAGUE_CLUES)) || pick(VAGUE_CLUES.filter(c => !state.clues[seat].includes(c) && !parts.some(p => sameWord(p, c)))) || `clue${state.clues[seat].length + 1}`;
      return { type: 'clue', word };
    }
    if (state.phase === 'vote') {
      const mine = wordFor(state, seat);
      const good = mine ? hintsOf(state, mine) : [];
      const suspicion = target => state.clues[target].reduce((s, c) => s + (good.includes(c.toLowerCase()) ? -2 : VAGUE_CLUES.includes(c.toLowerCase()) ? 1 : 0), 0) + Math.random() * 1.5;
      const targets = seatsFrom(state, 0).filter(t => t !== seat);
      return { type: 'vote', target: targets.sort((a, b) => suspicion(b) - suspicion(a))[0] };
    }
    // Caught: guess the word whose clue words best match the other players' clues.
    const theirs = state.clues.filter((_, s) => s !== seat).flat().map(c => c.toLowerCase());
    const candidates = state.pool.filter(w => w.word !== state.decoy);
    // Bots read the clues well only some of the time, so a caught bot is beatable.
    const best = Math.random() < 0.35
      ? candidates.map(w => ({ w, score: w.hints.filter(h => theirs.includes(h)).length + Math.random() })).sort((a, b) => b.score - a.score)[0]
      : { w: pick(candidates) };
    return { type: 'guess', word: best?.w?.word || 'no idea' };
  },

  view(state, seat) {
    const playing = seat >= 0 && seat < state.n;
    const shown = state.reveal === 'end' || state.over;
    const votesIn = state.reveal || state.phase === 'guess' || shown;
    return {
      phase: state.phase,
      category: state.category,
      rounds: state.rounds,
      clueRound: Math.min(state.clueRound, state.rounds),
      start: state.start,
      clues: state.clues,
      decoyMode: Boolean(state.decoy),
      // Your own card. Only a plain imposter knows they're the imposter.
      myWord: playing ? wordFor(state, seat) : null,
      youAreImposter: playing && seat === state.imposter && !state.decoy,
      voted: state.votes.map(v => v !== null),
      myVote: playing ? state.votes[seat] : null,
      canVote: playing && state.phase === 'vote' && state.votes[seat] === null && !state.pause,
      canGuess: playing && state.phase === 'guess' && seat === state.imposter,
      votes: votesIn ? state.votes : null,
      accused: votesIn ? state.accused : null,
      imposter: (votesIn && state.caught) || shown ? state.imposter : null,
      word: shown ? state.word : null,
      decoy: shown ? state.decoy : null,
      guess: shown ? state.guess : null,
      guessRight: shown ? state.guessRight : null,
      reveal: state.reveal,
      // During voting nobody has "the turn"; everyone votes at once.
      turn: state.pause || state.phase === 'vote' ? null : state.turn,
      over: state.over
    };
  }
};
