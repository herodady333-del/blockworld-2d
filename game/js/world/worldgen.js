import { Noise } from '../core/noise.js';
import { clamp, hash1, hash2, mulberry32 } from '../core/util.js';
import { B } from '../data/blocks.js';

export const TILE = 16;
export const CHUNK = 16;
export const WORLD_HEIGHT = 192;
export const SEA_LEVEL = 100;
export const BEDROCK_Y = WORLD_HEIGHT - 5;

const BASE_HEIGHT = 92;

export class WorldGen {
  constructor(seed) {
    this.seed = seed | 0;
    const s = this.seed;
    this.nHeight = new Noise(s + 1);
    this.nDetail = new Noise(s + 2);
    this.nRidge = new Noise(s + 3);
    this.nTemp = new Noise(s + 4);
    this.nHumid = new Noise(s + 5);
    this.nCaveA = new Noise(s + 6);
    this.nCaveB = new Noise(s + 7);
    this.nOre = new Noise(s + 8);
    this.nGravel = new Noise(s + 9);
    this._colCache = new Map();
  }

  biomeAt(x) {
    const ridge = this.nRidge.ridged(x * 0.0095, 5.5, 4);
    if (ridge > 0.72) return BIOMES.mountain;
    const t = this.nTemp.fbm(x * 0.012, 3.1, 3);
    const h = this.nHumid.fbm(x * 0.014, 7.7, 3);
    if (t > 0.60 && h < 0.50) return BIOMES.desert;
    if (t < 0.40) return BIOMES.snow;
    if (h > 0.58) return BIOMES.forest;
    return BIOMES.plains;
  }

  surfaceY(x) {
    const bi = this.biomeAt(x);
    const n1 = this.nHeight.fbm(x * 0.0072, 11.3, 4);
    const n2 = this.nDetail.fbm(x * 0.052, 3.7, 2);
    const n3 = this.nDetail.fbm(x * 0.19, 8.9, 2);
    let y = BASE_HEIGHT - (n1 - 0.5) * 72 - (n2 - 0.5) * 16 - (n3 - 0.5) * 4;
    // continuous mountainness keeps cliffs from jumping at biome borders
    const ridge = this.nRidge.ridged(x * 0.0095, 5.5, 4);
    const m = Math.max(0, Math.min(1, (ridge - 0.52) / 0.26));
    const mount = m * m * (3 - 2 * m);
    y -= mount * (14 + this.nRidge.ridged(x * 0.02, 9.1, 3) * 44);
    if (bi.key === 'desert') y += 2;
    return Math.round(clamp(y, 34, 140));
  }

  /** Cached per-column info used by chunk generation. */
  column(x) {
    let c = this._colCache.get(x);
    if (c) return c;
    const biome = this.biomeAt(x);
    const surface = this.surfaceY(x);
    c = { x, biome, surface };
    if (this._colCache.size > 20000) this._colCache.clear();
    this._colCache.set(x, c);
    return c;
  }

  /** True when the tile at (x,y) should be carved out as a cave. */
  isCave(x, y, surface) {
    if (y <= surface + 4) return false;
    const depth = y - surface;
    const fade = clamp(depth / 10, 0, 1);
    const a = this.nCaveA.fbm(x * 0.055, y * 0.075, 3);
    const b = this.nCaveB.fbm(x * 0.024, y * 0.055, 3);
    if (a > 0.68 - fade * 0.06) return true;
    if (b > 0.72 - fade * 0.04 && y > surface + 8) return true;
    return false;
  }

  oreAt(x, y, surface) {
    if (y < surface + 7) return 0;
    const n = this.nOre.fbm(x * 0.15, y * 0.15, 2);
    const r = hash2(x, y, this.seed + 77);
    if (y > 160 && n > 0.70 && r > 0.35) return B.DIAMOND_ORE;
    if (y > 138 && n > 0.68 && r > 0.30) return B.GOLD_ORE;
    if (y > 112 && n > 0.66 && r > 0.22) return B.IRON_ORE;
    if (n > 0.64 && r > 0.18) return B.COAL_ORE;
    const g = this.nGravel.fbm(x * 0.09, y * 0.09, 2);
    if (g > 0.74 && y > surface + 10) return B.GRAVEL;
    return 0;
  }

  /** Solid terrain (no trees, no decoration) at a world tile. */
  terrainAt(x, y, col = this.column(x)) {
    if (y >= WORLD_HEIGHT) return B.BEDROCK;
    if (y < 0) return B.AIR;
    const surf = col.surface;
    const bi = col.biome;
    if (y < surf) {
      return y >= SEA_LEVEL ? B.WATER : B.AIR;
    }
    if (y >= BEDROCK_Y) {
      return hash2(x, y, this.seed + 5) > (y - BEDROCK_Y) / (WORLD_HEIGHT - BEDROCK_Y) ? B.AIR : B.BEDROCK;
    }
    if (this.isCave(x, y, surf)) {
      return y > 176 ? B.LAVA : B.AIR;
    }
    const depth = y - surf;
    if (depth === 0) {
      if (bi.key === 'desert') return B.SAND;
      if (bi.key === 'snow') return B.SNOW;
      if (bi.key === 'mountain' && surf < 62) return B.SNOW;
      if (surf >= SEA_LEVEL - 2) return B.SAND;
      if (bi.key === 'mountain' && surf < 74) return B.STONE;
      return B.GRASS;
    }
    if (depth < 5) {
      if (bi.key === 'desert') return depth < 3 ? B.SAND : B.SANDSTONE;
      if (bi.key === 'mountain' && surf < 74) return B.STONE;
      if (bi.key === 'snow') return depth < 3 ? B.SNOW : B.DIRT;
      return B.DIRT;
    }
    if (bi.key === 'desert' && depth < 9) return B.SANDSTONE;
    const ore = this.oreAt(x, y, surf);
    if (ore) return ore;
    return B.STONE;
  }

  /** Tree descriptor for a column, or null. Trees are deterministic per column. */
  treeAt(x) {
    const col = this.column(x);
    const bi = col.biome;
    if (col.surface >= SEA_LEVEL - 1) return null;
    if (bi.key === 'desert') {
      if (hash1(x, this.seed + 31) > 0.10) return null;
      if (hash1(x - 1, this.seed + 31) <= 0.10) return null;
      return { type: 'cactus', x, base: col.surface, height: 2 + Math.floor(hash1(x, 44) * 3) };
    }
    const density = bi.key === 'forest' ? 0.14 : bi.key === 'plains' ? 0.05 : bi.key === 'mountain' ? 0.04 : 0.07;
    if (hash1(x, this.seed + 31) > density) return null;
    if (hash1(x - 1, this.seed + 31) <= density) return null;
    if (hash1(x - 2, this.seed + 31) <= density * 0.6) return null;
    const rng = mulberry32((x * 2654435761) ^ this.seed);
    const pine = bi.key === 'snow' || (bi.key === 'mountain' && col.surface < 84);
    return {
      type: pine ? 'pine' : 'oak',
      x,
      base: col.surface,
      height: pine ? 6 + Math.floor(rng() * 3) : 4 + Math.floor(rng() * 3),
      seed: (rng() * 1e9) | 0,
    };
  }

  /** Writes a tree's blocks into a callback (wx, wy, blockId). */
  stampTree(tree, put) {
    const { x, base, height, type } = tree;
    const rng = mulberry32(tree.seed || 1);
    if (type === 'cactus') {
      for (let i = 0; i < height; i++) put(x, base - 1 - i, B.CACTUS);
      return;
    }
    const top = base - height;
    for (let i = 0; i < height; i++) put(x, base - 1 - i, B.LOG);
    if (type === 'pine') {
      // layered triangular spruce
      const rows = [[0, 0], [1, 1], [2, 1], [3, 2], [3, 2], [4, 3], [5, 3]];
      for (let i = 0; i < rows.length && top + i - 1 < base - 1; i++) {
        const [dy, w] = rows[i];
        const y = top + dy;
        for (let dx = -w; dx <= w; dx++) {
          if (Math.abs(dx) === w && rng() > 0.45) continue;
          put(x + dx, y, B.LEAVES);
        }
      }
      put(x, top - 2, B.LEAVES);
      put(x, top - 1, B.LEAVES);
    } else {
      // rounded oak canopy centred on the trunk top
      const rows = [[-2, 1], [-1, 2], [0, 3], [1, 2], [2, 1]];
      for (const [dy, w] of rows) {
        const y = top + dy;
        for (let dx = -w; dx <= w; dx++) {
          const corner = Math.abs(dx) === w && Math.abs(dy) === 2;
          if (corner && rng() > 0.35) continue;
          if (Math.abs(dx) === w && rng() > 0.82) continue;
          put(x + dx, y, B.LEAVES);
        }
      }
      put(x, top - 3, B.LEAVES);
      if (rng() > 0.6) put(x - 1, top - 3, B.LEAVES);
      if (rng() > 0.6) put(x + 1, top - 3, B.LEAVES);
      // a couple of leafy branches
      if (rng() > 0.5) {
        put(x - 2, top + 2, B.LEAVES);
        put(x - 3, top + 2, B.LEAVES);
      }
      if (rng() > 0.5) {
        put(x + 2, top + 2, B.LEAVES);
        put(x + 3, top + 2, B.LEAVES);
      }
    }
  }

  decorate(x, surface, col, data, lx, ly) {
    const bi = col.biome;
    const top = this.terrainAt(x, surface, col);
    if (top === B.GRASS) {
      const r = hash1(x, this.seed + 91);
      if (r < 0.34) data[ly * CHUNK + lx] = B.TALLGRASS;
      else if (r < 0.40) data[ly * CHUNK + lx] = B.FLOWER_RED;
      else if (r < 0.46) data[ly * CHUNK + lx] = B.FLOWER_YELLOW;
    } else if (top === B.SAND && bi.key === 'desert') {
      if (hash1(x, this.seed + 92) < 0.02) data[ly * CHUNK + lx] = B.TALLGRASS;
    }
  }

  generateChunk(cx, cy) {
    const data = new Uint8Array(CHUNK * CHUNK);
    const x0 = cx * CHUNK;
    const y0 = cy * CHUNK;
    const cols = new Map();
    const colAt = (x) => {
      let c = cols.get(x);
      if (!c) {
        c = this.column(x);
        cols.set(x, c);
      }
      return c;
    };

    for (let lx = 0; lx < CHUNK; lx++) {
      const x = x0 + lx;
      const col = colAt(x);
      for (let ly = 0; ly < CHUNK; ly++) {
        const y = y0 + ly;
        data[ly * CHUNK + lx] = this.terrainAt(x, y, col);
      }
    }

    // Trees whose canopy may reach into this chunk.
    for (let x = x0 - 4; x < x0 + CHUNK + 4; x++) {
      const tree = this.treeAt(x);
      if (!tree) continue;
      this.stampTree(tree, (wx, wy, id) => {
        const lx = wx - x0;
        const ly = wy - y0;
        if (lx < 0 || lx >= CHUNK || ly < 0 || ly >= CHUNK) return;
        const i = ly * CHUNK + lx;
        const cur = data[i];
        if (cur === B.AIR || cur === B.LEAVES || cur === B.TALLGRASS) data[i] = id;
      });
    }

    // Surface decoration (after trees so it does not overwrite trunks).
    for (let lx = 0; lx < CHUNK; lx++) {
      const x = x0 + lx;
      const col = colAt(x);
      const ly = col.surface - 1 - y0;
      if (ly < 0 || ly >= CHUNK) continue;
      const i = ly * CHUNK + lx;
      if (data[i] !== B.AIR) continue;
      this.decorate(x, col.surface, col, data, lx, ly);
    }

    // Cave mushrooms on stone floors.
    for (let lx = 0; lx < CHUNK; lx++) {
      for (let ly = 0; ly < CHUNK; ly++) {
        const i = ly * CHUNK + lx;
        if (data[i] !== B.AIR) continue;
        const below = ly + 1 < CHUNK ? data[i + CHUNK] : this.terrainAt(x0 + lx, y0 + ly + 1, colAt(x0 + lx));
        if (below === B.STONE && y0 + ly > 120 && hash1(x0 + lx, y0 + ly) < 0.012) data[i] = B.MUSHROOM;
      }
    }

    return data;
  }

  /** Find a safe dry spawn position near x=0. */
  findSpawn() {
    const ground = new Set([B.GRASS, B.DIRT, B.SAND, B.SNOW, B.STONE]);
    for (let x = 0; x < 400; x++) {
      const alt = x % 2 === 0 ? x : -x;
      const col = this.column(alt);
      if (col.surface >= SEA_LEVEL - 1) continue;
      if (!ground.has(this.terrainAt(alt, col.surface, col))) continue;
      if (this.terrainAt(alt, col.surface - 1, col) !== B.AIR) continue;
      // keep canopies from overhanging the spawn
      let blocked = false;
      for (let dx = -4; dx <= 4 && !blocked; dx++) if (this.treeAt(alt + dx)) blocked = true;
      if (blocked) continue;
      return { x: alt * TILE + TILE / 2, y: (col.surface - 2) * TILE };
    }
    return { x: 0, y: 0 };
  }
}

export const BIOMES = {
  plains: { key: 'plains', name: 'Plains' },
  forest: { key: 'forest', name: 'Forest' },
  desert: { key: 'desert', name: 'Desert' },
  snow: { key: 'snow', name: 'Snowy Taiga' },
  mountain: { key: 'mountain', name: 'Mountains' },
};
