import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {DatabaseSync} from 'node:sqlite'
import {createHash, randomInt} from 'node:crypto'
import {Server} from 'socket.io'
import {puzzle,score} from '../synapse/rules.mjs'

const types = {html:'text/html',css:'text/css',mjs:'text/javascript',svg:'image/svg+xml',woff2:'font/woff2'}
const web = createServer(async (req,res)=>{
  const path = req.url.split('?')[0]
  if(path==='/health') return res.writeHead(200).end('ok')
  if (['/','/synapse'].includes(path)) return res.writeHead(302,{Location:'/synapse/'}).end()
  const file = path === '/synapse/' ? 'index.html' : path.match(/^\/synapse\/([\w-]+\.\w+)$/)?.[1]
  const mime = types[file?.split('.').pop()]
  if(file && mime) {
    try {
      const body = await readFile(new URL('../synapse/'+file,import.meta.url))
      return res.writeHead(200,{'Content-Type':mime}).end(body)
    } catch {}
  }
  res.writeHead(404).end()
})
const io = new Server(web,{cors:{origin:process.env.SITE_ORIGIN?.split(',') || ['https://www.chunkford.us','https://chunkford.us']},maxHttpBufferSize:4096})
const db = new DatabaseSync(process.env.DB_PATH || 'players.sqlite')
db.exec(`CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE,
  duel INTEGER DEFAULT 1000, royale INTEGER DEFAULT 1000,
  games INTEGER DEFAULT 0, wins INTEGER DEFAULT 0,
  duels INTEGER DEFAULT 0, royales INTEGER DEFAULT 0)`)
const players = new Map()
const queues = {duel:new Set(),royale:new Set()}
const profile = id=>db.prepare('SELECT name,duel,royale,games,wins FROM players WHERE id=?').get(id)
function lobby(p){
  p.socket.emit('profile',profile(p.id))
}
function status(mode){
  const q = queues[mode]
  for(const p of q) p.socket.emit('waiting',{mode,count:q.size})
}
function cancel(p){
  if(!p.queue) return
  const mode=p.queue
  queues[mode].delete(p)
  p.queue=null
  status(mode)
}
function join(p,mode){
  if(p.match || p.queue || !Object.hasOwn(queues,mode)) return
  p.queue=mode
  const q=queues[mode]
  q.add(p)
  status(mode)
  function start(){
    if(q.size < (mode==='duel'?2:3)) return
    const group=[...q].slice(0,mode==='duel'?2:32)
    for(const x of group){q.delete(x);x.queue=null}
    status(mode)
    match(group,mode)
  }
  if(mode==='duel' || q.size===32) start()
  else if(q.size===3) setTimeout(start,5000)
}

function match(group,mode){
  let active=[...group],out=[],round=0,task,deadline,phase,timer
  const duel=mode==='duel'
  const summary=()=>active.map(p=>({name:p.name,wins:p.points,correct:p.correct,ms:p.ms}))
  function broadcast(event,data){
    for(const p of active) p.socket.emit(event,data)
  }
  function later(fn,ms){
    clearTimeout(timer)
    timer=setTimeout(fn,ms)
  }
  function finish(order){
    clearTimeout(timer)
    const ratings=order.map(p=>profile(p.id)[mode])
    db.exec('BEGIN')
    const results=order.map((p,i)=>{
      let delta=0
      for(let j=0;j<order.length;j++){
        if(j!==i) delta+=Number(i<j)-1/(1+10**((ratings[j]-ratings[i])/400))
      }
      delta=Math.round(32*delta/(order.length-1))
      db.prepare(`UPDATE players SET ${mode}=${mode}+?, ${mode}s=${mode}s+1,games=games+1,wins=wins+? WHERE id=?`).run(delta,Number(i===0),p.id)
      return {name:p.name,delta,rating:ratings[i]+delta}
    })
    db.exec('COMMIT')
    for(const p of group){
      p.match=null
      if(!p.socket.connected) players.delete(p.id)
      else {lobby(p);p.socket.emit('finished',{mode,results})}
    }
  }
  function drop(p){
    if(!active.includes(p)) return
    active=active.filter(x=>x!==p)
    out.unshift(p)
    p.socket.emit('eliminated',{place:active.length+1})
    if(active.length===1) return finish([...active,...out])
    if(phase==='recall' && active.every(x=>x.sent)) resolve()
  }
  function submit(p,data){
    if(phase!=='recall'||!active.includes(p)||p.sent||Date.now()>deadline||data?.round!==round) return
    const a=data.input
    if(!Array.isArray(a)||a.length>task.size||!a.every(n=>Number.isInteger(n)&&n>=0&&n<(task.kind==='digits'?10:16))) return
    p.correct=score(task,a)
    p.ms=task.recall-(deadline-Date.now())
    p.sent=true
    if(active.every(x=>x.sent)) resolve()
  }
  function resolve(){
    phase='result'
    active.sort((a,b)=>b.correct-a.correct||a.ms-b.ms)
    const top=active[0], second=active[1]
    const tie=top.correct===second.correct&&top.ms===second.ms
    if(duel&&!tie) top.points++
    let cut=duel?active.length:Math.ceil(active.length/2)
    while(cut<active.length && active[cut].correct===active[cut-1].correct && active[cut].ms===active[cut-1].ms) cut++
    broadcast('result',{round,rows:summary(),task,tie,cut})
    if(!duel) {
      const lost=active.splice(cut)
      out=[...lost,...out]
      if(active.length>1) lost.forEach((p,i)=>p.socket.emit('eliminated',{place:cut+i+1}))
    }
    later(()=>{
      if(active.length===1||top.points===3) finish([...active,...out])
      else next()
    },2600)
  }
  function next(){
    phase='study'
    task=puzzle(++round)
    for(const p of active){p.sent=false;p.ms=task.recall+1;p.correct=0}
    broadcast('study',{task,round,rows:summary(),mode})
    later(()=>{
      phase='recall'
      deadline=Date.now()+task.recall
      broadcast('recall',{round})
      later(resolve,task.recall)
    },task.study)
  }
  for(const p of group){p.points=0;p.match={drop,submit}}
  broadcast('ready',{rows:summary(),mode})
  later(next,2500)
}

io.on('connection',socket=>{
  const token=socket.handshake.auth.token
  if(typeof token!=='string'||!/^[-a-f0-9]{36}$/.test(token)) return socket.disconnect()
  const id=createHash('sha256').update(token).digest('hex')
  const existing=players.get(id)
  if(existing?.socket.connected) return socket.emit('notice','This profile is open in another tab. Close it and reload.')
  if(existing){
    existing.socket=socket
    socket.emit('eliminated',{place:null})
  }
  if(!profile(id)){
    while(!profile(id)) db.prepare('INSERT OR IGNORE INTO players(id,name) VALUES(?,?)').run(id,'Player'+randomInt(100000,1000000))
  }
  const p=existing||{id,socket,name:profile(id).name}
  players.set(id,p)
  lobby(p)
  socket.on('rename',name=>{
    if(p.match||p.queue||typeof name!=='string'||!/^\w{3,16}$/.test(name)) return
    try{db.prepare('UPDATE players SET name=? WHERE id=?').run(name,id);p.name=name;lobby(p)}
    catch{socket.emit('notice','Name taken. Choose another name.')}
  })
  socket.on('board',mode=>{
    if(Object.hasOwn(queues,mode)) socket.emit('leaders',{mode,rows:db.prepare(`SELECT name,${mode} AS rating FROM players WHERE ${mode}s>0 ORDER BY rating DESC,name LIMIT 50`).all()})
  })
  socket.on('join',mode=>join(p,mode))
  socket.on('cancel',()=>cancel(p))
  socket.on('answer',data=>p.match?.submit(p,data))
  socket.on('leave',()=>p.match?.drop(p))
  socket.on('disconnect',()=>{
    cancel(p)
    p.match?.drop(p)
    if(!p.match) players.delete(id)
  })
})
web.listen(Number(process.env.PORT||3033),process.env.HOST||(process.env.RENDER?'0.0.0.0':'127.0.0.1'),()=>console.log('Synapse listening on',web.address().port))
