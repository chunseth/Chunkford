export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const sky = document.querySelector('#sky');
const ctx = sky.getContext('2d');
let motes = [], burst = [], last = 0;
const random = n => Math.random()*n;
function resize() {
  const scale = Math.min(devicePixelRatio,2);
  sky.width = innerWidth*scale; sky.height = innerHeight*scale;
  ctx.setTransform(scale,0,0,scale,0,0);
  motes = Array.from({length:Math.min(260,innerWidth*innerHeight/4400)}, () => ({
    x:random(innerWidth), y:random(innerHeight), radius:.35+random(1.3), phase:random(6.28)
  }));
  paint(performance.now());
}
function paint(time) {
  ctx.clearRect(0,0,innerWidth,innerHeight);
  ctx.fillStyle = '#ffe8ac';
  for (const {x,y,radius,phase} of motes) {
    ctx.globalAlpha = .35+.28*Math.sin(time/1600+phase);
    ctx.beginPath(); ctx.arc(x,(y+time*.004*radius)%innerHeight,radius,0,6.29); ctx.fill();
  }
  burst = burst.filter(p => time-p.start < p.life);
  for (const p of burst) {
    const u = (time-p.start)/p.life;
    const distance = (1-(1-u)**3)*p.speed;
    ctx.save();
    ctx.translate(p.x+Math.cos(p.angle)*distance,p.y+Math.sin(p.angle)*distance+u*u*p.drop);
    ctx.rotate(p.angle+u*p.spin);
    ctx.globalAlpha = Math.max(0,1-u*u);
    ctx.fillStyle = p.color;
    ctx.fillRect(0,0,p.size*(1-u),p.size*.38);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function frame(time) {
  if (!reduced.matches && time-last > (burst.length ? 12 : 42)) { paint(time); last=time; }
  requestAnimationFrame(frame);
}
addEventListener('resize',resize);
resize(); requestAnimationFrame(frame);

export function scatter(element, hit) {
  if (reduced.matches) return;
  const {x,y,width,height} = element.getBoundingClientRect();
  const big = hit === 3;
  for (let i=0; i<(big ? 200 : 27); i++) {
    const ray = i%3 === 0;
    burst.push({x:x+width/2,y:y+height/2,start:performance.now(), angle:random(6.28),
      life:(big ? 1300 : 450)*(1+random(.7)), size:ray? 26 : 4+random(10),
      speed:width*(big ? .6+random(2.4) : .5+random(.43)), drop:ray?0:big?360:60,
      spin:ray?0:random(15),color:['#fff4ce','#ffcb54','#ffad34','#fff','#ffd891'][i%5]});
  }
}

let audio, volume;
const sound = document.querySelector('#audio');
function unlock() {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  if (!volume) {
    volume = audio.createGain();
    volume.connect(audio.destination);
  }
  if (audio.state === 'suspended') audio.resume().catch(()=>{});
}
sound.onclick = () => {
  const enabled = sound.getAttribute('aria-pressed') !== 'true';
  sound.setAttribute('aria-pressed',String(enabled));
  sound.querySelector('use').setAttribute('href',enabled?'#speaker':'#mute');
  if (volume) volume.gain.value = Number(enabled);
  if (enabled) chime(0);
};
export function chime(level) {
  if (sound.getAttribute('aria-pressed') !== 'true') return;
  try { unlock(); } catch { return; }
  if (!volume) return;
  const tone = (hz,delay,length,gain,type) => {
    const t = audio.currentTime+delay;
    const osc = audio.createOscillator(), v = audio.createGain();
    osc.type = type; osc.frequency.value = hz;
    v.gain.setValueAtTime(.0001,t); v.gain.exponentialRampToValueAtTime(gain,t+.009);
    v.gain.exponentialRampToValueAtTime(.0001,t+length);
    osc.connect(v); v.connect(volume); osc.start(t); osc.stop(t+length);
  };
  if (level) {
    for (let i=0; i<9; i++) tone(130+random(1700),random(.044),.055,.024,'sawtooth');
  }
  const notes = [[523,784],[659,988],[784,988,1318],[523,659,784,1046,1318,1568,2093]][level];
  notes.forEach((hz,i) => {
    tone(hz,i*.079,level===3?2:.72,.082,'sine');
    tone(hz*2.003,i*.079,.48,.018,'sine');
  });
  if (level===3) [131,196,262,330,392].forEach(hz=>tone(hz,.28,2.7,.044,'triangle'));
}
