// TUMBLEYARD — audio.js
// Tiny synthesized sounds (Web Audio, no files): a thud when parts
// collide, a pop when a part spawns, a snap when wood breaks, and a
// little fanfare when the goal line is crossed. Silent until the
// player first clicks, so headless runs stay quiet.

let ctx = null;
let lastThud = 0;

export function ensureAudio() {
  if (ctx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  } catch {
    ctx = null;
  }
}

function tone(freq, dur, type, vol, slideTo = 0) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playThud(mag) {
  if (!ctx) return;
  const now = performance.now();
  if (now - lastThud < 70) return; // don't machine-gun the speaker
  lastThud = now;
  tone(90 + mag * 60, 0.12, 'sine', 0.25 * mag, 45);
}

export function playPop() {
  tone(520, 0.09, 'triangle', 0.18, 880);
}

export function playSnap() {
  tone(1800, 0.05, 'square', 0.1, 900);
}

export function playBoom() {
  tone(70, 0.5, 'sine', 0.5, 30);
  tone(140, 0.3, 'sawtooth', 0.12, 40);
}

export function playFanfare() {
  if (!ctx) return;
  const notes = [523, 659, 784, 1047];
  notes.forEach((f, i) => {
    setTimeout(() => tone(f, 0.22, 'triangle', 0.22), i * 110);
  });
}

export function playClick() {
  tone(700, 0.05, 'square', 0.08);
}
