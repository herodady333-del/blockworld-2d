import { moveBody } from './physics.js';
import { Textures } from '../gfx/textures.js';

/** A dropped item that floats, bounces and is pulled toward the player. */
export class Drop {
  constructor(id, count, x, y) {
    this.id = id;
    this.count = count;
    this.w = 8;
    this.h = 8;
    this.x = x - 4;
    this.y = y - 4;
    this.vx = (Math.random() - 0.5) * 90;
    this.vy = -110 - Math.random() * 60;
    this.age = 0;
    this.bob = Math.random() * Math.PI * 2;
    this.pickupDelay = 0.4;
    this.remove = false;
    this.onGround = false;
  }

  update(dt, world, player, game) {
    this.age += dt;
    this.vy += 1300 * dt;
    if (this.vy > 640) this.vy = 640;

    const dx = player.cx - (this.x + 4);
    const dy = player.cy - (this.y + 4);
    const dist = Math.hypot(dx, dy);
    if (this.age > this.pickupDelay && dist < 40 && !player.dead) {
      const pull = 900 * dt;
      this.vx += (dx / (dist || 1)) * pull;
      this.vy += (dy / (dist || 1)) * pull;
      this.vx = Math.max(-320, Math.min(320, this.vx));
      this.vy = Math.max(-320, Math.min(320, this.vy));
    }

    const res = moveBody(this, world, dt);
    if (res.hitGround) {
      this.vx *= 0.55;
      if (Math.abs(this.vy) < 40) this.vy = 0;
    }
    if (res.hitX) this.vx *= -0.3;
    if (this.onGround && this.age > 0.2) this.vx *= 1 - 4 * dt;

    if (this.age > this.pickupDelay && dist < 13 && !player.dead) {
      const left = game.inventory.add(this.id, this.count);
      if (left < this.count) {
        game.audio.pickup();
        game.particles.hitSpark(player.cx, player.cy - 4, '#ffe9a0', 4);
        this.count = left;
        if (left <= 0) this.remove = true;
      }
    }
    if (this.age > 300) this.remove = true;
  }

  draw(ctx, time) {
    const icon = Textures.icon(this.id);
    if (!icon) return;
    const bob = Math.sin(time * 3 + this.bob) * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(this.x + 4, this.y + 8, 4, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(icon, Math.round(this.x), Math.round(this.y + bob), 8, 8);
  }
}
