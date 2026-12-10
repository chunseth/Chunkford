// Shared helpers for the waiting games.
export const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
export const clock = ms => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const pipsOf = face => Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[face]?.includes(i) ? 'on' : ''}"></i>`).join('');
// thrown = the die's place in a roll that just happened: it flies in and tumbles (see tumble below).
export const dieFace = (face, extra = '', thrown) => `<span class="wdie ${extra} ${thrown !== undefined ? 'throw' : ''}" role="img" aria-label="${face}" data-face="${face}"${thrown !== undefined ? ` style="--i:${thrown};--dir:${thrown % 2 ? 1 : -1}"` : ''}>${pipsOf(face)}</span>`;
// Flickers thrown dice through random faces until each one lands, like the dice tables.
export function tumble(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const start = performance.now();
  const step = () => {
    const elapsed = performance.now() - start;
    const flying = root.querySelectorAll('.wdie.throw');
    for (const el of flying) {
      const lands = Number(el.style.getPropertyValue('--i')) * 80 + 550;
      const face = elapsed < lands ? 1 + Math.floor(Math.random() * 6) : Number(el.dataset.face);
      if (el.dataset.showing !== String(face) && (elapsed >= lands || Math.random() < 0.45)) { el.innerHTML = pipsOf(face); el.dataset.showing = face; }
    }
    if (flying.length && elapsed < 1300) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// A timer that starts on the first move and shows in the status line.
export function timer(api, prefix = '') {
  let start = 0; let id = null;
  return {
    start() { if (start) return; start = Date.now(); id = setInterval(() => api.status(`${typeof prefix === 'function' ? prefix() : prefix}${clock(Date.now() - start)}`), 500); },
    stop() { clearInterval(id); id = null; return start ? Date.now() - start : 0; },
    get running() { return Boolean(start) && id !== null; }
  };
}
