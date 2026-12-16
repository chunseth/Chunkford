import { waypoints, lungIndex } from "./circulation.js";

export function cardiac(rate, volume) {
  return (rate * volume) / 1000;
}
export function reaction(glucose, oxygen) {
  const batches = Math.min(glucose, Math.floor(oxygen / 6));
  return {
    glucose: glucose - batches,
    oxygen: oxygen - 6 * batches,
    water: 6 * batches,
    carbon: 6 * batches,
    batches,
  };
}
export function circuit(volts, ohms, closed) {
  const current = closed ? volts / ohms : 0;
  return { current, power: current * volts };
}

// Teaching time only. One loop takes 20 simulation seconds at normal speed.
const secondsPerSegment = 2;
const loopTime = waypoints.length * secondsPerSegment;
export function flowAt(seconds) {
  const t = (seconds % loopTime) / secondsPerSegment;
  const index = Math.floor(t);
  return { index, fraction: t - index, oxygen: waypoints[index].oxygen };
}

export function stepFlow(seconds, direction) {
  const index = flowAt(seconds).index;
  return (
    ((index + direction + waypoints.length) % waypoints.length) *
    secondsPerSegment
  );
}

// Stop exactly at the exchange even if a frame straddles its boundary.
export function advanceFlow(seconds, dt, answered) {
  const next = seconds + dt;
  const lungTime = lungIndex * secondsPerSegment;
  const stop = !answered && seconds < lungTime && next >= lungTime;
  return { seconds: stop ? lungTime : next % loopTime, stop };
}

// Illustrative relative motion in a small vessel. Radius is a fraction of
// the lumen radius. This is a blunted profile, not a blood-speed estimate.
export function streamSpeed(radius) {
  const r = Math.min(1, Math.max(0, radius));
  return 1 - r ** 3;
}
