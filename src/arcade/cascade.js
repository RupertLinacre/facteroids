import { weaponFor } from "./deployment.js";
import { H, TRAIL_LIMIT, W } from "./drawing.js";
import { drawAsteroidNumber } from "./comet.js";
import { isPrime } from "./questions.js";
import { trailSample, visibleRadius } from "./umbra.js";

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function asteroidTint(value) {
  return `hsl(${(302 + value * 137.508) % 360}, 68%, 77%)`;
}

// Build the sequential factor tree (sorted ascending, matching Factoroids' split order).
// Caps visual branching smoothly for extreme products while preserving exact math counts.
export function buildCascadeTree(factors, maxVisualLeaves = 84) {
  const sorted = [...factors].sort((a, b) => a - b);
  const product = sorted.reduce((acc, f) => acc * f, 1);
  const splitFactors = sorted.slice(0, -1);
  const leafValue = sorted.at(-1);
  const leafIsPrime = isPrime(leafValue);

  const visualFanouts = [...splitFactors];
  const visualProduct = () => visualFanouts.reduce((a, b) => a * b, 1);
  while (visualProduct() > maxVisualLeaves) {
    let idx = 0;
    for (let i = 1; i < visualFanouts.length; i++) {
      if (visualFanouts[i] >= visualFanouts[idx]) idx = i;
    }
    if (visualFanouts[idx] <= 2) break;
    visualFanouts[idx]--;
  }

  let nextId = 0;
  const nodes = [];
  const levels = [];
  const root = {
    id: nextId++,
    depth: 0,
    value: product,
    childFactor: splitFactors[0] ?? 1,
    childrenIds: [],
    siblingIndex: 0,
    siblingCount: 1,
    isLeaf: splitFactors.length === 0,
    prime: false,
  };
  nodes.push(root);
  levels.push([root]);

  let value = product;
  let totalLeaves = 1;
  for (let d = 0; d < splitFactors.length; d++) {
    const f = splitFactors[d];
    const fanout = visualFanouts[d];
    value = value / f;
    totalLeaves *= f;
    const isLast = d === splitFactors.length - 1;
    const nextLevel = [];
    for (const parent of levels[d]) {
      for (let i = 0; i < fanout; i++) {
        const child = {
          id: nextId++,
          depth: d + 1,
          value,
          childFactor: splitFactors[d + 1] ?? 1,
          childrenIds: [],
          siblingIndex: i,
          siblingCount: fanout,
          isLeaf: isLast,
          prime: isLast && leafIsPrime,
        };
        parent.childrenIds.push(child.id);
        nodes.push(child);
        nextLevel.push(child);
      }
    }
    levels.push(nextLevel);
  }

  return {
    product,
    factors: sorted,
    depth: splitFactors.length,
    leafValue,
    leafIsPrime,
    totalLeaves,
    visualLeaves: levels.at(-1).length,
    nodes,
    levels,
  };
}

function orbitalBasis(x, y, planet, GM = 1400000) {
  const dx = x - planet.x;
  const dy = y - planet.y;
  const r = Math.max(planet.r + 18, Math.hypot(dx, dy));
  const rx = dx / r;
  const ry = dy / r;
  return { r, rx, ry, tx: -ry, ty: rx, vCirc: Math.sqrt(GM / r) };
}

function integrateFireworkArc(x0, y0, vx0, vy0, planet, duration, steps = 32) {
  const pts = new Float32Array((steps + 1) * 2);
  const GM = 1400000;
  const floorR = planet.r + 17;
  const pad = 18;
  let x = x0,
    y = y0,
    vx = vx0,
    vy = vy0;
  const substeps = 3;
  const dt = duration / steps / substeps;

  for (let i = 0; i <= steps; i++) {
    pts[i * 2] = x;
    pts[i * 2 + 1] = y;
    if (i < steps) {
      for (let s = 0; s < substeps; s++) {
        const dx = x - planet.x;
        const dy = y - planet.y;
        const r = Math.max(floorR * 0.85, Math.hypot(dx, dy));
        const pull = GM / (r * r * r);
        vx -= dx * pull * dt;
        vy -= dy * pull * dt;
        x += vx * dt;
        y += vy * dt;

        const ndx = x - planet.x;
        const ndy = y - planet.y;
        const nr = Math.hypot(ndx, ndy);
        if (nr < floorR) {
          const nx = ndx / (nr || 1);
          const ny = ndy / (nr || 1);
          x = planet.x + nx * floorR;
          y = planet.y + ny * floorR;
          const vn = vx * nx + vy * ny;
          if (vn < 0) {
            vx -= nx * vn * 1.12;
            vy -= ny * vn * 1.12;
          }
        }
        if (x < pad) {
          x = pad;
          if (vx < 0) vx *= -0.45;
        } else if (x > W - pad) {
          x = W - pad;
          if (vx > 0) vx *= -0.45;
        }
        if (y < pad) {
          y = pad;
          if (vy < 0) vy *= -0.45;
        } else if (y > H - pad) {
          y = H - pad;
          if (vy > 0) vy *= -0.45;
        }
      }
    }
  }
  return { pts, steps, endX: x, endY: y, endVx: vx, endVy: vy };
}

function sampleArc(arc, u) {
  const f = clamp(u) * arc.steps;
  const i = Math.min(arc.steps, Math.floor(f));
  const fr = f - i;
  const x = i < arc.steps ? lerp(arc.pts[i * 2], arc.pts[(i + 1) * 2], fr) : arc.pts[arc.steps * 2];
  const y =
    i < arc.steps
      ? lerp(arc.pts[i * 2 + 1], arc.pts[(i + 1) * 2 + 1], fr)
      : arc.pts[arc.steps * 2 + 1];
  return { x, y, index: i };
}

function cubicPos(m, u) {
  const inv = 1 - u;
  return [
    inv ** 3 * m.p0[0] +
      3 * inv ** 2 * u * m.p1[0] +
      3 * inv * u ** 2 * m.p2[0] +
      u ** 3 * m.p3[0],
    inv ** 3 * m.p0[1] +
      3 * inv ** 2 * u * m.p1[1] +
      3 * inv * u ** 2 * m.p2[1] +
      u ** 3 * m.p3[1],
  ];
}

function cubicAngle(m, u) {
  const inv = 1 - u;
  const dx =
    3 * inv * inv * (m.p1[0] - m.p0[0]) +
    6 * inv * u * (m.p2[0] - m.p1[0]) +
    3 * u * u * (m.p3[0] - m.p2[0]);
  const dy =
    3 * inv * inv * (m.p1[1] - m.p0[1]) +
    6 * inv * u * (m.p2[1] - m.p1[1]) +
    3 * u * u * (m.p3[1] - m.p2[1]);
  return Math.atan2(dy, dx);
}

let nextCascadeId = 0;

// Plan a recursive sub-missile cascade for a 3+ factor intercept at target (x, y).
// Weapon tiers and blast sizes step down cleanly from n -> n-1 -> ... -> 2 factors remaining.
export function createCascade(target, factors, earth, clock) {
  if (factors.length < 3) return null;
  const tree = buildCascadeTree(factors, 84);
  const rand = mulberry32(3737 + tree.product * 31 + Math.round(target.x + target.y));

  const nodes = new Map();
  const missiles = [];
  const bursts = [];
  const leafSpawns = [];

  const root = tree.nodes[0];
  const rootRadius = target.radius ?? 24;
  const b0 = orbitalBasis(target.x, target.y, earth);
  nodes.set(root.id, {
    node: root,
    endX: target.x,
    endY: target.y,
    endVx: target.vx ?? b0.tx * b0.vCirc * 0.95,
    endVy: target.vy ?? b0.ty * b0.vCirc * 0.95,
    end: 0,
    radius: rootRadius,
  });

  let maxEnd = 0.65;

  for (let d = 0; d < tree.depth; d++) {
    const parents = tree.levels[d];
    const isFinal = d === tree.depth - 1;
    const baseDur = Math.max(0.24, 0.39 * 0.92 ** d);
    const remainingFactors = Math.max(2, tree.factors.length - d);
    const burstWeapon = weaponFor(remainingFactors);
    const subWeapon = weaponFor(Math.max(2, remainingFactors - 1));
    const blastScale = Math.max(0.42, 0.76 ** d);

    for (const par of parents) {
      const pd = nodes.get(par.id);
      const t0 = pd.end;
      const cx = pd.endX;
      const cy = pd.endY;
      const basis = orbitalBasis(cx, cy, earth);

      bursts.push({
        time: t0,
        x: cx,
        y: cy,
        radius: pd.radius,
        blastScale,
        weapon: burstWeapon,
        isFinal,
      });

      const n = par.childrenIds.length;
      const stagger = Math.min(0.042, 0.1 / Math.max(1, n));

      par.childrenIds.forEach((cid, idx) => {
        const child = tree.nodes[cid];
        const lane = n > 1 ? idx / (n - 1) - 0.5 : 0;
        const dir = idx % 2 === 0 ? 1 : -1;
        // Compounded per-level recursive radius matching one-at-a-time splits.
        const childRadius = Math.max(
          7,
          (pd.radius / Math.cbrt(par.childFactor)) * 0.94,
        );

        if (isFinal) {
          // Hand off directly to native 3D Factoroids asteroids (both composite & prime)
          // right at the exact sub-missile impact site (cx, cy) at time t0.
          leafSpawns.push({
            x: cx,
            y: cy,
            vx: pd.endVx,
            vy: pd.endVy,
            time: t0,
            siblingIndex: idx,
            siblingCount: n,
            parentValue: par.value,
            parentRadius: pd.radius,
            radius: childRadius,
          });
          if (t0 + 0.6 > maxEnd) maxEnd = t0 + 0.6;
          return;
        }

        // Firework-like gravity-curved intermediate arc around the planet.
        const burstBoost = 1.48;
        const tangSpeed = basis.vCirc * burstBoost * (0.8 + Math.abs(lane) * 0.32);
        const radialKick =
          basis.vCirc *
          burstBoost *
          (lane * 0.36 + (d === 0 ? 0.14 : idx % 2 ? 0.16 : -0.14));
        const vx = basis.tx * dir * tangSpeed + basis.rx * radialKick;
        const vy = basis.ty * dir * tangSpeed + basis.ry * radialKick;

        const dur = baseDur + idx * stagger;
        const arc = integrateFireworkArc(cx, cy, vx, vy, earth, dur);
        const end = t0 + dur;
        if (end + 0.65 > maxEnd) maxEnd = end + 0.65;

        // Sweeping S-turn pursuit Bezier for the recursive 3D sub-missile.
        const dx = arc.endX - cx;
        const dy = arc.endY - cy;
        const span = Math.max(38, Math.hypot(dx, dy));
        const mid = sampleArc(arc, 0.48);
        const mdx = mid.x - earth.x;
        const mdy = mid.y - earth.y;
        const mr = Math.hypot(mdx, mdy) || 1;
        const peelSide = idx % 2 === 0 ? 1 : -1;
        const perpX = (-dy / span) * peelSide;
        const perpY = (dx / span) * peelSide;
        const peelDist = Math.max(36, span * 0.62);

        const p0 = [cx, cy];
        const p1 = [
          clamp(cx + (mdx / mr) * peelDist * 0.55 + perpX * peelDist * 0.72, 18, W - 18),
          clamp(cy + (mdy / mr) * peelDist * 0.55 + perpY * peelDist * 0.72, 18, H - 18),
        ];
        const p2 = [
          clamp(arc.endX - dx * 0.18 + (mdx / mr) * peelDist * 0.35 - perpX * peelDist * 0.22, 18, W - 18),
          clamp(arc.endY - dy * 0.18 + (mdy / mr) * peelDist * 0.35 - perpY * peelDist * 0.22, 18, H - 18),
        ];
        const p3 = [arc.endX, arc.endY];

        const launchDelay = 0.03 + idx * 0.012;
        missiles.push({
          start: t0 + launchDelay,
          end,
          p0,
          p1,
          p2,
          p3,
          scale: clamp(1.0 - (d + 1) * 0.09, 0.68, 1.05),
          weapon: subWeapon,
        });

        nodes.set(cid, {
          node: child,
          arc,
          start: t0,
          end,
          endX: arc.endX,
          endY: arc.endY,
          endVx: arc.endVx,
          endVy: arc.endVy,
          radius: childRadius,
          tint: asteroidTint(child.value),
          seed: rand(),
        });
      });
    }
  }

  // Persistent rock objects for native Three.js 3D glacier meshes + plasma.js wakes.
  const id = ++nextCascadeId;
  const liveRockCache = new Map();
  for (const item of nodes.values()) {
    if (item.node.depth === 0) continue;
    liveRockCache.set(item.node.id, {
      id: -(id * 1000 + item.node.id),
      value: item.node.value,
      tint: item.tint,
      radius: item.radius,
      x: item.arc.pts[0],
      y: item.arc.pts[1],
      vx: 0,
      vy: 0,
      age: 0,
      speed: 1,
      prime: false,
      orbit: {
        prime: false,
        lane: item.node.siblingIndex / Math.max(1, item.node.siblingCount),
      },
      trail: [],
      _lastTrailAge: -1,
    });
  }

  return {
    id,
    tree,
    earth,
    startClock: clock,
    duration: maxEnd,
    nodes: [...nodes.values()],
    missiles,
    bursts,
    leafSpawns,
    liveRockCache,
    lastAudioT: -0.01,
    lastBurstT: -0.01,
    done(clockNow) {
      return clockNow - this.startClock >= this.duration;
    },
  };
}

export function liveCascadeRocks(cascades, clockNow) {
  const active = [];
  for (const cascade of cascades) {
    const t = clockNow - cascade.startClock;
    if (t < 0 || t > cascade.duration) continue;
    for (const item of cascade.nodes) {
      if (item.node.depth === 0 || t < item.start || t >= item.end) continue;
      const u = clamp((t - item.start) / Math.max(0.04, item.end - item.start));
      const s = sampleArc(item.arc, u);
      const prev = sampleArc(item.arc, Math.max(0, u - 0.04));
      const rock = cascade.liveRockCache.get(item.node.id);
      if (!rock) continue;
      rock.x = s.x;
      rock.y = s.y;
      rock.vx = (s.x - prev.x) * 30;
      rock.vy = (s.y - prev.y) * 30;
      rock.age = t - item.start;
      if (rock.trail.length === 0 || rock.age - rock._lastTrailAge >= 0.04) {
        rock.trail.push(trailSample(rock, cascade.earth, rock.trail.at(-1)));
        if (rock.trail.length > TRAIL_LIMIT) rock.trail.shift();
        rock._lastTrailAge = rock.age;
      }
      active.push(rock);
    }
  }
  return active;
}

export function liveCascadeMissiles(cascades, clockNow) {
  const active = [];
  for (const cascade of cascades) {
    const t = clockNow - cascade.startClock;
    if (t < 0 || t > cascade.duration) continue;
    for (let i = 0; i < cascade.missiles.length; i++) {
      const m = cascade.missiles[i];
      if (t < m.start || t > m.end) continue;
      const u = clamp((t - m.start) / Math.max(0.04, m.end - m.start));
      const prog = 0.32 * u + 0.68 * u * u;
      const [x, y] = cubicPos(m, prog);
      const angle = cubicAngle(m, Math.min(0.995, prog));
      const travel = Math.hypot(x - m.p0[0], y - m.p0[1]);
      active.push({
        key: `c${cascade.id}:${i}`,
        x,
        y,
        angle,
        travel: Math.max(11, travel),
        elapsed: t - m.start,
        scale: m.scale,
        weapon: m.weapon,
      });
    }
  }
  return active;
}

export function stepCascadeBursts(cascade, clockNow, bursts) {
  const cur = clockNow - cascade.startClock;
  const prev = cascade.lastBurstT;
  if (cur <= prev) return;
  cascade.lastBurstT = cur;
  for (const b of cascade.bursts) {
    if (prev < b.time && cur >= b.time) {
      bursts.push({
        x: b.x,
        y: b.y,
        time: cascade.startClock + b.time,
        type: b.isFinal && cascade.tree.leafIsPrime ? "prime" : "split",
        count: b.isFinal ? 16 : 14,
        radius: b.radius,
        blastScale: b.blastScale,
        angle: 0,
        weapon: b.weapon,
      });
    }
  }
}

export function stepCascadeAudio(cascade, clockNow, audio) {
  if (!audio) return;
  const cur = clockNow - cascade.startClock;
  const prev = cascade.lastAudioT;
  if (cur <= prev) return;
  cascade.lastAudioT = cur;

  let lastLaunch = -1;
  for (const m of cascade.missiles) {
    if (prev < m.start && cur >= m.start && m.start - lastLaunch > 0.08) {
      lastLaunch = m.start;
      audio.effect("launch", m.p0[0], (m.weapon.chassis ?? 0) + 2);
    }
  }
  let lastHit = -1;
  for (const b of cascade.bursts) {
    if (prev < b.time && cur >= b.time && b.time - lastHit > 0.055) {
      lastHit = b.time;
      audio.effect("split", b.x, b.weapon.power);
      if (b.isFinal && cascade.tree.leafIsPrime) audio.effect("reentry", b.x);
    }
  }
}

function drawContrail(c, pts, color, maxWidth, alpha) {
  if (pts.length < 2 || alpha <= 0.01) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  for (let i = 1; i < pts.length; i++) {
    const u = i / (pts.length - 1);
    c.strokeStyle = color;
    c.globalAlpha = clamp(alpha * u * u * 0.85);
    c.lineWidth = Math.max(0.5, maxWidth * u);
    c.beginPath();
    c.moveTo(pts[i - 1][0], pts[i - 1][1]);
    c.lineTo(pts[i][0], pts[i][1]);
    c.stroke();
  }
  c.restore();
}

// Draw 2D overlays for active cascades: dotted intermediate paths, Factoroids numerals,
// and curved glowing sub-missile pursuit contrails (3D meshes, wakes, missiles & blasts
// are rendered natively by Three.js).
export function drawCascade(c, cascade, clockNow, numeralSize) {
  const t = clockNow - cascade.startClock;
  if (t < 0 || t > cascade.duration) return;

  for (const item of cascade.nodes) {
    if (item.node.depth === 0 || t < item.start || t >= item.end) continue;
    const u = clamp((t - item.start) / Math.max(0.04, item.end - item.start));
    const sample = sampleArc(item.arc, u);
    const { pts, steps } = item.arc;

    if (sample.index < steps - 1) {
      c.save();
      c.strokeStyle = item.tint;
      c.globalAlpha = 0.45;
      c.setLineDash([2, 5]);
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(sample.x, sample.y);
      for (let i = sample.index + 1; i <= steps; i++) {
        c.lineTo(pts[i * 2], pts[i * 2 + 1]);
      }
      c.stroke();
      c.restore();
    }

    const rock = cascade.liveRockCache.get(item.node.id);
    if (rock) {
      c.save();
      drawAsteroidNumber(
        c,
        rock,
        visibleRadius(rock, cascade.earth),
        numeralSize,
        item.tint,
      );
      c.restore();
    }
  }

  for (const m of cascade.missiles) {
    if (t < m.start || t > m.end + 0.42) continue;
    const u = clamp((t - m.start) / Math.max(0.04, m.end - m.start));
    const prog = 0.32 * u + 0.68 * u * u;
    const fade = t <= m.end ? 0.8 : (1 - (t - m.end) / 0.42) * 0.5;
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      pts.push(cubicPos(m, clamp(prog - (1 - i / 12) * 0.6)));
    }
    drawContrail(c, pts, m.weapon.color, 2.2 * m.scale, fade * 0.72);
    drawContrail(c, pts.slice(-5), "#fff6db", 1.1 * m.scale, fade * 0.78);
  }
}
