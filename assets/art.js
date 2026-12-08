import { solvedCube, scramble, turn, undoSequence } from './cube-model.mjs';

const faces = [
  { axis: 0, side: 1, rotation: 'rotateY(90deg)', color: '#d94736' },
  { axis: 0, side: -1, rotation: 'rotateY(-90deg)', color: '#fc8939' },
  { axis: 1, side: -1, rotation: 'rotateX(90deg)', color: '#faf6e9' },
  { axis: 1, side: 1, rotation: 'rotateX(-90deg)', color: '#f4cb44' },
  { axis: 2, side: 1, rotation: '', color: '#45a879' },
  { axis: 2, side: -1, rotation: 'rotateY(180deg)', color: '#5087ce' }
];

function makeCube(scene, interactive) {
  const orbit = scene.querySelector('.cube-orbit');
  const pieces = solvedCube();
  const elements = pieces.map(({ position }) => {
    const block = document.createElement('div');
    block.className = 'cubie';
    for (const { axis, side, rotation, color } of faces) {
      const hasSticker = position[axis] === side;
      if (!interactive && !hasSticker) continue;
      const face = document.createElement('div');
      face.className = hasSticker ? 'cube-face cube-sticker' : 'cube-face';
      if (hasSticker) face.style.setProperty('--sticker', color);
      face.style.transform = rotation + ' translateZ(calc(var(--cell) * .499))';
      block.append(face);
    }
    orbit.append(block);
    return block;
  });

  const moves = interactive ? scramble() : [];
  moves.forEach(move => turn(pieces, move));
  const solution = undoSequence(moves);
  let step = 0;
  let progress = 0;
  let yaw = interactive ? -32 : 145;
  let pitch = -24;

  function draw() {
    orbit.style.transform = `rotateX(${pitch}deg) rotateY(${yaw}deg)`;
    const move = solution[step];
    pieces.forEach(({ position, basis }, index) => {
      const translations = position.map(p => `calc(var(--cell) * ${p})`);
      const matrix = basis.flatMap(vector => [...vector, 0]).concat(0, 0, 0, 1);
      let pose = `translate3d(${translations}) matrix3d(${matrix})`;
      if (progress && position[move.axis] === move.layer) {
        const angle = move.direction * progress * 90;
        pose = `rotate${'XYZ'[move.axis]}(${angle}deg) ` + pose;
      }
      elements[index].style.transform = pose;
    });
  }
  draw();
  if (!interactive) return;

  const hint = document.querySelector('#cube-hint');
  function drag(dx, dy) {
    yaw += dx * .48;
    pitch -= dy * .48;
    if (step < solution.length) {
      // Drive the turn by drag distance, so releasing pauses even a partial turn.
      progress += Math.min(Math.hypot(dx, dy) / 70, .35);
      if (progress >= 1) {
        turn(pieces, solution[step++]);
        progress -= 1;
        if (step === solution.length) {
          progress = 0;
          hint.hidden = true;
        }
      }
    }
    draw();
  }

  let pointer = null;
  let lastX, lastY;
  scene.addEventListener('pointerdown', event => {
    if (pointer !== null || event.button !== 0) return;
    scene.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
  });
  scene.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer) return;
    drag(event.clientX - lastX, event.clientY - lastY);
    lastX = event.clientX;
    lastY = event.clientY;
  });
  scene.addEventListener('lostpointercapture', () => { pointer = null; });
  const arrows = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] };
  scene.addEventListener('keydown', event => {
    const delta = arrows[event.key];
    if (!delta) return;
    event.preventDefault();
    drag(...delta);
  });
}

makeCube(document.querySelector('#interactive-cube'), true);
makeCube(document.querySelector('.cube-mini'), false);
