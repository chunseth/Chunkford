const gallery = document.querySelector('.portfolio');
const cuts = [...gallery.querySelectorAll('img')];
const controls = gallery.querySelector('.controls');
const [previous, next] = controls.querySelectorAll('button');
const counter = controls.querySelector('span');
const announcement = controls.querySelector('output');
let current = 0;

function changeCut(step) {
  cuts[current].hidden = true;
  current = (current + step + cuts.length) % cuts.length;
  cuts[current].hidden = false;
  counter.textContent = [current + 1, cuts.length].map(n => String(n).padStart(2, '0')).join(' / ');
  announcement.value = `Cut ${current + 1} of ${cuts.length}. ${cuts[current].alt}`;
}

previous.addEventListener('click', () => changeCut(-1));
next.addEventListener('click', () => changeCut(1));
gallery.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') changeCut(-1);
  if (event.key === 'ArrowRight') changeCut(1);
});

let start;
gallery.addEventListener('touchstart', e => {
  start = e.touches.length === 1 ? e.touches[0] : null;
}, { passive: true });
gallery.addEventListener('touchend', e => {
  if (!start) return;
  const dx = e.changedTouches[0].clientX - start.clientX;
  const dy = e.changedTouches[0].clientY - start.clientY;
  if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.5)) changeCut(dx < 0 ? 1 : -1);
  start = null;
});
controls.hidden = false;
