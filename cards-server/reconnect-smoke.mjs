import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { io } from 'socket.io-client';

const port = 3997;
const grace = 750; // 15 seconds with TIME_SCALE=0.05.
const server = spawn(process.execPath, ['index.js'], { env: { ...process.env, PORT: port, TIME_SCALE: '0.05', SUPABASE_URL: '', CHIPS_SECRET: '' }, stdio: 'inherit' });
const sockets = [];

async function until(matches, label) {
  const end = Date.now() + 3000;
  while (!matches()) {
    if (Date.now() >= end) throw new Error(`Timed out waiting for ${label}`);
    await wait(15);
  }
}

const call = (socket, event, data = {}) => new Promise((resolve, reject) => {
  socket.timeout(2500).emit(event, data, (error, reply) => {
    if (error || !reply?.ok) reject(error || Object.assign(new Error(reply.error), { code: reply.code }));
    else resolve(reply);
  });
});

function connect(player) {
  const socket = io(`http://localhost:${port}`, { auth: { id: player.id }, forceNew: true, reconnection: false });
  sockets.push(socket);
  player.socket = socket;
  socket.on('room', room => { if (player.socket === socket) player.room = room; });
  return socket;
}

async function table(game, size) {
  const players = Array.from({ length: size }, (_, i) => ({ name: `Player ${i + 1}`, id: `${game}-participant-${i}-0000000000` }));
  for (const player of players) connect(player);
  const { code } = await call(players[0].socket, 'room:create', { profile: { name: players[0].name } });
  for (const player of players.slice(1)) await call(player.socket, 'room:join', { code, profile: { name: player.name } });
  await call(players[0].socket, 'room:game', { gameId: game, options: { rounds: 1 } });
  return { players, code };
}

async function resume(player, code) {
  player.room = null;
  await call(connect(player), 'room:resume', { code });
  await until(() => player.room?.code === code, `${player.name} to resume`);
}

const view = player => player.room?.game?.view;
const seat = player => player.room.game.seat;
const present = (observer, player) => observer.room?.players.find(p => p.id === player.id)?.connected;
const act = (player, action) => call(player.socket, 'game:act', { action });

try {
  await wait(450);
  {
    const { players, code } = await table('yacht', 3);
    const [host, successor, observer] = players;
    const stranger = { id: 'stranger-not-in-room-0000000000' };
    await assert.rejects(call(connect(stranger), 'room:resume', { code }), { code: 'session-gone' });
    host.socket.close();
    await until(() => present(observer, host) === false, 'host disconnect');
    assert.equal(observer.room.hostId, host.id);
    await resume(host, code);
    assert.equal(host.room.hostId, host.id);

    await call(successor.socket, 'host:request');
    await until(() => host.room.hostRequest?.id === successor.id, 'host request');
    successor.socket.close();
    await until(() => present(observer, successor) === false, 'requester disconnect');
    await call(host.socket, 'host:answer', { accept: true, target: successor.id });
    await resume(successor, code);
    assert.equal(successor.room.hostId, successor.id);

    const oldSocket = successor.socket;
    let replaced = false;
    oldSocket.on('room:replaced', () => { replaced = true; });
    await resume(successor, code);
    await until(() => replaced, 'old socket replacement');
    await assert.rejects(call(oldSocket, 'room:start'), /Join a table first/);
    oldSocket.close();
    await call(successor.socket, 'room:resume', { code });
    assert.equal(present(observer, successor), true);
    successor.socket.close();
    await until(() => present(observer, successor) === false, 'successor disconnect');
    assert.equal(observer.room.hostId, successor.id);
    await until(() => observer.room.hostId === host.id, 'host failover after grace');
    await resume(successor, code);
    assert.equal(successor.room.hostId, host.id);
    await call(host.socket, 'room:start');
    await until(() => players.every(p => view(p)?.toRoll), 'first Yacht turn');

    const current = players.find(p => seat(p) === view(observer).turn);
    const witness = players.find(p => p !== current);
    const gameNo = current.room.game.gameNo;
    const originalSeat = seat(current);
    const originalRoll = view(witness).rollNo;
    current.socket.close();
    await until(() => present(witness, current) === false, 'current player disconnect');
    await wait(grace / 3);
    assert.equal(view(witness).rollNo, originalRoll);
    await resume(current, code);
    await wait(grace);
    assert.equal(current.room.game.gameNo, gameNo);
    assert.equal(seat(current), originalSeat);
    assert.equal(view(witness).rollNo, originalRoll, 'the canceled bot must not roll after a return');
    await act(current, { type: 'roll', hold: [] });
    await until(() => view(witness).rollNo > originalRoll, 'player roll');

    const roll = view(witness).rollNo;
    current.socket.close();
    await until(() => present(witness, current) === false, 'second disconnect');
    await wait(grace / 3);
    assert.equal(view(witness).rollNo, roll);
    await until(() => view(witness).rollNo > roll || view(witness).turn !== originalSeat, 'bot taking over after grace');
    await resume(current, code);
    assert.equal(seat(current), originalSeat);
  }

  {
    const { players, code } = await table('chunknames', 6);
    const [host] = players;
    await call(host.socket, 'room:start');
    await until(() => players.every(p => view(p)?.phase === 'clue'), 'Chunknames deal');
    const giver = players.find(p => view(p).canClue);
    await act(giver, { type: 'clue', word: 'zzclue', count: 2 });
    await until(() => players.every(p => view(p)?.phase === 'guess'), 'Chunknames guessing');
    const lead = players.find(p => seat(p) === view(giver).turn);
    const teammate = players.find(p => p !== lead && view(p).canGuess);
    lead.socket.close();
    await until(() => view(giver).turn === seat(teammate), 'connected teammate to lead guesses');
    await wait(grace + 100);
    assert.equal(view(giver).guessed, 0, 'a bot must not guess while a teammate is connected');
    const own = view(giver).key.flatMap((owner, i) => owner === view(giver).myTeam ? [i] : []);
    await act(teammate, { type: 'guess', index: own[0] });
    await resume(lead, code);
    assert.equal(view(lead).guessesLeft, 1);
    await act(lead, { type: 'guess', index: own[1] });
    await until(() => view(giver).phase === 'clue', 'next Chunknames turn');
  }

  {
    const { players, code } = await table('imposter', 4);
    const [host] = players;
    await call(host.socket, 'room:start');
    await until(() => players.every(p => view(p)?.phase === 'clue'), 'Imposter deal');
    const first = players.find(p => seat(p) === view(host).turn);
    const witness = players.find(p => p !== first);
    first.socket.close();
    await until(() => present(witness, first) === false, 'Imposter clue giver disconnect');
    await resume(first, code);
    for (let i = 0; i < players.length; i++) {
      const active = players.find(p => seat(p) === view(host).turn);
      await act(active, { type: 'clue', word: `zzclue${i}` });
      await until(() => view(host).clues.flat().length === i + 1, 'accepted clue');
    }
    const away = players.find(p => p !== first && p !== host);
    away.socket.close();
    await until(() => present(host, away) === false, 'Imposter voter disconnect');
    await wait(grace / 3);
    assert.equal(view(host).voted[seat(away)], false);
    await until(() => view(host).voted[seat(away)], 'away voter covered independently');
    assert.equal(view(host).voted[seat(first)], false, 'a connected voter still has their own vote');
    await resume(away, code);
    assert.equal(view(away).canVote, true);
  }
  console.log('reconnect smoke ok: host handoff, Yacht turns, Chunknames teammates, and Imposter clues and voting');
} finally {
  for (const socket of sockets) socket.close();
  server.kill();
}
