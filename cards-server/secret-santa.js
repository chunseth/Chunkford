import { randomBytes, randomInt } from 'node:crypto';

const rooms = new Map();
const shortCodes = new Map();
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const hostGrace = 10 * 60 * 1000;
const lifetime = 60 * 60 * 1000;
function newCode() {
  let code;
  do {
    code = Array.from({length: 4}, () => alphabet[randomInt(alphabet.length)]).join('');
  } while (shortCodes.has(code));
  return code;
}
const limit = 40;
const key = () => randomBytes(24).toString('base64url');
const expired = 'This lobby has closed. Ask the host for a new link.';

// Rejection sampling keeps every no-self permutation equally likely.
export function draw(names) {
  if (names.length < 2 || new Set(names).size !== names.length) throw new Error('Invalid group');
  const picks = [...names];
  do {
    for (let i = picks.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [picks[i], picks[j]] = [picks[j], picks[i]];
    }
  } while (names.some((name, i) => picks[i] === name));
  return picks;
}

function broadcast(room) {
  const players = [...room.players.values()].map(p => ({ name: p.name, away: !p.socket }));
  room.version++;
  for (const player of room.players.values()) {
    player.socket?.emit('lobby', {
      code: room.code, shortCode: room.shortCode, version: room.version, players,
      host: player === room.host, name: player.name,
      ...(player === room.host && { pin: room.pin })
    });
  }
}

function retire(room) {
  rooms.delete(room.code);
  shortCodes.delete(room.shortCode);
  clearTimeout(room.timeout);
  room.pin = null;
}

function close(room) {
  retire(room);
  for (const player of room.players.values()) {
    clearTimeout(player.grace);
    player.socket?.emit('closed');
  }
  room.players.clear();
}

function remove(room, ticket) {
  const player = room.players.get(ticket);
  if (!player) return;
  if (room.host === player) return close(room);
  clearTimeout(player.grace);
  room.players.delete(ticket);
  broadcast(room);
}

export function attachSanta(io) {
  io.of('/santa').on('connection', socket => {
    let room, ticket;
    const member = () => room?.players.get(ticket)?.socket === socket;

    socket.on('enter', (data, reply) => {
      if (typeof reply !== 'function' || !data || room) return;
      const { code, resume, pin } = data;
      const name = typeof data.name === 'string' ? data.name.normalize().replace(/\s+/g, ' ').trim() : '';
      const short = typeof code === 'string' && /^[a-z0-9]{4}$/i.test(code);
      let lobby = short ? shortCodes.get(code.toUpperCase()) : rooms.get(code);
      if (short && !lobby) return reply({ error: 'No open lobby found. Check the four-character code.' });
      if (pin !== undefined) {
        if (!lobby) return reply({ error: expired });
        const now = Date.now();
        lobby.attempts = lobby.attempts.filter(t => now - t < 60000);
        if (lobby.attempts.length >= 10) return reply({ error: 'Too many PIN attempts. Try again in a minute.' });
        if (pin !== lobby.pin) {
          lobby.attempts.push(now);
          return reply({ error: 'Check your private host PIN.' });
        }
        // A suspended phone may still look online. Revoke its ticket before handing off.
        const host = lobby.host;
        clearTimeout(host.grace);
        const oldSocket = host.socket;
        lobby.players.delete(host.ticket);
        ticket = host.ticket = key();
        host.socket = socket;
        lobby.players = new Map([[ticket, host], ...lobby.players]);
        oldSocket?.emit('replaced');
      } else if (resume) {
        const player = lobby?.players.get(resume);
        if (!player) return reply({ error: expired });
        const oldSocket = player.socket;
        clearTimeout(player.grace);
        player.socket = socket;
        oldSocket?.emit('replaced');
        ticket = resume;
      } else {
        if (!name || name.length > 30 || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name))
          return reply({ error: 'Enter a name up to 30 characters.' });
        if (code === null) {
          if (rooms.size >= 500) return reply({ error: 'Lobbies are full. Try again later.' });
          lobby = { code: key(), shortCode: newCode(), players: new Map(), version: 0,
            pin: String(randomInt(10000000,100000000)), attempts: [] };
          lobby.timeout = setTimeout(() => close(lobby), lifetime);
          rooms.set(lobby.code, lobby);
          shortCodes.set(lobby.shortCode, lobby);
        }
        if (!lobby) return reply({ error: expired });
        if (lobby.players.size >= limit) return reply({ error: 'This lobby is full.' });
        if ([...lobby.players.values()].some(p => p.name.toLowerCase() === name.toLowerCase()))
          return reply({ error: 'That name is taken. Try adding an initial.' });
        ticket = key();
        const player = { socket, name, ticket };
        lobby.players.set(ticket, player);
        lobby.host ??= player;
      }
      room = lobby;
      if (room.host.socket === socket) room.timeout.refresh();
      reply({ ticket });
      broadcast(room);
    });

    socket.on('start', (version, reply) => {
      if (typeof reply !== 'function') return;
      if (!member() || room.host.socket !== socket) return reply({ error: 'Only the host can start.' });
      const players = [...room.players.values()];
      if (version !== room.version) return reply({ error: 'The group changed. Check the names and start again.' });
      if (players.length < 2 || players.some(p => !p.socket))
        return reply({ error: 'Wait for everyone to connect.' });

      const picks = draw(players.map(p => p.name));
      // Retire the link before sending. Only a participant's own socket gets their pick.
      retire(room);
      room.players.clear();
      room.host = null;
      reply({ ok: true });
      players.forEach((player, i) => player.socket.emit('draw', picks[i]));
    });

    socket.on('leave', () => { if (member()) remove(room, ticket); });
    socket.on('disconnect', () => {
      if (!member()) return;
      const player = room.players.get(ticket);
      player.socket = null;
      // Don't let the ordinary one-hour expiry cut short the host's return window.
      const host = room.host === player;
      if (host) room.timeout.refresh();
      player.grace = setTimeout(() => remove(room, ticket), host ? hostGrace : 60000);
      broadcast(room);
    });
  });
}
