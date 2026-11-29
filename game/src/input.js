// TUMBLEYARD — input.js
// Mouse + keyboard for the sandbox: pick a tool, drag on the canvas
// to place beams, blocks and ropes, click to spawn wheels, balls and
// pins, grab and throw parts, erase mistakes, bomb the lot.
// Keys: 1-8 tools, V grab, Space pause, G flip gravity, C clear.

export const TOOLS = [
  { id: 'grab', label: 'Grab', key: 'V', hint: 'drag parts' },
  { id: 'beam', label: 'Beam', key: '1', hint: 'drag a line' },
  { id: 'block', label: 'Block', key: '2', hint: 'drag a box' },
  { id: 'wheel', label: 'Wheel', key: '3', hint: 'click to place' },
  { id: 'ball', label: 'Ball', key: '4', hint: 'click to drop' },
  { id: 'rope', label: 'Rope', key: '5', hint: 'drag from anchor' },
  { id: 'pin', label: 'Pin', key: '6', hint: 'click to anchor' },
  { id: 'bomb', label: 'Bomb', key: '7', hint: 'click to blast' },
  { id: 'erase', label: 'Erase', key: '8', hint: 'click a part' },
];

export class Input {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.hooks = hooks; // { onToolAction, onGrab, onRelease, onKey }
    this.mouse = { x: 0, y: 0, down: false };
    this.drag = null; // { tool, x1, y1, x2, y2 }
    this.bind();
  }

  canvasPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      const p = this.canvasPos(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.down = true;
      c.setPointerCapture(e.pointerId);
      this.hooks.onPointerDown(p.x, p.y, e.button);
      if (this.hooks.currentTool() === 'beam' || this.hooks.currentTool() === 'block' || this.hooks.currentTool() === 'rope') {
        this.drag = { tool: this.hooks.currentTool(), x1: p.x, y1: p.y, x2: p.x, y2: p.y };
      }
    });
    c.addEventListener('pointermove', (e) => {
      const p = this.canvasPos(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      if (this.drag) {
        this.drag.x2 = p.x;
        this.drag.y2 = p.y;
      }
      this.hooks.onPointerMove(p.x, p.y);
    });
    const up = (e) => {
      const p = this.canvasPos(e);
      this.mouse.down = false;
      if (this.drag) {
        const d = this.drag;
        this.drag = null;
        this.hooks.onDragDone(d);
      } else {
        this.hooks.onPointerUp(p.x, p.y);
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.hooks.onKey(e.key.toLowerCase());
    });
  }

  preview() {
    if (!this.drag) return null;
    const d = this.drag;
    if (d.tool === 'beam' || d.tool === 'rope') {
      return { kind: d.tool, x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 };
    }
    if (d.tool === 'block') {
      return { kind: 'block', x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 };
    }
    return null;
  }

  hoverPreview(tool) {
    if (this.drag) return null;
    if (tool === 'wheel') return { kind: 'circle', x1: this.mouse.x, y1: this.mouse.y, r: 20, color: '#2e3440' };
    if (tool === 'ball') return { kind: 'circle', x1: this.mouse.x, y1: this.mouse.y, r: 16, color: '#e4572e' };
    if (tool === 'pin') return { kind: 'circle', x1: this.mouse.x, y1: this.mouse.y, r: 8, color: '#f2b705' };
    return null;
  }
}
