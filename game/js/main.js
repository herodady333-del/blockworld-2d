import { Textures } from './gfx/textures.js';
import { World, CHUNK, WORLD_HEIGHT, TILE, SEA_LEVEL } from './world/world.js';
import { buildChunkCanvas } from './gfx/chunks.js';
import { Background } from './gfx/sky.js';
import { LightRenderer } from './gfx/lighting.js';
import { Particles } from './gfx/particles.js';
import { Player } from './entities/player.js';
import { Mob, MOB_TYPES, pickMobType } from './entities/mobs.js';
import { Drop } from './entities/drops.js';
import { Input } from './core/input.js';
import { AudioEngine } from './core/audio.js';
import { Inventory } from './core/inventory.js';
import { Save } from './core/save.js';
import { UI } from './ui/ui.js';
import { B, BLOCKS, blockById, TIER_NAMES } from './data/blocks.js';
import { getItem, toolOf, HAND } from './data/items.js';
import { clamp, parseSeed } from './core/util.js';

const CHUNK_PX = CHUNK * TILE;
const NATURAL_GROUND = new Set([B.GRASS, B.DIRT, B.STONE, B.SAND, B.SNOW, B.GRAVEL]);
const REACH = 5 * TILE;

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.input = new Input(this.canvas);
    this.audio = new AudioEngine();
    this.settings = Save.loadSettings();
    this.audio.setVolumes(this.settings);
    this.inventory = new Inventory(36);
    this.bg = new Background(4242);
    this.light = new LightRenderer();
    this.particles = new Particles();
    Textures.init();
    this.ui = new UI(this);

    this.state = 'menu';
    this.world = null;
    this.player = null;
    this.mobs = [];
    this.drops = [];
    this.camera = { x: 0, y: 0 };
    this.shakeAmt = 0;
    this.time = 0;
    this.dt = 0.016;
    this.zoom = 3;
    this.difficulty = 'normal';
    this.spawnPoint = { x: 0, y: 0 };
    this.spawnTimer = 3;
    this.saveTimer = 40;
    this.pruneTimer = 4;
    this.deathCause = '';
    this.stats = { blocksMined: 0, blocksPlaced: 0, mobsKilled: 0, deaths: 0 };
    this.mining = null;
    this.digTimer = 0;
    this.placeTimer = 0;
    this.tutorial = [];
    this.menuTime = 0;
    this.menuWorld = new World(777);
    this.menuWorld.time = 0.09;
    this.fps = 60;
    this.lastFrame = performance.now();
    this.resize();

    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });
    document.addEventListener('mousedown', () => this.audio.ensure(), { once: true });
    document.addEventListener('keydown', () => this.audio.ensure(), { once: true });

    this.ui.setScreen('menu');
    requestAnimationFrame(this.loop.bind(this));
  }

  /* ------------------------------------------------------------- lifecycle */
  boot() {
    this.ui.hideLoading();
  }

  resize() {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    this.canvas.width = w;
    this.canvas.height = h;
    this.zoom = clamp(Math.round(Math.min(w / 430, h / 270)), 2, 4);
    this.ctx.imageSmoothingEnabled = false;
  }

  get viewW() {
    return this.canvas.width / this.zoom;
  }
  get viewH() {
    return this.canvas.height / this.zoom;
  }

  newWorld(seedText, difficulty) {
    const seed = parseSeed(seedText);
    this.difficulty = difficulty || 'normal';
    this.world = new World(seed);
    this.bg = new Background(seed);
    this.inventory.clear();
    this.inventory.add('torch', 6);
    this.inventory.add('apple', 3);
    this.mobs = [];
    this.drops = [];
    this.particles.clear();
    this.mining = null;
    const spawn = this.world.gen.findSpawn();
    this.spawnPoint = spawn;
    this.player = new Player(spawn.x, spawn.y);
    this.world.time = 0.03;
    this.world.day = 1;
    this.camera.x = this.player.cx - this.viewW / 2;
    this.camera.y = this.player.cy - this.viewH / 2;
    this.state = 'playing';
    this.ui.setScreen(null);
    this.ui.toast(`Seed ${seed} · ${this.difficulty}`);
    this.tutorial = [
      { t: 1.0, msg: 'Hold LMB on a tree to chop wood' },
      { t: 5.0, msg: 'Press E to open inventory & crafting' },
      { t: 9.5, msg: 'Craft a pickaxe, then dig down for ore' },
      { t: 14.5, msg: 'Place torches before nightfall' },
    ];
    this.audio.ensure();
    this.saveGame(false);
  }

  loadGame() {
    const data = Save.read();
    if (!data) {
      this.ui.toast('No saved world found');
      return;
    }
    this.difficulty = data.difficulty || 'normal';
    this.world = new World(data.seed);
    this.bg = new Background(data.seed);
    this.world.loadMods(data.mods);
    this.world.day = data.day || 1;
    this.world.time = data.time || 0.05;
    this.player = new Player(0, 0);
    this.player.load(data.player);
    this.inventory.clear();
    this.inventory.load(data.inventory);
    this.inventory.selected = data.selected || 0;
    this.spawnPoint = data.spawn || { x: this.player.cx, y: this.player.feetY };
    this.stats = data.stats || { blocksMined: 0, blocksPlaced: 0, mobsKilled: 0, deaths: 0 };
    this.mobs = [];
    this.drops = [];
    this.particles.clear();
    this.mining = null;
    this.camera.x = this.player.cx - this.viewW / 2;
    this.camera.y = this.player.cy - this.viewH / 2;
    this.state = 'playing';
    this.ui.setScreen(null);
    this.ui.toast('World loaded');
    this.audio.ensure();
  }

  saveGame(notify = false) {
    if (!this.world || !this.player) return;
    const data = {
      v: 1,
      seed: this.world.seed,
      difficulty: this.difficulty,
      day: this.world.day,
      time: this.world.time,
      player: this.player.serialize(),
      inventory: this.inventory.serialize(),
      selected: this.inventory.selected,
      spawn: this.spawnPoint,
      mods: this.world.serializeMods(),
      stats: this.stats,
      savedAt: Date.now(),
    };
    const ok = Save.write(data);
    if (notify) this.ui.toast(ok ? 'World saved' : 'Save failed (storage full)');
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.saveGame(false);
    this.ui.showStats('pause', this);
    this.ui.setScreen('pause');
    if (this.inventory.held || this.ui.held) this.ui.returnHeld();
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.ui.setScreen(null);
  }

  openInventory() {
    if (this.state !== 'playing') return;
    this.state = 'inventory';
    this.mining = null;
    this.ui.setScreen('inventory');
  }

  closeInventory() {
    if (this.state !== 'inventory') return;
    this.ui.returnHeld();
    this.state = 'playing';
    this.ui.setScreen(null);
  }

  quitToMenu() {
    if (this.world && this.player && this.player.health > 0) this.saveGame(false);
    this.ui.returnHeld();
    this.state = 'menu';
    this.world = null;
    this.player = null;
    this.mobs = [];
    this.drops = [];
    this.particles.clear();
    this.ui.setScreen('menu');
  }

  onPlayerDeath(cause) {
    this.state = 'dead';
    const causes = {
      fall: 'You fell from a great height.',
      lava: 'You were consumed by lava.',
      drowned: 'You ran out of air.',
      husk: 'A husk tore you apart.',
      crawler: 'A crawler got you.',
      slime: 'A slime bounced you to death.',
    };
    this.deathCause = cause;
    this.ui.setDeathCause(causes[cause] || 'The night got the better of you.');
    this.ui.showStats('death', this);
    this.ui.setScreen('dead');
    this.stats.deaths++;
    this.mining = null;
  }

  respawn() {
    const p = this.player;
    if (!p) return;
    p.dead = false;
    p.health = p.maxHealth;
    p.air = p.maxAir;
    p.invuln = 2;
    p.x = this.spawnPoint.x - p.w / 2;
    p.y = this.spawnPoint.y - p.h;
    p.vx = 0;
    p.vy = 0;
    this.camera.x = p.cx - this.viewW / 2;
    this.camera.y = p.cy - this.viewH / 2;
    this.mobs = this.mobs.filter((m) => Math.hypot(m.cx - p.cx, m.cy - p.cy) > 20 * TILE);
    this.state = 'playing';
    this.ui.setScreen(null);
    this.audio.respawn();
    this.saveGame(false);
  }

  applySettings() {
    this.audio.setVolumes({
      master: this.settings.master,
      music: this.settings.music,
      sfx: this.settings.sfx,
    });
    Save.saveSettings(this.settings);
  }

  shake(amount) {
    this.shakeAmt = Math.min(14, this.shakeAmt + amount * (this.settings.shake ?? 1));
  }

  /* ------------------------------------------------------------------ loop */
  loop(now) {
    requestAnimationFrame(this.loop.bind(this));
    let dt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (!Number.isFinite(dt) || dt <= 0) dt = 0.016;
    dt = Math.min(dt, 0.05);
    this.dt = dt;
    this.time += dt;
    this.fps = this.fps * 0.92 + (1 / dt) * 0.08;

    try {
      this.update(dt);
      this.render();
    } catch (err) {
      console.error(err);
      if (!this._errored) {
        this._errored = true;
        this.ui.toast('Something went wrong — check the console');
      }
    }
    this.input.endFrame();
  }

  update(dt) {
    if (this.state === 'menu') {
      this.menuTime += dt;
      this.menuWorld.time += dt * 0.0025;
      if (this.menuWorld.time > 0.42) this.menuWorld.time = 0.07;
      this.bg.time += dt;
      this.audio.update(dt, { paused: true });
      this.ui.updateHUD();
      return;
    }
    if (this.state === 'inventory') {
      if (this.input.justPressed('KeyE') || this.input.justPressed('Escape')) this.closeInventory();
      this.audio.update(dt, { paused: true });
      this.ui.updateHUD();
      return;
    }
    if (this.state === 'paused') {
      if (this.input.justPressed('Escape')) this.resume();
      this.audio.update(dt, { paused: true });
      this.ui.updateHUD();
      return;
    }
    if (this.state === 'dead') {
      if (this.input.justPressed('Enter') || this.input.justPressed('Space')) this.respawn();
      this.particles.update(dt, this.world);
      this.audio.update(dt, { paused: true });
      this.ui.updateHUD();
      return;
    }
    if (this.state === 'playing') {
      this.world.update(dt);
      this.player.update(dt, this.world, this.input, this);
      this.handleKeys();
      this.updateMining(dt);
      this.updatePlacement(dt);
      this.updateMobs(dt);
      this.updateDrops(dt);
      this.particles.update(dt, this.world);
      this.updateSpawning(dt);
      this.updateCamera(dt);
      this.updateTutorial();
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 45;
        this.saveGame(false);
      }
      this.pruneTimer -= dt;
      if (this.pruneTimer <= 0) {
        this.pruneTimer = 5;
        this.world.prune(this.player.cx, this.player.cy, 7);
      }
      this.audio.update(dt, {
        night: this.world.isNight(),
        underground: this.player.ty > SEA_LEVEL + 4,
        paused: false,
      });
    } else {
      this.audio.update(dt, { paused: true });
    }
    this.shakeAmt *= Math.pow(0.001, dt);
    if (this.shakeAmt < 0.05) this.shakeAmt = 0;
    this.ui.updateHUD();
  }

  handleKeys() {
    const inp = this.input;
    if (inp.justPressed('Escape')) {
      this.pause();
      return;
    }
    if (inp.justPressed('KeyE')) {
      this.openInventory();
      return;
    }
    for (let i = 1; i <= 9; i++) {
      if (inp.justPressed('Digit' + i)) {
        this.inventory.selected = i - 1;
        this.ui.refreshSlots(true);
        this.announceHeld();
      }
    }
    if (inp.wheel !== 0) {
      const n = this.inventory.selected + inp.wheel;
      this.inventory.selected = ((n % 9) + 9) % 9;
      this.ui.refreshSlots(true);
      this.announceHeld();
    }
    if (inp.justPressed('KeyQ')) {
      const slot = this.inventory.held;
      if (slot) {
        const dir = this.player.facing;
        const d = new Drop(slot.id, 1, this.player.cx + dir * 14, this.player.cy - 4);
        d.vx = dir * 130;
        d.vy = -120;
        d.pickupDelay = 1.2;
        d.age = 0;
        this.drops.push(d);
        this.inventory.consumeSelected(1);
        this.ui.refreshSlots(true);
      }
    }
  }

  announceHeld() {
    const slot = this.inventory.held;
    const def = slot ? getItem(slot.id) : null;
    this.ui.flashItemName(def ? def.name : 'Empty');
  }

  /* --------------------------------------------------------------- actions */
  mouseWorld() {
    const wx = this.camera.x + this.input.mouse.x / this.zoom;
    const wy = this.camera.y + this.input.mouse.y / this.zoom;
    return { x: wx, y: wy };
  }

  mouseTile() {
    if (!this.input.mouse.inside && !this.input.mouse.down) return null;
    const w = this.mouseWorld();
    return { x: Math.floor(w.x / TILE), y: Math.floor(w.y / TILE) };
  }

  inReach(t) {
    const p = this.player;
    const dx = (t.x + 0.5) * TILE - p.cx;
    const dy = (t.y + 0.5) * TILE - p.cy;
    return dx * dx + dy * dy <= REACH * REACH;
  }

  tryAttack() {
    const p = this.player;
    if (p.attackCooldown > 0 || !this.input.mouse.inside) return false;
    const w = this.mouseWorld();
    let best = null;
    let bestD = 1e9;
    for (const m of this.mobs) {
      if (m.dead) continue;
      const d = Math.hypot(m.cx - w.x, m.cy - w.y);
      const pd = Math.hypot(m.cx - p.cx, m.cy - p.cy);
      if (d < 18 && pd < REACH && d < bestD) {
        best = m;
        bestD = d;
      }
    }
    p.swing = 0;
    p.attackCooldown = 0.4;
    if (!best) {
      this.audio.attack();
      return false;
    }
    const slot = this.inventory.held;
    const tool = slot ? toolOf(slot) : HAND.tool;
    const dmg = tool.damage || 1;
    best.hurt(dmg, Math.sign(best.cx - p.cx) || p.facing, this);
    this.audio.attack();
    this.shake(2.5);
    p.facing = Math.sign(best.cx - p.cx) || p.facing;
    if (slot && tool.type !== 'none' && this.inventory.damageTool(1)) {
      this.ui.toast('Your tool broke!');
    }
    return true;
  }

  updateMining(dt) {
    const p = this.player;
    if (this.input.pressed.left) this.tryAttack();
    if (!this.input.mouse.down) {
      this.mining = null;
      return;
    }
    const t = this.mouseTile();
    if (!t || !this.inReach(t)) {
      this.mining = null;
      return;
    }
    const id = this.world.getBlockRaw(t.x, t.y);
    if (id === B.AIR || id === B.WATER || id === B.LAVA) {
      this.mining = null;
      return;
    }
    const def = blockById(id);
    if (def.unbreakable) {
      this.mining = null;
      return;
    }
    if (!this.mining || this.mining.x !== t.x || this.mining.y !== t.y) {
      this.mining = { x: t.x, y: t.y, progress: 0, total: def.hardness, warn: false };
      p.swing = 0;
    }
    const slot = this.inventory.held;
    const tool = slot ? toolOf(slot) : HAND.tool;
    const correct = def.tool === 'none' || def.tool === tool.type;
    const tierOk = tool.tier >= def.tier;
    let speed = correct ? tool.speed : 1;
    if (!tierOk) speed *= 0.3;
    this.mining.progress += (dt * speed) / Math.max(0.05, def.hardness);
    this.digTimer -= dt;
    if (this.digTimer <= 0) {
      this.digTimer = 0.22;
      this.audio.dig(def.material);
      const w = this.mouseWorld();
      this.particles.blockChips(w.x, w.y, def.color, 2, 40);
      p.swing = 0;
    }
    if (!tierOk && !this.mining.warn) {
      this.mining.warn = true;
      this.ui.toast(`Needs a ${TIER_NAMES[def.tier]} pickaxe for drops`);
    }
    if (this.mining.progress >= 1) {
      const drops = [];
      this.world.breakBlock(t.x, t.y, drops);
      const w = this.mouseWorld();
      this.particles.blockChips((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, def.color, 10, 110);
      this.audio.blockBreak(def.material);
      this.shake(1.6);
      if (tierOk && drops.length) this.spawnDrops(drops, (t.x + 0.5) * TILE, (t.y + 0.5) * TILE);
      this.stats.blocksMined++;
      if (slot && tool.type !== 'none' && this.inventory.damageTool(1)) {
        this.ui.toast('Your tool broke!');
      }
      this.mining = null;
      this.ui.refreshSlots(true);
    }
  }

  updatePlacement(dt) {
    this.placeTimer -= dt;
    if (!this.input.pressed.right) return;
    const p = this.player;
    const slot = this.inventory.held;
    if (!slot) return;
    const def = getItem(slot.id);
    if (!def) return;

    if (def.food) {
      if (p.health >= p.maxHealth) {
        this.ui.toast('Already at full health');
        return;
      }
      this.inventory.consumeSelected(1);
      p.heal(def.food.heal);
      this.audio.eat();
      this.ui.toast(`Ate ${def.name}`);
      this.ui.refreshSlots(true);
      return;
    }
    if (def.block === undefined) return;
    const t = this.mouseTile();
    if (!t || !this.inReach(t)) return;
    const existing = this.world.getBlockRaw(t.x, t.y);
    const existingDef = blockById(existing);
    if (existing !== B.AIR && !existingDef.replaceable) return;
    if (def.block === B.TORCH && !this.world.canSupport(t.x, t.y)) {
      this.ui.toast('Torches need a solid block nearby');
      return;
    }
    // do not place inside the player
    const bx = t.x * TILE;
    const by = t.y * TILE;
    if (p.x < bx + TILE && p.x + p.w > bx && p.y < by + TILE && p.y + p.h > by) return;
    for (const m of this.mobs) {
      if (m.dead) continue;
      if (m.x < bx + TILE && m.x + m.w > bx && m.y < by + TILE && m.y + m.h > by) return;
    }
    this.world.setBlock(t.x, t.y, def.block);
    this.stats.blocksPlaced++;
    this.inventory.consumeSelected(1);
    this.audio.place();
    this.particles.blockChips(bx + 8, by + 8, blockById(def.block).color, 4, 50);
    this.shake(0.7);
    this.ui.refreshSlots(true);
  }

  spawnDrops(list, x, y) {
    for (const d of list) {
      if (!d || !d.count) continue;
      let merged = false;
      for (const existing of this.drops) {
        if (existing.id === d.id && !existing.remove && Math.abs(existing.x - x) < 14 && Math.abs(existing.y - y) < 14) {
          existing.count += d.count;
          existing.age = Math.min(existing.age, 0.2);
          merged = true;
          break;
        }
      }
      if (!merged) this.drops.push(new Drop(d.id, d.count, x, y));
    }
  }

  updateDrops(dt) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.update(dt, this.world, this.player, this);
      if (d.remove) this.drops.splice(i, 1);
    }
    if (this.drops.length > 220) this.drops.splice(0, this.drops.length - 220);
  }

  updateMobs(dt) {
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      m.update(dt, this.world, this.player, this);
      if (m.remove) this.mobs.splice(i, 1);
    }
  }

  updateSpawning(dt) {
    if (this.difficulty === 'peaceful') return;
    const underground = this.player.ty > SEA_LEVEL + 8;
    if (!this.world.isNight() && !underground) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = 2.6;

    const ptx = this.player.tx;
    const pty = this.player.ty;
    for (let i = 0; i < 10; i++) {
      const tx = ptx + (Math.random() < 0.5 ? -1 : 1) * (13 + ((Math.random() * 16) | 0));
      let ty;
      if (underground && Math.random() < 0.55) {
        // cave pocket below the surface
        const surf = this.world.surfaceYAt(tx);
        ty = surf + 6 + ((Math.random() * 40) | 0);
      } else {
        // walk down past trees and decoration to the real ground
        ty = this.world.surfaceYAt(tx);
        for (let k = 0; k < 8 && !NATURAL_GROUND.has(this.world.getBlockRaw(tx, ty)); k++) ty++;
        ty -= 1;
      }
      if (ty < 4 || ty > WORLD_HEIGHT - 4) continue;
      if (Math.abs(ty - pty) > 26) continue;
      if (this.world.isSolid(tx, ty) || this.world.isSolid(tx, ty - 1) || this.world.isSolid(tx, ty - 2)) continue;
      if (!NATURAL_GROUND.has(this.world.getBlockRaw(tx, ty + 1))) continue;
      // only spawn in darkness
      const ch = this.world.getChunk(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK));
      this.world.ensureLight(ch);
      const lx = tx - ch.cx * CHUNK;
      const ly = ty - ch.cy * CHUNK;
      const light = Math.max(ch.lightSky[ly * CHUNK + lx] * this.world.daylight(), ch.lightBlk[ly * CHUNK + lx]);
      if (light > 6) continue;

      const type = pickMobType();
      const mob = new Mob(type, tx * TILE + TILE / 2, (ty + 1) * TILE);
      mob.facing = tx < ptx ? 1 : -1;
      this.mobs.push(mob);
      this.audio.mobSpawn(type);
      this.particles.smoke(mob.cx, mob.cy, 3, 'rgba(40,20,50,0.5)');
      return;
    }
  }

  /* --------------------------------------------------------------- actions */
  updateCamera(dt) {
    const p = this.player;
    const targetX = p.cx - this.viewW / 2 + p.facing * 22;
    const targetY = p.cy - this.viewH * 0.55;
    const k = 1 - Math.exp(-9 * dt);
    this.camera.x += (targetX - this.camera.x) * k;
    this.camera.y += (targetY - this.camera.y) * k;
    const maxY = WORLD_HEIGHT * TILE - this.viewH;
    this.camera.y = clamp(this.camera.y, 0, maxY);
  }

  updateTutorial() {
    for (let i = this.tutorial.length - 1; i >= 0; i--) {
      const t = this.tutorial[i];
      t.t -= this.dt;
      if (t.t <= 0) {
        this.ui.toast(t.msg);
        this.tutorial.splice(i, 1);
      }
    }
  }

  /* --------------------------------------------------------------- render */
  render() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

    if (!this.world || !this.player) {
      this.renderMenu(w, h);
      return;
    }

    this.bg.draw(ctx, w, h, this.world, this.camera, this.dt);

    const zoom = this.zoom;
    const sx = this.shakeAmt ? (Math.random() - 0.5) * this.shakeAmt * 2 : 0;
    const sy = this.shakeAmt ? (Math.random() - 0.5) * this.shakeAmt * 2 : 0;
    const tx = -Math.round(this.camera.x * zoom) + sx;
    const ty = -Math.round(this.camera.y * zoom) + sy;
    ctx.setTransform(zoom, 0, 0, zoom, tx, ty);
    ctx.imageSmoothingEnabled = false;

    const camX = this.camera.x;
    const camY = this.camera.y;
    const cx0 = Math.floor(camX / CHUNK_PX);
    const cx1 = Math.floor((camX + this.viewW) / CHUNK_PX);
    const cy0 = Math.max(0, Math.floor(camY / CHUNK_PX));
    const cy1 = Math.min(Math.floor((WORLD_HEIGHT - 1) / CHUNK), Math.floor((camY + this.viewH) / CHUNK_PX));

    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const ch = this.world.getChunk(cx, cy);
        if (ch.canvasDirty || !ch.canvas) buildChunkCanvas(ch);
        ctx.drawImage(ch.canvas, cx * CHUNK_PX, cy * CHUNK_PX);
      }
    }

    this.drawLiquids(ctx, camX, camY);
    this.drawTarget(ctx);

    for (const d of this.drops) d.draw(ctx, this.time);
    for (const m of this.mobs) if (!m.dead) m.draw(ctx, this.time);
    const heldIcon = this.inventory.held ? Textures.icon(this.inventory.held.id) : null;
    this.player.draw(ctx, this.time, heldIcon);
    this.particles.draw(ctx);

    // lighting + atmosphere
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.light.render(ctx, this.world, { x: camX, y: camY }, zoom, w, h, this.player);
    this.drawGlow(ctx, camX, camY, zoom);

    const pal = this.bg.palette(this.world.time);
    if (pal.gradeAlpha > 0.002) {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = `rgba(${pal.grade[0]},${pal.grade[1]},${pal.grade[2]},${(pal.gradeAlpha * 2).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }

    this.drawVignette(ctx, w, h);
    if (this.player.health <= 6 && !this.player.dead) {
      const pulse = 0.18 + Math.sin(this.time * 4.5) * 0.07;
      const hg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.62);
      hg.addColorStop(0, 'rgba(140,0,0,0)');
      hg.addColorStop(1, `rgba(150,10,10,${pulse.toFixed(3)})`);
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, w, h);
    }
    if (this.player.hurtTimer > 0) {
      ctx.fillStyle = `rgba(180,20,20,${(this.player.hurtTimer * 0.5).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (this.player.inLava) {
      ctx.fillStyle = 'rgba(220,80,10,0.28)';
      ctx.fillRect(0, 0, w, h);
    }
    if (this.state === 'dead') {
      ctx.fillStyle = 'rgba(90,0,0,0.35)';
      ctx.fillRect(0, 0, w, h);
    }
  }

  renderMenu(w, h) {
    const cam = { x: this.menuTime * 14, y: SEA_LEVEL * TILE - h * 0.62 };
    this.bg.draw(this.ctx, w, h, this.menuWorld, cam, this.dt);
    this.bg.drawForeground(this.ctx, w, h, cam);
    this.drawVignette(this.ctx, w, h);
  }

  drawVignette(ctx, w, h) {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.5, w / 2, h / 2, Math.max(w, h) * 0.82);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  drawLiquids(ctx, camX, camY) {
    const world = this.world;
    const t = this.time;
    const x0 = Math.floor(camX / TILE);
    const x1 = Math.ceil((camX + this.viewW) / TILE);
    const y0 = Math.max(0, Math.floor(camY / TILE));
    const y1 = Math.min(WORLD_HEIGHT - 1, Math.ceil((camY + this.viewH) / TILE));
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const id = world.getBlockRaw(tx, ty);
        if (id === B.WATER) {
          const above = world.getBlockRaw(tx, ty - 1);
          if (above !== B.WATER) {
            const wave = Math.sin(t * 2.2 + tx * 0.65) * 1.1;
            ctx.fillStyle = 'rgba(150,220,255,0.5)';
            ctx.fillRect(tx * TILE, ty * TILE + wave, TILE, 1.8);
          }
          const shimmer = (Math.sin(t * 1.7 + tx * 0.8 + ty * 0.5) + 1) * 0.5;
          if (shimmer > 0.86) {
            ctx.fillStyle = 'rgba(200,240,255,0.22)';
            ctx.fillRect(tx * TILE + 3, ty * TILE + 5, 7, 1.6);
          }
        } else if (id === B.LAVA) {
          const pulse = 0.16 + 0.14 * Math.sin(t * 3 + tx * 0.6 + ty * 0.9);
          ctx.fillStyle = `rgba(255,150,50,${pulse.toFixed(3)})`;
          ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
          if (Math.random() < 0.004) this.particles.ember(tx * TILE + 8, ty * TILE);
        }
      }
    }
  }

  /** Warm additive glow from torches and lava. */
  drawGlow(ctx, camX, camY, zoom) {
    const t = this.time;
    const x0 = Math.floor(camX / TILE);
    const x1 = Math.ceil((camX + this.viewW) / TILE);
    const y0 = Math.max(0, Math.floor(camY / TILE));
    const y1 = Math.min(WORLD_HEIGHT - 1, Math.ceil((camY + this.viewH) / TILE));
    let drew = false;
    ctx.globalCompositeOperation = 'lighter';
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const id = this.world.getBlockRaw(tx, ty);
        if (id !== B.TORCH && id !== B.LAVA) continue;
        const px = (tx * TILE + 8 - camX) * zoom;
        const py = (ty * TILE + 8 - camY) * zoom;
        const flick = 0.85 + Math.sin(t * 9 + tx * 3.1) * 0.1 + Math.sin(t * 17 + ty * 1.7) * 0.05;
        const r = (id === B.TORCH ? 34 : 26) * zoom * flick;
        const g = ctx.createRadialGradient(px, py, 0, px, py, r);
        if (id === B.TORCH) {
          g.addColorStop(0, 'rgba(255,190,90,0.34)');
          g.addColorStop(0.45, 'rgba(255,140,50,0.12)');
          g.addColorStop(1, 'rgba(255,120,30,0)');
        } else {
          g.addColorStop(0, 'rgba(255,120,40,0.22)');
          g.addColorStop(1, 'rgba(255,90,20,0)');
        }
        ctx.fillStyle = g;
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
        drew = true;
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  drawTarget(ctx) {
    const t = this.mouseTile();
    if (!t || !this.inReach(t)) return;
    const id = this.world.getBlockRaw(t.x, t.y);
    if (id === B.AIR) return;
    if (this.mining && this.mining.x === t.x && this.mining.y === t.y) {
      const stage = Math.min(4, Math.floor(this.mining.progress * 5));
      ctx.globalAlpha = 0.9;
      ctx.drawImage(Textures.cracks[stage], t.x * TILE, t.y * TILE);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(t.x * TILE + 0.5, t.y * TILE + 0.5, TILE - 1, TILE - 1);
  }
}

const game = new Game();
window.__blockworld = game;
game.boot();
