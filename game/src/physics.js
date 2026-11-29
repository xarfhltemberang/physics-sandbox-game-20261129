// TUMBLEYARD — physics.js
// A small 2D physics engine written from scratch for this game.
// Verlet point masses joined by distance constraints, solved by
// position-based relaxation, with circle collisions against static
// segments (ground, walls, ramps) and against each other.
//
// Nothing here is copied from a library: every line was written
// for this game in this session.

export class Particle {
  constructor(x, y, radius, mass, opts = {}) {
    this.x = x;
    this.y = y;
    this.px = x; // previous position (Verlet)
    this.py = y;
    this.r = radius;
    this.mass = mass;
    this.invMass = mass === 0 ? 0 : 1 / mass;
    this.fixed = mass === 0;
    this.group = opts.group ?? -1; // parts of one body share a group
    this.color = opts.color ?? '#8a8f98';
    this.friction = opts.friction ?? 0.12; // ground grip: wheels roll, blocks grip
    this.dead = false;
  }

  speedSq() {
    const vx = this.x - this.px;
    const vy = this.y - this.py;
    return vx * vx + vy * vy;
  }
}

export class Constraint {
  constructor(a, b, opts = {}) {
    this.a = a;
    this.b = b;
    this.rest = opts.rest ?? Math.hypot(b.x - a.x, b.y - a.y);
    this.stiff = opts.stiff ?? 1; // 0..1, how rigid the link is
    this.breakAt = opts.breakAt ?? 0; // 0 = never breaks; else max stretch factor
    this.kind = opts.kind ?? 'link';
    this.dead = false;
  }

  solve() {
    const a = this.a;
    const b = this.b;
    if (a.dead || b.dead) return;
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return;
    if (this.breakAt > 0 && dist > this.rest * this.breakAt) {
      this.dead = true; // wood snaps when overstretched
      return;
    }
    const diff = (dist - this.rest) / dist;
    const wSum = a.invMass + b.invMass;
    if (wSum === 0) return;
    const corr = diff * this.stiff;
    dx *= corr;
    dy *= corr;
    const fa = a.invMass / wSum;
    const fb = b.invMass / wSum;
    if (!a.fixed) {
      a.x += dx * fa;
      a.y += dy * fa;
    }
    if (!b.fixed) {
      b.x -= dx * fb;
      b.y -= dy * fb;
    }
  }
}

// A static line segment the particles bounce off (ground, walls, ramps).
export class StaticSegment {
  constructor(x1, y1, x2, y2, opts = {}) {
    this.x1 = x1;
    this.y1 = y1;
    this.x2 = x2;
    this.y2 = y2;
    this.color = opts.color ?? '#5c7a4d';
    this.top = opts.top ?? '#6f9a58';
    // Floors and ramps are one-sided: their solid side is the side
    // a player builds on, and anything that ends up under the line
    // (pushed there by the solver after the contact pass) is snapped
    // back up. Walls and cliff faces stay two-sided.
    this.oneSided = opts.oneSided ?? false;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    this.nx = opts.nx ?? dy / len;
    this.ny = opts.ny ?? -dx / len;
  }
}

export class World {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.particles = [];
    this.constraints = [];
    this.statics = [];
    // Dynamic edges: the solid sides of beams and blocks, so a
    // corner rests on the plate below it instead of slipping past
    // the corner particle and sinking through the whole stack.
    this.edges = [];
    this.gravity = 1400; // px / s^2, downward
    this.damping = 0.999;
    this.iterations = 10; // constraint relaxation passes per substep
    this.substeps = 3;
    this.events = []; // { type: 'hit', mag } for sound + sparks
    this.time = 0;
    this.nextGroup = 1;
    // Drivers: a constant acceleration applied to a particle every
    // substep (a motor). Applied inside integrate so the rate is
    // right however many substeps a frame uses.
    this.drivers = [];
  }

  newGroup() {
    return this.nextGroup++;
  }

  addParticle(p) {
    this.particles.push(p);
    return p;
  }

  addConstraint(c) {
    this.constraints.push(c);
    return c;
  }

  addStatic(s) {
    this.statics.push(s);
    return s;
  }

  // A solid side of a part: the segment between two of its
  // particles, which other parts' particles rest and roll on.
  addEdge(a, b, group) {
    const e = { a, b, group };
    this.edges.push(e);
    return e;
  }

  // A motor: constant acceleration (px/s^2) on one particle.
  addDriver(p, ax, ay) {
    this.drivers.push({ p, ax, ay });
  }

  clearDrivers() {
    this.drivers.length = 0;
  }

  removeParticle(p) {
    p.dead = true;
  }

  removeConstraintsOf(p) {
    for (const c of this.constraints) {
      if (c.a === p || c.b === p) c.dead = true;
    }
  }

  sweep() {
    this.particles = this.particles.filter((p) => !p.dead);
    this.constraints = this.constraints.filter((c) => !c.dead);
    this.edges = this.edges.filter((e) => !e.a.dead && !e.b.dead);
  }

  // Radial blast: shove particles away and snap nearby links.
  explode(x, y, radius, power) {
    for (const p of this.particles) {
      if (p.fixed || p.dead) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d < radius && d > 1) {
        const f = (1 - d / radius) * power;
        p.px -= (dx / d) * f;
        p.py -= (dy / d) * f;
      }
    }
    for (const c of this.constraints) {
      const mx = (c.a.x + c.b.x) / 2;
      const my = (c.a.y + c.b.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius * 0.7) c.dead = true;
    }
    this.events.push({ type: 'boom', mag: 1 });
  }

  step(dt) {
    this.time += dt;
    const h = dt / this.substeps;
    for (let s = 0; s < this.substeps; s++) {
      this.integrate(h);
      for (let i = 0; i < this.iterations; i++) {
        for (const c of this.constraints) c.solve();
      }
      this.collide();
    }
    this.sweep();
  }

  integrate(h) {
    const g = this.gravity * h * h;
    for (const p of this.particles) {
      if (p.fixed || p.dead) continue;
      const vx = (p.x - p.px) * this.damping;
      const vy = (p.y - p.py) * this.damping;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + g;
    }
    for (const d of this.drivers) {
      if (d.p.fixed || d.p.dead) continue;
      d.p.x += d.ax * h * h;
      d.p.y += d.ay * h * h;
    }
  }

  collide() {
    // Particles against each other first (different bodies only),
    // then against the static segments: statics get the last word
    // each substep, so a particle shoved under the floor by another
    // particle is snapped back in the same pass.
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      if (a.dead) continue;
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        if (b.dead || a.group === b.group) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const rr = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const overlap = (rr - d) / d;
        const wSum = a.invMass + b.invMass;
        if (wSum === 0) continue;
        const fa = a.invMass / wSum;
        const fb = b.invMass / wSum;
        const ox = dx * overlap;
        const oy = dy * overlap;
        if (!a.fixed) {
          a.x -= ox * fa;
          a.y -= oy * fa;
        }
        if (!b.fixed) {
          b.x += ox * fb;
          b.y += oy * fb;
        }
        // Friction: damp the tangential relative velocity so stacked
        // blocks grip instead of sliding off each other.
        const tx = -dy / d;
        const ty = dx / d;
        const rvx = (a.x - a.px) - (b.x - b.px);
        const rvy = (a.y - a.py) - (b.y - b.py);
        const vt = rvx * tx + rvy * ty;
        const mu = 0.25;
        const f = vt * mu;
        if (!a.fixed) {
          a.px += tx * f * fb;
          a.py += ty * f * fb;
        }
        if (!b.fixed) {
          b.px -= tx * f * fa;
          b.py -= ty * f * fa;
        }
        const impact = Math.abs((a.x - a.px - (b.x - b.px)) * dx + (a.y - a.py - (b.y - b.py)) * dy) / d;
        if (impact > 2.5) this.events.push({ type: 'hit', mag: Math.min(1, impact / 12) });
      }
    }
    // Particles against static segments.
    for (const p of this.particles) {
      if (p.fixed || p.dead) continue;
      for (const s of this.statics) {
        this.collideSegment(p, s);
      }
      // Particles against the solid edges of other parts: a corner
      // rests on the plate below it, a ball rolls along a beam.
      for (const e of this.edges) {
        if (e.group === p.group || e.a.dead || e.b.dead) continue;
        const mx = (e.a.x + e.b.x) / 2;
        const my = (e.a.y + e.b.y) / 2;
        if (Math.abs(p.x - mx) > 90 || Math.abs(p.y - my) > 90) continue;
        this.collideEdge(p, e);
      }
      // Walls and ceiling of the world.
      if (p.x < p.r) {
        p.x = p.r;
        this.bounce(p, 1, 0);
      } else if (p.x > this.width - p.r) {
        p.x = this.width - p.r;
        this.bounce(p, -1, 0);
      }
      if (p.y < p.r) {
        p.y = p.r;
        this.bounce(p, 0, 1);
      }
    }
  }

  // A particle against a part's solid edge: push it out to its
  // radius from the edge line, toward the side its previous
  // position was on, so a corner can never sink through the plate
  // it rests on when the plate tilts.
  collideEdge(p, e) {
    const dx = e.b.x - e.a.x;
    const dy = e.b.y - e.a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return;
    const tRaw = ((p.x - e.a.x) * dx + (p.y - e.a.y) * dy) / len2;
    const t = Math.max(0, Math.min(1, tRaw));
    const cx = e.a.x + dx * t;
    const cy = e.a.y + dy * t;
    const d = Math.hypot(p.x - cx, p.y - cy);
    if (d >= p.r || d === 0) return;
    let nx;
    let ny;
    if (tRaw > 0.02 && tRaw < 0.98) {
      // Mid-edge: push to the side the particle came from.
      const side = (p.px - e.a.x) * -dy + (p.py - e.a.y) * dx;
      const len = Math.sqrt(len2);
      if (side >= 0) {
        nx = -dy / len;
        ny = dx / len;
      } else {
        nx = dy / len;
        ny = -dx / len;
      }
    } else {
      // Near a corner: push radially out from the closest point.
      nx = (p.x - cx) / d;
      ny = (p.y - cy) / d;
    }
    p.x = cx + nx * p.r;
    p.y = cy + ny * p.r;
    this.surfaceResponse(p, nx, ny);
  }

  collideSegment(p, s) {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len2 = dx * dx + dy * dy;
    const len = Math.sqrt(len2) || 1;
    const tRaw = len2 === 0 ? 0 : ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
    const t = Math.max(0, Math.min(1, tRaw));
    const cx = s.x1 + dx * t;
    const cy = s.y1 + dy * t;
    let nx;
    let ny;
    // One-sided floors: snap anything under the line back to the
    // surface, however deep the solver pushed it (within a band, so
    // a ball legitimately far below an overhang is left alone).
    if (s.oneSided && tRaw >= 0 && tRaw <= 1) {
      const signed = (p.x - s.x1) * s.nx + (p.y - s.y1) * s.ny;
      if (signed < p.r && signed > -50) {
        p.x = cx + s.nx * p.r;
        p.y = cy + s.ny * p.r;
        this.surfaceResponse(p, s.nx, s.ny);
        return;
      }
    }
    const d = Math.hypot(p.x - cx, p.y - cy);
    if (d < p.r) {
      // Resting contact: push out toward the side the particle came
      // from (its previous position). A radial push would shove a
      // particle that dips under the line even deeper instead of
      // back up — that is how things tunneled through the floor.
      const side = (p.px - s.x1) * -dy + (p.py - s.y1) * dx;
      if (side >= 0) {
        nx = -dy / len;
        ny = dx / len;
      } else {
        nx = dy / len;
        ny = -dx / len;
      }
      p.x = cx + nx * p.r;
      p.y = cy + ny * p.r;
      this.surfaceResponse(p, nx, ny);
      return;
    }
    // Swept test: did this substep's path (previous position to now,
    // which includes the constraint solver's shoves) cross the
    // segment? Without it a fast or heavily loaded particle tunnels
    // straight through the ground and never comes back.
    const ox = p.x - p.px;
    const oy = p.y - p.py;
    const denom = ox * dy - oy * dx;
    if (denom !== 0 && (ox !== 0 || oy !== 0)) {
      const qx = s.x1 - p.px;
      const qy = s.y1 - p.py;
      const tt = (qx * dy - qy * dx) / denom;
      const uu = (qx * oy - qy * ox) / denom;
      if (tt >= 0 && tt <= 1 && uu >= 0 && uu <= 1) {
        const ix = p.px + ox * tt;
        const iy = p.py + oy * tt;
        // Normal points to the side the particle came from.
        const side = (p.px - s.x1) * -dy + (p.py - s.y1) * dx;
        const len = Math.sqrt(len2) || 1;
        if (side >= 0) {
          nx = -dy / len;
          ny = dx / len;
        } else {
          nx = dy / len;
          ny = -dx / len;
        }
        p.x = ix + nx * p.r;
        p.y = iy + ny * p.r;
        this.surfaceResponse(p, nx, ny);
      }
    }
  }

  // Bounce off a surface along its normal, plus a little friction
  // for resting contact so wheels roll instead of sliding forever.
  surfaceResponse(p, nx, ny) {
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    const vn = vx * nx + vy * ny;
    if (vn < 0) {
      p.px = p.x - (vx - vn * nx * 1.4);
      p.py = p.y - (vy - vn * ny * 1.4);
      if (vn < -3) this.events.push({ type: 'hit', mag: Math.min(1, -vn / 14) });
    } else if (vn > -0.6) {
      const tx = -ny;
      const ty = nx;
      const vt = vx * tx + vy * ty;
      const f = p.friction ?? 0.12;
      p.px = p.x - (vx - vt * tx * f);
      p.py = p.y - (vy - vt * ty * f);
    }
  }

  bounce(p, nx, ny) {
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    const vn = vx * nx + vy * ny;
    if (vn < 0) {
      p.px = p.x - (vx - vn * nx * 1.5);
      p.py = p.y - (vy - vn * ny * 1.5);
    }
  }
}
