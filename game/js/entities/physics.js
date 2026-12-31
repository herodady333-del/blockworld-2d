import { TILE } from '../world/worldgen.js';

/**
 * Axis-separated AABB movement against the tile grid, with sub-stepping so fast
 * bodies cannot tunnel through single-tile floors.
 */
export function moveBody(b, world, dt) {
  const res = { hitX: false, hitY: false, hitGround: false };
  b.onGround = false;
  const dist = Math.max(Math.abs(b.vx), Math.abs(b.vy)) * dt;
  const steps = Math.max(1, Math.min(8, Math.ceil(dist / 6)));
  const sdt = dt / steps;

  for (let s = 0; s < steps; s++) {
    // --- horizontal ---
    if (b.vx !== 0) {
      const nx = b.x + b.vx * sdt;
      const dir = b.vx > 0 ? 1 : -1;
      const probeX = dir > 0 ? nx + b.w : nx;
      const tx = Math.floor(probeX / TILE);
      const y0 = Math.floor((b.y + 0.5) / TILE);
      const y1 = Math.floor((b.y + b.h - 0.5) / TILE);
      let blocked = false;
      for (let ty = y0; ty <= y1; ty++) {
        if (world.isSolid(tx, ty)) {
          blocked = true;
          break;
        }
      }
      if (blocked) {
        b.x = dir > 0 ? tx * TILE - b.w - 0.01 : (tx + 1) * TILE + 0.01;
        b.vx = 0;
        res.hitX = true;
      } else {
        b.x = nx;
      }
    }

    // --- vertical ---
    if (b.vy !== 0) {
      const ny = b.y + b.vy * sdt;
      const dir = b.vy > 0 ? 1 : -1;
      const probeY = dir > 0 ? ny + b.h : ny;
      const ty = Math.floor(probeY / TILE);
      const x0 = Math.floor((b.x + 0.5) / TILE);
      const x1 = Math.floor((b.x + b.w - 0.5) / TILE);
      let blocked = false;
      for (let tx = x0; tx <= x1; tx++) {
        if (world.isSolid(tx, ty)) {
          blocked = true;
          break;
        }
      }
      if (blocked) {
        if (dir > 0) {
          b.y = ty * TILE - b.h - 0.01;
          b.onGround = true;
          res.hitGround = true;
        } else {
          b.y = (ty + 1) * TILE + 0.01;
        }
        b.vy = 0;
        res.hitY = true;
      } else {
        b.y = ny;
      }
    }
  }

  // Ground probe (keeps onGround true while resting).
  if (!res.hitGround) {
    const footY = b.y + b.h + 1;
    const ty = Math.floor(footY / TILE);
    const x0 = Math.floor((b.x + 0.5) / TILE);
    const x1 = Math.floor((b.x + b.w - 0.5) / TILE);
    for (let tx = x0; tx <= x1; tx++) {
      if (world.isSolid(tx, ty) && b.y + b.h <= ty * TILE + 0.6) {
        b.onGround = true;
        break;
      }
    }
  }
  return res;
}

/** True if any tile overlapping the body is solid. */
export function overlapsSolid(b, world) {
  const x0 = Math.floor(b.x / TILE);
  const x1 = Math.floor((b.x + b.w - 0.01) / TILE);
  const y0 = Math.floor(b.y / TILE);
  const y1 = Math.floor((b.y + b.h - 0.01) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (world.isSolid(tx, ty)) return true;
    }
  }
  return false;
}

export function bodyInLiquid(b, world, blockId) {
  const x0 = Math.floor(b.x / TILE);
  const x1 = Math.floor((b.x + b.w - 0.01) / TILE);
  const y0 = Math.floor((b.y + b.h * 0.4) / TILE);
  const y1 = Math.floor((b.y + b.h - 0.01) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (world.getBlockRaw(tx, ty) === blockId) return true;
    }
  }
  return false;
}
