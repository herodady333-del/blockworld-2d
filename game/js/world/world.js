import { B, BLOCKS, blockById } from '../data/blocks.js';
import { WorldGen, CHUNK, WORLD_HEIGHT, TILE, SEA_LEVEL } from './worldgen.js';
import { computeChunkLight } from './lighting.js';
import { clamp } from '../core/util.js';

export const DAY_LENGTH = 210; // seconds for a full day/night cycle

export class World {
  constructor(seed) {
    this.seed = seed | 0;
    this.gen = new WorldGen(this.seed);
    this.chunks = new Map();
    this.mods = new Map(); // "cx,cy" -> Map(localIndex -> blockId)
    this.time = 0.05;
    this.day = 1;
    this.dayLength = DAY_LENGTH;
    this.lightDirtyChunks = new Set();
  }

  static key(cx, cy) {
    return cx + ',' + cy;
  }

  getChunk(cx, cy) {
    const k = World.key(cx, cy);
    let ch = this.chunks.get(k);
    if (!ch) {
      ch = {
        cx,
        cy,
        key: k,
        data: this.gen.generateChunk(cx, cy),
        lightSky: null,
        lightBlk: null,
        lightDirty: true,
        canvas: null,
        canvasDirty: true,
      };
      this.applyMods(ch);
      this.chunks.set(k, ch);
    }
    return ch;
  }

  applyMods(ch) {
    const mods = this.mods.get(ch.key);
    if (!mods) return;
    for (const [idx, id] of mods) ch.data[idx] = id;
    ch.canvasDirty = true;
    ch.lightDirty = true;
  }

  /** Raw block read; generates chunk data but never triggers lighting work. */
  getBlockRaw(x, y) {
    if (y < 0) return B.AIR;
    if (y >= WORLD_HEIGHT) return B.BEDROCK;
    const cx = Math.floor(x / CHUNK);
    const cy = Math.floor(y / CHUNK);
    const ch = this.getChunk(cx, cy);
    return ch.data[(y - cy * CHUNK) * CHUNK + (x - cx * CHUNK)];
  }

  getBlock(x, y) {
    return this.getBlockRaw(x, y);
  }

  setBlock(x, y, id, record = true) {
    if (y < 0 || y >= WORLD_HEIGHT) return false;
    const cx = Math.floor(x / CHUNK);
    const cy = Math.floor(y / CHUNK);
    const ch = this.getChunk(cx, cy);
    const lx = x - cx * CHUNK;
    const ly = y - cy * CHUNK;
    const idx = ly * CHUNK + lx;
    if (ch.data[idx] === id) return false;
    ch.data[idx] = id;
    ch.canvasDirty = true;
    ch.lightDirty = true;
    this.lightDirtyChunks.add(ch.key);
    // Neighbouring chunks need a light refresh when a border tile changes.
    const mark = (dx, dy) => {
      const n = this.chunks.get(World.key(cx + dx, cy + dy));
      if (n) {
        n.lightDirty = true;
        this.lightDirtyChunks.add(n.key);
      }
    };
    if (lx === 0) mark(-1, 0);
    if (lx === CHUNK - 1) mark(1, 0);
    if (ly === 0) mark(0, -1);
    if (ly === CHUNK - 1) mark(0, 1);
    if (record) {
      let m = this.mods.get(ch.key);
      if (!m) {
        m = new Map();
        this.mods.set(ch.key, m);
      }
      m.set(idx, id);
    }
    return true;
  }

  /** Records a modification without touching data (used when replaying a save). */
  setMod(cx, cy, idx, id) {
    const k = World.key(cx, cy);
    let m = this.mods.get(k);
    if (!m) {
      m = new Map();
      this.mods.set(k, m);
    }
    m.set(idx, id);
    const ch = this.chunks.get(k);
    if (ch) {
      ch.data[idx] = id;
      ch.canvasDirty = true;
      ch.lightDirty = true;
      this.lightDirtyChunks.add(k);
    }
  }

  isSolid(x, y) {
    const b = this.getBlockRaw(x, y);
    return b !== 0 && BLOCKS[b] && BLOCKS[b].solid;
  }

  isLiquid(x, y) {
    const b = this.getBlockRaw(x, y);
    return b === B.WATER || b === B.LAVA;
  }

  blockAt(x, y) {
    return blockById(this.getBlockRaw(x, y));
  }

  /** Break a block: returns the drop list and handles support blocks. */
  breakBlock(x, y, drops = []) {
    const id = this.getBlockRaw(x, y);
    if (id === B.AIR) return drops;
    const def = blockById(id);
    this.setBlock(x, y, B.AIR);
    // Decorative blocks resting on this tile fall off too.
    const above = this.getBlockRaw(x, y - 1);
    const aboveDef = blockById(above);
    if (aboveDef.deco && aboveDef.id !== B.AIR) {
      this.setBlock(x, y - 1, B.AIR);
      drops.push({ id: aboveDef.item, count: 1 });
    }
    if (def.drops) {
      for (const d of def.drops) {
        if (d.chance !== undefined && Math.random() > d.chance) continue;
        const n = d.min + Math.floor(Math.random() * (d.max - d.min + 1));
        if (n > 0 && d.id) drops.push({ id: d.id, count: n });
      }
    } else if (def.item) {
      // blocks without a custom drop table drop themselves
      drops.push({ id: def.item, count: 1 });
    }
    return drops;
  }

  /** Can a torch/decoration be placed at (x,y)? */
  canSupport(x, y) {
    return this.isSolid(x, y + 1) || this.isSolid(x - 1, y) || this.isSolid(x + 1, y);
  }

  /** Called every frame with delta seconds. */
  update(dt) {
    this.time += dt / this.dayLength;
    if (this.time >= 1) {
      this.time -= 1;
      this.day++;
    }
  }

  /** 0 = sunrise, 0.25 = noon, 0.5 = sunset, 0.75 = midnight. */
  sunAngle() {
    return (this.time - 0.25) * Math.PI * 2;
  }

  /** Brightness multiplier applied to sky light. */
  daylight() {
    const t = this.time;
    if (t < 0.02) return 0.55 + t * 22;
    if (t < 0.1) return 0.95;
    if (t < 0.42) return 1;
    if (t < 0.5) return 1 - (t - 0.42) * 4.4;
    if (t < 0.55) return 0.62 - (t - 0.5) * 6;
    if (t < 0.92) return 0.3;
    return 0.3 + (t - 0.92) * 5.0;
  }

  isNight() {
    return this.time > 0.5 || this.time < 0.015;
  }

  /** Drop chunks far from the player to keep memory bounded. */
  prune(centerX, centerY, radius = 6) {
    const pcx = Math.floor(centerX / (CHUNK * TILE));
    const pcy = Math.floor(centerY / (CHUNK * TILE));
    for (const [k, ch] of this.chunks) {
      if (Math.abs(ch.cx - pcx) > radius || Math.abs(ch.cy - pcy) > radius) {
        this.chunks.delete(k);
      }
    }
  }

  ensureLight(ch) {
    if (ch.lightDirty || !ch.lightSky) computeChunkLight(this, ch);
  }

  serializeMods() {
    const out = [];
    for (const [k, m] of this.mods) {
      const [cx, cy] = k.split(',').map(Number);
      for (const [idx, id] of m) out.push(cx, cy, idx, id);
    }
    return out;
  }

  loadMods(arr) {
    if (!Array.isArray(arr)) return;
    for (let i = 0; i + 3 < arr.length; i += 4) {
      this.setMod(arr[i], arr[i + 1], arr[i + 2], arr[i + 3]);
    }
  }

  surfaceYAt(x) {
    return this.gen.column(Math.round(x)).surface;
  }

  biomeAt(x) {
    return this.gen.biomeAt(Math.round(x));
  }

  findSurfaceBelow(x, y) {
    const start = clamp(Math.floor(y), 0, WORLD_HEIGHT - 1);
    for (let yy = start; yy < WORLD_HEIGHT; yy++) {
      if (this.isSolid(x, yy)) return yy;
    }
    return WORLD_HEIGHT - 1;
  }
}

export { CHUNK, WORLD_HEIGHT, TILE, SEA_LEVEL };
