import { randomInt } from 'node:crypto';
import { games } from './games/index.js';
import * as chips from './chips.js';
import * as wordBank from './imposter-bank.js';

// Up to 20 people can sit in a room's lobby. Games that seat fewer take the first ones in lobby order; the rest watch.
const MAX_PLAYERS = 20;
export const TIP_AMOUNTS = [5, 10, 25];
export const TIP_REASONS = ['bad-beat', 'good-play'];
// TIME_SCALE lets tests run bots and pauses faster.
const SCALE = Number(process.env.TIME_SCALE) || 1;
const BOT_DELAY = 750 * SCALE;
const AWAY_GRACE = 15000 * SCALE;
const awayRemaining = (member, now = Date.now()) => Math.max(0, AWAY_GRACE - (now - member.awaySince));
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
    this.timers = new Map();
    this.botCount = 0;
    // Someone asking the host to hand over hosting: { id }.
    this.hostRequest = null;
    // Imposter words people suggested at this table that haven't been dealt yet: [{ word, by }].
    this.wordIdeas = [];
    rooms.set(this.code, this);
  }

  get engine() { return games[this.gameId]; }
  // The game on the table, which can differ from the one picked for next time.
  get live() { return games[this.liveId]; }
  get playing() { return Boolean(this.state && !this.state.over); }
  // The most people a game takes in one room. Games that split into tables (like Spades) take more than one table holds.
  static roomMax(engine) { return engine.roomMax ?? engine.maxPlayers; }

  // Each table being played: its member ids in seat order and its own game state.
  // Most games are one table; Spades and Oh Hell split a big room into several (see tableSizes).
  get tables() {
    if (!this.state) return [];
    return this.state.split || [{ ids: this.seats, state: this.state }];
  }

  // The table and seat at it of a member, or null when they aren't playing.
  placeOf(id) {
    const tables = this.tables;
    for (let t = 0; t < tables.length; t++) {
      const seat = tables[t].ids.indexOf(id);
      if (seat >= 0) return { t, seat, table: tables[t] };
    }
    return null;
  }

  nameTaken(name, id) {
    const wanted = name.toLowerCase();
    return [...this.members.values()].some(m => m.id !== id && m.name.toLowerCase() === wanted && (m.bot ? this.players.includes(m.id) : true));
  }

  join(socket, id, profile) {
    const known = this.members.get(id);
    if (known?.bot) throw new Error('That seat belongs to a bot.');
    if (profile === undefined && known?.connected && known.socketId === socket.id) {
      this.sendRoom(known, socket, this.lobby());
      return known;
    }
    const details = profile === undefined && known ? known : cleanProfile(profile);
    if (this.nameTaken(details.name, id)) {
      const error = new Error(`Someone at this table is already called ${details.name}. Pick another name.`);
      error.code = 'name-taken';
      throw error;
    }
    const changedConnection = !known?.connected || known.socketId !== socket.id;
    if (known?.connected && changedConnection) {
      const previous = this.io.sockets.sockets.get(known.socketId);
      previous?.leave(this.code);
      previous?.emit('room:replaced', { code: this.code });
    }
    const member = known || { id, bot: false };
    Object.assign(member, details, { socketId: socket.id, connected: true, awaySince: null });
    this.members.set(id, member);
    if (!known && !this.playing && this.players.length < MAX_PLAYERS) this.players.push(id);
    this.updateHost();
    socket.join(this.code);
    clearTimeout(this.expiry);
    this.broadcast();
    if (changedConnection) this.scheduleSeat(id);
    return member;
  }

  disconnect(id, socketId, leaving = false) {
    const member = this.members.get(id);
    if (!member?.connected || member.socketId !== socketId) return;
    member.connected = false;
    member.awaySince = Date.now() - (leaving ? AWAY_GRACE : 0);
    this.updateHost();
    if (![...this.members.values()].some(m => !m.bot && m.connected)) {
      clearTimeout(this.expiry);
      this.expiry = setTimeout(() => this.close(), EMPTY_ROOM_TTL);
    }
    this.broadcast();
    this.scheduleSeat(id);
  }

  updateHost() {
    clearTimeout(this.hostTimer);
    const host = this.members.get(this.hostId);
    if (host?.connected) return;
    const wait = host ? awayRemaining(host) : 0;
    if (wait > 0) {
      this.hostTimer = setTimeout(() => { this.updateHost(); this.broadcast(); }, wait);
      return;
    }
    const next = [...this.members.values()].find(m => !m.bot && m.connected);
    if (!next) return;
    this.hostId = next.id;
    this.hostRequest = null;
  }

  leave(id, socketId) {
    if (this.members.get(id)?.socketId !== socketId) return;
    if (this.hostRequest?.id === id) this.hostRequest = null;
    // Seated players keep their seat mid-game (a bot plays it); anyone watching can go.
    if (!this.playing || !this.seats?.includes(id)) this.players = this.players.filter(p => p !== id);
    this.disconnect(id, socketId, true);
    if (!this.playing) this.members.delete(id);
    this.broadcast();
  }

  close() {
    for (const timer of this.timers.values()) clearTimeout(timer);
    clearTimeout(this.timer);
    clearTimeout(this.hostTimer);
    clearTimeout(this.expiry);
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
  // seats, and players past the game's limit (or its tables' limit) watch it (see start).
  available(engine) {
    return this.players.length <= Room.roomMax(engine);
  }


  // Anyone can sit out the next game to free their seat, or take a seat again. The game in progress isn't affected.
  sitOut(id, on) {
    const member = this.members.get(id);
    if (!member || member.bot) throw new Error('Join the table first.');
    member.sitOut = Boolean(on);
    if (member.sitOut) this.players = this.players.filter(p => p !== id);
    else if (!this.players.includes(id)) {
      if (this.players.length >= MAX_PLAYERS) throw new Error(`The lobby is full at ${MAX_PLAYERS}. Watch this one.`);
      this.players.push(id);
    }
    this.broadcast();
  }

  // Anyone can ask to be host; the host gets a prompt to hand it over.
  requestHost(id) {
    const member = this.members.get(id);
    if (!member || member.bot) throw new Error('Join the table first.');
    if (id === this.hostId) throw new Error('You’re already the host.');
    this.hostRequest = { id };
    this.broadcast();
  }

  answerHost(id, accept, target) {
    if (id !== this.hostId) throw new Error('Only the host can do that.');
    const request = this.hostRequest;
    if (target && target !== request?.id) throw new Error('That request has changed. Check who is asking to host.');
    this.hostRequest = null;
    if (accept && request) {
      const next = this.members.get(request.id);
      if (!next || (!next.connected && !awayRemaining(next))) {
        this.broadcast();
        throw new Error('That player is away. They can ask again when they return.');
      }
      this.hostId = next.id;
      this.updateHost();
    }
    this.broadcast();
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
    // Bring everyone who is here, not seated and not sitting out into the lobby list first.
    for (const member of this.members.values()) {
      if (!member.bot && member.connected && !member.sitOut && !this.players.includes(member.id) && this.players.length < MAX_PLAYERS) this.players.push(member.id);
    }
    const max = Room.roomMax(engine);
    // Bots give up their seats first; if people still outnumber the seats, the first ones in the lobby play and the rest watch.
    while (this.players.length > max) {
      const bot = [...this.players].reverse().find(p => this.members.get(p).bot);
      if (!bot) break;
      this.players = this.players.filter(p => p !== bot);
      this.members.delete(bot);
    }
    const playing = this.players.slice(0, max);
    const want = Math.max(engine.minPlayers, engine.seatsFor?.(playing.length) ?? 0);
    while (playing.length < want) { this.addBotUnchecked(); playing.push(this.players.at(-1)); }
    this.seats = playing;
    this.liveId = this.gameId;
    // Games where everyone moves at once (Chunkergories, Chuggle) need to know which seats bots play.
    const botFlags = this.seats.map(id => Boolean(this.members.get(id)?.bot));
    const bots = botFlags.map((bot, seat) => (bot ? seat : -1)).filter(seat => seat >= 0);
    // Games that care who is a person (Chunknames gives the guessing turn to one) get their seats.
    const people = botFlags.map((bot, seat) => (bot ? -1 : seat)).filter(seat => seat >= 0);
    const sizes = engine.tableSizes?.(this.seats.length) || [this.seats.length];
    if (sizes.length > 1) {
      // A big room splits into tables in lobby order, so the host's seating decides who sits together.
      let at = 0;
      const tables = sizes.map(size => {
        const ids = this.seats.slice(at, at += size);
        return { ids, state: engine.setup(ids.length, this.options) };
      });
      this.state = { split: tables, over: false };
    } else if (engine.id === 'imposter') {
      const seatOfName = name => this.seats.findIndex(id => chips.nameKey(this.members.get(id)?.name) === chips.nameKey(name));
      this.state = engine.setup(this.seats.length, { ...this.options, people }, { bots: botFlags,
        ideas: this.wordIdeas.map(w => ({ word: w.word, seat: this.seats.indexOf(w.by) })),
        library: wordBank.saved().map(w => ({ word: w.word, seat: seatOfName(w.by) })) });
    } else {
      this.state = engine.setup(this.seats.length, { ...this.options, people }, { bots });
    }
    if (this.state.dealt?.fresh) this.wordIdeas = this.wordIdeas.filter(w => w.word !== this.state.dealt.word);
    for (const member of this.members.values()) { member.follow = null; member.watchTable = null; }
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

  // Someone can watch when they aren't seated, or when their own table has finished and others play on.
  watcher(id) {
    const place = this.placeOf(id);
    return !place || (this.tables.length > 1 && place.table.state.over);
  }

  // A spectator picks which seated player to follow. Their hand is shown read-only.
  follow(id, target) {
    if (!this.playing) throw new Error('No game is running.');
    if (!this.watcher(id)) throw new Error("You're playing in this game.");
    const member = this.members.get(id);
    const place = this.placeOf(target);
    if (!member || !place) throw new Error('Pick a player at the table.');
    member.follow = target;
    member.watchTable = place.t;
    this.broadcast();
  }

  // A spectator moves to another table. They follow its first person until they pick someone.
  watchTable(id, table) {
    if (!this.playing) throw new Error('No game is running.');
    if (!this.watcher(id)) throw new Error("You're playing in this game.");
    const member = this.members.get(id);
    if (!member || !Number.isInteger(table) || !this.tables[table]) throw new Error('Pick a table.');
    member.watchTable = table;
    member.follow = null;
    this.broadcast();
  }

  // The table a watcher sees: the one they picked, else their own finished table, else the first one with a person, else table 0.
  watchedTable(member) {
    const tables = this.tables;
    if (tables[member.watchTable]) return member.watchTable;
    const own = this.placeOf(member.id);
    if (own) return own.t;
    return Math.max(0, tables.findIndex(t => t.ids.some(p => !this.members.get(p)?.bot)));
  }

  // The seat a spectator follows at that table: their pick if it's still there, else the first person, else seat 0.
  followSeat(member, t = this.watchedTable(member)) {
    const ids = this.tables[t].ids;
    const picked = ids.indexOf(member.follow);
    if (picked >= 0) return picked;
    const person = ids.findIndex(p => !this.members.get(p)?.bot);
    return Math.max(0, person);
  }

  tableBetsOpen(table) {
    return !table.state.over && (BETS_OPEN[this.liveId]?.(table.state) ?? true);
  }

  get betsOpen() {
    return this.playing && this.tables.some(table => this.tableBetsOpen(table));
  }

  async bet(id, target, stake) {
    if (!this.playing) throw new Error('No game is running.');
    if (this.seats.includes(id)) throw new Error('Players can’t bet on their own game.');
    if (!this.seats.includes(target)) throw new Error('Pick a player at the table.');
    if (this.bets.has(id)) throw new Error('You already have a bet on this game.');
    if (!this.tableBetsOpen(this.placeOf(target).table)) throw new Error(this.tables.length > 1 ? 'Bets are closed. That table is nearly done.' : 'Bets are closed. This game is nearly over.');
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
    const place = this.placeOf(id);
    if (!place) throw new Error("You're watching this game.");
    const out = this.live.apply(place.table.state, place.seat, action ?? {});
    this.afterMove(place.t);
    return out;
  }

  // After a move at one table, only that table's timer restarts, so a busy table never holds up bots at another.
  afterMove(t) {
    if (this.state.split && this.state.split.every(table => table.state.over)) this.combineResults();
    if (this.state.over) this.finish();
    this.broadcast();
    if (t === undefined) this.schedule();
    else this.scheduleTable(t);
  }

  // When every table is done, the room's result covers everyone: each table's winners win.
  combineResults() {
    const tables = this.state.split;
    const result = { winners: [], points: [], stats: [], summary: 'won their tables' };
    for (const table of tables) {
      const r = table.state.result;
      table.ids.forEach((id, seat) => {
        const global = this.seats.indexOf(id);
        result.points[global] = r.points[seat];
        result.stats[global] = { ...r.stats[seat], table: tables.indexOf(table) + 1 };
        if (r.winners.includes(seat)) result.winners.push(global);
      });
    }
    result.winners.sort((a, b) => a - b);
    this.state.result = result;
    this.state.over = true;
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
  scheduleSeat(id) {
    const place = this.placeOf(id);
    if (place) this.scheduleTable(place.t);
  }

  schedule() {
    clearTimeout(this.timer);
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    if (!this.playing) return;
    this.tables.forEach((_, t) => this.scheduleTable(t));
  }

  // Each table runs on its own timer, so tables play at the same time.
  scheduleTable(t) {
    clearTimeout(this.timers.get(t));
    this.timers.delete(t);
    if (!this.playing) return;
    const table = this.tables[t];
    if (!table || table.state.over) return;
    const { state, ids } = table;
    const engine = this.live;
    if (engine.realtime) clearTimeout(this.timer);
    const current = () => this.playing && this.tables[t]?.state === state;
    const later = (fn, wait) => this.timers.set(t, setTimeout(fn, wait));
    if (state.pause) {
      const now = Date.now();
      state.pause.at ||= now;
      let wait = Math.max(0, state.pause.ms * SCALE - (now - state.pause.at));
      let act = () => engine.advance(state);
      if (state.pause.window) {
        // An open claim: bots may call, and the window closes early once every person has let it go.
        const seatOf = id => ids.indexOf(id);
        const people = ids.filter(id => { const m = this.members.get(id); return m && !m.bot && m.connected; }).map(seatOf);
        const waiting = people.filter(seat => seat !== state.claim?.seat && !state.allowed?.includes(seat));
        if (!waiting.length) wait = Math.min(wait, 400 * SCALE);
        state.pause.botCall ??= engine.botCall?.(state, ids.map((id, seat) => (this.members.get(id)?.bot ? seat : -1)).filter(seat => seat >= 0)) || false;
        const call = state.pause.botCall;
        if (call && call.delay * SCALE - (now - state.pause.at) < wait) {
          wait = Math.max(0, call.delay * SCALE - (now - state.pause.at));
          act = () => engine.apply(state, call.seat, { type: 'call' });
        }
      }
      // Bots in a game with no turns get a fresh reaction time once the pause ends.
      if (engine.realtime) this.botClock?.clear();
      later(() => {
        if (!current()) return;
        try { act(); } catch (error) { console.error('pause step failed', error); engine.advance(state); }
        this.afterMove(t);
      }, wait);
      return;
    }
    // Games with no turns (Nertz, Speed) never split into tables, so they run on the room's own timer.
    if (engine.realtime) return this.scheduleRealtime();
    const candidates = engine.botSeats?.(state) ?? [state.turn];
    // A game can speed up bots nobody is watching, like Bunco tables with no people at them.
    const people = engine.botDelay ? ids.flatMap((id, seat) => this.members.get(id)?.bot ? [] : [seat]) : [];
    let next = null;
    const now = Date.now();
    for (const seat of candidates) {
      const member = this.members.get(ids[seat]);
      if (!member || (!member.bot && member.connected)) continue;
      const wait = member.bot ? (engine.botDelay ? engine.botDelay(state, people) * SCALE : BOT_DELAY)
        : Math.max(Math.min(BOT_DELAY, 300), awayRemaining(member, now));
      if (!next || wait < next.wait) next = { seat, member, wait };
    }
    if (!next) return;
    later(() => {
      if (!current() || state.pause) return;
      const { seat, member } = next;
      if (!member.bot && (member.connected || awayRemaining(member))) return this.scheduleTable(t);
      try {
        const action = engine.botAction(state, seat);
        if (!action) return this.scheduleTable(t);
        engine.apply(state, seat, action);
      } catch (error) {
        console.error('bot move failed', error);
        return this.scheduleTable(t);
      }
      this.afterMove(t);
    }, next.wait);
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
      const key = `${this.gameNo}:${seat}`;
      if (!member.bot && member.connected) { this.botClock.delete(key); return; }
      const grace = !member.bot && awayRemaining(member, now);
      if (grace) { next = Math.min(next, now + grace); return; }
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
        if (member && !member.bot && (member.connected || awayRemaining(member, at))) { this.botClock.delete(key); continue; }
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
      hostRequest: this.hostRequest && this.members.has(this.hostRequest.id) ? this.publicMember(this.hostRequest.id) : null,
      gameId: this.gameId,
      // Custom words stay with the host, so nobody else sees the list.
      options: { ...this.options, words: undefined, used: undefined, wordCount: this.options.words?.length || 0 },
      games: Object.values(games).map(g => ({ id: g.id, name: g.name, min: g.minPlayers, max: Room.roomMax(g), tableMax: g.roomMax ? g.maxPlayers : null, options: g.options || {}, available: this.available(g) })),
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
    return m ? { id: m.id, name: m.name, emoji: m.emoji, back: m.back, bot: m.bot, connected: m.connected, sitOut: Boolean(m.sitOut) } : { id, name: 'Gone', emoji: '👋', bot: true, connected: false };
  }

  broadcast() {
    if (this.playing && this.live.syncTurn) {
      for (const { state, ids } of this.tables) {
        this.live.syncTurn(state, seat => {
          const member = this.members.get(ids[seat]);
          return member?.connected && !member.bot;
        });
      }
    }
    const lobby = this.lobby();
    for (const member of this.members.values()) {
      if (member.bot || !member.connected) continue;
      const socket = this.io.sockets.sockets.get(member.socketId);
      if (socket) this.sendRoom(member, socket, lobby);
    }
  }

  sendRoom(member, socket, lobby) {
    const game = this.state ? this.gameFor(member) : null;
    // Seat numbers in the game view line up with the table this member sees.
    const seats = game?.tables ? this.tables[game.table].ids.map(id => this.publicMember(id)) : lobby.seats;
    socket.emit('room', { ...lobby, seats, you: member.id, customWords: member.id === this.hostId ? this.options.words || [] : null, game,
      myBet: this.playing ? this.bets.get(member.id) || null : null,
      myBetResults: this.betLog.filter(b => b.id === member.id) });
  }

  gameFor(member) {
    const game = { id: this.liveId, gameNo: this.gameNo, seat: -1 };
    const all = this.tables;
    if (all.length > 1) {
      // Every table, for the switcher: who sits there and whether it's still playing.
      game.tables = all.map(table => ({ players: table.ids.map(id => this.publicMember(id)), over: table.state.over }));
      game.over = this.state.over;
    }
    const place = this.placeOf(member.id);
    const t = this.watchedTable(member);
    // Players see their own table, and so does someone whose table finished until they pick another one.
    if (place && (!this.watcher(member.id) || t === place.t)) return { ...game, table: place.t, seat: place.seat, view: this.live.view(place.table.state, place.seat) };
    // Spectators see the game through the player they follow, with nothing they can act on.
    // The table comes from the no-seat view, so no game's turn or call options leak in; only the hand is theirs.
    const { state } = all[t];
    const watching = this.followSeat(member, t);
    const view = this.live.view(state, -1);
    return { ...game, table: t, ...(place ? { myTable: place.t } : {}), watching, view: { ...view, hand: this.live.view(state, watching).hand ?? null } };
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
