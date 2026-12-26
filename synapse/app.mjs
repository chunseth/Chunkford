import {io} from './socket.mjs'
import {puzzle,score} from './rules.mjs'
const $=s=>document.querySelector(s)
const main=$('main'),dialog=$('dialog'), user=$('#user')
const modes={
  duel:['Ranked 1v1','1v1 Duel','Beat your opponent in a best-of-five memory match.','Find duel'],
  royale:['Ranked · 3–32 players','Battle Royale','Survive each elimination round to be the last player standing.','Join royale'],
  solo:['Practice','Solo Training','Play five timed rounds and beat your personal best.','Start training']
}
const button=(action,text,cls='alt')=>`<button class="${cls}" data-action="${action}">${text}</button>`
const line=(left,right,cls='')=>`<div class="between ${cls}"><span>${left}</span><strong>${right}</strong></div>`
const stage=html=>main.innerHTML=`<section class="stage">${html}</section>`
const back=button('home','Back to lobby','help')
let socket, me, mode, task, round, input, rows, phase, timer, boardMode, earned, possible, warning
function notify(message){
  clearTimeout(warning)
  const node=dialog.open?dialog.querySelector('.error'):$('#notice')
  node.textContent=message
  warning=setTimeout(()=>node.textContent='',4500)
}
function modal(title,html){
  dialog.querySelector('section').innerHTML=`<h3>${title}</h3>${html}<p class="error" role="alert"></p>`
  dialog.showModal()
}
function home(){
  clearTimeout(timer)
  mode=phase=null
  main.innerHTML=`<div class="overline">Speed memory</div><h1>Choose your <em>mode</em></h1>
  <div class="modes">${Object.entries(modes).map(([key,[tag,title,desc,cta]])=>
    `<article class="card ${key}"><img src="${key}.svg" alt=""><small>${tag}</small><h2>${title}</h2><p>${desc}</p>${button(key,cta+' <span class="arrow">→</span>','cta')}</article>`).join('')}</div>
  ${button('how','<b>?</b> How to play','help')}`
}
function online(){
  if(socket?.connected&&me) return true
  if(socket?.active){
    modal('Connecting…','<p>The match server may take a minute to wake up. This window will close when it’s ready.</p><span id="connecting"></span>'+button('solo','Start training','cta primary'))
    return false
  }
  modal('Multiplayer unavailable','<p>Couldn’t connect to the match server. Check your connection or play a solo round.</p>'+button('solo','Start training','cta primary')+button('reload','Reconnect','alt'))
  return false
}
function board(key){
  if(!online())return
  mode=null
  phase='board'
  boardMode=key
  stage(`<h2>Leaderboard</h2><div class="row">${['duel','royale'].map(k=>button('rank-'+k,modes[k][1],k===key?'alt selected':'alt')).join('')}</div><div id="scores">Loading…</div>${back}`)
  socket.emit('board',key)
}
function profile(){
  if(!online())return
  modal('Your profile',`<form><label>Player name<input name="name" value="${me.name}" pattern="[A-Za-z0-9_]{3,16}" required minlength="3" maxlength="16"></label>
  <p>Use 3–16 letters, numbers or underscores. Beta ratings may reset when the server restarts. This profile is tied to this browser. Clearing site data loses access.</p>
  ${line('Duel Elo',me.duel)}${line('Royale rating',me.royale)}${line('Ranked wins',me.wins+' / '+me.games)}
  ${line('Solo best',localStorage.synBest?localStorage.synBest+' / 35':'—')}
  <button class="cta primary">Save name</button></form>`)
  $('form').onsubmit=e=>{e.preventDefault();socket.emit('rename',e.target.elements.name.value)}
}
function start(key){
  dialog.close()
  if(key==='solo'){
    mode=key
    earned=possible=round=0
    ready()
  }else if(online()){
    mode=key
    phase='queue'
    socket.emit('join',key)
  }
}
function ready(){
  phase='ready'
  stage(`<small>${modes[mode][1]}</small><h2>Get ready</h2><p>Memorize the digits, then enter them in order.</p>${mode==='solo'?'':rows.map(x=>line(x.name,x.name===me.name?'You':'Ready')).join('')}`)
  if(mode==='solo')timer=setTimeout(soloRound,2000)
}
function soloRound(){
  study(puzzle(++round))
  timer=setTimeout(recall,task.study)
}
function study(t){
  task=t
  input=[]
  phase='study'
  play()
}
function recall(){
  phase='recall'
  play()
  if(mode==='solo')timer=setTimeout(submit,task.recall)
}
function play(){
  const digits=task.kind==='digits', study=phase==='study'
  const duration=study?task.study:task.recall
  const details=mode==='duel'?rows.map(x=>x.name+' '+x.wins).join(' · '):mode==='solo'?earned+' points':rows.length+' remaining'
  stage(`<small>Round ${round}${mode==='solo'?' / 5':''}</small>
  <h2>${study?'Memorize':'Recall'} ${digits?'the digits':'the tiles'}</h2>
  <p>${study?'Remember '+(digits?'the exact order.':'the lit positions.'):(digits?'Enter the digits in order. Use ✓ to submit.':'Select '+task.size+' tiles in any order.')}</p>
  <div class="track"><div style="animation-duration:${duration}ms"></div></div>
  ${digits?'<div class="numbers"></div>':''}
  <div class="pad ${digits?'':'tiles'}"></div>
  ${!digits&&!study?button('submit','Submit','cta primary'):''}
  <p>${details}</p>${button('exit',mode==='solo'?'End training':'Forfeit match','help')}`)
  if(!digits||!study){
    const keys=digits?[1,2,3,4,5,6,7,8,9,'⌫',0,'✓']:Array.from({length:16},(_,i)=>i)
    $('.pad').innerHTML=keys.map(n=>`<button aria-label="${digits?n==='✓'?'Submit':n==='⌫'?'Delete':n:'Tile '+(n+1)}" data-key="${n}" class="${n==='✓'?'send':''}" ${study?'disabled':''}>${digits?n:''}</button>`).join('')
  }
  refresh()
}
function refresh(){
  const a=phase==='study'?task.target:input
  if(task.kind==='digits')$('.numbers').textContent=a.join('')+'·'.repeat(task.size-a.length)
  else document.querySelectorAll('.pad button').forEach((b,i)=>{
    b.classList.toggle('lit',a.includes(i))
    b.setAttribute('aria-pressed',a.includes(i))
  })
}
function keypress(key){
  if(phase!=='recall')return
  if(key==='✓'||key==='Enter')return submit()
  if(key==='⌫'||key==='Backspace')input.pop()
  else if(/^\d+$/.test(key)){
    const n=Number(key),i=input.indexOf(n)
    if(task.kind==='tiles'&&i>=0)input.splice(i,1)
    else if(input.length<task.size)input.push(n)
  }
  refresh()
}
function submit(){
  if(phase!=='recall')return
  clearTimeout(timer)
  phase='sent'
  if(mode!=='solo'){
    socket.emit('answer',{round,input})
    stage('<h2>Locked in</h2><p>Waiting for the other players…</p>')
    return
  }
  const correct=score(task,input)
  earned+=correct
  possible+=task.size
  result({task,rows:[{name:'You',correct}]})
  timer=setTimeout(()=>{
    if(round<5)return soloRound()
    phase='done'
    localStorage.synBest=Math.max(Number(localStorage.synBest||0),earned)
    stage(`<small>Training complete</small><h2>${earned} / ${possible}</h2><p>Personal best · ${localStorage.synBest} / ${possible}</p>${button('solo','Train again','cta primary')}<br>${back}`)
  },2400)
}
function result(data){
  phase='result'
  const {rows,task:t,tie,cut}=data
  const title=mode==='solo'?rows[0].correct===t.size?'Perfect!':'Round '+round:mode==='duel'?tie?'Tie · replay':rows[0].name+' wins':cut+' advance'
  stage(`<h2>${title}</h2><p>${t.kind==='digits'?'Correct order · '+t.target.join(''):'Lit tiles · '+t.target.map(x=>x+1).sort((a,b)=>a-b).join(', ')}</p>
  ${rows.map(x=>line(x.name,x.correct+' / '+t.size+(x.ms==null?'':x.ms>t.recall?' · Timeout':' · '+(x.ms/1000).toFixed(2)+'s'),x.name===me?.name?'mine':'')).join('')}`)
}
function connect(){
  const server=location.hostname==='chunkford.us'||location.hostname==='www.chunkford.us'
    ? $('meta[name=server]').content : location.origin
    localStorage.synToken ||= crypto.randomUUID()
    socket=io(server,{auth:{token:localStorage.synToken}})
    socket.on('profile',data=>{
      me=data
      user.innerHTML=`<span class="avatar">${me.name[0].toUpperCase()}</span><span>${me.name} ⌄</span>`
      if(dialog.open&&($('form')||$('#connecting')))dialog.close()
    })
    socket.on('notice',notify)
    socket.on('leaders',data=>{
      if(phase==='board'&&data.mode===boardMode)$('#scores').innerHTML=data.rows.map((x,i)=>line((i+1)+'. '+x.name,x.rating,x.name===me.name?'mine':'')).join('')||'<p>Complete a ranked match to claim the first spot.</p>'
    })
    socket.on('waiting',data=>{
      if(phase==='queue')stage(`<small>${modes[mode][1]}</small><h2>Finding players…</h2><p>${data.count} queued · ${mode==='duel'?'Waiting for an opponent':'Starts with 3 or more players'}</p>${button('cancel','Cancel search')}`)
    })
    socket.on('ready',data=>{dialog.close();mode=data.mode;rows=data.rows;ready()})
    socket.on('study',data=>{round=data.round;rows=data.rows;study(data.task)})
    socket.on('recall',recall)
    socket.on('result',result)
    socket.on('eliminated',data=>{
      mode='royale'
      phase='out'
      stage(`<h2>Eliminated</h2><p>${data.place?'Place #'+data.place+'. ':''}Waiting for final ratings…</p>`)
    })
    socket.on('finished',data=>{
      dialog.close()
      phase='done'
      mode=data.mode
      const place=data.results.findIndex(x=>x.name===me.name)+1
      stage(`<small>${modes[mode][1]}</small><h2>${place===1?'Victory':mode==='duel'?'Defeat':'Place #'+place}</h2>
        ${data.results.map((x,i)=>line((i+1)+'. '+x.name,x.rating+' ('+(x.delta>0?'+':'')+x.delta+')',x.name===me.name?'mine':'')).join('')}
        <div class="row">${button(mode,'Play again','cta primary')}${back}</div>`)
    })
    socket.on('disconnect',()=>{
      if(mode&&mode!=='solo'&&phase!=='done'){dialog.close();home();notify('Connection lost. Leaving an active match counts as a loss.')}
    })

}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.key)return keypress(b.dataset.key)
  const a=b.dataset.action
  if(!a)return
  if(a==='submit')return submit()
  if(a==='close')return dialog.close()
  if(a==='reload')return location.reload()
  if(a==='cancel'){socket.emit('cancel');return home()}
  if(a==='leave'){dialog.close();socket.emit('leave');return}
  if(mode&&phase!=='done'){
    if(phase==='queue'||phase==='out')return
    if(mode==='solo')return home()
    return modal('Forfeit match?','<p>Leaving counts as a loss.</p>'+button('leave','Forfeit')+button('close','Keep playing','cta primary'))
  }
  if(a==='home')home()
  if(a==='board')board('duel')
  if(a.startsWith('rank-'))board(a.slice(5))
  if(a==='profile')profile()
  if(a==='how')modal('How to play',`<p>Study the digits or lit tiles before they disappear. You have 10 seconds to enter the digits in order or select the same tiles in any order. Submit before time runs out.</p><p>Each correct position earns a point. Faster submissions break ties. Duels go to three round wins. In Royale, the top half advance each round.</p><p>Ranked ratings start at 1,000 and may reset during beta. Leaving a match forfeits it. Solo training lasts five rounds and never affects ratings.</p>${button('close','Got it','cta primary')}`)
  if(Object.hasOwn(modes,a))start(a)
})
document.addEventListener('keydown',e=>{
  if(dialog.open||phase!=='recall'||e.repeat)return
  if(e.key==='Enter'||(task.kind==='digits'&&/^(\d|Backspace)$/.test(e.key))){
    e.preventDefault()
    keypress(e.key)
  }
})
home()
connect()
