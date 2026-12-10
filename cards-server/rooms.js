import { randomInt } from 'node:crypto';
import { games } from './games/index.js';

const MAX_PLAYERS = 16;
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
    this.timer = null;
    this.botCount = 0;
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
    this.fitGame();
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
    if (!this.playing) this.players = this.players.filter(p => p !== id);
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
    if (!this.available(games[gameId])) throw new Error(`${games[gameId].name} seats ${games[gameId].maxPlayers}. Remove a player or bot first.`);
    this.gameId = gameId;
    const targets = games[gameId].options?.target;
    if (targets && targets.includes(Number(options.target))) this.options.target = Number(options.target);
    this.broadcast();
  }

  addBot(id) {
    this.requireHost(id);
    if (this.players.length >= MAX_PLAYERS) throw new Error('The table is full.');
    const name = BOT_NAMES.find(n => !this.nameTaken(n, null)) || `Bot ${++this.botCount}`;
    const bot = { id: `bot-${++this.botCount}-${Date.now()}`, bot: true, name, emoji: '🤖', back: 'blue', connected: true };
    this.members.set(bot.id, bot);
    this.players.push(bot.id);
    this.fitGame();
    this.broadcast();
  }

  // A game is open when everyone in the lobby fits at its table; bots fill any empty seats.
  available(engine) {
    return this.players.length <= engine.maxPlayers;
  }

  // If the lobby outgrew the picked game, switch to one that still fits.
  fitGame() {
    if (this.playing || this.available(this.engine)) return;
    const fit = Object.values(games).find(g => this.available(g));
    if (fit) this.gameId = fit.id;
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
    // Bring everyone who is here and not seated into the lobby list first.
    for (const member of this.members.values()) {
      if (!member.bot && member.connected && !this.players.includes(member.id) && this.players.length < MAX_PLAYERS) this.players.push(member.id);
    }
    const humans = this.players.filter(p => !this.members.get(p).bot);
    if (humans.length > engine.maxPlayers) throw new Error(`${engine.name} seats ${engine.maxPlayers}. Have someone sit out or pick another game.`);
    while (this.players.length > engine.maxPlayers) {
      const bot = [...this.players].reverse().find(p => this.members.get(p).bot);
      this.players = this.players.filter(p => p !== bot);
      this.members.delete(bot);
    }
    const want = Math.max(engine.minPlayers, engine.seatsFor?.(this.players.length) ?? 0);
    while (this.players.length < want) this.addBotUnchecked();
    this.seats = this.players.slice();
    this.liveId = this.gameId;
    this.state = engine.setup(this.seats.length, this.options);
    this.gameNo = (this.gameNo || 0) + 1;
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

  act(id, action) {
    if (!this.playing) throw new Error('No game is running.');
    const seat = this.seats.indexOf(id);
    if (seat < 0) throw new Error("You're watching this game.");
    this.live.apply(this.state, seat, action ?? {});
    this.afterMove();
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
    this.io.to(this.code).emit('result', { ...entry, humans });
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
      this.timer = setTimeout(() => {
        if (!this.playing || this.state !== state) return;
        try { act(); } catch (error) { console.error('pause step failed', error); engine.advance(state); }
        this.afterMove();
      }, wait);
      return;
    }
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

  lobby() {
    const engine = this.engine;
    return {
      code: this.code,
      hostId: this.hostId,
      gameId: this.gameId,
      options: this.options,
      games: Object.values(games).map(g => ({ id: g.id, name: g.name, min: g.minPlayers, max: g.maxPlayers, options: g.options || {}, available: this.available(g) })),
      players: this.players.map(id => this.publicMember(id)),
      watchers: [...this.members.values()].filter(m => !m.bot && !this.players.includes(m.id)).map(m => this.publicMember(m.id)),
      seats: this.seats ? this.seats.map(id => this.publicMember(id)) : null,
      playing: this.playing,
      gameName: engine.name,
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
      const seat = this.seats ? this.seats.indexOf(member.id) : -1;
      socket.emit('room', {
        ...lobby,
        you: member.id,
        game: this.state ? { id: this.liveId, gameNo: this.gameNo, seat, view: this.live.view(this.state, seat) } : null
      });
    }
  }

  emote(id, emoji) {
    if (emoji !== 'GG' && !isEmoji(emoji)) return;
    const now = Date.now();
    const member = this.members.get(id);
    if (!member || now - (member.lastEmote || 0) < 1500) return;
    member.lastEmote = now;
    this.io.to(this.code).emit('emote', { from: id, emoji });
  }

  // A player in this game tips another for a bad beat or a good play. Chips live in each
  // browser, so the server only checks the tip and passes it on; the browsers move the chips.
  tip(id, { to, amount, reason }) {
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
    this.io.to(this.code).emit('tip', { from: id, to, amount, reason });
  }
}

export const findRoom = code => rooms.get(String(code || '').toUpperCase());
export const roomCount = () => rooms.size;
