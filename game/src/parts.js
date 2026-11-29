// TUMBLEYARD — parts.js
// The things a player builds with: beams, blocks, wheels, balls,
// ropes and pins, plus the ready-made scenes (tower, bridge, car)
// the game offers as starting points. Every part is built out of
// the Verlet particles and constraints in physics.js.

import { Constraint, Particle, StaticSegment } from './physics.js';

export const WOOD = '#b07a3a';
export const WOOD_DARK = '#8a5c28';
export const STEEL = '#7d8aa0';
export const STEEL_DARK = '#5d6a80';
export const ROPE = '#a98a56';
export const BALL = '#e4572e';
export const WHEEL = '#2e3440';
export const PIN = '#f2b705';

// One entry in the game's part list: what the HUD counts and what
// the eraser removes. `particles` are the part's own points.
export class Part {
  constructor(kind, particles, extras = {}) {
    this.kind = kind;
    this.particles = particles;
    Object.assign(this, extras);
  }

  center() {
    let x = 0;
    let y = 0;
    let n = 0;
    for (const p of this.particles) {
      if (p.dead) continue;
      x += p.x;
      y += p.y;
      n++;
    }
    if (n === 0) return { x: 0, y: 0 };
    return { x: x / n, y: y / n };
  }

  alive() {
    return this.particles.some((p) => !p.dead);
  }
}

export function makeBeam(world, x1, y1, x2, y2, group = null) {
  group = group ?? world.newGroup();
  const a = world.addParticle(new Particle(x1, y1, 7, 1, { group, color: WOOD }));
  const b = world.addParticle(new Particle(x2, y2, 7, 1, { group, color: WOOD }));
  world.addConstraint(new Constraint(a, b, { stiff: 1, breakAt: 1.6, kind: 'beam' }));
  world.addEdge(a, b, group); // its solid side: balls roll on it
  return new Part('beam', [a, b]);
}

export function makeBlock(world, cx, cy, w, h, angle = 0, group = null) {
  group = group ?? world.newGroup();
  const hw = w / 2;
  const hh = h / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const corners = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([lx, ly]) => {
    const x = cx + lx * cos - ly * sin;
    const y = cy + lx * sin + ly * cos;
    return world.addParticle(new Particle(x, y, 5, 1.4, { group, color: STEEL }));
  });
  const link = (i, j, diag = false) => {
    world.addConstraint(
      new Constraint(corners[i], corners[j], {
        stiff: 1,
        breakAt: diag ? 1.35 : 1.45,
        kind: diag ? 'brace' : 'edge',
      }),
    );
  };
  link(0, 1);
  link(1, 2);
  link(2, 3);
  link(3, 0);
  link(0, 2, true);
  link(1, 3, true);
  // Solid sides, so the block below catches the corners above it.
  world.addEdge(corners[0], corners[1], group);
  world.addEdge(corners[1], corners[2], group);
  world.addEdge(corners[2], corners[3], group);
  world.addEdge(corners[3], corners[0], group);
  return new Part('block', corners, { w, h });
}

export function makeWheel(world, x, y, r = 20, group = null) {
  group = group ?? world.newGroup();
  const p = world.addParticle(new Particle(x, y, r, 2.2, { group, color: WHEEL, friction: 0.015 }));
  return new Part('wheel', [p], { radius: r });
}

export function makeBall(world, x, y, r = 16) {
  const group = world.newGroup();
  const p = world.addParticle(new Particle(x, y, r, 1.6, { group, color: BALL, friction: 0.06 }));
  return new Part('ball', [p], { radius: r });
}

export function makeRope(world, x1, y1, x2, y2, segments = 8) {
  const group = world.newGroup();
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    // The anchor end is pinned in place; the rest hangs free.
    const p = world.addParticle(new Particle(x, y, 4, i === 0 ? 0 : 0.4, { group, color: ROPE }));
    pts.push(p);
    if (i > 0) {
      world.addConstraint(new Constraint(pts[i - 1], p, { stiff: 0.9, breakAt: 1.9, kind: 'rope' }));
    }
  }
  return new Part('rope', pts, { segments });
}

// A pin fixes one nearby particle in place (or marks an anchor point).
export function makePin(world, x, y) {
  const group = world.newGroup();
  const p = world.addParticle(new Particle(x, y, 6, 0, { group, color: PIN }));
  // Weld to the closest free particle so a pin can hold a structure up.
  let best = null;
  let bestD = 34;
  for (const q of world.particles) {
    if (q === p || q.fixed || q.dead) continue;
    const d = Math.hypot(q.x - x, q.y - y);
    if (d < bestD) {
      best = q;
      bestD = d;
    }
  }
  if (best) world.addConstraint(new Constraint(p, best, { rest: 0, stiff: 1, kind: 'pin' }));
  return new Part('pin', [p]);
}

// ---- Ready-made scenes -------------------------------------------------

export function buildTower(world, parts, baseX, groundY) {
  // A brick pyramid: each block rests on two below it, so the stack
  // is genuinely stable — a single column of point contacts topples
  // in any Verlet engine, and this game should show structures
  // that stand. A ball balances on the cap, a rope flag at the side.
  const bw = 74;
  const bh = 30;
  const gap = 8; // visible mortar gap; corners stay 8px apart
  const rows = [
    [baseX - 120, baseX - 40, baseX + 40, baseX + 120],
    [baseX - 80, baseX, baseX + 80],
    [baseX - 40, baseX + 40],
    [baseX],
  ];
  rows.forEach((centers, row) => {
    const y = groundY - bh / 2 - row * (bh + gap);
    for (const cx of centers) parts.push(makeBlock(world, cx, y, bw, bh, 0));
  });
  const topY = groundY - bh / 2 - 3 * (bh + gap);
  parts.push(makeBall(world, baseX, topY - bh / 2 - 16, 15));
  parts.push(makeRope(world, baseX + 190, groundY - 190, baseX + 190, groundY - 120, 7));
  return parts;
}

export function buildBridge(world, parts, gapX1, gapX2, groundY) {
  // One shared-particle deck across the gap: joints never spawn
  // overlapped, so the bridge is born calm. Diagonal braces hang
  // below each span, and both ends are pinned to the cliffs.
  const deckY = groundY - 46;
  const span = gapX2 - gapX1;
  const n = 5;
  const group = world.newGroup();
  const deck = [];
  for (let i = 0; i <= n; i++) {
    const x = gapX1 + (span * i) / n;
    deck.push(world.addParticle(new Particle(x, deckY, 7, 1, { group, color: WOOD })));
    if (i > 0) {
      world.addConstraint(new Constraint(deck[i - 1], deck[i], { stiff: 1, breakAt: 1.6, kind: 'beam' }));
      world.addEdge(deck[i - 1], deck[i], group);
    }
  }
  const mids = [];
  for (let i = 0; i < n; i++) {
    const mx = (deck[i].x + deck[i + 1].x) / 2;
    const mid = world.addParticle(new Particle(mx, deckY + 26, 6, 0.8, { group, color: WOOD }));
    world.addConstraint(new Constraint(deck[i], mid, { stiff: 1, breakAt: 1.6, kind: 'brace' }));
    world.addConstraint(new Constraint(mid, deck[i + 1], { stiff: 1, breakAt: 1.6, kind: 'brace' }));
    world.addEdge(deck[i], mid, group);
    world.addEdge(mid, deck[i + 1], group);
    mids.push(mid);
  }
  // One part for the whole bridge (deck joints + brace midpoints),
  // so erasing it removes the bridge and nothing else.
  parts.push(new Part('deck', [...deck, ...mids], { deckCount: deck.length }));
  // Pin both ends of the deck to the cliffs.
  parts.push(makePin(world, gapX1 + 2, deckY));
  parts.push(makePin(world, gapX2 - 2, deckY));
  // A ball dropped on the deck rolls into the sag and rests there.
  parts.push(makeBall(world, gapX1 + 40, deckY - 18, 16));
  parts.push(makeBall(world, gapX2 + 90, groundY - 120, 13));
  return parts;
}

export function buildCar(world, parts, x, groundY) {
  // A little buggy: a steel plate body on two wheels, with vertical
  // axles from the body's bottom corners to the wheel hubs. A plate
  // (not a single beam) is the chassis because a beam held by two
  // axles rotates and drags on the ground; the plate stays level.
  // Body and wheels share one group, so the body's edges never
  // shove its own wheels.
  const group = world.newGroup();
  const body = makeBlock(world, x, groundY - 55, 76, 24, 0, group);
  parts.push(body);
  const wheelL = makeWheel(world, x - 38, groundY - 20, 20, group);
  const wheelR = makeWheel(world, x + 38, groundY - 20, 20, group);
  parts.push(wheelL, wheelR);
  // Axles: body bottom corners to wheel hubs.
  world.addConstraint(new Constraint(body.particles[3], wheelL.particles[0], { stiff: 1, kind: 'axle' }));
  world.addConstraint(new Constraint(body.particles[2], wheelR.particles[0], { stiff: 1, kind: 'axle' }));
  // A ball as cargo, resting on the body's top edge.
  parts.push(makeBall(world, x, groundY - 55 - 12 - 14, 13));
  return { body, wheelL, wheelR };
}

export function flatGround(world, width, groundY) {
  world.addStatic(new StaticSegment(0, groundY, width, groundY, { oneSided: true }));
}

export function gapGround(world, width, groundY, gapX1, gapX2) {
  world.addStatic(new StaticSegment(0, groundY, gapX1, groundY, { oneSided: true }));
  world.addStatic(new StaticSegment(gapX2, groundY, width, groundY, { oneSided: true }));
  // Cliff faces down into the pit so things can fall in.
  world.addStatic(new StaticSegment(gapX1, groundY, gapX1, groundY + 140));
  world.addStatic(new StaticSegment(gapX2, groundY, gapX2, groundY + 140));
}

export function rampGround(world, width, groundY) {
  world.addStatic(new StaticSegment(0, groundY, width * 0.42, groundY, { oneSided: true }));
  // The launch ramp: a slope up to a lip the car flies off.
  world.addStatic(new StaticSegment(width * 0.42, groundY, width * 0.72, groundY - 150, { oneSided: true }));
  world.addStatic(new StaticSegment(width * 0.72, groundY - 150, width * 0.78, groundY - 150, { oneSided: true }));
  world.addStatic(new StaticSegment(width * 0.78, groundY, width, groundY, { oneSided: true }));
}
