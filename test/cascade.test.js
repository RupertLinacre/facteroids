import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCascadeTree,
  createCascade,
  liveCascadeMissiles,
  liveCascadeRocks,
  stepCascadeBursts,
} from "../src/arcade/cascade.js";

const earth = { x: 450, y: 220, r: 65 };

test("buildCascadeTree builds sequential factor trees and caps extreme fanouts", () => {
  const t30 = buildCascadeTree([5, 2, 3]);
  assert.equal(t30.product, 30);
  assert.deepEqual(t30.factors, [2, 3, 5]);
  assert.equal(t30.depth, 2);
  assert.equal(t30.leafValue, 5);
  assert.equal(t30.leafIsPrime, true);
  assert.equal(t30.totalLeaves, 6);
  assert.equal(t30.visualLeaves, 6);

  const t16 = buildCascadeTree([4, 2, 2]);
  assert.equal(t16.product, 16);
  assert.equal(t16.leafValue, 4);
  assert.equal(t16.leafIsPrime, false);
  assert.equal(t16.totalLeaves, 4);

  const t144 = buildCascadeTree([2, 2, 2, 2, 3, 3]);
  assert.equal(t144.product, 144);
  assert.equal(t144.depth, 5);
  assert.equal(t144.totalLeaves, 48);
  assert.equal(t144.visualLeaves, 48);

  const extreme = buildCascadeTree([5, 7, 11, 13], 84);
  assert.equal(extreme.totalLeaves, 5 * 7 * 11);
  assert.ok(extreme.visualLeaves <= 84);
  assert.ok(extreme.visualLeaves >= 8);
});

test("createCascade ignores 2-factor splits", () => {
  const target = { x: 240, y: 150, vx: 30, vy: -80, radius: 24 };
  assert.equal(createCascade(target, [3, 10], earth, 1.0), null);
});

test("createCascade plans recursive 3D rocks, sub-missiles, compounded radii, and descending blast tiers", () => {
  const target = { x: 240, y: 150, vx: 30, vy: -80, radius: 24 };
  const cascade = createCascade(target, [2, 2, 3, 5], earth, 10);
  assert.ok(cascade);

  // Depth 0 splits 60 -> 2x30 (2 missiles), depth 1 splits 30 -> 2x15 (4 missiles), depth 2 hands off 12x5 leaves.
  assert.equal(cascade.missiles.length, 6);
  assert.equal(cascade.leafSpawns.length, 12);

  // Compounded recursive radii matching one-at-a-time splits.
  const r1 = Math.max(7, (24 / Math.cbrt(2)) * 0.94);
  const r2 = Math.max(7, (r1 / Math.cbrt(2)) * 0.94);
  const r3 = Math.max(7, (r2 / Math.cbrt(3)) * 0.94);

  const midClock = 10 + 0.16;
  const rocks = liveCascadeRocks([cascade], midClock);
  assert.equal(rocks.length, 2);
  for (const r of rocks) {
    assert.equal(r.value, 30);
    assert.ok(Math.abs(r.radius - r1) < 1e-6);
    assert.ok(r.trail.length >= 1);
  }

  const missiles = liveCascadeMissiles([cascade], midClock);
  assert.equal(missiles.length, 2);
  assert.equal(missiles[0].weapon.chassis, 1);

  for (const leaf of cascade.leafSpawns) {
    assert.equal(leaf.parentValue, 15);
    assert.ok(Math.abs(leaf.parentRadius - r2) < 1e-6);
    assert.ok(Math.abs(leaf.radius - r3) < 1e-6);
  }

  // Burst weapon tiers cascade down: depth 0 (4 factors) -> tier 2, depth 1 (3) -> tier 1, depth 2 (2) -> tier 0.
  const burstTiers = [...new Set(cascade.bursts.map((b) => b.weapon.chassis))];
  assert.deepEqual(burstTiers, [2, 1, 0]);
  const burstScales = [...new Set(cascade.bursts.map((b) => b.blastScale))];
  assert.equal(burstScales.length, 3);
  assert.ok(burstScales[0] > burstScales[1] && burstScales[1] > burstScales[2]);

  // Sub-missile weapon tiers also cascade down: depth 0 -> tier 1, depth 1 -> tier 0.
  const missileTiers = [...new Set(cascade.missiles.map((m) => m.weapon.chassis))];
  assert.deepEqual(missileTiers, [1, 0]);

  // Stepping bursts emits every impact once, marking final prime bursts as "prime".
  const emitted = [];
  stepCascadeBursts(cascade, 10 + 0.01, emitted);
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].type, "split");
  assert.equal(emitted[0].weapon.chassis, 2);

  stepCascadeBursts(cascade, 10 + cascade.duration, emitted);
  assert.equal(emitted.length, cascade.bursts.length);
  const finalBursts = emitted.filter((b) => b.type === "prime");
  assert.equal(finalBursts.length, 4);
  for (const b of finalBursts) assert.equal(b.weapon.chassis, 0);
});

test("partial composite cascade emits split bursts (not prime) at final stage", () => {
  const target = { x: 640, y: 160, vx: -20, vy: 70, radius: 22 };
  const cascade = createCascade(target, [2, 2, 4], earth, 5);
  assert.ok(cascade);
  const emitted = [];
  stepCascadeBursts(cascade, 5 + cascade.duration, emitted);
  assert.equal(emitted.length, 3);
  assert.ok(emitted.every((b) => b.type === "split"));
  assert.deepEqual(
    emitted.map((b) => b.weapon.chassis),
    [1, 0, 0],
  );
});
