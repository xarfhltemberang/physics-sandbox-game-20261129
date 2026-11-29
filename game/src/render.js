// TUMBLEYARD — render.js
// Everything the player sees: sky, hills, goal line, ground, and
// every part drawn from its live particles, so a structure visibly
// bends, snaps and tumbles as the physics runs.

import { BALL, PIN, ROPE, STEEL_DARK, WHEEL, WOOD, WOOD_DARK } from './parts.js';

export function drawWorld(ctx, world, parts, opts) {
  const W = world.width;
  const H = world.height;
  const groundY = opts.groundY;
  const goalY = opts.goalY;

  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#7ec3ee');
  sky.addColorStop(0.55, '#a8d8f5');
  sky.addColorStop(1, '#e8f4fb');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Sun.
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1120, 92, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 77, 0.35)';
  ctx.beginPath();
  ctx.arc(1120, 92, 62, 0, Math.PI * 2);
  ctx.fill();

  // Clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  drawCloud(ctx, 220, 110, 1);
  drawCloud(ctx, 560, 70, 0.7);
  drawCloud(ctx, 880, 150, 0.85);

  // Distant hills.
  ctx.fillStyle = '#8fbf7f';
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.quadraticCurveTo(240, groundY - 130, 520, groundY);
  ctx.quadraticCurveTo(820, groundY - 90, 1120, groundY);
  ctx.quadraticCurveTo(1220, groundY - 40, 1280, groundY);
  ctx.closePath();
  ctx.fill();

  // Build grid (light dots, helps line parts up).
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let x = 40; x < W; x += 40) {
    for (let y = 40; y < groundY; y += 40) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Goal line: build above this and you win.
  ctx.save();
  ctx.setLineDash([14, 10]);
  ctx.strokeStyle = '#e4572e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, goalY);
  ctx.lineTo(W, goalY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#e4572e';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('▲  GOAL LINE — build above this!', 16, goalY - 10);
  ctx.restore();

  // Static ground / ramps / cliffs.
  for (const s of world.statics) {
    ctx.strokeStyle = s.color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
    ctx.strokeStyle = s.top;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1 - 4);
    ctx.lineTo(s.x2, s.y2 - 4);
    ctx.stroke();
  }

  // Parts, drawn from their live particles.
  for (const part of parts) {
    if (!part.alive()) continue;
    if (part.kind === 'beam') drawBeam(ctx, part);
    else if (part.kind === 'deck') drawDeck(ctx, part);
    else if (part.kind === 'block') drawBlock(ctx, part);
    else if (part.kind === 'wheel') drawWheel(ctx, part);
    else if (part.kind === 'ball') drawBall(ctx, part);
    else if (part.kind === 'rope') drawRope(ctx, part);
    else if (part.kind === 'pin') drawPin(ctx, part);
  }

  // Drag preview (ghost shape while placing a beam/block/rope).
  if (opts.preview) drawPreview(ctx, opts.preview);
}

function drawCloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 26 * s, 0, Math.PI * 2);
  ctx.arc(x + 28 * s, y - 10 * s, 22 * s, 0, Math.PI * 2);
  ctx.arc(x + 56 * s, y, 24 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawDeck(ctx, part) {
  // The bridge deck: a wooden polyline through its joints, with
  // diagonal braces hanging below each span.
  const deck = part.particles.slice(0, part.deckCount);
  const mids = part.particles.slice(part.deckCount);
  ctx.strokeStyle = WOOD;
  ctx.lineCap = 'round';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(deck[0].x, deck[0].y);
  for (let i = 1; i < deck.length; i++) ctx.lineTo(deck[i].x, deck[i].y);
  ctx.stroke();
  ctx.strokeStyle = WOOD_DARK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(deck[0].x, deck[0].y);
  for (let i = 1; i < deck.length; i++) ctx.lineTo(deck[i].x, deck[i].y);
  ctx.stroke();
  ctx.strokeStyle = WOOD;
  ctx.lineWidth = 8;
  for (let i = 0; i < mids.length; i++) {
    ctx.beginPath();
    ctx.moveTo(deck[i].x, deck[i].y);
    ctx.lineTo(mids[i].x, mids[i].y);
    ctx.lineTo(deck[i + 1].x, deck[i + 1].y);
    ctx.stroke();
  }
  for (const p of deck) {
    ctx.fillStyle = '#5e3d16';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBeam(ctx, part) {
  const [a, b] = part.particles;
  ctx.strokeStyle = WOOD;
  ctx.lineCap = 'round';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = WOOD_DARK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  // Rivets at the joints.
  for (const p of [a, b]) {
    ctx.fillStyle = '#5e3d16';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBlock(ctx, part) {
  const pts = part.particles;
  // A block whose joints have been blasted apart no longer reads as
  // a plate: draw its surviving edges as planks and its corners as
  // debris chunks instead of a giant warped quad.
  const restW = part.w;
  const restH = part.h;
  const edge = (i, j, rest) => Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) / rest;
  const deformed =
    edge(0, 1, restW) > 1.35 || edge(1, 2, restH) > 1.35 || edge(2, 3, restW) > 1.35 || edge(3, 0, restH) > 1.35;
  if (deformed) {
    ctx.strokeStyle = STEEL_DARK;
    ctx.lineCap = 'round';
    ctx.lineWidth = 7;
    const pairs = [
      [0, 1, restW],
      [1, 2, restH],
      [2, 3, restW],
      [3, 0, restH],
      [0, 2, Math.hypot(restW, restH)],
      [1, 3, Math.hypot(restW, restH)],
    ];
    for (const [i, j, rest] of pairs) {
      if (edge(i, j, rest) < 1.7) {
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[j].x, pts[j].y);
        ctx.stroke();
      }
    }
    for (const p of pts) {
      ctx.fillStyle = '#8b98ad';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = STEEL_DARK;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    return;
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = '#8b98ad';
  ctx.fill();
  ctx.strokeStyle = STEEL_DARK;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Cross brace, so the block reads as a rigid plate.
  ctx.strokeStyle = 'rgba(93,106,128,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[2].x, pts[2].y);
  ctx.moveTo(pts[1].x, pts[1].y);
  ctx.lineTo(pts[3].x, pts[3].y);
  ctx.stroke();
  for (const p of pts) {
    ctx.fillStyle = STEEL_DARK;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWheel(ctx, part) {
  const p = part.particles[0];
  const r = part.radius;
  ctx.fillStyle = WHEEL;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#171c26';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Spokes, rotating with the wheel's travel direction.
  const spin = p.x * 0.05;
  ctx.strokeStyle = '#9aa3b2';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(a) * (r - 3), p.y + Math.sin(a) * (r - 3));
    ctx.stroke();
  }
  ctx.fillStyle = '#f2b705';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawBall(ctx, part) {
  const p = part.particles[0];
  const r = part.radius;
  const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
  g.addColorStop(0, '#ff8a5c');
  g.addColorStop(1, BALL);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a82f10';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawRope(ctx, part) {
  const pts = part.particles;
  ctx.strokeStyle = ROPE;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  // Anchor knot.
  ctx.fillStyle = '#7a5c2e';
  ctx.beginPath();
  ctx.arc(pts[0].x, pts[0].y, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawPin(ctx, part) {
  const p = part.particles[0];
  ctx.fillStyle = PIN;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6500';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
}

function drawPreview(ctx, preview) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.setLineDash([8, 6]);
  if (preview.kind === 'beam') {
    ctx.strokeStyle = WOOD;
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(preview.x1, preview.y1);
    ctx.lineTo(preview.x2, preview.y2);
    ctx.stroke();
  } else if (preview.kind === 'block') {
    const x = Math.min(preview.x1, preview.x2);
    const y = Math.min(preview.y1, preview.y2);
    const w = Math.abs(preview.x2 - preview.x1);
    const h = Math.abs(preview.y2 - preview.y1);
    ctx.fillStyle = '#8b98ad';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = STEEL_DARK;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
  } else if (preview.kind === 'rope') {
    ctx.strokeStyle = ROPE;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(preview.x1, preview.y1);
    ctx.lineTo(preview.x2, preview.y2);
    ctx.stroke();
  } else if (preview.kind === 'circle') {
    ctx.fillStyle = preview.color;
    ctx.beginPath();
    ctx.arc(preview.x1, preview.y1, preview.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
