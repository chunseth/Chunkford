// Shared dice helpers for the dice games.
export const die = () => 1 + Math.floor(Math.random() * 6);
export const roll = n => Array.from({ length: n }, die);
export const counts = dice => { const c = [0, 0, 0, 0, 0, 0, 0]; for (const d of dice) c[d] += 1; return c; };
export const sum = dice => dice.reduce((a, b) => a + b, 0);

// Every subset of indices 0..n-1, as sorted arrays (n is at most 6).
export const subsets = n => Array.from({ length: 1 << n }, (_, mask) => [...Array(n).keys()].filter(i => mask & (1 << i)));

// Places from scores, best first; ties share a place.
export const placesFrom = (values, higherIsBetter = true) => {
  const sorted = [...values].sort((a, b) => (higherIsBetter ? b - a : a - b));
  return values.map(v => sorted.indexOf(v) + 1);
};
