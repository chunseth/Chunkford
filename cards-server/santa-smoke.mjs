import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io } from 'socket.io-client';
import { attachSanta, draw } from './secret-santa.js';

for (const size of [2, 3, 4, 9, 40]) {
  const names = Array.from({length:size}, (_,i)=>String(i));
  for (let round=0; round<100; round++) {
    const picks = draw(names);
    assert.deepEqual(new Set(picks),new Set(names));
    assert(picks.every((pick,i)=>pick!==names[i]));
  }
}

const http = createServer();
const server = new Server(http);
attachSanta(server);
http.listen(0,'127.0.0.1');
await once(http,'listening');
const clients = [];
const connect = async () => {
  const s = io('http://127.0.0.1:'+http.address().port+'/santa',{forceNew:true});
  clients.push(s);
  await once(s,'connect');
  return s;
};
const timeout = setTimeout(()=>{throw new Error('Lobby test timed out')},12000);
try {
  const [host,guest,late] = await Promise.all([connect(),connect(),connect()]);
  const lobby = once(host,'lobby');
  await host.emitWithAck('enter',{name:'Anna',code:null});
  const [{code,version}] = await lobby;
  assert((await host.emitWithAck('start',version)).error);
  assert((await guest.emitWithAck('enter',{name:'ANNA',code})).error);
  const joined = once(host,'lobby');
  const {ticket} = await guest.emitWithAck('enter',{name:'Ben',code});
  const [group] = await joined;
  assert.equal(group.players.length,2);
  assert(!JSON.stringify(group).includes(ticket));
  assert((await guest.emitWithAck('start',group.version)).error);
  assert((await host.emitWithAck('start',version)).error);
  const away = once(host,'lobby');
  guest.disconnect();
  const [paused] = await away;
  assert((await host.emitWithAck('start',paused.version)).error);
  const back = await connect();
  const resumed = once(host,'lobby');
  await back.emitWithAck('enter',{name:'Ben',code,resume:ticket});
  const [ready] = await resumed;
  const results = Promise.all([once(host,'draw'),once(back,'draw')]);
  assert((await host.emitWithAck('start',ready.version)).ok);
  assert.deepEqual(await results,[['Ben'],['Anna']]);
  assert((await host.emitWithAck('start',ready.version)).error);
  assert((await late.emitWithAck('enter',{name:'Late',code})).error);
  assert((await late.emitWithAck('enter',{name:'Ben',code,resume:ticket})).error);

  const original = await connect();
  const created = once(original,'lobby');
  const {ticket: oldTicket} = await original.emitWithAck('enter',{name:'Host',code:null});
  const [room] = await created;
  assert.match(room.shortCode,/^[A-Z2-9]{4}$/);
  assert.match(room.pin,/^\d{8}$/);
  original.disconnect();
  const friend = await connect();
  const joinedByCode = once(friend,'lobby');
  await friend.emitWithAck('enter',{name:'Friend',code:room.shortCode.toLowerCase()});
  const [guestView] = await joinedByCode;
  assert.equal(guestView.code,room.code);
  assert.equal(guestView.players[0].away,true);
  assert(!('pin' in guestView));
  const returning = await connect();
  assert((await returning.emitWithAck('enter',{code:room.shortCode,pin:'00000000'})).error);
  const recovered = once(returning,'lobby');
  await returning.emitWithAck('enter',{code:room.shortCode,pin:room.pin});
  const [active] = await recovered;
  assert.equal(active.host,true);
  assert.deepEqual(active.players,[{name:'Host',away:false},{name:'Friend',away:false}]);
  assert((await late.emitWithAck('enter',{code:room.code,resume:oldTicket})).error);
  const picks = Promise.all([once(returning,'draw'),once(friend,'draw')]);
  assert((await returning.emitWithAck('start',active.version)).ok);
  assert.deepEqual(await picks,[['Friend'],['Host']]);
  assert((await late.emitWithAck('enter',{name:'Late',code:room.shortCode})).error);
  assert((await late.emitWithAck('enter',{code:room.code,pin:room.pin})).error);

  const mobile = await connect();
  const opening = once(mobile,'lobby');
  const {ticket: mobileTicket} = await mobile.emitWithAck('enter',{name:'Phone',code:null});
  const [other] = await opening;
  mobile.disconnect();
  const reconnected = await connect();
  const restored = once(reconnected,'lobby');
  await reconnected.emitWithAck('enter',{code:other.code,resume:mobileTicket});
  assert.equal((await restored)[0].host,true);
  const closed = once(reconnected,'closed');
  reconnected.emit('leave');
  await closed;
  assert((await late.emitWithAck('enter',{name:'Late',code:other.shortCode})).error);
  console.log('Secret Santa draw and lobby checks passed');
} finally {
  clearTimeout(timeout);
  for (const client of clients) client.disconnect();
  await server.close();
}
