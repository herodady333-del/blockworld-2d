/** Keyboard + mouse state with per-frame "pressed" tracking. */
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressedKeys = new Set();
    this.mouse = { x: 0, y: 0, wx: 0, wy: 0, down: false, right: false, inside: false };
    this.pressed = { left: false, right: false };
    this.released = { left: false, right: false };
    this.wheel = 0;
    this.enabled = true;

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressedKeys.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.down = false;
      this.mouse.right = false;
    });

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      this.mouse.inside = true;
    });
    canvas.addEventListener('mouseleave', () => {
      this.mouse.inside = false;
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mouse.inside = true;
      if (e.button === 0) {
        this.mouse.down = true;
        this.pressed.left = true;
      } else if (e.button === 2) {
        this.mouse.right = true;
        this.pressed.right = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.mouse.down = false;
        this.released.left = true;
      } else if (e.button === 2) {
        this.mouse.right = false;
        this.released.right = true;
      }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener(
      'wheel',
      (e) => {
        this.wheel += Math.sign(e.deltaY);
        e.preventDefault();
      },
      { passive: false }
    );

    // Touch support: tap to mine, drag to aim.
    canvas.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      const r = canvas.getBoundingClientRect();
      this.mouse.x = t.clientX - r.left;
      this.mouse.y = t.clientY - r.top;
      this.mouse.down = true;
      this.pressed.left = true;
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', () => {
      this.mouse.down = false;
      this.released.left = true;
    });
  }

  get left() {
    return this.keys.has('KeyA') || this.keys.has('ArrowLeft');
  }
  get right() {
    return this.keys.has('KeyD') || this.keys.has('ArrowRight');
  }
  get jumpHeld() {
    return this.keys.has('Space') || this.keys.has('KeyW') || this.keys.has('ArrowUp');
  }
  get jumpPressed() {
    return this.pressedKeys.has('Space') || this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp');
  }
  get sprint() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  justPressed(code) {
    return this.pressedKeys.has(code);
  }

  endFrame() {
    this.pressedKeys.clear();
    this.pressed.left = false;
    this.pressed.right = false;
    this.released.left = false;
    this.released.right = false;
    this.wheel = 0;
  }
}
