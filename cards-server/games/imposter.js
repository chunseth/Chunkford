import { WORDS, FAMILY_WORDS, EVERYDAY_WORDS, FAMILY_SHARE, SUGGESTED_SHARE, VAGUE_CLUES } from './imposter-words.js';

// Imposter: everyone gets the same secret word except the imposters, who only know the category
// (or, in decoy mode, get a related word and don't know they're imposters). Bigger tables get more
// imposters: one up to 6 players, two for 7–9, three for 10–12 and four for 13 or more.
// Play goes in rounds, one round for each imposter. Each round players give one-word clues (the
// first round has the host's number of clue rounds, later ones one each), then everyone still in
// votes. The votes are shown one voter at a time, and the most-voted player is out (a tie puts
// nobody out). A caught imposter gets one guess at the word, and a right guess wins it for the
// imposters. The table has to catch every imposter in those rounds, so one miss hands it to them.
// One game is one secret word, so the scoreboard counts who won each word.

export const CUSTOM = 'Custom';
export const MIXED = 'Mixed';
export const SUGGESTED = 'Your words';
const ROUNDS = [1, 2, 3];
const MAX_CUSTOM = 200;
const RECENT = 30;
// How long each voter's vote stays alone on screen, and how long the result shows after the last.
const VOTE_STEP = 1300;
const VOTE_RESULT = 4000;
// How long a player who dropped out (a refresh, the app in the background) has to come back before a bot
// gives their clue or casts their vote. People who are here have as long as they like.
const CLUE_AWAY = 15000;
const VOTE_AWAY = 45000;

export const imposterCount = n => (n >= 13 ? 4 : n >= 10 ? 3 : n >= 7 ? 2 : 1);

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
const isImposter = (state, seat) => state.imposters.includes(seat);
const wordFor = (state, seat) => (isImposter(state, seat) ? state.decoy : state.word);
const hintsOf = (state, word) => state.pool.find(w => w.word === word)?.hints || [];
const allClues = state => state.clues.flat().map(c => c.toLowerCase());

const inPlay = (state, seat) => !state.out.includes(seat);
const active = (state, from) => seatsFrom(state, from).filter(seat => inPlay(state, seat));
const left = state => state.imposters.filter(seat => !state.caught.includes(seat));

function nextVoter(state) {
  const waiting = active(state, state.start).filter(seat => state.votes[seat] === null);
  // Bots vote first, so the table only ever waits on people.
  return waiting.find(seat => state.bots[seat]) ?? waiting[0] ?? null;
}

// The player voted out this round: the single most-voted. A tie at the top puts nobody out.
function voteOut(state) {
  const counts = Array(state.n).fill(0);
  state.votes.forEach(t => { if (t !== null) counts[t] += 1; });
  const top = Math.max(...counts);
  const leaders = seatsFrom(state, 0).filter(seat => counts[seat] === top);
  return top > 0 && leaders.length === 1 ? leaders[0] : null;
}

// After a vote (and a caught imposter's guess): the game ends, or the next round's clues start.
function afterVote(state) {
  state.reveal = null;
  const roundsLeft = state.voteRounds - state.voteRound;
  if (state.guessRight || !left(state).length || left(state).length > roundsLeft) {
    state.phase = 'done';
    state.turn = null;
    state.reveal = 'end';
    state.pause = { ms: 5000 };
    return;
  }
  state.voteRound += 1;
  state.phase = 'clue';
  state.clueRound = 1;
  state.rounds = 1;
  state.votes = Array(state.n).fill(null);
  state.accused = null;
  state.shown = 0;
  // The next round opens with the next player still in after the last opener.
  state.start = active(state, state.start + 1)[0];
  state.turn = state.start;
}

function finish(state) {
  const imposterWins = state.guessRight || left(state).length > 0;
  const winners = imposterWins ? state.imposters.slice() : seatsFrom(state, 0).filter(seat => !isImposter(state, seat));
  const many = state.imposters.length > 1;
  state.over = true;
  state.turn = null;
  state.result = {
    winners,
    points: seatsFrom(state, 0).map(seat => (winners.includes(seat) ? 1 : 0)),
    // votedRight: voted for an imposter in a vote that caught them. wronglyAccused: voted out without being one.
    stats: seatsFrom(state, 0).map(seat => ({ place: winners.includes(seat) ? 1 : 0, imposter: isImposter(state, seat), caught: state.caught.includes(seat),
      votedRight: state.history.some(h => h.imposter && h.votes[seat] === h.out), wronglyAccused: state.out.includes(seat) && !isImposter(state, seat) })),
    summary: state.guessRight ? 'got caught but guessed the word' : imposterWins ? 'fooled the table' : many ? 'caught every imposter' : 'caught the imposter'
  };
}

export default {
  id: 'imposter',
  name: 'Imposter',
  words: true,
  minPlayers: 3,
  maxPlayers: 20,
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
    // Whoever suggested the word already knows it, so they're never an imposter for it.
    const pool = seatsFrom({ n }, 0).filter(seat => seat !== suggester);
    const imposters = [];
    for (let i = 0; i < imposterCount(n) && pool.length; i++) imposters.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    imposters.sort((a, b) => a - b);
    // An imposter never goes first: opening with no word is too hard.
    const start = pick(seatsFrom({ n }, 0).filter(seat => !imposters.includes(seat)));
    return {
      n, category, pool: words, word: secret.word, decoy, imposters, start,
      dealt: { word: secret.word, fresh },
      bots: seatsFrom({ n }, 0).map(seat => Boolean(bots[seat])),
      rounds: settings.rounds, clueRound: 1, phase: 'clue', turn: start,
      voteRound: 1, voteRounds: imposters.length, out: [], history: [], order: null,
      clues: Array.from({ length: n }, () => []), votes: Array(n).fill(null),
      shown: 0, accused: null, caught: [], guesses: Array(n).fill(null), guessRight: false, reveal: null,
      pause: null, over: false
    };
  },

  legalActions(state, seat) {
    if (state.over || state.pause) return [];
    // A caught imposter is out but still gets their guess.
    if (state.phase === 'guess') return seat === state.turn ? [{ type: 'guess' }] : [];
    if (!inPlay(state, seat)) return [];
    if (state.phase === 'clue') return state.turn === seat ? [{ type: 'clue' }] : [];
    if (state.phase === 'vote') return state.votes[seat] === null ? active(state, 0).filter(t => t !== seat).map(target => ({ type: 'vote', target })) : [];
    if (state.phase === 'guess') return seat === state.turn ? [{ type: 'guess' }] : [];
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
      state.turn = active(state, seat + 1)[0];
      if (state.turn === state.start) state.clueRound += 1;
      if (state.clueRound > state.rounds) {
        state.phase = 'vote';
        state.turn = nextVoter(state);
      }
      return;
    }
    if (state.phase === 'vote') {
      if (action.type !== 'vote') throw new Error('Vote for who you think the imposter is.');
      if (!inPlay(state, seat)) throw new Error('You’re out this game, so you don’t vote.');
      if (state.votes[seat] !== null) throw new Error('You already voted.');
      const target = action.target;
      if (!Number.isInteger(target) || target < 0 || target >= state.n || target === seat || !inPlay(state, target)) throw new Error('Vote for another player who’s still in.');
      state.votes[seat] = target;
      state.turn = nextVoter(state);
      if (state.turn !== null) return;
      // Everyone has voted: show the votes one voter at a time, then who's out.
      state.accused = voteOut(state);
      state.reveal = 'votes';
      state.shown = 0;
      state.order = active(state, state.start);
      state.pause = { ms: 700 };
      return;
    }
    if (state.phase === 'guess') {
      if (seat !== state.turn) throw new Error('Only the caught imposter guesses.');
      if (action.type !== 'guess') throw new Error('Guess the secret word.');
      const guess = tidy(action.word, 30);
      if (!guess) throw new Error('Type a guess first.');
      state.guesses[seat] = guess;
      if (sameWord(guess, state.word)) state.guessRight = true;
      state.turn = null;
      state.reveal = 'guessed';
      state.pause = { ms: 3000 };
      return;
    }
    throw new Error('Wait for the next step.');
  },

  advance(state) {
    state.pause = null;
    if (state.reveal === 'votes' && state.shown < state.order.length) {
      state.shown += 1;
      if (state.shown < state.order.length) { state.pause = { ms: VOTE_STEP }; return; }
      // The last vote is shown: whoever was voted out is out, and everyone sees the result.
      const out = state.accused;
      state.history.push({ round: state.voteRound, out, imposter: out !== null && isImposter(state, out), votes: state.votes.slice() });
      if (out !== null) {
        state.out.push(out);
        if (isImposter(state, out)) state.caught.push(out);
      }
      state.reveal = 'result';
      state.pause = { ms: VOTE_RESULT };
      return;
    }
    if (state.reveal === 'result' && state.accused !== null && isImposter(state, state.accused)) {
      state.phase = 'guess';
      state.turn = state.accused;
      state.reveal = null;
      return;
    }
    if (state.reveal === 'result' || state.reveal === 'guessed') { afterVote(state); return; }
    finish(state);
  },

  // Votes take talking over, so someone who drops out mid-vote gets longer to come back before a bot votes for them.
  awayGrace(state) {
    return state.phase === 'vote' ? VOTE_AWAY : CLUE_AWAY;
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
      const targets = active(state, 0).filter(t => t !== seat);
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
    const tallied = state.reveal === 'result' || state.reveal === 'guessed' || state.phase === 'guess';
    // While the votes are being shown, only the voters revealed so far.
    const visible = tallied || shown ? state.order || [] : state.reveal === 'votes' ? state.order.slice(0, state.shown) : [];
    return {
      phase: state.phase,
      category: state.category,
      rounds: state.rounds,
      clueRound: Math.min(state.clueRound, state.rounds),
      voteRound: state.voteRound,
      voteRounds: state.voteRounds,
      start: state.start,
      clues: state.clues,
      decoyMode: Boolean(state.decoy),
      // Your own card. Only a plain imposter knows they're an imposter.
      myWord: playing ? wordFor(state, seat) : null,
      youAreImposter: playing && isImposter(state, seat) && !state.decoy,
      imposterCount: state.imposters.length,
      out: state.out,
      youAreOut: playing && !inPlay(state, seat),
      voted: state.votes.map(v => v !== null),
      myVote: playing ? state.votes[seat] : null,
      canVote: playing && inPlay(state, seat) && state.phase === 'vote' && state.votes[seat] === null && !state.pause,
      canGuess: playing && state.phase === 'guess' && seat === state.turn,
      // This round's votes, each once it's been shown (null until then), and the voter shown last.
      votes: state.reveal === 'votes' || tallied || (shown && state.order) ? state.votes.map((t, s) => (visible.includes(s) ? t : null)) : null,
      lastVoter: state.reveal === 'votes' && state.shown ? state.order[state.shown - 1] : null,
      accused: tallied || shown ? state.accused : null,
      tallied,
      history: state.history,
      caught: state.caught,
      imposters: shown ? state.imposters : state.caught,
      guesses: state.guesses.map((g, s) => (state.caught.includes(s) ? g : null)),
      guessRight: state.reveal === 'guessed' || shown ? state.guessRight : null,
      word: shown ? state.word : null,
      decoy: shown ? state.decoy : null,
      reveal: state.reveal,
      // During voting nobody has "the turn"; everyone votes at once.
      turn: state.pause || state.phase === 'vote' ? null : state.turn,
      over: state.over
    };
  }
};
