

const randf = (a, b) => a + Math.random() * (b - a);

export class Particles {
  constructor(max = 900) {
    this.list = [];
    this.max = max;
  }

  add(p) {
    if (this.list.length >= this.max) this.list.shift();
    p.age = 0;
    this.list.push(p);
  }

  /** Chips flying off a mined block. */
  blockChips(x, y, color, count = 8, spread = 90) {
    for (let i = 0; i < count; i++) {
      this.add({
        type: 'chip',
        x: x + randf(-4, 4),
        y: y + randf(-4, 4),
        vx: randf(-spread, spread),
        vy: randf(-spread - 40, -20),
        life: randf(0.4, 0.9),
        size: randf(1.5, 3.5),
        color,
        gravity: 900,
      });
    }
  }

  hitSpark(x, y, color, count = 5) {
    for (let i = 0; i < count; i++) {
      this.add({
        type: 'spark',
        x, y,
        vx: randf(-140, 140),
        vy: randf(-160, 40),
        life: randf(0.18, 0.4),
        size: randf(1, 2.5),
        color,
        gravity: 300,
      });
    }
  }

  splash(x, y, color = '#9fd8ff', count = 12) {
    for (let i = 0; i < count; i++) {
      this.add({
        type: 'splash',
        x: x + randf(-8, 8),
        y,
        vx: randf(-70, 70),
        vy: randf(-200, -70),
        life: randf(0.3, 0.7),
        size: randf(1.5, 3),
        color,
        gravity: 700,
      });
    }
  }

  smoke(x, y, count = 3, color = 'rgba(180,180,190,0.55)') {
    for (let i = 0; i < count; i++) {
      this.add({
        type: 'smoke',
        x: x + randf(-4, 4),
        y: y + randf(-4, 4),
        vx: randf(-16, 16),
        vy: randf(-34, -10),
        life: randf(0.5, 1.1),
        size: randf(2, 5),
        color,
        gravity: -10,
        grow: 1.6,
      });
    }
  }

  burst(x, y, color, count = 14, speed = 150) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = randf(speed * 0.3, speed);
      this.add({
        type: 'spark',
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: randf(0.25, 0.6),
        size: randf(1.5, 3),
        color,
        gravity: 120,
      });
    }
  }

  ember(x, y) {
    this.add({
      type: 'spark',
      x: x + randf(-6, 6),
      y,
      vx: randf(-12, 12),
      vy: randf(-50, -20),
      life: randf(0.6, 1.4),
      size: randf(1, 2),
      color: Math.random() > 0.5 ? '#ffb347' : '#ff6a2a',
      gravity: -18,
    });
  }

  update(dt, world) {
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) {
        list.splice(i, 1);
        continue;
      }
      p.vy += (p.gravity || 0) * dt;
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      if (p.type === 'chip' || p.type === 'spark') {
        if (world && world.isSolid(Math.floor(nx / 16), Math.floor(ny / 16))) {
          p.vy *= -0.35;
          p.vx *= 0.6;
        } else {
          p.x = nx;
          p.y = ny;
        }
      } else {
        p.x = nx;
        p.y = ny;
      }
      if (p.grow) p.size += p.grow * dt;
    }
  }

  draw(ctx) {
    for (const p of this.list) {
      const t = p.age / p.life;
      const alpha = p.type === 'smoke' ? (1 - t) * 0.6 : 1 - t * t;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = p.color;
      const s = p.type === 'spark' ? p.size * (1 - t * 0.6) : p.size;
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), Math.max(1, Math.round(s)), Math.max(1, Math.round(s)));
    }
    ctx.globalAlpha = 1;
  }

  clear() {
    this.list.length = 0;
  }
}
