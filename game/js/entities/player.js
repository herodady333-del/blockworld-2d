import { TILE, WORLD_HEIGHT } from '../world/worldgen.js';
import { B } from '../data/blocks.js';
import { clamp } from '../core/util.js';
import { moveBody, bodyInLiquid } from './physics.js';
import { drawHumanoid, PLAYER_COLORS } from '../gfx/character.js';
import { Textures } from '../gfx/textures.js';

const GRAVITY = 1900;
const JUMP_V = 430;
const WALK = 118;
const SPRINT = 186;
const ACCEL = 1500;
const AIR_ACCEL = 780;
const FRICTION = 1500;
const MAX_FALL = 820;

export class Player {
  constructor(x, y) {
    this.w = 10;
    this.h = 28;
    this.x = x - this.w / 2;
    this.y = y - this.h;
    this.vx = 0;
    this.vy = 0;
    this.onGround = false;
    this.facing = 1;
    this.phase = 0;
    this.walkDist = 0;
    this.health = 20;
    this.maxHealth = 20;
    this.air = 10;
    this.maxAir = 10;
    this.invuln = 0;
    this.hurtTimer = 0;
    this.swing = -1;
    this.attackCooldown = 0;
    this.inWater = false;
    this.inLava = false;
    this.airTime = 0;
    this.maxFallSpeed = 0;
    this.damageTimer = 99;
    this.jumpBuffer = 0;
    this.coyote = 0;
    this.dead = false;
    this.stepTimer = 0;
    this.drownTimer = 0;
    this.lavaTimer = 0;
    this.lastY = this.y;
  }

  get cx() {
    return this.x + this.w / 2;
  }
  get cy() {
    return this.y + this.h / 2;
  }
  get feetY() {
    return this.y + this.h;
  }

  get tx() {
    return Math.floor(this.cx / TILE);
  }
  get ty() {
    return Math.floor(this.cy / TILE);
  }

  update(dt, world, input, game) {
    if (this.dead) return;
    this.damageTimer += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    if (this.swing >= 0) {
      this.swing += dt * 4.2;
      if (this.swing >= 1) this.swing = -1;
    }

    const wasInWater = this.inWater;
    this.inWater = bodyInLiquid(this, world, B.WATER);
    this.inLava = bodyInLiquid(this, world, B.LAVA);
    if (this.inWater && !wasInWater && this.vy > 120) {
      game.particles.splash(this.cx, this.feetY - 4);
      game.audio.splash();
    }

    let dir = 0;
    if (input.left) dir -= 1;
    if (input.right) dir += 1;
    if (dir !== 0) this.facing = dir;

    const sprinting = input.sprint && dir !== 0 && !this.inWater;
    let maxSpeed = sprinting ? SPRINT : WALK;
    if (this.inWater) maxSpeed = 74;
    if (this.inLava) maxSpeed = 42;

    const accel = this.onGround || this.inWater ? ACCEL : AIR_ACCEL;
    if (dir !== 0) {
      this.vx += dir * accel * dt;
      this.vx = clamp(this.vx, -maxSpeed, maxSpeed);
    } else {
      const f = FRICTION * dt * (this.onGround ? 1 : this.inWater ? 0.5 : 0.2);
      if (Math.abs(this.vx) <= f) this.vx = 0;
      else this.vx -= Math.sign(this.vx) * f;
    }

    // jumping
    this.jumpBuffer = input.jumpPressed ? 0.13 : Math.max(0, this.jumpBuffer - dt);
    this.coyote = this.onGround ? 0.1 : Math.max(0, this.coyote - dt);
    if (this.jumpBuffer > 0 && (this.coyote > 0 || this.inWater)) {
      this.vy = this.inWater ? -230 : -JUMP_V;
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.onGround = false;
      game.audio.jump();
      if (!this.inWater) game.particles.smoke(this.cx, this.feetY, 2, 'rgba(220,220,230,0.35)');
    }
    if (!input.jumpHeld && this.vy < -140) this.vy += 2400 * dt;

    // gravity + buoyancy: holding jump swims up, otherwise the player sinks slowly
    if (this.inWater) {
      if (input.jumpHeld) this.vy -= 950 * dt;
      this.vy += 460 * dt;
      this.vy = clamp(this.vy, -240, 95);
    } else {
      this.vy += GRAVITY * dt;
      if (this.vy > MAX_FALL) this.vy = MAX_FALL;
    }

    const wasOnGround = this.onGround;
    const res = moveBody(this, world, dt);
    if (res.hitGround && !wasOnGround) this.onLand(game);

    if (!this.onGround) {
      this.airTime += dt;
      this.maxFallSpeed = Math.max(this.maxFallSpeed, this.vy);
    }

    // world bounds
    this.y = clamp(this.y, 0, WORLD_HEIGHT * TILE - this.h - 1);

    // walk animation + footsteps
    const speed = Math.abs(this.vx);
    if (this.onGround && speed > 8) {
      this.phase += dt * (sprinting ? 15 : 10.5);
      this.walkDist += speed * dt;
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = sprinting ? 0.26 : 0.36;
        const under = world.blockAt(this.tx, Math.floor((this.feetY + 2) / TILE));
        game.audio.step(under ? under.material : 'stone', this.inWater);
        if (this.inWater) game.particles.splash(this.cx, this.feetY - 2, '#9fd8ff', 3);
      }
    } else if (!this.onGround) {
      this.phase += dt * 2;
    } else {
      this.phase += dt * 2.2;
    }

    // environmental damage
    if (this.inLava) {
      this.lavaTimer -= dt;
      if (this.lavaTimer <= 0) {
        this.lavaTimer = 0.55;
        this.hurt(4, this.cx, game, 'lava');
      }
      if (Math.random() < 0.3) game.particles.ember(this.cx, this.cy);
    } else this.lavaTimer = 0;

    // drowning
    const headBlock = world.getBlockRaw(Math.floor(this.cx / TILE), Math.floor((this.y + 4) / TILE));
    if (headBlock === B.WATER) {
      this.air -= dt * 0.55;
      if (this.air <= 0) {
        this.air = 0;
        this.drownTimer -= dt;
        if (this.drownTimer <= 0) {
          this.drownTimer = 1.2;
          this.hurt(2, this.cx, game, 'drowned');
          game.particles.burst(this.cx, this.y + 4, '#9fd8ff', 6, 60);
        }
      }
    } else {
      this.air = Math.min(this.maxAir, this.air + dt * 1.6);
      this.drownTimer = 0;
    }

    // slow regeneration
    if (this.health > 0 && this.health < this.maxHealth && this.damageTimer > 9) {
      this.health = Math.min(this.maxHealth, this.health + dt * 0.55);
    }
  }

  onLand(game) {
    const impact = this.maxFallSpeed;
    if (this.airTime > 0.18 && impact > 620) {
      const dmg = Math.floor((impact - 620) / 80) + 1;
      this.hurt(dmg, this.cx, game, 'fall');
      game.particles.blockChips(this.cx, this.feetY, '#b9a98f', 8, 70);
      game.shake(4);
    } else if (this.airTime > 0.3) {
      game.particles.smoke(this.cx, this.feetY, 2, 'rgba(210,210,220,0.35)');
      game.audio.land();
    }
    this.airTime = 0;
    this.maxFallSpeed = 0;
  }

  hurt(amount, fromX, game, cause = 'hit') {
    if (this.dead || this.invuln > 0) return false;
    this.health -= amount;
    this.invuln = 0.75;
    this.hurtTimer = 0.35;
    this.damageTimer = 0;
    this.airTime = 0;
    this.maxFallSpeed = 0;
    const dir = Math.sign(this.cx - fromX) || 1;
    this.vx = dir * 150;
    this.vy = -170;
    game.audio.hurt();
    game.shake(6);
    game.particles.hitSpark(this.cx, this.cy, '#d1493f', 8);
    if (this.health <= 0) {
      this.health = 0;
      this.dead = true;
      game.onPlayerDeath(cause);
    }
    return true;
  }

  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  draw(ctx, time, heldIcon) {
    if (this.dead) return;
    if (this.invuln > 0 && Math.floor(this.invuln * 18) % 2 === 0) return;
    const walking = Math.abs(this.vx) > 8 && this.onGround;
    drawHumanoid(ctx, {
      x: this.cx,
      y: this.feetY,
      facing: this.facing,
      phase: this.phase,
      walking,
      airborne: !this.onGround && !this.inWater,
      swing: this.swing,
      colors: PLAYER_COLORS,
      heldIcon,
      heldScale: 0.72,
      time,
      scale: 1,
    });
    if (this.inWater) {
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#5cb8f0';
      ctx.fillRect(this.x - 2, this.y, this.w + 4, this.h);
      ctx.globalAlpha = 1;
    }
  }

  serialize() {
    return {
      x: this.x,
      y: this.y,
      health: this.health,
      facing: this.facing,
      air: this.air,
    };
  }

  load(d) {
    if (!d) return;
    this.x = d.x;
    this.y = d.y;
    this.health = d.health ?? this.maxHealth;
    this.facing = d.facing ?? 1;
    this.air = d.air ?? this.maxAir;
    this.dead = this.health <= 0;
  }
}
