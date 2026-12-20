import { test } from "node:test";
import assert from "node:assert/strict";
import { waypoints } from "./circulation.js";
import {
  reaction,
  cardiac,
  circuit,
  advanceFlow,
  flowAt,
  stepFlow,
  streamSpeed,
} from "./physics.js";
test("cardiac output converts milliliters to liters", () => {
  assert.equal(cardiac(72, 70), 5.04);
  assert.equal(cardiac(144, 70), 10.08);
});
test("net reaction conserves carbon, hydrogen and oxygen", () => {
  for (let g = 0; g < 4; g++)
    for (let o = 0; o <= 24; o++) {
      const r = reaction(g, o);
      assert.equal(6 * r.glucose + r.carbon, 6 * g);
      assert.equal(12 * r.glucose + 2 * r.water, 12 * g);
      assert.equal(
        6 * r.glucose + 2 * r.oxygen + 2 * r.carbon + r.water,
        6 * g + 2 * o,
      );
      assert.ok(r.oxygen < 6 || r.glucose === 0);
    }
});
test("open circuit and Ohm law", () => {
  assert.deepEqual(circuit(6, 12, false), { current: 0, power: 0 });
  assert.deepEqual(circuit(6, 12, true), { current: 0.5, power: 3 });
  assert.equal(circuit(6, 24, true).current, 0.25);
});

test("each two-second segment leads to the next stop and wraps to tissues", () => {
  const labels = [
    "Body tissues",
    "Venae cavae",
    "Right atrium",
    "Right ventricle",
    "Pulmonary arteries",
    "Lung capillaries",
    "Pulmonary veins",
    "Left atrium",
    "Left ventricle",
    "Aorta",
  ];
  assert.deepEqual(
    waypoints.map((p) => p.label),
    labels,
  );
  for (let i = 0; i < labels.length; i++) {
    const start = 2 * i;
    const oxygen = i < 5 ? "low" : "high";
    for (const fraction of [0, 0.25, 0.5, 0.999]) {
      const state = flowAt(start + fraction * 2);
      assert.equal(state.index, i);
      assert.equal(state.oxygen, oxygen);
      assert.ok(Math.abs(state.fraction - fraction) < 1e-10);
    }
    assert.equal(stepFlow(start + 0.3, 1), (start + 2) % 20);
    assert.equal(stepFlow(start, -1), (start + 18) % 20);
    assert.equal(flowAt(start + 2).index, (i + 1) % 10);
    assert.deepEqual(flowAt(start + 60), flowAt(start));
  }
});
test("oxygen changes only in lung and tissue capillaries", () => {
  const changes = [];
  for (let second = 1; second <= 20; second++) {
    if (flowAt(second - 0.001).oxygen !== flowAt(second).oxygen)
      changes.push([second, flowAt(second).oxygen]);
  }
  assert.deepEqual(changes, [
    [10, "high"],
    [20, "low"],
  ]);
});
test("zero scaled time holds position, prediction stops on arrival, playback wraps", () => {
  for (const seconds of [0, 1.5, 9.95, 10, 19.99])
    assert.deepEqual(advanceFlow(seconds, 0, false), { seconds, stop: false });
  assert.deepEqual(advanceFlow(9.9, 0.2, false), { seconds: 10, stop: true });
  assert.deepEqual(advanceFlow(9.9, 0.2, true), { seconds: 10.1, stop: false });
  assert.deepEqual(advanceFlow(19.9, 0.1, true), { seconds: 0, stop: false });
});

test("relative stream motion is fastest at the center and bounded at the wall", () => {
  assert.equal(streamSpeed(0), 1);
  assert.equal(streamSpeed(0.5), 0.875);
  assert.equal(streamSpeed(1), 0);
  assert.equal(streamSpeed(2), 0);
  assert.equal(streamSpeed(-1), 1);
  assert.ok(streamSpeed(0.8) < streamSpeed(0.6));
});

import { ventilation, atoms, network } from "./physics.js";
test("total air in L/min includes conducting airways", () => {
  assert.equal(ventilation(10, 600), 6);
  assert.equal(ventilation(20, 300), 6);
  assert.equal(ventilation(0, 500), 0);
  assert.equal(ventilation(32, 900), 28.8);
});
test("two glucose molecules with limited oxygen leave unused reactants", () => {
  const result = reaction(2, 7);
  assert.deepEqual(result, {
    glucose: 1,
    oxygen: 1,
    water: 6,
    carbon: 6,
    batches: 1,
  });
  assert.deepEqual(atoms(result), [12, 24, 26]);
  for (const glucose of [1, 2])
    for (let oxygen = 0; oxygen <= 12; oxygen++)
      assert.deepEqual(
        atoms({ glucose, oxygen }),
        atoms(reaction(glucose, oxygen)),
      );
});
test("ideal series and parallel currents (A) and total power (W)", () => {
  const s = { volts: 6, ohms: 12, second: 12, closed: true, layout: "series" };
  assert.deepEqual(network(s), { a: 0.25, b: 0.25, current: 0.25, power: 1.5 });
  assert.equal(network({ ...s, closed: false }).current, 0);
  s.layout = "parallel";
  assert.deepEqual(network(s), { a: 0.5, b: 0.5, current: 1, power: 6 });
  s.second = 24;
  assert.deepEqual(network(s), { a: 0.5, b: 0.25, current: 0.75, power: 4.5 });
  assert.deepEqual(network({ ...s, closed: false }), {
    a: 0,
    b: 0.25,
    current: 0.25,
    power: 1.5,
  });
  assert.equal(network({ ...s, volts: 0 }).power, 0);
});
