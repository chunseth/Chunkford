import { randomInt } from 'node:crypto';
import { games } from './games/index.js';
import * as chips from './chips.js';
import * as wordBank from './imposter-bank.js';

const MAX_PLAYERS = 20;
export const TIP_AMOUNTS = [5, 10, 25];
export const TIP_REASONS = ['bad-beat', 'good-play'];
// TIME_SCALE lets tests run bots and pauses faster.
const SCALE = Number(process.env.TIME_SCALE) || 1;
const BOT_DELAY = 750 * SCALE;
const AWAY_GRACE = 20000 * SCALE;
const EMPTY_ROOM_TTL = 30 * 60 * 1000;
const BOT_NAMES = ['Ace', 'Dealer Dee', 'Jack', 'Queenie', 'Lucky', 'Shuffles', 'Deuce', 'Trey', 'Kingsley', 'Joker', 'Wildcard', 'Snap', 'Riffle', 'Cutter', 'Pip', 'Stacks'];
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const rooms = new Map();

function makeCode() {
  let code;
  do code = Array.from({ length: 4 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
  while (rooms.has(code));
  return code;
}

const clean = (text, max) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const emojiSegments = new Intl.Segmenter();
const isEmoji = value => typeof value === 'string' && value.length <= 32
  && /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(value)
  && [...emojiSegments.segment(value)].length === 1;

function cleanProfile(profile = {}) {
  return { name: clean(profile.name, 20) || 'Player', emoji: isEmoji(profile.emoji) ? profile.emoji : '🙂', back: clean(profile.back, 20) || 'red' };
}

// Spectator bets: even money on who wins the game, in whole chips, up to 25 and at most a quarter
// of your chips. The chip bank in the database takes the stake and holds both caps.
export const MAX_BET = 25;
// Bets close once a game is nearly decided, so nobody bets on a sure thing.
const BETS_OPEN = {
  chunk: state => state.hands.every(h => h.length > 2),
  bs: state => state.hands.every(h => h.length > 3),
  spades: state => Math.max(...state.scores) < state.target * 0.75,
  president: state => state.handNo < state.totalHands,
  'oh-hell': state => state.handNo < state.sizes.length - 1,
  'liars-dice': state => state.dice.filter(d => d.length).length > 2,
  'pass-the-chunk': state => state.chips.filter(c => c > 0).length > 2,
  bunco: state => state.round < 5,
  farkle: state => state.finalFrom === null && Math.max(...state.scores) < 7500,
  yacht: state => state.cards.every(card => Object.keys(card).length < 9),
  imposter: state => state.phase === 'clue',
  chunkergories: state => state.round < state.rounds,
  chuggle: state => state.round < state.rounds,
  chunknames: state => state.left.every(left => left > 2),
  nertz: state => Math.max(...state.scores) < state.target * 0.6,
  speed: state => state.hands.every((h, s) => h.length + state.stocks[s].length > 6),
  'tile-rummy': state => state.racks.every(r => r.length > 4)
};

export class Room {
  constructor(io, host) {
    this.io = io;
    this.code = makeCode();
    this.members = new Map();
    this.players = [];
    this.hostId = host.id;
    this.gameId = 'chunk';
    this.options = { target: 300 };
    this.state = null;
    this.seats = null;
    this.tally = {};
    this.history = [];
    this.bets = new Map();
    this.betLog = [];
    this.timer = null;
    this.botCount = 0;
    // Imposter words people suggested at this table that haven't been dealt yet: [{ word, by }].
    this.wordIdeas = [];
    rooms.set(this.code, this);
  }

  get engine() { return games[this.gameId]; }
  // The game on the table, which can differ from the one picked for next time.
  get live() { return games[this.liveId]; }
  get playing() { return Boolean(this.state && !this.state.over); }

  nameTaken(name, id) {
    const wanted = name.toLowerCase();
    return [...this.members.values()].some(m => m.id !== id && m.name.toLowerCase() === wanted && (m.bot ? this.players.includes(m.id) : true));
  }

  join(socket, id, profile) {
    const known = this.members.get(id);
    const clean = cleanProfile(profile);
    if (this.nameTaken(clean.name, id)) {
      const error = new Error(`Someone at this table is already called ${clean.name}. Pick another name.`);
      error.code = 'name-taken';
      throw error;
    }
    const member = known || { id, bot: false };
    Object.assign(member, clean, { socketId: socket.id, connected: true, awaySince: null });
    this.members.set(id, member);
    if (!known && !this.playing && this.players.length < MAX_PLAYERS) this.players.push(id);
    if (!this.members.get(this.hostId)?.connected) this.hostId = id;
    socket.join(this.code);
    clearTimeout(this.expiry);
    this.broadcast();
    return member;
  }

  disconnect(id) {
    const member = this.members.get(id);
    if (!member) return;
    member.connected = false;
    member.awaySince = Date.now();
    if (this.hostId === id) {
      const next = [...this.members.values()].find(m => !m.bot && m.connected);
      if (next) this.hostId = next.id;
    }
    if (![...this.members.values()].some(m => !m.bot && m.connected)) {
      this.expiry = setTimeout(() => this.close(), EMPTY_ROOM_TTL);
    }
    this.broadcast();
    this.schedule();
  }

  leave(id) {
    // Seated players keep their seat mid-game (a bot plays it); anyone watching can go.
    if (!this.playing || !this.seats?.includes(id)) this.players = this.players.filter(p => p !== id);
    this.disconnect(id);
    if (!this.playing) this.members.delete(id);
    this.broadcast();
  }

  close() {
    clearTimeout(this.timer);
    rooms.delete(this.code);
  }

  requireHost(id) {
    if (id !== this.hostId) throw new Error('Only the host can do that.');
    if (this.playing) throw new Error('Wait for this game to finish.');
  }

  setGame(id, gameId, options = {}) {
    this.requireHost(id);
    if (!games[gameId]) throw new Error('Pick a game from the list.');
    this.gameId = gameId;
    // Each game lists the choices for its options (Spades' target score, Chunkergories' rounds).
    for (const [key, choices] of Object.entries(games[gameId].options || {})) {
      if (choices.includes(Number(options[key]))) this.options[key] = Number(options[key]);
    }
    // Games with their own settings (like Imposter's word list) keep them tidy themselves.
    if (games[gameId].cleanOptions) this.options = { ...this.options, ...games[gameId].cleanOptions(options, this.options) };
    this.broadcast();
  }

  addBot(id) {
    this.requireHost(id);
    if (this.players.length >= MAX_PLAYERS) throw new Error('The table is full.');
    const name = BOT_NAMES.find(n => !this.nameTaken(n, null)) || `Bot ${++this.botCount}`;
    const bot = { id: `bot-${++this.botCount}-${Date.now()}`, bot: true, name, emoji: '🤖', back: 'blue', connected: true };
    this.members.set(bot.id, bot);
    this.players.push(bot.id);
    this.broadcast();
  }

  // True when everyone in the lobby gets a seat. Any game can start either way: bots fill empty
  // seats, and players past the game's limit watch it (see start).
  available(engine) {
    return this.players.length <= engine.maxPlayers;
  }

  removePlayer(id, target) {
    this.requireHost(id);
    const member = this.members.get(target);
    if (!member) return;
    this.players = this.players.filter(p => p !== target);
    if (member.bot) this.members.delete(target);
    this.broadcast();
  }

  movePlayer(id, target, direction) {
    this.requireHost(id);
    const from = this.players.indexOf(target);
    const to = from + (direction < 0 ? -1 : 1);
    if (from < 0 || to < 0 || to >= this.players.length) return;
    [this.players[from], this.players[to]] = [this.players[to], this.players[from]];
    this.broadcast();
  }

  start(id) {
    this.requireHost(id);
    const engine = this.engine;
    const problem = engine.checkOptions?.(this.options);
    if (problem) throw new Error(problem);
    // Bring everyone who is here and not seated into the lobby list first.
    for (const member of this.members.values()) {
      if (!member.bot && member.connected && !this.players.includes(member.id) && this.players.length < MAX_PLAYERS) this.players.push(member.id);
    }
    // Too many for the table: drop bots first, then the people at the end of the lobby list watch
    // this game and keep their place in the lobby for the next one.
    while (this.players.length > engine.maxPlayers) {
      const bot = [...this.players].reverse().find(p => this.members.get(p).bot);
      if (!bot) break;
      this.players = this.players.filter(p => p !== bot);
      this.members.delete(bot);
    }
    const want = Math.min(engine.maxPlayers, Math.max(engine.minPlayers, engine.seatsFor?.(this.players.length) ?? 0));
    while (this.players.length < want) this.addBotUnchecked();
    this.seats = this.players.slice(0, engine.maxPlayers);
    this.liveId = this.gameId;
    // Games where everyone moves at once (Chunkergories, Chuggle) need to know which seats bots play.
    const botFlags = this.seats.map(id => Boolean(this.members.get(id)?.bot));
    const bots = botFlags.map((bot, seat) => (bot ? seat : -1)).filter(seat => seat >= 0);
    // Games that care who is a person (Chunknames gives the guessing turn to one) get their seats.
    const people = botFlags.map((bot, seat) => (bot ? -1 : seat)).filter(seat => seat >= 0);
    if (engine.id === 'imposter') {
      const seatOfName = name => this.seats.findIndex(id => chips.nameKey(this.members.get(id)?.name) === chips.nameKey(name));
      this.state = engine.setup(this.seats.length, { ...this.options, people }, { bots: botFlags,
        ideas: this.wordIdeas.map(w => ({ word: w.word, seat: this.seats.indexOf(w.by) })),
        library: wordBank.saved().map(w => ({ word: w.word, seat: seatOfName(w.by) })) });
    } else {
      this.state = engine.setup(this.seats.length, { ...this.options, people }, { bots });
    }
    if (this.state.dealt?.fresh) this.wordIdeas = this.wordIdeas.filter(w => w.word !== this.state.dealt.word);
    this.gameNo = (this.gameNo || 0) + 1;
    // Names this game's payouts in the chip bank, so each is paid once even if codes repeat later.
    this.gameKey = `${this.code}:${Date.now().toString(36)}:${this.gameNo}`;
    this.bets = new Map();
    this.botNext = new Map();
    this.broadcast();
    this.schedule();
  }

  addBotUnchecked() {
    const host = this.hostId;
    const playing = this.state;
    this.state = null;
    this.addBot(host);
    this.state = playing;
  }

  // A spectator picks which seated player to follow. Their hand is shown read-only.
  follow(id, target) {
    if (!this.playing) throw new Error('No game is running.');
    if (this.seats.includes(id)) throw new Error("You're playing in this game.");
    const member = this.members.get(id);
    if (!member || !this.seats.includes(target)) throw new Error('Pick a player at the table.');
    member.follow = target;
    this.broadcast();
  }

  // The seat a spectator follows: their pick if it's still seated, else the first person, else seat 0.
  followSeat(member) {
    const picked = this.seats.indexOf(member.follow);
    if (picked >= 0) return picked;
    const person = this.seats.findIndex(p => !this.members.get(p)?.bot);
    return Math.max(0, person);
  }

  get betsOpen() {
    return this.playing && (BETS_OPEN[this.liveId]?.(this.state) ?? true);
  }

  async bet(id, target, stake) {
    if (!this.playing) throw new Error('No game is running.');
    if (this.seats.includes(id)) throw new Error('Players can’t bet on their own game.');
    if (!this.seats.includes(target)) throw new Error('Pick a player at the table.');
    if (this.bets.has(id)) throw new Error('You already have a bet on this game.');
    if (!this.betsOpen) throw new Error('Bets are closed. This game is nearly over.');
    if (!Number.isInteger(stake) || stake < 1 || stake > MAX_BET) throw new Error(`Bet between 1 and ${MAX_BET} chips.`);
    const member = this.members.get(id);
    if (!member) throw new Error('Join the table first.');
    // Hold the spot while the chip bank takes the stake, so a second tap can't bet twice.
    const placed = { target, stake, paid: false };
    const gameKey = this.gameKey;
    this.bets.set(id, placed);
    let balance;
    try {
      if (chips.enabled()) balance = await chips.bet(member.name, stake, `bet:${gameKey}:${id}`);
    } catch (error) {
      if (this.bets.get(id) === placed) this.bets.delete(id);
      throw error;
    }
    placed.paid = true;
    this.io.to(this.code).emit('bet', { from: id, target, stake });
    this.broadcast();
    return { gameNo: this.gameNo, chips: balance };
  }

  act(id, action) {
    if (!this.playing) throw new Error('No game is running.');
    const seat = this.seats.indexOf(id);
    if (seat < 0) throw new Error("You're watching this game.");
    const out = this.live.apply(this.state, seat, action ?? {});
    this.afterMove();
    return out;
  }

  afterMove() {
    if (this.state.over) this.finish();
    this.broadcast();
    this.schedule();
  }

  finish() {
    const { result } = this.state;
    const entry = { game: this.live.name, gameId: this.liveId, gameNo: this.gameNo, at: Date.now(), summary: result.summary,
      winners: result.winners.map(s => this.seats[s]),
      players: this.seats.map((id, seat) => ({ id, name: this.members.get(id)?.name, points: result.points[seat], stats: result.stats[seat], won: result.winners.includes(seat) })) };
    this.history.unshift(entry);
    this.history.length = Math.min(this.history.length, 20);
    for (const player of entry.players) {
      const row = this.tally[player.id] ||= { name: player.name, wins: 0, games: 0, points: 0 };
      row.name = player.name;
      row.games += 1;
      row.wins += player.won ? 1 : 0;
      row.points += this.liveId === 'chunk' ? player.points : 0;
    }
    const humans = entry.players.filter(p => !this.members.get(p.id)?.bot).length;
    const bets = [...this.bets].filter(([, bet]) => bet.paid).map(([id, bet]) => ({ id, gameNo: this.gameNo, target: bet.target, stake: bet.stake, won: entry.winners.includes(bet.target) }));
    // Kept briefly so someone who drops and reconnects before the next game still gets paid.
    this.betLog = [...bets, ...this.betLog].slice(0, 40);
    this.io.to(this.code).emit('result', { ...entry, humans, bets });
    this.payOut(entry, humans, bets);
  }

  // Pays places and winning bets into the chip bank, then tells each person their new balance.
  async payOut(entry, humans, bets) {
    if (!chips.enabled()) return;
    const key = this.gameKey;
    const items = [];
    for (const player of entry.players) {
      const member = this.members.get(player.id);
      if (!member || member.bot) continue;
      const place = player.stats?.place || (player.won ? 1 : 0);
      const amount = chips.placeChips(place, entry.players.length, humans);
      if (amount) items.push({ name: member.name, amount, reason: `${entry.game}, place ${place}`, ref: `game:${key}:${player.id}` });
    }
    for (const bet of bets) {
      const member = this.members.get(bet.id);
      if (member && bet.won) items.push({ name: member.name, amount: bet.stake * 2, reason: 'bet won', ref: `betwon:${key}:${bet.id}` });
    }
    try {
      this.sendBalances(await chips.pay(items));
    } catch (error) {
      console.error('Paying out failed', key, error.message);
    }
  }

  // balances: { [lower-cased name]: chips }. Each person at the table hears only their own.
  sendBalances(balances) {
    for (const member of this.members.values()) {
      const balance = balances[chips.nameKey(member.name)];
      if (!member.bot && balance !== undefined && member.socketId) this.io.to(member.socketId).emit('chips', { chips: balance });
    }
  }

  // Runs bots, players who stepped away, and pauses between tricks and hands.
  schedule() {
    clearTimeout(this.timer);
    if (!this.playing) return;
    const { state } = this;
    const engine = this.live;
    if (state.pause) {
      const now = Date.now();
      state.pause.at ||= now;
      let wait = Math.max(0, state.pause.ms * SCALE - (now - state.pause.at));
      let act = () => engine.advance(state);
      if (state.pause.window) {
        // An open claim: bots may call, and the window closes early once every person has let it go.
        const seatOf = id => this.seats.indexOf(id);
        const people = this.seats.filter(id => { const m = this.members.get(id); return m && !m.bot && m.connected; }).map(seatOf);
        const waiting = people.filter(seat => seat !== state.claim?.seat && !state.allowed?.includes(seat));
        if (!waiting.length) wait = Math.min(wait, 400 * SCALE);
        state.pause.botCall ??= engine.botCall?.(state, this.seats.map((id, seat) => (this.members.get(id)?.bot ? seat : -1)).filter(seat => seat >= 0)) || false;
        const call = state.pause.botCall;
        if (call && call.delay * SCALE - (now - state.pause.at) < wait) {
          wait = Math.max(0, call.delay * SCALE - (now - state.pause.at));
          act = () => engine.apply(state, call.seat, { type: 'call' });
        }
      }
      // Bots in a game with no turns get a fresh reaction time once the pause ends.
      if (engine.realtime) this.botClock?.clear();
      this.timer = setTimeout(() => {
        if (!this.playing || this.state !== state) return;
        try { act(); } catch (error) { console.error('pause step failed', error); engine.advance(state); }
        this.afterMove();
      }, wait);
      return;
    }
    if (engine.realtime) return this.scheduleRealtime();
    const member = this.members.get(this.seats[state.turn]);
    if (!member) return;
    let wait = null;
    if (member.bot) {
      // A game can speed up bots nobody is watching, like Bunco tables with no people at them.
      const people = this.seats.map((id, seat) => (this.members.get(id)?.bot ? -1 : seat)).filter(seat => seat >= 0);
      wait = engine.botDelay ? engine.botDelay(state, people) * SCALE : BOT_DELAY;
    }
    else if (!member.connected) wait = Math.max(300, AWAY_GRACE - (Date.now() - member.awaySince));
    if (wait === null) return;
    this.timer = setTimeout(() => {
      if (!this.playing || this.state !== state) return;
      const seat = state.turn;
      engine.apply(state, seat, engine.botAction(state, seat));
      this.afterMove();
    }, wait);
  }

  // Games with no turns (Nertz, Speed). Nertz sets each bot's pace itself; Speed bots use botDelay().
  scheduleRealtime() {
    return this.live.botPace ? this.schedulePaced() : this.scheduleClocked();
  }

  // Nertz: every bot runs on its own clock, and people who are away
  // count as stuck so the table never waits on them.
  schedulePaced() {
    const { state } = this;
    const engine = this.live;
    const idle = this.seats.map((id, seat) => { const m = this.members.get(id); return m && !m.bot && !m.connected ? seat : -1; }).filter(seat => seat >= 0);
    if (engine.presence(state, idle)) return this.afterMove();
    const now = Date.now();
    // A fresh round gives every bot a fresh start, so they don't all pounce at once.
    if (this.botRound !== state.round) { this.botRound = state.round; this.botNext = new Map(); }
    let next = null;
    this.seats.forEach((id, seat) => {
      if (!this.members.get(id)?.bot) return;
      if (!this.botNext.has(seat)) this.botNext.set(seat, now + engine.botPace(state, seat, null) * SCALE);
      if (next === null || this.botNext.get(seat) < this.botNext.get(next)) next = seat;
    });
    // With no bot due sooner, still wake for the end of a stall countdown.
    const wake = engine.wakeAt?.(state);
    if (wake && (next === null || wake < this.botNext.get(next))) {
      this.timer = setTimeout(() => { if (this.playing && this.state === state) this.schedule(); }, Math.max(0, wake - now) + 20);
      return;
    }
    if (next === null) return;
    this.timer = setTimeout(() => {
      if (!this.playing || this.state !== state || state.pause) return;
      const action = engine.botAction(state, next);
      try { if (action) engine.apply(state, next, action); }
      catch (error) { if (process.env.DEBUG) console.error('bot move failed', error); }
      this.botNext.set(next, Date.now() + engine.botPace(state, next, action) * SCALE);
      this.afterMove();
    }, Math.max(0, this.botNext.get(next) - now));
  }

  // Speed: bots (and people who stepped away) play on their own clocks.
  // Each bot keeps its next play time across moves, so a fast person can't hold the bots back.
  scheduleClocked() {
    const { state } = this;
    const engine = this.live;
    const now = Date.now();
    this.botClock ||= new Map();
    let next = Infinity;
    this.seats.forEach((id, seat) => {
      const member = this.members.get(id);
      if (!member) return;
      const awayFor = member.connected ? -1 : now - member.awaySince;
      if (!member.bot && awayFor < 0) return;
      if (!member.bot && awayFor < AWAY_GRACE) { next = Math.min(next, now + AWAY_GRACE - awayFor); return; }
      const key = `${this.gameNo}:${seat}`;
      if (!this.botClock.has(key)) this.botClock.set(key, now + engine.botDelay() * SCALE);
      next = Math.min(next, this.botClock.get(key));
    });
    if (next === Infinity) return;
    this.timer = setTimeout(() => {
      if (!this.playing || this.state !== state || state.pause) return;
      const at = Date.now();
      let moved = false;
      for (const [key, when] of this.botClock) {
        const [gameNo, seat] = key.split(':').map(Number);
        if (gameNo !== this.gameNo) { this.botClock.delete(key); continue; }
        const member = this.members.get(this.seats[seat]);
        // Someone who came back plays for themselves again.
        if (member && !member.bot && member.connected) { this.botClock.delete(key); continue; }
        if (when > at + 5 || moved || state.over || state.pause) continue;
        const action = engine.botAction(state, seat);
        this.botClock.set(key, at + engine.botDelay() * SCALE);
        if (!action) continue;
        try { engine.apply(state, seat, action); moved = true; } catch (error) { console.error('bot move failed', error); }
      }
      if (moved) this.afterMove(); else this.schedule();
    }, Math.max(0, next - now));
  }

  lobby() {
    const engine = this.engine;
    return {
      code: this.code,
      hostId: this.hostId,
      gameId: this.gameId,
      // Custom words stay with the host, so nobody else sees the list.
      options: { ...this.options, words: undefined, used: undefined, wordCount: this.options.words?.length || 0 },
      games: Object.values(games).map(g => ({ id: g.id, name: g.name, min: g.minPlayers, max: g.maxPlayers, options: g.options || {}, available: this.available(g) })),
      players: this.players.map(id => this.publicMember(id)),
      // Mid-game, lobby players who didn't get a seat are watching too.
      watchers: [...this.members.values()].filter(m => !m.bot && (!this.players.includes(m.id) || (this.playing && !this.seats.includes(m.id)))).map(m => this.publicMember(m.id)),
      seats: this.seats ? this.seats.map(id => this.publicMember(id)) : null,
      playing: this.playing,
      gameName: engine.name,
      betsOpen: this.betsOpen,
      betCount: this.playing ? this.bets.size : 0,
      tally: Object.entries(this.tally).map(([id, row]) => ({ id, ...row, bot: Boolean(this.members.get(id)?.bot) })).sort((a, b) => b.wins - a.wins || b.points - a.points),
      history: this.history.slice(0, 8).map(({ game, summary, winners, at }) => ({ game, summary, at, winners: winners.map(w => this.members.get(w)?.name || 'Someone') }))
    };
  }

  publicMember(id) {
    const m = this.members.get(id);
    return m ? { id: m.id, name: m.name, emoji: m.emoji, back: m.back, bot: m.bot, connected: m.connected } : { id, name: 'Gone', emoji: '👋', bot: true, connected: false };
  }

  broadcast() {
    const lobby = this.lobby();
    for (const member of this.members.values()) {
      if (member.bot || !member.connected) continue;
      const socket = this.io.sockets.sockets.get(member.socketId);
      if (!socket) continue;
      socket.emit('room', { ...lobby, you: member.id, customWords: member.id === this.hostId ? this.options.words || [] : null, game: this.state ? this.gameFor(member) : null,
        myBet: this.playing ? this.bets.get(member.id) || null : null,
        myBetResults: this.betLog.filter(b => b.id === member.id) });
    }
  }

  gameFor(member) {
    const seat = this.seats.indexOf(member.id);
    const game = { id: this.liveId, gameNo: this.gameNo, seat };
    if (seat >= 0) return { ...game, view: this.live.view(this.state, seat) };
    // Spectators see the game through the player they follow, with nothing they can act on.
    // The table comes from the no-seat view, so no game's turn or call options leak in; only the hand is theirs.
    const watching = this.followSeat(member);
    const view = this.live.view(this.state, -1);
    return { ...game, watching, view: { ...view, hand: this.live.view(this.state, watching).hand ?? null } };
  }

  // Someone suggests an Imposter word for a future round, once per game.
  suggestWord(id, input) {
    const member = this.members.get(id);
    if (!member || member.bot) throw new Error('Join the table first.');
    if (this.liveId !== 'imposter' && this.gameId !== 'imposter') throw new Error('Suggestions are for Imposter.');
    if (this.playing && this.liveId === 'imposter') throw new Error('Suggest a word when this round ends.');
    if (member.suggestedFor === this.gameNo) throw new Error('You already suggested a word this round.');
    const word = clean(input, 30);
    if (!/[\p{L}\p{N}]/u.test(word)) throw new Error('Type a word or short phrase.');
    member.suggestedFor = this.gameNo;
    if (!this.wordIdeas.some(w => w.word.toLowerCase() === word.toLowerCase())) this.wordIdeas.push({ word, by: id });
    wordBank.add(word, member.name);
    return { word };
  }

  emote(id, emoji) {
    if (emoji !== 'GG' && !isEmoji(emoji)) return;
    const now = Date.now();
    const member = this.members.get(id);
    // Spectators get a reaction bar to tap as often as they like, so they wait a lot less between reactions.
    const gap = this.playing && !this.seats?.includes(id) ? 250 : 1500;
    if (!member || now - (member.lastEmote || 0) < gap) return;
    member.lastEmote = now;
    this.io.to(this.code).emit('emote', { from: id, emoji });
  }

  // A player in this game tips another for a bad beat or a good play. The chip bank moves the chips.
  async tip(id, { to, amount, reason }) {
    if (!this.seats?.includes(id)) throw new Error('Only players in this game can tip.');
    if (to === id) throw new Error('You can’t tip yourself.');
    const target = this.members.get(to);
    if (!this.seats.includes(to) || !target || target.bot) throw new Error('You can only tip another person in this game.');
    if (!target.connected) throw new Error(`${target.name} is away right now.`);
    if (!TIP_AMOUNTS.includes(amount) || !TIP_REASONS.includes(reason)) throw new Error('That tip isn’t allowed.');
    const member = this.members.get(id);
    const now = Date.now();
    if (now - (member.lastTip || 0) < 3000) throw new Error('Wait a moment before tipping again.');
    member.lastTip = now;
    if (chips.enabled()) {
      const moved = await chips.tip(member.name, target.name, amount, `tip:${this.gameKey}:${id}:${now}`);
      this.sendBalances({ [chips.nameKey(member.name)]: moved.from, [chips.nameKey(target.name)]: moved.to });
    }
    this.io.to(this.code).emit('tip', { from: id, to, amount, reason });
  }
}

export const findRoom = code => rooms.get(String(code || '').toUpperCase());
export const roomCount = () => rooms.size;
