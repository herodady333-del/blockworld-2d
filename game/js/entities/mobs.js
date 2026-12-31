import { TILE } from '../world/worldgen.js';
import { moveBody } from './physics.js';
import { drawHumanoid, HUSK_COLORS } from '../gfx/character.js';
import { clamp } from '../core/util.js';

export const MOB_TYPES = {
  husk: {
    key: 'husk',
    name: 'Husk',
    w: 10,
    h: 28,
    hp: 14,
    speed: 46,
    jump: 420,
    damage: 3,
    sight: 19 * TILE,
    burn: true,
    drops: [
      { id: 'rotten_flesh', min: 1, max: 2, chance: 0.85 },
      { id: 'coal', min: 1, max: 1, chance: 0.25 },
    ],
  },
  crawler: {
    key: 'crawler',
    name: 'Crawler',
    w: 18,
    h: 12,
    hp: 9,
    speed: 70,
    jump: 300,
    damage: 2,
    sight: 16 * TILE,
    burn: true,
    drops: [
      { id: 'slimeball', min: 1, max: 1, chance: 0.5 },
      { id: 'coal', min: 1, max: 1, chance: 0.2 },
    ],
  },
  slime: {
    key: 'slime',
    name: 'Slime',
    w: 14,
    h: 14,
    hp: 8,
    speed: 54,
    jump: 300,
    damage: 2,
    sight: 14 * TILE,
    burn: true,
    hop: true,
    drops: [{ id: 'slimeball', min: 1, max: 2, chance: 0.9 }],
  },
};

export class Mob {
  constructor(type, x, y) {
    const def = MOB_TYPES[type];
    this.type = type;
    this.def = def;
    this.w = def.w;
    this.h = def.h;
    this.x = x - this.w / 2;
    this.y = y - this.h;
    this.vx = 0;
    this.vy = 0;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.onGround = false;
    this.facing = Math.random() < 0.5 ? -1 : 1;
    this.phase = Math.random() * 6;
    this.hurtTimer = 0;
    this.attackCd = 0;
    this.aggro = false;
    this.hopTimer = 0.4 + Math.random() * 0.9;
    this.wanderTimer = 0;
    this.moving = false;
    this.blockedX = false;
    this.dead = false;
    this.remove = false;
    this.burnTimer = 0;
    this.sunTimer = 0;
    this.exposed = false;
    this.deathTimer = 0;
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

  update(dt, world, player, game) {
    if (this.dead) {
      this.deathTimer += dt;
      if (this.deathTimer > 0.4) this.remove = true;
      return;
    }
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);

    const dx = player.cx - this.cx;
    const dy = player.cy - this.cy;
    const dist = Math.hypot(dx, dy);
    this.aggro = !player.dead && dist < this.def.sight;
    if (dist > 44 * TILE) {
      this.remove = true;
      return;
    }

    if (this.aggro) {
      if (Math.abs(dx) > 3) this.facing = Math.sign(dx);
      this.vx = this.facing * this.def.speed;
      if (this.onGround && this.blockedX && Math.random() < 0.5) this.vy = -this.def.jump;
      if (this.onGround && dy < -14 && Math.abs(dx) < 34) this.vy = -this.def.jump;
    } else {
      this.wanderTimer -= dt;
      if (this.wanderTimer <= 0) {
        this.wanderTimer = 1.6 + Math.random() * 3;
        this.facing = Math.random() < 0.5 ? -1 : 1;
        this.moving = Math.random() < 0.55;
      }
      this.vx = this.moving ? this.facing * this.def.speed * 0.35 : 0;
    }

    if (this.def.hop) {
      this.hopTimer -= dt;
      if (this.onGround) {
        this.vx = 0;
        if (this.hopTimer <= 0) {
          this.hopTimer = 0.9 + Math.random() * 0.8;
          this.vy = -this.def.jump;
          this.vx = this.facing * this.def.speed * 1.5;
        }
      }
    }

    this.vy += 1700 * dt;
    if (this.vy > 800) this.vy = 800;

    const res = moveBody(this, world, dt);
    this.blockedX = res.hitX;

    // lava hurts mobs too
    if (world.getBlockRaw(Math.floor(this.cx / TILE), Math.floor(this.cy / TILE)) === 16) {
      this.hp -= 8 * dt;
      if (this.hp <= 0) this.die(game);
    }

    // sunlight burns the undead
    if (this.def.burn) {
      this.sunTimer -= dt;
      if (this.sunTimer <= 0) {
        this.sunTimer = 0.5;
        this.exposed = this.isExposed(world);
      }
      if (this.exposed && !world.isNight()) {
        this.burnTimer += dt;
        if (Math.random() < 0.35) game.particles.ember(this.cx + (Math.random() - 0.5) * this.w, this.y + Math.random() * this.h);
        if (this.burnTimer > 0.9) {
          this.burnTimer = 0;
          this.hp -= 3;
          game.particles.smoke(this.cx, this.cy, 2, 'rgba(60,60,60,0.5)');
          if (this.hp <= 0) {
            this.die(game);
            return;
          }
        }
      } else {
        this.burnTimer = 0;
      }
    }

    // melee the player
    if (!player.dead && this.attackCd <= 0) {
      const px0 = player.x;
      const px1 = player.x + player.w;
      const py0 = player.y;
      const py1 = player.y + player.h;
      if (this.x < px1 && this.x + this.w > px0 && this.y < py1 && this.y + this.h > py0) {
        this.attackCd = 0.95;
        player.hurt(this.def.damage, this.cx, game, this.def.name.toLowerCase());
        game.particles.hitSpark(player.cx, player.cy, '#d1493f', 6);
      }
    }

    this.phase += dt * (Math.abs(this.vx) > 5 ? 9 : 2.2);
  }

  /** True when no solid block is above the mob (i.e. open sky). */
  isExposed(world) {
    const tx = Math.floor(this.cx / TILE);
    const ty = Math.floor(this.y / TILE);
    for (let y = ty; y > ty - 26; y--) {
      if (world.isSolid(tx, y)) return false;
    }
    return true;
  }

  hurt(dmg, dirX, game) {
    if (this.dead) return;
    this.hp -= dmg;
    this.hurtTimer = 0.28;
    this.vx = dirX * 190;
    this.vy = -150;
    game.particles.hitSpark(this.cx, this.cy, '#e8b98f', 7);
    if (this.hp <= 0) this.die(game);
    else game.audio.mobHurt(this.type);
  }

  die(game) {
    if (this.dead) return;
    this.dead = true;
    this.deathTimer = 0;
    game.particles.burst(this.cx, this.cy, this.type === 'slime' ? '#6cc24a' : '#7f8a5a', 16, 130);
    game.particles.smoke(this.cx, this.cy, 4);
    game.audio.mobDeath(this.type);
    if (game.stats) game.stats.mobsKilled++;
    const drops = [];
    for (const d of this.def.drops || []) {
      if (Math.random() > d.chance) continue;
      const n = d.min + Math.floor(Math.random() * (d.max - d.min + 1));
      if (n > 0) drops.push({ id: d.id, count: n });
    }
    game.spawnDrops(drops, this.cx, this.cy);
  }

  draw(ctx, time) {
    if (this.hurtTimer > 0 && Math.floor(this.hurtTimer * 40) % 2 === 0) return;
    const walking = Math.abs(this.vx) > 5;
    if (this.type === 'husk') {
      drawHumanoid(ctx, {
        x: this.cx,
        y: this.feetY,
        facing: this.facing,
        phase: this.phase,
        walking,
        airborne: !this.onGround,
        swing: -1,
        armsForward: true,
        colors: HUSK_COLORS,
        time,
        scale: 1,
      });
    } else if (this.type === 'crawler') {
      this.drawCrawler(ctx, time, walking);
    } else {
      this.drawSlime(ctx, time);
    }
    if (this.hp < this.maxHp) {
      const w = 18;
      const x = Math.round(this.cx - w / 2);
      const y = Math.round(this.y - 6);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(x - 1, y - 1, w + 2, 5);
      ctx.fillStyle = '#c8322a';
      ctx.fillRect(x, y, Math.max(0, Math.round((this.hp / this.maxHp) * w)), 3);
    }
  }

  drawCrawler(ctx, time, walking) {
    const cx = Math.round(this.cx);
    const cy = Math.round(this.feetY);
    const legPhase = walking ? Math.sin(this.phase) * 0.35 : Math.sin(time * 2) * 0.1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(this.facing, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#241d2b';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const lx = -5 + i * 5;
      const a = legPhase + i * 0.8;
      ctx.beginPath();
      ctx.moveTo(lx, -7);
      ctx.lineTo(lx - 6, -3 + Math.sin(a) * 2);
      ctx.lineTo(lx - 8, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(lx, -7);
      ctx.lineTo(lx + 6, -3 - Math.sin(a) * 2);
      ctx.lineTo(lx + 8, 0);
      ctx.stroke();
    }
    ctx.fillStyle = '#3b2f45';
    ctx.beginPath();
    ctx.ellipse(0, -8, 8.5, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a3b57';
    ctx.beginPath();
    ctx.ellipse(-1, -10, 5, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241d2b';
    ctx.beginPath();
    ctx.ellipse(6, -8, 4, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0402a';
    ctx.fillRect(5, -10, 2, 2);
    ctx.fillRect(8, -10, 1.6, 1.6);
    ctx.fillStyle = '#d8d2c0';
    ctx.fillRect(9, -7, 1.6, 1.2);
    ctx.restore();
  }

  drawSlime(ctx, time) {
    const squash = this.onGround ? 1 + Math.sin(time * 6) * 0.05 : 1.12;
    const w = this.w * (2 - squash) * 1.05;
    const h = this.h * squash;
    const cx = Math.round(this.cx);
    const cy = Math.round(this.feetY);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.55, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(108,194,74,0.82)';
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h, w, h, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(168,232,138,0.55)';
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 2, -h + 2, w * 0.35, h * 0.4, 3);
    ctx.fill();
    ctx.fillStyle = '#1d3320';
    ctx.fillRect(-4, -h + 5, 2, 3);
    ctx.fillRect(2, -h + 5, 2, 3);
    ctx.fillStyle = '#2c4a2a';
    ctx.fillRect(-2, -h + 9, 5, 1.4);
    ctx.restore();
  }
}

/** Chooses a spawn type appropriate for the current depth/difficulty. */
export function pickMobType(rng = Math.random) {
  const r = rng();
  if (r < 0.55) return 'husk';
  if (r < 0.82) return 'crawler';
  return 'slime';
}
