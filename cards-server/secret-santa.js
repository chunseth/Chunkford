import { randomBytes, randomInt } from 'node:crypto';

const rooms = new Map();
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
      code: room.code, version: room.version, players, host: player === room.host, name: player.name
    });
  }
}

function close(room) {
  rooms.delete(room.code);
  clearTimeout(room.timeout);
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
      const { code, resume } = data;
      const name = typeof data.name === 'string' ? data.name.normalize().replace(/\s+/g, ' ').trim() : '';
      if (!name || name.length > 30 || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name))
        return reply({ error: 'Enter a name up to 30 characters.' });
      let lobby = rooms.get(code);
      if (resume) {
        const player = lobby?.players.get(resume);
        if (!player || player.socket) return reply({ error: expired });
        clearTimeout(player.grace);
        player.socket = socket;
        ticket = resume;
      } else {
        if (code === null) {
          if (rooms.size >= 500) return reply({ error: 'Lobbies are full. Try again later.' });
          lobby = { code: key(), players: new Map(), version: 0 };
          lobby.timeout = setTimeout(() => close(lobby), 60 * 60 * 1000);
          rooms.set(lobby.code, lobby);
        }
        if (!lobby) return reply({ error: expired });
        if (lobby.players.size >= limit) return reply({ error: 'This lobby is full.' });
        if ([...lobby.players.values()].some(p => p.name.toLowerCase() === name.toLowerCase()))
          return reply({ error: 'That name is taken. Try adding an initial.' });
        ticket = key();
        const player = { socket, name };
        lobby.players.set(ticket, player);
        lobby.host ??= player;
      }
      room = lobby;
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
      rooms.delete(room.code);
      clearTimeout(room.timeout);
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
      // Only a tab still holding the volatile ticket can recover from a network drop.
      player.grace = setTimeout(() => remove(room, ticket), 60000);
      broadcast(room);
    });
  });
}
