// input.js — keyboard and mouse in, one move vector and edge-triggered action bits out.
// One job: input. It knows nothing about the game state; the state machine routes actions.

export class Input {
  constructor(canvas, toField) {
    this.toField = toField; // (clientX, clientY) -> {x, y} in field coordinates
    this.keys = new Set();
    this.mouseX = 480;
    this.mouseY = 620;
    this.mouseActive = false;
    this.lastMouseMove = -10;
    this.actions = []; // queued action names, drained once per frame
    this.time = 0;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Enter') {
        this.actions.push('confirm');
        if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          this.actions.push('overdrive');
        }
      }
      if (e.code === 'KeyM') this.actions.push('mute');
      if (e.code === 'KeyP' || e.code === 'Escape') this.actions.push('pause');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousemove', (e) => {
      const p = this.toField(e.clientX, e.clientY);
      this.mouseX = p.x;
      this.mouseY = p.y;
      this.mouseActive = true;
      this.lastMouseMove = this.time;
    });
    canvas.addEventListener('mousedown', (e) => {
      const p = this.toField(e.clientX, e.clientY);
      this.mouseX = p.x;
      this.mouseY = p.y;
      this.mouseActive = true;
      this.lastMouseMove = this.time;
      this.actions.push('confirm');
      this.actions.push('overdrive');
    });
  }

  // Advance the clock (seconds) so mouse-idle can be measured.
  tick(dt) {
    this.time += dt;
    if (this.time - this.lastMouseMove > 2.5) this.mouseActive = false;
  }

  // Normalised keyboard move vector from arrows / WASD. Zero when nothing is held.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) x -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) x += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) y -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  // Drain the queued actions into a Set for this frame, then clear the queue.
  drainActions() {
    const set = new Set(this.actions);
    this.actions.length = 0;
    return set;
  }
}
