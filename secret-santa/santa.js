import { buildPile, fracture, shatter } from './ornaments.js';
import { reduced, scatter, chime } from './effects.js';

const $ = id => document.getElementById(id);
const stage = $('stage'), pile = $('pile'), entry = $('entry');
const invite = new URLSearchParams(location.hash.slice(1)).get('join');
const server = ['localhost','127.0.0.1'].includes(location.hostname)
  ? 'http://localhost:3002' : 'https://chunkford-cards.onrender.com';
let recipient, chosen, hits = 0, socket, ticket, group, busy = false;

function focusTitle(section) {
  section.querySelector('h1,h2').focus({preventScroll:true});
}
function screen(id) {
  for (const section of document.querySelectorAll('main>section')) section.hidden = section.id !== id;
  focusTitle($(id));
}
function end(title, message) {
  recipient = null;
  $('recipient').textContent = '';
  $('ended').querySelector('h2').textContent = title;
  $('ended').querySelector('p').textContent = message;
  screen('ended');
}
for (const [x,y,s] of [[1,30,20],[17,14,32],[22,25,12],[35,0,12],[79,8,26],[93,26,13],[98,48,25],[6,92,12],[73,90,23],[31,75,16],[53,47,23]]) {
  const wrap = document.createElement('span');
  wrap.innerHTML = '<svg><use href="#spark"/></svg>';
  wrap.firstChild.style.cssText = `left:${x}%;top:${y}%;width:${s}px;height:${s*1.3}px;animation-delay:-${x/10}s`;
  $('glints').append(wrap.firstChild);
}
pile.inert = true;
buildPile(pile,pick);

function begin(name) {
  recipient = name;
  stage.dataset.phase = 'pick';
  $('home').hidden = $('steps').hidden = true;
  $('playing').hidden = false;
  $('hint').textContent = 'Pick an ornament';
  for (const step of $('steps').children) step.className = '';
  pile.inert = false;
  screen('stage');
}
function pick(button) {
  if (stage.dataset.phase === 'pick') {
    chosen = button;
    stage.dataset.phase = 'crack';
    for (const other of pile.children) {
      other.className = other === chosen ? 'selected' : 'away';
      other.inert = other !== chosen;
    }
    chosen.setAttribute('aria-label','Crack ornament');
    $('steps').hidden = false;
    $('hint').textContent = 'Tap 3 times to crack it open';
    chime(0);
    return;
  }
  if (stage.dataset.phase !== 'crack' || chosen !== button || hits >= 3) return;
  hits++;
  stage.dataset.hit = hits;
  $('steps').children[hits-1].className = 'lit';
  $('hint').textContent = ['','Two more taps','One more tap',''][hits];
  fracture(button,hits);
  chime(hits);
  scatter(button,hits);
  if (hits < 3) {
    if (!reduced.matches) button.animate([{rotate:'0deg'},{rotate:'-6deg'},{rotate:'5deg'},{rotate:'-3deg'},{rotate:'0deg'}],{duration:265});
    return;
  }
  $('playing').hidden = true;
  pile.inert = true;
  if (!reduced.matches) setTimeout(() => shatter(button),135);
  else button.hidden = true;
  setTimeout(() => {
    stage.dataset.phase = 'reveal';
    $('recipient').classList.toggle('long',recipient.length > 11);
    $('recipient').textContent = recipient;
    recipient = null;
    $('prize').hidden = false;
    $('recipient').focus({preventScroll:true});
    if (!reduced.matches) document.querySelectorAll('.stars svg').forEach((star,i) => {
      star.animate([{transform:'scale(.3)'},{transform:'scale(1.7)'},{transform:'scale(1)'}],{delay:60*i,duration:410});
    });
  },reduced.matches ? 0 : 580);
}
entry.querySelector('.close').onclick = () => entry.close();

function form(joining, returning = false) {
  $('entry-heading').textContent = $('enter').textContent = returning ? 'Resume hosting' : joining ? 'Join lobby' : 'Create lobby';
  $('intro').textContent = returning ? 'Use the private PIN from your lobby.' : joining ?
    'Join the group before the host starts the draw.' : 'You’re in the draw too. Share the code or invite link with everyone.';
  $('code-field').hidden = !joining || !!invite;
  $('code').required = !$('code-field').hidden;
  $('pin-field').hidden = !returning;
  $('name-field').hidden = returning;
  $('pin').required = returning;
  $('name').required = !returning;
  $('return-host').hidden = !joining;
  $('return-host').textContent = returning ? 'Join as a guest' : 'Returning host?';
  $('pin').value = '';
  if (!entry.open) {
    $('code').value = '';
    entry.showModal();
  }
  pending(false);
  $($('code').required && !$('code').value ? 'code' : returning ? 'pin' : 'name').focus();
}
$('create').onclick = () => form(false);
$('join').onclick = () => form(true);
$('return-host').onclick = () => form(true,$('pin-field').hidden);
if (invite !== null) {
  if (/^[\w-]{32}$/.test(invite)) form(true);
  else end('Invalid link','Ask the host to send you the lobby link again.');
}
function clearLink() { history.replaceState(null,'',location.pathname); }
entry.onclose = () => { if (!group && invite) location.replace('/secret-santa/'); };
entry.oncancel = e => { if (busy) e.preventDefault(); };
function pending(value,message='') {
  busy = value;
  $('notice').textContent = message;
  for (const control of entry.querySelectorAll('button')) control.disabled = value;
  for (const input of entry.querySelectorAll('input')) input.disabled = value || input.parentElement.hidden;
}
function disconnect() {
  socket?.io.off('reconnect_failed');
  socket?.removeAllListeners();
  socket?.disconnect();
  if (group) $('name').value = '';
  socket = group = ticket = null;
  $('list').replaceChildren();
  $('manual').value = '';
  $('pin').value = $('host-pin').textContent = $('short-code').textContent = '';
}
function fail(message) {
  const joined = !!group;
  disconnect();
  pending(false, message);
  if (joined) {
    $('confirm').close();
    end('Lobby closed',message);
  }
}

entry.querySelector('form').onsubmit = async e => {
  e.preventDefault();
  const name = $('name').value.trim();
  if (busy) return;
  if ($('name').required && !name) return pending(false,'Enter your name first.');
  const code = $('code').required ? $('code').value.toUpperCase() : invite;
  pending(true,'Connecting… The server may take a minute to wake up.');
  try {
    const { io } = await import(server + '/socket.io/socket.io.esm.min.js');
    socket = io(server + '/santa',{reconnectionAttempts:6,timeout:15000});
  } catch {
    return fail('Couldn’t reach the lobby server. Try again in a moment.');
  }
  socket.on('connect', () => {
    const data = ticket ? {code:group.code,resume:ticket} :
      $('pin').required ? {code,pin:$('pin').value} : {code,name};
    socket.timeout(10000).emit('enter',data,(err,res) => {
      if (err && group && !socket?.connected) return;
      if (err) return fail('Connection timed out. Try joining again.');
      if (res.error) return fail(res.error);
      ticket = res.ticket;
      $('pin').value = '';
    });
  });
  socket.on('connect_error', () => {
    if (!socket.active) fail('The lobby server is unavailable. Please try again shortly.');
  });
  socket.io.on('reconnect_failed', () => fail('Connection lost. Check your network and try again.'));
  socket.on('disconnect', () => {
    $('start').disabled = true;
    $('status').textContent = 'Reconnecting… Keep this tab open.';
  });
  socket.on('closed', () => fail('The host left or the one-hour lobby expired.'));
  socket.on('replaced', () => fail('Your seat is now open in another tab.'));
  socket.on('lobby', data => {
    const first = !group;
    group = data;
    if (first) {
      // Keep retrying through a temporary loss of service, including a locked phone.
      socket.io.reconnectionAttempts(Infinity);
      pending(false);
      clearLink();
      entry.close();
      screen('lobby');
    }
    renderLobby();
  });
  socket.on('draw', name => {
    $('confirm').close();
    disconnect();
    begin(name);
  });
};

function renderLobby() {
  const {host,players,name} = group;
  $('short-code').textContent = group.shortCode;
  $('host-pin').textContent = group.pin ?? '';
  $('recovery').hidden = !host;
  $('role').textContent = host ? 'Share the code or link. Check your private PIN before leaving the tab.' : 'You’re in. Keep this tab open until the host starts the draw.';
  $('count').textContent = players.length;
  $('list').replaceChildren();
  players.forEach((player,i) => {
    const li = document.createElement('li'), note = document.createElement('span');
    note.textContent = [!i && 'Host',player.name === name && 'You',player.away && 'Reconnecting'].filter(Boolean).join(' · ');
    li.append(player.name,note);
    $('list').append(li);
  });
  $('leave').textContent = host ? 'Close lobby' : 'Leave lobby';
  $('start').hidden = $('copy').hidden = !host;
  const away = players.some(p=>p.away);
  $('start').disabled = away || players.length < 2;
  $('status').textContent = away ? 'Waiting for everyone to reconnect…' : !host ? 'Waiting for the host…' :
    players.length < 2 ? 'At least two people are needed.' : 'Starting closes the lobby. You can only open your ornament once.';
}
$('copy').onclick = async () => {
  const url = location.origin + '/secret-santa/#join=' + group.code;
  try {
    await navigator.clipboard.writeText(url);
    $('copy').lastChild.textContent = 'Link copied';
    setTimeout(()=> $('copy').lastChild.textContent = 'Copy invite link',1800);
  } catch {
    $('manual').value = url; $('manual').hidden = false; $('manual').select();
  }
};
$('start').onclick = () => {
  $('start').disabled = true;
  socket.timeout(8000).emit('start',group.version,(err,res) => {
    if (!group || res?.ok) return;
    renderLobby();
    $('status').textContent = err ? 'Couldn’t start. Please try again.' : res.error;
  });
};
const confirm = $('confirm');
$('leave').onclick = () => {
  confirm.querySelector('h2').textContent = $('leave').textContent+'?';
  confirm.querySelector('p').textContent = group.host ? 'This closes the link and ends the lobby for everyone.' : 'Your name will leave the draw.';
  confirm.querySelector('.gold').textContent = $('leave').textContent;
  confirm.showModal();
};
confirm.querySelector('.text').onclick = () => confirm.close();
confirm.querySelector('.gold').onclick = () => {
  socket.emit('leave'); confirm.close(); disconnect(); location.replace('/secret-santa/');
};
addEventListener('pagehide', () => {
  // Navigation is a disconnect, never an explicit request to close the lobby.
  socket?.disconnect();
  recipient = null;
  $('recipient').textContent = '';
});
addEventListener('pageshow', e => {
  if (!e.persisted) return;
  if (group) socket.connect();
  else location.reload();
});
