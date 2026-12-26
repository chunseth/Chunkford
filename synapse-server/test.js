import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {io} from 'socket.io-client'
import {score} from '../synapse/rules.mjs'

test('digits are positional and tile order is irrelevant',()=>{
  assert.equal(score({kind:'digits',target:[1,2,1]},[1,1,2]),1)
  assert.equal(score({kind:'tiles',target:[4,0,2]},[2,4,0]),3)
})
test('live matches and leaderboard',{timeout:60000},async t=>{
  const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0',DB_PATH:':memory:'}})
  t.after(()=>server.kill())
  const [banner]=await once(server.stdout,'data')
  const url='http://127.0.0.1:'+String(banner).trim().split(' ').pop()
  const clients=await Promise.all([0,1,2].map(async i=>{
    const s=io(url,{auth:{token:crypto.randomUUID()}})
    t.after(()=>s.close())
    const [profile]=await once(s,'profile')
    s.player=profile.name
    let task
    s.on('study',d=>{task=d.task})
    s.on('recall',({round})=>{
      s.emit('answer',{round,input:task.target.slice(0,task.size-i)})
      s.emit('answer',{round,input:task.target})
    })
    return s
  }))
  for(const mode of ['duel','royale']){
    const group=clients.slice(0,mode==='duel'?2:3)
    const finished=once(group[0],'finished')
    for(const s of group)s.emit('join',mode)
    const [{results}]=await finished
    assert.deepEqual(results.map(x=>x.name),group.map(s=>s.player))
    assert.equal(results[0].rating,1016)
    const leaders=once(group[0],'leaders')
    group[0].emit('board',mode)
    assert.equal((await leaders)[0].rows.length,group.length)
  }
  const ended=once(clients[0],'finished')
  clients[0].emit('join','duel')
  clients[1].emit('join','duel')
  await once(clients[1],'ready')
  clients[1].close()
  assert.equal((await ended)[0].results[0].name,clients[0].player)
})
