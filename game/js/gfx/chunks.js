import { CHUNK, TILE } from '../world/worldgen.js';
import { Textures } from './textures.js';
import { B, blockById } from '../data/blocks.js';
import { makeCanvas } from '../core/util.js';

const SIZE = CHUNK * TILE;

/** Renders a chunk's tiles into a cached offscreen canvas. */
export function buildChunkCanvas(chunk) {
  const c = chunk.canvas || makeCanvas(SIZE, SIZE);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.imageSmoothingEnabled = false;
  const data = chunk.data;
  const wx0 = chunk.cx * CHUNK;
  const wy0 = chunk.cy * CHUNK;
  for (let ly = 0; ly < CHUNK; ly++) {
    for (let lx = 0; lx < CHUNK; lx++) {
      const id = data[ly * CHUNK + lx];
      if (id === B.AIR) continue;
      const tex = Textures.variant(id, wx0 + lx, wy0 + ly);
      if (!tex) continue;
      const px = lx * TILE;
      const py = ly * TILE;
      ctx.drawImage(tex, px, py);
      const def = blockById(id);
      if (def && def.opaque && id !== B.LEAVES) {
        const below = ly + 1 < CHUNK ? data[(ly + 1) * CHUNK + lx] : (chunk.belowRow ? chunk.belowRow[lx] : -1);
        const above = ly > 0 ? data[(ly - 1) * CHUNK + lx] : -1;
        const belowOpaque = below > 0 && blockById(below) && blockById(below).opaque;
        if (!belowOpaque) {
          const g2 = ctx.createLinearGradient(0, py + TILE - 6, 0, py + TILE);
          g2.addColorStop(0, 'rgba(0,0,0,0)');
          g2.addColorStop(1, 'rgba(0,0,0,0.28)');
          ctx.fillStyle = g2;
          ctx.fillRect(px, py + TILE - 6, TILE, 6);
        }
        if (above <= 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.09)';
          ctx.fillRect(px, py, TILE, 2);
        }
      }
      if (id === B.LEAVES) {
        const below = ly + 1 < CHUNK ? data[(ly + 1) * CHUNK + lx] : worldBlockBelow(chunk, lx, ly);
        if (below !== B.LEAVES) {
          ctx.fillStyle = 'rgba(12, 30, 10, 0.34)';
          ctx.fillRect(px, py + TILE - 5, TILE, 5);
        }
        if (ly === 0 || data[(ly - 1) * CHUNK + lx] !== B.LEAVES) {
          ctx.fillStyle = 'rgba(190, 230, 150, 0.16)';
          ctx.fillRect(px, py, TILE, 2);
        }
      }
    }
  }
  chunk.canvas = c;
  chunk.canvasDirty = false;
  return c;
}

/** Reads the tile just below the chunk's bottom row (used for leaf shading). */
function worldBlockBelow(chunk, lx, ly) {
  return chunk.belowRow ? chunk.belowRow[lx] : -1;
}
