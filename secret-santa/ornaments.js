// The sphere has radius 100 in local coordinates. Keep the cap and loop inside the canvas.
const colors = {
  ruby: ['#ffaea0','#ff4146','#dd0626','#83031d','#3c0814','#ff6241'],
  pine: ['#9cffe0','#20bba0','#00846c','#025044','#00231e','#36dba0'],
  gold: ['#fffbd0','#ffe882','#f5a72a','#b05809','#5c2406','#ffc75a'],
  pearl: ['#ffffff','#fffde9','#f8e8c4','#c19a63','#735034','#fff7ca']
};
const tau = 2 * Math.PI;
function gradient(g, stops) {
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}
function oval(c,x,y,w,h,fill,angle=0) {
  c.beginPath();
  c.ellipse(x,y,w,h,angle,0,tau);
  c.fillStyle = fill;
  c.fill();
}

function motif(c,x,y,size,kind) {
  c.save();
  c.translate(x,y);
  c.scale(size,size);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.lineWidth = .075;
  if (kind === 'flake') {
    for (let i = 0; i < 6; i++) {
      c.stroke(new Path2D('M0 0V-1 M-.23 -.77L0 -.56L.23 -.77 M-.17 -.43L0 -.3L.17 -.43 M0 -.31L.27 -.16'));
      oval(c,0,-1,.07,.07,c.fillStyle);
      c.rotate(tau/6);
    }
  } else if (kind === 'star') {
    for (let i = 0; i < 8; i++) {
      const length = i%2 ? .64 : 1;
      c.beginPath();
      c.moveTo(-.16,0); c.lineTo(0,-length); c.lineTo(.16,0);
      c.fill();
      c.rotate(tau/8);
    }
  } else {
    c.fill(new Path2D('M0 -1Q.07 -.08 .74 0Q.07 .08 0 1Q-.07 .08 -.74 0Q-.07 -.08 0 -1'));
  }
  c.restore();
}

function paint(canvas, color, design) {
  canvas.width = canvas.height = 780;
  const c = canvas.getContext('2d');
  c.scale(3,3); c.translate(130,145);
  const [a,b,d,e,f,g] = colors[color];
  const brass = gradient(c.createLinearGradient(-21,0,21,0),[
    [0,'#88430c'],[.12,'#ffa625'],[.3,'#fff6b0'],[.45,'#ffdf7d'],[.77,'#b35a0b'],[1,'#ffd260']
  ]);
  c.lineWidth = 4;
  c.strokeStyle = brass;
  c.beginPath(); c.ellipse(0,-120,10,13,0,0,tau); c.stroke();
  c.fillStyle = brass;
  c.beginPath(); c.roundRect(-20,-112,40,19,4); c.fill();
  for (let x=-18;x<=18;x+=4) {
    c.fillStyle = '#65280583'; c.fillRect(x,-109,1,14);
    c.fillStyle = '#fff8b898'; c.fillRect(x+1,-109,1,14);
  }
  c.fillStyle = brass; c.fillRect(-22,-97,44,6);
  oval(c,0,0,100,100,gradient(c.createRadialGradient(-41,-57,1,-5,-6,107),[
    [0,a],[.18,b],[.56,d],[.83,e],[.945,f],[.986,g],[1,e]
  ]));
  c.save();
  c.beginPath(); c.arc(0,0,99.6,0,tau); c.clip();
  const wash = (x,y,w,h,tint,angle=0) => {
    c.save(); c.translate(x,y); c.rotate(angle); c.scale(w,h);
    oval(c,0,0,1,1,gradient(c.createRadialGradient(0,0,0,0,0,1),[[0,tint],[1,'transparent']]));
    c.restore();
  };
  c.globalCompositeOperation = 'screen';
  wash(-18,66,88,38,g+'ba',.16);
  wash(78,-44,22,60,'#ffdc92ab',-.54);
  wash(-86,12,14,68,g+'fb',-.12);
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = c.strokeStyle = gradient(c.createLinearGradient(-85,-55,72,76),[
    [0,'#e5a753'],[.26,'#fffcd2'],[.6,'#ffe4a0'],[.79,'#db8a30'],[1,'#ffdd78']
  ]);
  if (design === 'band') {
    for (const y of [-22,-16,16,22]) {
      c.lineWidth = Math.abs(y) === 22 ? 3 : 1.3;
      c.beginPath(); c.moveTo(-103,y-13); c.quadraticCurveTo(0,y+20,103,y-13); c.stroke();
    }
    for (let i=-3;i<=3;i++) motif(c,i*30,4-i*i*1.55,11,'spark');
  } else {
    motif(c,0,-1,design === 'flake' ? 40 : 33,design);
    for (let i=0;i<10;i++) {
      const t = i*tau/10;
      motif(c, Math.sin(t)*67, Math.cos(t)*64, i%2 ? 5 : 10,'spark');
    }
  }
  for (let i=0;i<1900;i++) {
    c.fillStyle = Math.random()>.18 ? '#fffac124' : '#fffcdfa8';
    const s = Math.random()**4*1.35+.2;
    c.fillRect(Math.random()*200-100,Math.random()*200-100,s,s);
  }
  c.globalCompositeOperation = 'screen';
  wash(-43,-58,47,25,'#fffbdcaa',-.66);
  oval(c,-42,-63,24,10,'#fffcdfb0',-.62);
  oval(c,-47,-62,14,6,'#ffffffea',-.62);
  oval(c,-70,-39,6,4,'#fffdf6df',-1);
  c.strokeStyle = '#fff0b99c'; c.lineWidth = 1.6;
  c.beginPath(); c.arc(0,0,95,3.5,4.53); c.stroke();
  c.restore();
}

// Back to front. Each button owns a separate hit area even where the glass overlaps.
const layout = [
  ['pine','band',38,35,-28,30], ['ruby','flake',58,27,14,33],
  ['gold','star',74,49,44,29], ['pearl','band',24,55,-55,30],
  ['ruby','star',35,62,-20,34], ['pine','flake',67,68,22,34],
  ['ruby','band',86,76,64,24], ['pine','star',14,77,-68,23],
  ['gold','flake',49,73,8,37]
];

export function buildPile(pile, pick) {
  const names = {pine:'Emerald',ruby:'Ruby',gold:'Gold',pearl:'Ivory'};
  layout.forEach(([color,design,x,y,angle,size], i) => {
    const button = document.createElement('button');
    button.style.cssText = `left:${x}%;top:${y}%;width:${size}%;--tilt:${angle}deg`;
    button.setAttribute('aria-label', `${names[color]} ornament ${i+1}`);
    const canvas = document.createElement('canvas');
    paint(canvas,color,design);
    button.append(canvas);
    button.onclick = () => pick(button);
    pile.append(button);
  });
}

// Irregular radial fractures double as the boundaries of the flying pieces.
const cracks = [
  [[-18,-16],[-13,-30],[-42,-44],[-43,-63],[-77,-91]],
  [[19,-12],[37,-8],[41,-19],[72,-28],[98,-61]],
  [[12,13],[34,19],[34,28],[54,42],[66,90]],
  [[-14,21],[-11,35],[-28,49],[-22,67],[-45,104]],
  [[-21,2],[-36,12],[-56,8],[-70,30],[-108,34]],
  [[4,-18],[18,-28],[10,-49],[27,-72],[23,-110]]
];
const order = [0,5,1,2,3,4];

export function fracture(button, step) {
  const canvas = button.firstChild;
  const c = canvas.getContext('2d');
  c.save();
  c.beginPath(); c.arc(0,0,100,0,tau); c.clip();
  c.lineJoin = 'round';
  c.strokeStyle = '#fffde3';
  c.shadowColor = '#ffb30a';
  c.shadowBlur = 14*step;
  c.lineWidth = step * 1.25;
  for (const k of [0,2,4,1,3,5].slice(0,step === 1 ? 2 : step === 2 ? 4 : 6)) {
    const line = cracks[k];
    c.beginPath(); c.moveTo(0,0);
    for (const [x,y] of line) c.lineTo(x,y);
    c.stroke(); c.stroke();
    const [x,y] = line[2];
    c.beginPath(); c.moveTo(x,y); c.lineTo(x-y*.3,y+x*.18); c.lineTo(x*1.3-y*.32,y*1.3+x*.22);
    c.stroke();
  }
  c.globalCompositeOperation = 'screen';
  oval(c,0,0,100,100,gradient(c.createRadialGradient(0,0,0,0,0,step*34),[
    [0,'#ffffff'],[.22,'#fff993'],[.6,'#ff910099'],[1,'transparent']
  ]));
  c.restore();
}

export function shatter(button) {
  const source = button.firstChild;
  order.forEach((k,i) => {
    const next = order[(i+1)%6];
    const [x,y] = cracks[k].at(-1), [a,b] = cracks[next].at(-1);
    const piece = document.createElement('canvas');
    piece.width = piece.height = source.width;
    const c = piece.getContext('2d');
    c.scale(3,3); c.translate(130,145);
    c.beginPath(); c.moveTo(0,0);
    for (const pt of cracks[k]) c.lineTo(...pt);
    c.lineTo(x*3,y*3); c.lineTo(a*3,b*3);
    for (const pt of [...cracks[next]].reverse()) c.lineTo(...pt);
    c.clip(); c.resetTransform(); c.drawImage(source,0,0);
    button.append(piece);
    piece.animate([
      {transform:'none',opacity:1},
      {transform:`translate(${(x+a)*1.05}%,${(y+b)*1.05}%) rotate(${i%2?86:-75}deg) scale(.38)`,opacity:0}
    ],{duration:730,easing:'cubic-bezier(.14,.7,.32,1)',fill:'forwards'});
  });
  source.hidden = true;
}
