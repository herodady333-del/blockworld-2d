import { makeCanvas, clamp } from '../core/util.js';
import { CHUNK, TILE } from '../world/worldgen.js';

/**
 * Screen-space darkness pass. One pixel per tile is sampled into a tiny grid and
 * upscaled with bilinear filtering, which gives smooth light gradients without
 * seams at chunk borders.
 */
export class LightRenderer {
  constructor() {
    this.dark = makeCanvas(2, 2);
    this.dctx = this.dark.getContext('2d');
    this.grid = makeCanvas(2, 2);
    this.gctx = this.grid.getContext('2d');
    this.maxDarkness = 0.88;
  }

  render(ctx, world, cam, zoom, w, h, player) {
    const step = TILE * zoom;
    const tx0 = Math.floor(cam.x / TILE) - 1;
    const ty0 = Math.floor(cam.y / TILE) - 1;
    const nx = Math.ceil(w / step) + 3;
    const ny = Math.ceil(h / step) + 3;

    if (this.grid.width !== nx || this.grid.height !== ny) {
      this.grid.width = nx;
      this.grid.height = ny;
      this.gctx = this.grid.getContext('2d');
    }
    if (this.dark.width !== w || this.dark.height !== h) {
      this.dark.width = w;
      this.dark.height = h;
      this.dctx = this.dark.getContext('2d');
    }

    const day = world.daylight();
    const img = this.gctx.createImageData(nx, ny);
    const data = img.data;
    const chunks = new Map();
    for (let j = 0; j < ny; j++) {
      const ty = ty0 + j;
      for (let i = 0; i < nx; i++) {
        const tx = tx0 + i;
        const ck = Math.floor(tx / CHUNK) + ',' + Math.floor(ty / CHUNK);
        let ch = chunks.get(ck);
        if (!ch) {
          ch = world.getChunk(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK));
          if (!ch.lightSky || ch.lightDirty) world.ensureLight(ch);
          chunks.set(ck, ch);
        }
        const lx = tx - ch.cx * CHUNK;
        const ly = ty - ch.cy * CHUNK;
        const idx = ly * CHUNK + lx;
        const light = Math.max((ch.lightSky[idx] || 0) * day, ch.lightBlk[idx] || 0);
        let a = 1 - light / 15;
        a = Math.pow(clamp(a, 0, 1), 1.3) * this.maxDarkness;
        const o = (j * nx + i) * 4;
        data[o] = 6;
        data[o + 1] = 9;
        data[o + 2] = 22;
        data[o + 3] = Math.round(a * 255);
      }
    }
    this.gctx.putImageData(img, 0, 0);

    const d = this.dctx;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.clearRect(0, 0, w, h);
    d.imageSmoothingEnabled = true;
    d.drawImage(
      this.grid,
      (tx0 * TILE - cam.x) * zoom,
      (ty0 * TILE - cam.y) * zoom,
      nx * step,
      ny * step
    );

    // Player glow so dark caves stay playable.
    if (player && !player.dead) {
      const px = (player.cx - cam.x) * zoom;
      const py = (player.cy - cam.y) * zoom;
      const r = 4.6 * TILE * zoom;
      d.globalCompositeOperation = 'destination-out';
      const g = d.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(0.42, 'rgba(0,0,0,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g;
      d.fillRect(px - r, py - r, r * 2, r * 2);
      d.globalCompositeOperation = 'source-over';
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.dark, 0, 0);
  }
}
