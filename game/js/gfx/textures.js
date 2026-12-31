import { makeCanvas, mulberry32, hash2 } from '../core/util.js';
import { BLOCKS, B } from '../data/blocks.js';
import { ITEMS } from '../data/items.js';

const T = 16;

const hexCache = new Map();
function rgb(hex) {
  let v = hexCache.get(hex);
  if (v) return v;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  hexCache.set(hex, v);
  return v;
}

/** Tiny pixel buffer helper used to author all art procedurally. */
class Pix {
  constructor(w = T, h = T) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }
  set(x, y, hex, a = 255) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const c = rgb(hex);
    this.data[i] = c[0];
    this.data[i + 1] = c[1];
    this.data[i + 2] = c[2];
    this.data[i + 3] = a;
  }
  alpha(x, y, a) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[(y * this.w + x) * 4 + 3] = a;
  }
  get(x, y) {
    const i = (y * this.w + x) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]];
  }
  fill(hex) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.set(x, y, hex);
  }
  rect(x, y, w, h, hex) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, hex);
  }
  /** Sprinkle random single pixels from a palette. */
  speckle(rng, palette, count) {
    for (let i = 0; i < count; i++) {
      this.set((rng() * this.w) | 0, (rng() * this.h) | 0, palette[(rng() * palette.length) | 0]);
    }
  }
  /** Multiply brightness per row for soft top-down lighting. */
  shade(topFactor = 1.1, bottomFactor = 0.86) {
    for (let y = 0; y < this.h; y++) {
      const f = topFactor + (bottomFactor - topFactor) * (y / (this.h - 1));
      for (let x = 0; x < this.w; x++) {
        const i = (y * this.w + x) * 4;
        if (this.data[i + 3] === 0) continue;
        this.data[i] = Math.min(255, this.data[i] * f);
        this.data[i + 1] = Math.min(255, this.data[i + 1] * f);
        this.data[i + 2] = Math.min(255, this.data[i + 2] * f);
      }
    }
  }
  canvas() {
    const c = makeCanvas(this.w, this.h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(this.w, this.h);
    img.data.set(this.data);
    ctx.putImageData(img, 0, 0);
    return c;
  }
}

function blob(p, cx, cy, r, hex, rng, jitter = 0.6) {
  for (let y = -r - 1; y <= r + 1; y++) {
    for (let x = -r - 1; x <= r + 1; x++) {
      const d = Math.sqrt(x * x + y * y);
      if (d <= r + (rng() - 0.5) * jitter * 2) p.set(cx + x, cy + y, hex);
    }
  }
}

/* ------------------------------------------------------------------ blocks */

function texDirt(rng) {
  const p = new Pix();
  p.fill('#7b5232');
  p.speckle(rng, ['#6b4528', '#86593a', '#5f3d22', '#8d6140'], 70);
  for (let i = 0; i < 4; i++) blob(p, 2 + ((rng() * 12) | 0), 2 + ((rng() * 12) | 0), 1, '#5c3a20', rng, 0.3);
  p.shade(1.06, 0.9);
  return p;
}

function texGrass(rng) {
  const p = texDirt(rng);
  const depth = [];
  for (let x = 0; x < T; x++) depth.push(3 + ((rng() * 2) | 0) + (rng() > 0.82 ? 1 : 0));
  for (let x = 0; x < T; x++) {
    for (let y = 0; y < depth[x]; y++) {
      p.set(x, y, y === 0 ? '#6fbb46' : y === depth[x] - 1 ? '#43702a' : '#57a136');
    }
  }
  // grass blades poking into the dirt line
  for (let x = 0; x < T; x++) if (rng() > 0.62) p.set(x, depth[x], '#4b8130');
  p.speckle(rng, ['#4b8f2e', '#79c851'], 22);
  p.shade(1.05, 0.95);
  return p;
}

function texStone(rng) {
  const p = new Pix();
  p.fill('#84848d');
  p.speckle(rng, ['#767680', '#8f8f98', '#6d6d77', '#9a9aa3'], 90);
  for (let i = 0; i < 3; i++) {
    let x = (rng() * T) | 0;
    let y = (rng() * T) | 0;
    const len = 3 + ((rng() * 5) | 0);
    for (let k = 0; k < len; k++) {
      p.set(x + k, y + ((k * 0.5) | 0), '#5f5f69');
      if (rng() > 0.7) p.set(x + k, y + 1 + ((k * 0.5) | 0), '#a0a0a8');
    }
  }
  p.shade(1.05, 0.9);
  return p;
}

function texCobble(rng) {
  const p = new Pix();
  p.fill('#4f4f58');
  const stones = [
    [1, 1, 6, 5], [8, 1, 6, 4], [2, 7, 5, 4], [8, 6, 6, 5],
    [0, 12, 6, 3], [7, 12, 8, 3], [12, 3, 3, 3],
  ];
  for (const [x, y, w, h] of stones) {
    const base = rng() > 0.5 ? '#8b8b94' : '#7c7c85';
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const edge = j === 0 || i === 0;
        const bottom = j === h - 1 || i === w - 1;
        p.set(x + i, y + j, edge ? '#a2a2ab' : bottom ? '#5e5e67' : base);
      }
    }
    p.speckle(rng, ['#737380', '#94949d'], 3);
  }
  p.shade(1.02, 0.95);
  return p;
}

function texSand(rng) {
  const p = new Pix();
  p.fill('#e2cf8c');
  p.speckle(rng, ['#d6c17c', '#efdca0', '#c9b371', '#f6e8b8'], 90);
  p.shade(1.04, 0.93);
  return p;
}

function texSandstone(rng) {
  const p = new Pix();
  p.fill('#d9c684');
  p.speckle(rng, ['#cdb977', '#e6d69a'], 50);
  for (let y = 0; y < T; y += 5) for (let x = 0; x < T; x++) p.set(x, y, '#b9a463');
  p.shade(1.05, 0.92);
  return p;
}

function texLog(rng) {
  const p = new Pix();
  p.fill('#6d4a29');
  for (let x = 0; x < T; x++) {
    const v = 0.85 + rng() * 0.3;
    for (let y = 0; y < T; y++) {
      const i = (y * T + x) * 4;
      p.data[i] = Math.min(255, 109 * v);
      p.data[i + 1] = Math.min(255, 74 * v);
      p.data[i + 2] = Math.min(255, 41 * v);
      p.data[i + 3] = 255;
    }
  }
  for (const x of [2, 7, 12]) {
    for (let y = 0; y < T; y++) p.set(x, y, '#53351b');
    for (let y = 0; y < T; y++) p.set(x + 1, y, '#7d5730');
  }
  p.rect(5, 6, 3, 4, '#3f2712');
  p.set(6, 7, '#8a6238');
  p.shade(1.06, 0.9);
  return p;
}

function texLeaves(rng) {
  const p = new Pix();
  p.fill('#2b5f26');
  const shades = ['#336b2a', '#3b7a30', '#265420', '#438736'];
  for (let i = 0; i < 40; i++) {
    const x = (rng() * T) | 0;
    const y = (rng() * T) | 0;
    const w = 1 + ((rng() * 3) | 0);
    const h = 1 + ((rng() * 2) | 0);
    const c = shades[(rng() * 4) | 0];
    for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) p.set(x + k, y + j, c);
  }
  for (let i = 0; i < 14; i++) {
    const x = (rng() * T) | 0;
    const y = (rng() * T) | 0;
    p.set(x, y, '#1e4a1a');
  }
  p.shade(1.05, 0.88);
  return p;
}

function texPlanks(rng) {
  const p = new Pix();
  p.fill('#a9743f');
  for (let y = 0; y < T; y++) {
    if (y % 4 === 3) {
      for (let x = 0; x < T; x++) p.set(x, y, '#6f4a24');
    } else {
      for (let x = 0; x < T; x++) {
        const grain = rng() > 0.86 ? '#966633' : rng() > 0.9 ? '#bb8450' : null;
        if (grain) p.set(x, y, grain);
      }
    }
  }
  for (const y of [1, 5, 9, 13]) {
    p.set(2, y, '#6f4a24');
    p.set(13, y, '#6f4a24');
  }
  p.shade(1.05, 0.94);
  return p;
}

function texOre(rng, palette) {
  const p = texStone(rng);
  const spots = 5 + ((rng() * 2) | 0);
  for (let i = 0; i < spots; i++) {
    const x = 2 + ((rng() * 11) | 0);
    const y = 2 + ((rng() * 11) | 0);
    blob(p, x, y, 1 + ((rng() * 2) | 0), palette[0], rng, 0.5);
    p.set(x, y, palette[1]);
  }
  return p;
}

function texGravel(rng) {
  const p = new Pix();
  p.fill('#8a8781');
  for (let i = 0; i < 24; i++) {
    const x = (rng() * T) | 0;
    const y = (rng() * T) | 0;
    blob(p, x, y, 1 + ((rng() * 2) | 0), ['#6f6c66', '#a3a099', '#7d7a74', '#b0ada6'][(rng() * 4) | 0], rng, 0.5);
  }
  p.shade(1.05, 0.9);
  return p;
}

function texWater(rng) {
  const p = new Pix();
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const wave = Math.sin((x / T) * Math.PI * 2 + y * 0.55) * 0.5 + 0.5;
      const depth = y / T;
      const i = (y * T + x) * 4;
      p.data[i] = 26 + wave * 16 - depth * 8;
      p.data[i + 1] = 88 + wave * 30 - depth * 20;
      p.data[i + 2] = 158 + wave * 34 - depth * 22;
      p.data[i + 3] = 168;
    }
  }
  for (let i = 0; i < 5; i++) {
    const y = (rng() * T) | 0;
    const x = (rng() * (T - 6)) | 0;
    for (let k = 0; k < 5; k++) p.set(x + k, y, '#9fd8f5', 70);
  }
  return p;
}

function texLava(rng) {
  const p = new Pix();
  p.fill('#d94a12');
  for (let i = 0; i < 14; i++) blob(p, (rng() * T) | 0, (rng() * T) | 0, 1 + ((rng() * 2) | 0), ['#ff8a2b', '#ffd23f', '#b8330a'][(rng() * 3) | 0], rng, 0.5);
  return p;
}

function texBedrock(rng) {
  const p = new Pix();
  p.fill('#2c2c34');
  for (let i = 0; i < 40; i++) {
    const x = (rng() * T) | 0;
    const y = (rng() * T) | 0;
    p.rect(x, y, 2 + ((rng() * 3) | 0), 2 + ((rng() * 3) | 0), ['#3d3d47', '#1e1e25', '#4a4a55', '#25252c'][(rng() * 4) | 0]);
  }
  return p;
}

function texGlass(rng) {
  const p = new Pix();
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) p.set(x, y, '#cdeef8', 34);
  for (let x = 0; x < T; x++) {
    p.set(x, 0, '#e8fbff', 200);
    p.set(x, T - 1, '#9fd4e4', 190);
  }
  for (let y = 0; y < T; y++) {
    p.set(0, y, '#e8fbff', 200);
    p.set(T - 1, y, '#9fd4e4', 190);
  }
  for (let i = 0; i < 5; i++) {
    p.set(3 + i, 3 + i, '#ffffff', 150);
    p.set(10 + (i % 2), 5 + i, '#ffffff', 90);
  }
  return p;
}

function texTorch(rng) {
  const p = new Pix();
  for (let y = 7; y < T; y++) {
    p.set(7, y, '#8a5a2b');
    p.set(8, y, '#6d4520');
  }
  p.set(7, 7, '#a97038');
  p.rect(7, 4, 2, 3, '#ff9a3c');
  p.set(7, 3, '#ffd85e');
  p.set(8, 3, '#ffe98a');
  p.set(7, 4, '#ffb04a');
  p.set(8, 5, '#ff8a2b');
  return p;
}

function texSnow(rng) {
  const p = new Pix();
  p.fill('#f2f7fc');
  p.speckle(rng, ['#dce8f4', '#ffffff', '#c9dcee'], 60);
  return p;
}

function texCactus(rng) {
  const p = new Pix();
  p.fill('#3d8a3a');
  for (const x of [2, 7, 12]) for (let y = 0; y < T; y++) p.set(x, y, '#2f6d2d');
  for (let y = 2; y < T; y += 4) for (const x of [4, 9, 14]) p.set(x, y, '#dfe9c8');
  p.speckle(rng, ['#4a9c46', '#337530'], 20);
  p.shade(1.06, 0.9);
  return p;
}

function texTallGrass(rng) {
  const p = new Pix();
  for (let i = 0; i < 7; i++) {
    const x = 2 + ((rng() * 12) | 0);
    const h = 4 + ((rng() * 7) | 0);
    for (let k = 0; k < h; k++) {
      const xx = x + Math.round(Math.sin(k * 0.6) * 1.2);
      p.set(xx, T - 1 - k, k > h - 3 ? '#7ec44f' : '#4f9433');
    }
  }
  return p;
}

function texFlower(rng, petal, center) {
  const p = new Pix();
  for (let y = 8; y < T; y++) p.set(7, y, '#3f7a2c');
  p.set(6, 12, '#4f9433');
  p.set(8, 13, '#4f9433');
  const cx = 7;
  const cy = 5;
  for (const [dx, dy] of [[0, -2], [-2, 0], [2, 0], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    p.set(cx + dx, cy + dy, petal);
  }
  p.set(cx, cy, center);
  p.set(cx - 1, cy - 1, '#ffffff');
  return p;
}

function texMushroom() {
  const p = new Pix();
  p.rect(6, 8, 4, 7, '#e8dcc0');
  p.set(6, 8, '#c8b898');
  for (let x = 3; x <= 12; x++) p.set(x, 7, '#c9553d');
  for (let x = 4; x <= 11; x++) {
    p.set(x, 6, '#d96a4d');
    p.set(x, 5, '#d96a4d');
  }
  for (let x = 5; x <= 10; x++) p.set(x, 4, '#c9553d');
  p.set(6, 5, '#f5e9d0');
  p.set(9, 6, '#f5e9d0');
  p.set(8, 4, '#f5e9d0');
  return p;
}

function texStoneBricks(rng) {
  const p = new Pix();
  p.fill('#6a6a74');
  const rows = [[0, 7], [8, 15]];
  for (const [y0, y1] of rows) {
    const offset = y0 === 0 ? 0 : 8;
    for (let y = y0; y <= y1; y++) {
      for (let x = 0; x < T; x++) {
        const inBrick = (x + offset) % 8 !== 7 && y !== y1;
        p.set(x, y, inBrick ? (y === y0 ? '#8f8f9a' : '#7c7c87') : '#4e4e57');
      }
    }
  }
  p.speckle(rng, ['#757580', '#9a9aa5'], 24);
  p.shade(1.03, 0.94);
  return p;
}

function buildBlockTextures() {
  const rng = (s) => mulberry32(1337 + s * 7919);
  const map = {};
  map[B.DIRT] = texDirt(rng(1)).canvas();
  map[B.GRASS] = texGrass(rng(2)).canvas();
  map[B.STONE] = texStone(rng(3)).canvas();
  map[B.COBBLE] = texCobble(rng(4)).canvas();
  map[B.SAND] = texSand(rng(5)).canvas();
  map[B.SANDSTONE] = texSandstone(rng(6)).canvas();
  map[B.LOG] = texLog(rng(7)).canvas();
  map[B.LEAVES] = texLeaves(rng(8)).canvas();
  map[B.PLANKS] = texPlanks(rng(9)).canvas();
  map[B.COAL_ORE] = texOre(rng(10), ['#2a2a30', '#43434c']).canvas();
  map[B.IRON_ORE] = texOre(rng(11), ['#c98f63', '#e0b48c']).canvas();
  map[B.GOLD_ORE] = texOre(rng(12), ['#e0b52f', '#ffe06a']).canvas();
  map[B.DIAMOND_ORE] = texOre(rng(13), ['#3fc4c0', '#9ff5f0']).canvas();
  map[B.GRAVEL] = texGravel(rng(14)).canvas();
  map[B.WATER] = texWater(rng(15)).canvas();
  map[B.LAVA] = texLava(rng(16)).canvas();
  map[B.BEDROCK] = texBedrock(rng(17)).canvas();
  map[B.GLASS] = texGlass(rng(18)).canvas();
  map[B.TORCH] = texTorch(rng(19)).canvas();
  map[B.SNOW] = texSnow(rng(20)).canvas();
  map[B.CACTUS] = texCactus(rng(21)).canvas();
  map[B.TALLGRASS] = texTallGrass(rng(22)).canvas();
  map[B.FLOWER_RED] = texFlower(rng(23), '#d1493f', '#f5d24a').canvas();
  map[B.FLOWER_YELLOW] = texFlower(rng(24), '#f5d24a', '#e08b2b').canvas();
  map[B.MUSHROOM] = texMushroom().canvas();
  map[B.STONE_BRICKS] = texStoneBricks(rng(25)).canvas();

  const variants = {};
  const addVar = (id, list) => {
    variants[id] = list.map((c) => c.canvas());
  };
  addVar(B.STONE, [texStone(rng(40)), texStone(rng(41)), texStone(rng(42))]);
  addVar(B.DIRT, [texDirt(rng(43)), texDirt(rng(44)), texDirt(rng(45))]);
  addVar(B.GRASS, [texGrass(rng(46)), texGrass(rng(47)), texGrass(rng(48))]);
  addVar(B.LEAVES, [texLeaves(rng(49)), texLeaves(rng(50)), texLeaves(rng(51))]);
  addVar(B.SAND, [texSand(rng(52)), texSand(rng(53))]);
  return { map, variants };
}

/* ------------------------------------------------------------------ items */

function drawTool(p, type, matColor, matDark) {
  const light = '#ffffff';
  if (type === 'pickaxe') {
    for (let i = 0; i < 10; i++) p.set(4 + i, 12 - i, i % 3 === 0 ? matDark : '#8a5a2b');
    p.rect(9, 2, 2, 2, matColor);
    p.rect(7, 1, 8, 2, matColor);
    p.rect(6, 2, 2, 2, matColor);
    p.rect(13, 2, 2, 2, matColor);
    p.rect(7, 1, 6, 1, light);
    p.set(11, 3, matDark);
    p.set(5, 3, matDark);
  } else if (type === 'axe') {
    for (let i = 0; i < 11; i++) p.set(4 + i, 13 - i, '#8a5a2b');
    p.rect(9, 1, 5, 5, matColor);
    p.rect(8, 2, 2, 4, matColor);
    p.rect(9, 1, 4, 1, light);
    p.rect(13, 2, 2, 4, matDark);
    p.rect(8, 6, 3, 2, matDark);
  } else if (type === 'shovel') {
    for (let i = 0; i < 10; i++) p.set(5 + i, 12 - i, '#8a5a2b');
    p.rect(10, 1, 5, 4, matColor);
    p.rect(11, 5, 3, 1, matDark);
    p.rect(11, 0, 3, 1, matColor);
    p.rect(10, 1, 4, 1, light);
    p.set(14, 2, matDark);
  } else if (type === 'sword') {
    for (let i = 0; i < 9; i++) {
      p.set(4 + i, 12 - i, i > 5 ? matDark : matColor);
      p.set(5 + i, 12 - i, i > 5 ? matColor : light);
    }
    p.set(11, 3, light);
    p.set(3, 11, '#8a5a2b');
    p.set(4, 12, '#8a5a2b');
    p.rect(2, 12, 4, 2, '#5a3a1a');
    p.set(6, 10, matDark);
    p.set(5, 9, matDark);
    p.set(2, 14, '#3d2710');
  }
}

function buildItemIcons(blockTex) {
  const icons = {};
  for (const id of Object.keys(ITEMS)) {
    const it = ITEMS[id];
    if (it.icon === 'block') {
      const b = it.block;
      icons[id] = blockTex[b] || null;
      continue;
    }
    const p = new Pix();
    const art = it.art || {};
    if (it.icon === 'tool') {
      drawTool(p, art.type, art.matColor, art.matDark);
    } else if (art.kind === 'stick') {
      for (let i = 0; i < 10; i++) p.set(4 + i, 13 - i, i % 3 ? '#a9743f' : '#7d5127');
    } else if (art.kind === 'coal') {
      blob(p, 8, 8, 4, '#2b2b31', mulberry32(5), 0.5);
      blob(p, 6, 6, 2, '#41414a', mulberry32(6), 0.4);
      p.set(6, 5, '#5c5c66');
    } else if (art.kind === 'ore') {
      blob(p, 8, 9, 5, '#7c7c85', mulberry32(7), 0.7);
      for (let i = 0; i < 6; i++) p.set(5 + ((i * 3) % 7), 6 + ((i * 2) % 6), i % 2 ? art.color : art.dark);
      p.set(6, 6, '#ffffff');
    } else if (art.kind === 'ingot') {
      p.rect(3, 7, 10, 5, art.color);
      p.rect(4, 6, 8, 1, '#ffffff');
      p.rect(3, 11, 10, 1, art.dark);
      p.rect(5, 8, 4, 1, '#ffffff');
    } else if (art.kind === 'gem') {
      for (let i = 0; i < 5; i++) p.rect(4 + i, 4 + i, 8 - i * 2, 1, i < 2 ? art.color : art.dark);
      p.rect(4, 8, 8, 1, art.dark);
      p.rect(5, 9, 6, 1, art.color);
      p.rect(6, 10, 4, 1, art.dark);
      p.set(7, 6, '#ffffff');
    } else if (art.kind === 'apple') {
      blob(p, 8, 9, 5, '#d1493f', mulberry32(8), 0.4);
      blob(p, 6, 7, 2, '#e8645a', mulberry32(9), 0.3);
      p.set(9, 3, '#4f9433');
      p.rect(8, 3, 1, 3, '#6b4a2a');
      p.set(10, 4, '#4f9433');
      p.set(5, 8, '#ffffff');
    } else if (art.kind === 'flesh') {
      blob(p, 8, 8, 5, '#8a5a3a', mulberry32(10), 0.8);
      blob(p, 6, 7, 2, '#a8764f', mulberry32(11), 0.5);
      p.set(10, 9, '#6b4326');
      p.set(5, 10, '#6b4326');
    } else if (art.kind === 'slime') {
      blob(p, 8, 9, 5, '#6cc24a', mulberry32(12), 0.3);
      blob(p, 6, 7, 2, '#a8e88a', mulberry32(13), 0.3);
      p.set(6, 6, '#ffffff');
    }
    icons[id] = p.canvas();
  }
  return icons;
}

/* ------------------------------------------------------------------ cracks */
function buildCracks() {
  const stages = [];
  for (let s = 0; s < 5; s++) {
    const p = new Pix();
    const rng = mulberry32(99);
    const lines = [
      [[8, 0], [8, 4], [5, 7], [7, 11], [6, 15]],
      [[0, 6], [4, 7], [8, 9], [12, 8], [15, 10]],
      [[2, 2], [5, 4], [3, 8], [6, 12], [4, 15]],
      [[13, 1], [11, 5], [14, 8], [10, 11], [12, 15]],
      [[0, 12], [3, 13], [7, 12], [10, 14], [14, 13]],
    ];
    for (let i = 0; i < Math.min(lines.length, 1 + s); i++) {
      const line = lines[i];
      for (let k = 0; k < line.length - 1; k++) {
        let [x0, y0] = line[k];
        const [x1, y1] = line[k + 1];
        const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (let t = 0; t <= steps; t++) {
          const x = Math.round(x0 + ((x1 - x0) * t) / steps);
          const y = Math.round(y0 + ((y1 - y0) * t) / steps);
          p.set(x, y, '#141418', 210);
          if (rng() > 0.65) p.set(x + 1, y, '#3a3a42', 120);
        }
      }
    }
    stages.push(p.canvas());
  }
  return stages;
}

/* ------------------------------------------------------------------ hearts */
function buildIcons() {
  const heart = (mode) => {
    const p = new Pix(11, 10);
    const shape = [
      '..XX..XX..',
      '.XXXX.XXXX'.slice(0, 10),
      'XXXXXXXXXX',
      'XXXXXXXXXX',
      '.XXXXXXXX.',
      '..XXXXXX..',
      '...XXXX...',
      '....XX....',
    ];
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < 10; x++) {
        if (shape[y][x] === 'X') p.set(x + 1, y + 1, mode === 'empty' ? '#3a3a44' : '#d1493f');
      }
    }
    if (mode !== 'empty') {
      p.set(3, 3, '#f27b70');
      p.set(4, 3, '#f27b70');
      p.set(3, 4, '#f27b70');
      if (mode === 'half') {
        for (let y = 1; y < 9; y++) for (let x = 6; x < 11; x++) p.set(x, y, '#3a3a44');
      }
    }
    p.set(3, 3, mode === 'empty' ? '#4c4c56' : '#f9b0a8');
    return p.canvas();
  };
  const bubble = () => {
    const p = new Pix(9, 9);
    const shape = ['..XXX..', '.XXXXX.', 'XXXXXXX', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..'];
    for (let y = 0; y < shape.length; y++) for (let x = 0; x < 7; x++) {
      if (shape[y][x] === 'X') p.set(x + 1, y + 1, '#5fb8f0');
    }
    p.set(3, 3, '#cdeeff');
    p.set(4, 3, '#cdeeff');
    p.set(3, 4, '#9fd8ff');
    return p.canvas();
  };
  return { heartFull: heart('full'), heartHalf: heart('half'), heartEmpty: heart('empty'), bubble: bubble() };
}

export const Textures = {
  blocks: {},
  icons: {},
  cracks: [],
  ui: {},
  ready: false,
  init() {
    if (this.ready) return;
    const built = buildBlockTextures();
    this.blocks = built.map;
    this.variants = built.variants;
    this.icons = buildItemIcons(this.blocks);
    this.cracks = buildCracks();
    this.ui = buildIcons();
    this.ready = true;
  },
  block(id) {
    return this.blocks[id] || this.blocks[B.STONE];
  },
  /** Deterministic per-tile texture variant to break up repetition. */
  variant(id, wx, wy) {
    const list = this.variants && this.variants[id];
    if (!list || !list.length) return this.blocks[id];
    return list[(hash2(wx, wy, 12345) * list.length) | 0];
  },
  icon(id) {
    return this.icons[id] || this.blocks[B.STONE];
  },
  /** Cached data URL for DOM <img> usage. */
  iconUrl(id) {
    if (!this._urls) this._urls = new Map();
    let u = this._urls.get(id);
    if (!u) {
      const c = this.icon(id);
      u = c ? c.toDataURL() : '';
      this._urls.set(id, u);
    }
    return u;
  },
  uiUrl(name) {
    if (!this._uiUrls) this._uiUrls = new Map();
    let u = this._uiUrls.get(name);
    if (!u) {
      const c = this.ui[name];
      u = c ? c.toDataURL() : '';
      this._uiUrls.set(name, u);
    }
    return u;
  },
};
