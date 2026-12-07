// input.js — keyboard state for the human player. Tracks held keys plus
// "just pressed / just released" edges so shooting can charge on hold and
// fire on release, and passing fires once per tap.

const KEY_ALIASES = {
  moveUp: ['KeyW', 'ArrowUp'],
  moveDown: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  pass: ['KeyJ', 'KeyX'],
  shoot: ['KeyK', 'KeyC', 'Space'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  start: ['Enter', 'Space'],
};

export class Input {
  constructor() {
    this.held = new Set();
    this.pressedEdges = new Set();
    this.releasedEdges = new Set();
    addEventListener('keydown', (event) => {
      if (Object.values(KEY_ALIASES).flat().includes(event.code)) event.preventDefault();
      if (!event.repeat) this.pressedEdges.add(event.code);
      this.held.add(event.code);
    });
    addEventListener('keyup', (event) => {
      this.held.delete(event.code);
      this.releasedEdges.add(event.code);
    });
    addEventListener('blur', () => this.held.clear());
  }

  isDown(action) {
    return KEY_ALIASES[action].some((code) => this.held.has(code));
  }

  wasPressed(action) {
    return KEY_ALIASES[action].some((code) => this.pressedEdges.has(code));
  }

  wasReleased(action) {
    return KEY_ALIASES[action].some((code) => this.releasedEdges.has(code));
  }

  /** Movement direction the player is asking for, as a unit-ish vector. */
  moveVector() {
    const x = (this.isDown('moveRight') ? 1 : 0) - (this.isDown('moveLeft') ? 1 : 0);
    const y = (this.isDown('moveDown') ? 1 : 0) - (this.isDown('moveUp') ? 1 : 0);
    if (x === 0 && y === 0) return { x: 0, y: 0 };
    const length = Math.hypot(x, y);
    return { x: x / length, y: y / length };
  }

  /** Call once at the end of each frame so edges last exactly one frame. */
  endFrame() {
    this.pressedEdges.clear();
    this.releasedEdges.clear();
  }
}
