import { BLOCKS, opacity } from '../data/blocks.js';
import { CHUNK } from './worldgen.js';

const PAD = 14;
const S = CHUNK + PAD * 2;

/** Spread light through the padded grid with a BFS. */
function spread(field, blocks) {
  const q = [];
  for (let i = 0; i < field.length; i++) if (field[i] > 1) q.push(i);
  let head = 0;
  while (head < q.length) {
    const idx = q[head++];
    const l = field[idx];
    if (l <= 1) continue;
    const x = idx % S;
    const y = (idx / S) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0);
      const ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
      const ni = ny * S + nx;
      const decay = Math.max(1, opacity(blocks[ni]) - 1);
      const nl = l - decay;
      if (nl > field[ni]) {
        field[ni] = nl;
        if (nl > 1) q.push(ni);
      }
    }
  }
}

/** Computes sky + block light for one chunk (with a padded border for cross-chunk bleed). */
export function computeChunkLight(world, chunk) {
  const blocks = new Uint8Array(S * S);
  const sky = new Uint8Array(S * S);
  const blk = new Uint8Array(S * S);
  const x0 = chunk.cx * CHUNK - PAD;
  const y0 = chunk.cy * CHUNK - PAD;

  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      blocks[j * S + i] = world.getBlockRaw(x0 + i, y0 + j);
    }
  }

  // Sunlight: falls freely through air, decays through solids and liquids.
  for (let i = 0; i < S; i++) {
    let l = 15;
    for (let j = 0; j < S; j++) {
      const idx = j * S + i;
      if (l <= 0) {
        sky[idx] = 0;
        continue;
      }
      sky[idx] = l;
      l = Math.max(0, l - (opacity(blocks[idx]) - 1));
    }
  }
  spread(sky, blocks);

  // Block light sources.
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const b = blocks[j * S + i];
      const def = BLOCKS[b];
      if (def && def.light > 0) blk[j * S + i] = def.light;
    }
  }
  spread(blk, blocks);

  const outSky = new Uint8Array(CHUNK * CHUNK);
  const outBlk = new Uint8Array(CHUNK * CHUNK);
  for (let j = 0; j < CHUNK; j++) {
    for (let i = 0; i < CHUNK; i++) {
      const src = (j + PAD) * S + (i + PAD);
      outSky[j * CHUNK + i] = sky[src];
      outBlk[j * CHUNK + i] = blk[src];
    }
  }
  chunk.lightSky = outSky;
  chunk.lightBlk = outBlk;
  chunk.lightDirty = false;
  chunk.lightVersion = (chunk.lightVersion || 0) + 1;
}
