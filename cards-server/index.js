import { attachSanta } from './secret-santa.js';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { Room, findRoom, roomCount } from './rooms.js';
import * as wordBank from './imposter-bank.js';

const port = Number(process.env.PORT) || 3002;
const origins = (process.env.ALLOWED_ORIGINS || 'https://chunkford.us,https://www.chunkford.us,http://localhost:3000,http://localhost:5173,http://127.0.0.1:8080,http://localhost:8080').split(',');

const http = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, rooms: roomCount() }));
  }
  res.writeHead(404).end();
});
// Vercel preview deploys of this site get their own *.vercel.app hosts.
const preview = /^https:\/\/chunkford[a-z0-9-]*\.vercel\.app$/;
const io = new Server(http, { cors: { origin: (origin, done) => done(null, !origin || origins.includes(origin) || preview.test(origin)) } });

attachSanta(io);

io.on('connection', socket => {
  const id = String(socket.handshake.auth?.id || '').slice(0, 64);
  if (id.length < 16) return socket.disconnect(true);
  let room = null;

  // Handlers can return a value or a promise (bets and tips wait on the chip bank).
  const handle = (event, fn) => socket.on(event, async (payload, reply) => {
    const respond = typeof reply === 'function' ? reply : () => {};
    try { respond({ ok: true, ...((await fn(payload || {})) || {}) }); }
    catch (error) {
      if (!(error instanceof Error) || process.env.DEBUG) console.error(error);
      respond({ ok: false, error: error.message, code: error.code });
    }
  });

  const enter = found => {
    if (room && room !== found) {
      room.leave(id, socket.id);
      socket.leave(room.code);
    }
    room = found;
    return { code: room.code };
  };
  const find = code => {
    const found = findRoom(code);
    if (!found) throw Object.assign(new Error('That table is no longer open. Join another table or start a new one.'), { code: 'room-gone' });
    return found;
  };
  handle('room:create', ({ profile }) => {
    const created = new Room(io, { id });
    created.join(socket, id, profile);
    return enter(created);
  });
  handle('room:join', ({ code, profile }) => {
    const found = find(code);
    found.join(socket, id, profile);
    return enter(found);
  });
  handle('room:resume', ({ code }) => {
    const found = find(code);
    if (!found.members.has(id)) throw Object.assign(new Error('Your seat is no longer saved at that table. Join again with the table code.'), { code: 'session-gone' });
    found.join(socket, id);
    return enter(found);
  });
  const inRoom = fn => payload => {
    if (!room || room.members.get(id)?.socketId !== socket.id) throw new Error('Join a table first.');
    return fn(payload);
  };
  handle('room:leave', inRoom(() => { room.leave(id, socket.id); socket.leave(room.code); room = null; }));
  handle('room:game', inRoom(({ gameId, options }) => room.setGame(id, gameId, options)));
  handle('room:bot', inRoom(() => room.addBot(id)));
  handle('room:remove', inRoom(({ target }) => room.removePlayer(id, target)));
  handle('room:move', inRoom(({ target, direction }) => room.movePlayer(id, target, direction)));
  handle('room:start', inRoom(() => room.start(id)));
  handle('room:follow', inRoom(({ target }) => room.follow(id, target)));
  handle('room:sit-out', inRoom(({ on }) => room.sitOut(id, on)));
  handle('host:request', inRoom(() => room.requestHost(id)));
  handle('host:answer', inRoom(({ accept, target }) => room.answerHost(id, accept, target)));
  handle('room:table', inRoom(({ table }) => room.watchTable(id, table)));
  handle('bet:place', inRoom(({ target, stake }) => room.bet(id, target, stake)));
  handle('game:act', inRoom(({ action }) => room.act(id, action)));
  handle('emote', inRoom(({ emoji }) => room.emote(id, emoji)));
  handle('tip', inRoom(payload => room.tip(id, payload || {})));
  handle('imposter:suggest', inRoom(({ word }) => room.suggestWord(id, word)));
  socket.on('disconnect', () => room?.disconnect(id, socket.id));
});

http.listen(port, () => console.log(`Card room server on :${port}`));
wordBank.load();
