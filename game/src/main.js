// TUMBLEYARD — main.js
// The game itself: a physics sandbox where you build towers,
// bridges and buggies out of beams, blocks, wheels, balls and
// ropes, then watch them stand, roll, fly or collapse. Reach the
// red goal line with any part of your construction to win the round.
//
// MDA in one line: build (mechanics) -> structures wobble and snap
// (dynamics) -> the joy of watching your own tower stand or fall
// (aesthetics). The core loop is seconds long: place a part, see it
// move, adjust. Every tool answers in under 100ms.

import { World } from './physics.js';
import {
  buildBridge,
  buildCar,
  buildTower,
  flatGround,
  gapGround,
  makeBall,
  makeBeam,
  makeBlock,
  makePin,
  makeRope,
  makeWheel,
  rampGround,
} from './parts.js';
import { drawWorld } from './render.js';
import { ensureAudio, playBoom, playClick, playFanfare, playPop, playSnap, playThud } from './audio.js';
import { Input, TOOLS } from './input.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const GROUND_Y = 640;
export const GOAL_Y = 170;
const PX_PER_M = 50;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const partsEl = document.getElementById('stat-parts');
const heightEl = document.getElementById('stat-height');
const statusEl = document.getElementById('stat-status');
const bannerEl = document.getElementById('banner');
const hintEl = document.getElementById('hint');

const params = new URLSearchParams(location.search);
const scene = params.get('scene') || 'default';

const world = new World(WORLD_W, WORLD_H);
let parts = [];
let tool = 'beam';
let running = true;
let gravityFlipped = false;
let bestHeightM = 0;
let goalReached = false;
let grabbed = null; // { p, lastX, lastY }
let mouse = { x: 0, y: 0 };

// ---- Scenes -------------------------------------------------------------

function clearParts() {
  for (const part of parts) {
    for (const p of part.particles) {
      world.removeParticle(p);
      world.removeConstraintsOf(p);
    }
  }
  parts = [];
  world.sweep();
  world.clearDrivers();

  bestHeightM = 0;
  goalReached = false;
  bannerEl.classList.add('hidden');
  statusEl.textContent = 'BUILD — reach the line!';
  statusEl.className = '';
}

function loadScene(name) {
  clearParts();
  world.statics.length = 0;
  world.gravity = 1400;
  gravityFlipped = false;
  if (name === 'bridge') {
    gapGround(world, WORLD_W, GROUND_Y, 520, 780);
    buildBridge(world, parts, 520, 780, GROUND_Y);
    hint('Roll the ball across your bridge — or build a better one.');
  } else if (name === 'car') {
    rampGround(world, WORLD_W, GROUND_Y);
    const car = buildCar(world, parts, 380, GROUND_Y);
    // The motor drives the wheels; the chassis follows on its axles.
    world.addDriver(car.wheelL.particles[0], 3000, 0);
    world.addDriver(car.wheelR.particles[0], 3000, 0);
    hint('The buggy drives itself — watch it launch off the ramp!');
  } else if (name === 'collapse') {
    flatGround(world, WORLD_W, GROUND_Y);
    buildTower(world, parts, 640, GROUND_Y);
    hint('Stand back… something is about to go wrong.');
    setTimeout(() => {
      world.explode(640, GROUND_Y - 40, 260, 26);
      playBoom();
    }, 1200);
  } else if (name === 'tower') {
    flatGround(world, WORLD_W, GROUND_Y);
    buildTower(world, parts, 640, GROUND_Y);
    // Two balls dropping from below the goal line, so the goal
    // only triggers when the player actually builds that high.
    parts.push(makeBall(world, 420, 300, 15));
    parts.push(makeBall(world, 860, 260, 13));
    hint('A tower, two falling balls, and a goal line to beat.');
  } else {
    // Default: a lively yard so the first paint already tells a story.
    flatGround(world, WORLD_W, GROUND_Y);
    buildTower(world, parts, 400, GROUND_Y);
    // A wooden A-frame: joints offset so no two particles spawn
    // on top of each other.
    parts.push(makeBeam(world, 700, GROUND_Y - 120, 940, GROUND_Y - 120));
    parts.push(makeBeam(world, 716, GROUND_Y - 120, 812, GROUND_Y));
    parts.push(makeBeam(world, 924, GROUND_Y - 120, 828, GROUND_Y));
    parts.push(makeBall(world, 820, GROUND_Y - 180, 15));
    parts.push(makeRope(world, 1120, 180, 1120, 300, 8));
    parts.push(makeBall(world, 1120, 330, 14));
    hint('Drag beams and blocks to build — reach the red goal line!');
  }
  updateHud();
}

function hint(text) {
  hintEl.textContent = text;
}

// ---- Toolbar ------------------------------------------------------------

const toolbarEl = document.getElementById('toolbar');
for (const t of TOOLS) {
  const btn = document.createElement('button');
  btn.className = 'tool';
  btn.dataset.tool = t.id;
  btn.innerHTML = `<b>${t.label}</b><span>${t.key} · ${t.hint}</span>`;
  btn.addEventListener('click', () => selectTool(t.id));
  toolbarEl.appendChild(btn);
}
const sep = document.createElement('div');
sep.className = 'sep';
toolbarEl.appendChild(sep);

function actionButton(label, key, title, fn) {
  const btn = document.createElement('button');
  btn.className = 'tool action';
  btn.innerHTML = `<b>${label}</b><span>${key} · ${title}</span>`;
  btn.addEventListener('click', fn);
  toolbarEl.appendChild(btn);
  return btn;
}
const pauseBtn = actionButton('Pause', 'Space', 'freeze the physics', togglePause);
actionButton('Gravity', 'G', 'flip the world upside down', flipGravity);
actionButton('Tower', '', 'load the tower scene', () => loadScene('tower'));
actionButton('Bridge', '', 'load the bridge scene', () => loadScene('bridge'));
actionButton('Buggy', '', 'load the driving buggy', () => loadScene('car'));
actionButton('Clear', 'C', 'sweep the yard clean', () => {
  loadScene('default');
  clearParts();
  flatGround(world, WORLD_W, GROUND_Y);
  updateHud();
});

function selectTool(id) {
  tool = id;
  document.querySelectorAll('#toolbar .tool').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === id);
  });
  playClick();
}

function togglePause() {
  running = !running;
  pauseBtn.querySelector('b').textContent = running ? 'Pause' : 'Play';
}

function flipGravity() {
  gravityFlipped = !gravityFlipped;
  world.gravity = gravityFlipped ? -1400 : 1400;
  playClick();
}

// ---- Building -----------------------------------------------------------

function nearestParticle(x, y, maxD) {
  let best = null;
  let bestD = maxD;
  for (const p of world.particles) {
    if (p.dead) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

function eraseAt(x, y) {
  for (const part of parts) {
    for (const p of part.particles) {
      if (!p.dead && Math.hypot(p.x - x, p.y - y) < 30) {
        for (const q of part.particles) {
          world.removeParticle(q);
          world.removeConstraintsOf(q);
        }
        parts = parts.filter((pp) => pp !== part);
        world.sweep();
        playSnap();
        updateHud();
        return;
      }
    }
  }
}

const input = new Input(canvas, {
  currentTool: () => tool,
  onPointerDown(x, y, button) {
    ensureAudio();
    mouse.x = x;
    mouse.y = y;
    if (button === 2) {
      eraseAt(x, y);
      return;
    }
    if (tool === 'grab') {
      const p = nearestParticle(x, y, 45);
      if (p && !p.fixed) {
        grabbed = { p, lastX: x, lastY: y };
        p.fixed = true;
      }
      return;
    }
    if (tool === 'wheel') {
      parts.push(makeWheel(world, x, y, 20));
      playPop();
    } else if (tool === 'ball') {
      parts.push(makeBall(world, x, y, 16));
      playPop();
    } else if (tool === 'pin') {
      parts.push(makePin(world, x, y));
      playPop();
    } else if (tool === 'bomb') {
      world.explode(x, y, 240, 24);
      playBoom();
    } else if (tool === 'erase') {
      eraseAt(x, y);
    }
    updateHud();
  },
  onPointerMove(x, y) {
    mouse.x = x;
    mouse.y = y;
  },
  onPointerUp() {
    if (grabbed) {
      const { p, lastX, lastY } = grabbed;
      p.fixed = false;
      // Throw it with the flick of the mouse.
      p.px = p.x - (mouse.x - lastX) * 0.6;
      p.py = p.y - (mouse.y - lastY) * 0.6;
      grabbed = null;
    }
  },
  onDragDone(d) {
    const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
    if (len < 12) return;
    if (d.tool === 'beam') {
      parts.push(makeBeam(world, d.x1, d.y1, d.x2, d.y2));
      playPop();
    } else if (d.tool === 'rope') {
      const segs = Math.max(4, Math.min(14, Math.round(len / 24)));
      parts.push(makeRope(world, d.x1, d.y1, d.x2, d.y2, segs));
      playPop();
    } else if (d.tool === 'block') {
      const cx = (d.x1 + d.x2) / 2;
      const cy = (d.y1 + d.y2) / 2;
      const w = Math.max(24, Math.abs(d.x2 - d.x1));
      const h = Math.max(18, Math.abs(d.y2 - d.y1));
      parts.push(makeBlock(world, cx, cy, w, h));
      playPop();
    }
    updateHud();
  },
  onKey(key) {
    ensureAudio();
    const byKey = TOOLS.find((t) => t.key.toLowerCase() === key);
    if (byKey) {
      selectTool(byKey.id);
      return;
    }
    if (key === ' ') {
      togglePause();
      event.preventDefault();
    } else if (key === 'g') flipGravity();
    else if (key === 'c') {
      loadScene('default');
      clearParts();
      flatGround(world, WORLD_W, GROUND_Y);
      updateHud();
    }
  },
});

// ---- HUD + scoring ------------------------------------------------------

function updateHud() {
  const alive = parts.filter((p) => p.alive()).length;
  partsEl.textContent = String(alive);
  heightEl.textContent = `${bestHeightM.toFixed(1)} m`;
}

function checkGoal() {
  let top = GROUND_Y;
  for (const p of world.particles) {
    if (!p.dead && p.y < top) top = p.y;
  }
  const h = Math.max(0, (GROUND_Y - top) / PX_PER_M);
  if (h > bestHeightM) {
    bestHeightM = h;
    updateHud();
  }
  if (!goalReached && top < GOAL_Y) {
    goalReached = true;
    statusEl.textContent = `GOAL REACHED! ${bestHeightM.toFixed(1)} m`;
    statusEl.className = 'win';
    bannerEl.textContent = `★ GOAL REACHED — your build stands ${bestHeightM.toFixed(1)} m tall! ★`;
    bannerEl.classList.remove('hidden');
    playFanfare();
  }
}

// ---- Main loop ----------------------------------------------------------

let last = performance.now();
let constraintCount = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 30, (now - last) / 1000 || 1 / 60);
  last = now;

  if (running) {
    if (grabbed) {
      const p = grabbed.p;
      p.px = p.x;
      p.py = p.y;
      p.x += (mouse.x - p.x) * 0.4;
      p.y += (mouse.y - p.y) * 0.4;
      grabbed.lastX = mouse.x;
      grabbed.lastY = mouse.y;
    }
    // The buggy's motor is a driver on its wheels (see loadScene);
    // nothing to push per frame here.
    const before = world.constraints.length;
    world.step(dt);
    if (world.constraints.length < before) playSnap();
    // Drain sound events (a few per frame at most).
    let played = 0;
    for (const ev of world.events) {
      if (ev.type === 'hit' && played < 3) {
        playThud(ev.mag);
        played++;
      }
    }
    world.events.length = 0;
    checkGoal();
  }

  const preview = input.preview() || input.hoverPreview(tool);
  drawWorld(ctx, world, parts, { groundY: GROUND_Y, goalY: GOAL_Y, preview });
}

loadScene(scene);
selectTool('beam');
requestAnimationFrame(frame);

// Debug handle for automated playtesting (headless Chrome): counts
// and state only, no cheats — the game plays the same either way.
window.__tumbleyard = {
  world,
  get parts() {
    return parts.filter((p) => p.alive());
  },
  get running() {
    return running;
  },
  get bestHeightM() {
    return bestHeightM;
  },
  get goalReached() {
    return goalReached;
  },
  get tool() {
    return tool;
  },
  loadScene,
  selectTool,
};
