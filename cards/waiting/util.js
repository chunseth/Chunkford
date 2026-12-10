// Shared helpers for the waiting games.
export const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
export const clock = ms => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
export const dieFace = (face, extra = '') => `<span class="wdie ${extra}" role="img" aria-label="${face}">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[face]?.includes(i) ? 'on' : ''}"></i>`).join('')}</span>`;
// A timer that starts on the first move and shows in the status line.
export function timer(api, prefix = '') {
  let start = 0; let id = null;
  return {
    start() { if (start) return; start = Date.now(); id = setInterval(() => api.status(`${typeof prefix === 'function' ? prefix() : prefix}${clock(Date.now() - start)}`), 500); },
    stop() { clearInterval(id); id = null; return start ? Date.now() - start : 0; },
    get running() { return Boolean(start) && id !== null; }
  };
}
