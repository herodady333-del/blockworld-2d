import { Noise } from '../core/noise.js';
import { clamp, lerp, mulberry32, TAU } from '../core/util.js';
import { SEA_LEVEL, TILE } from '../world/worldgen.js';

const KEYS = [
  { t: 0.0, top: '#1b2542', mid: '#6b5b7c', hor: '#f2a86e', grade: '#ff9a5a', ga: 0.1 },
  { t: 0.06, top: '#3b6ab5', mid: '#7fb4e2', hor: '#ffd8a8', grade: '#ffb070', ga: 0.05 },
  { t: 0.16, top: '#3f7fd0', mid: '#8ec8ef', hor: '#d9edf8', grade: '#ffffff', ga: 0.0 },
  { t: 0.34, top: '#3f7fd0', mid: '#8ec8ef', hor: '#d9edf8', grade: '#ffffff', ga: 0.0 },
  { t: 0.44, top: '#3a6bb5', mid: '#a2b6d9', hor: '#ffd0a0', grade: '#ffa060', ga: 0.06 },
  { t: 0.5, top: '#26305c', mid: '#9a5a80', hor: '#ff7a4a', grade: '#ff7040', ga: 0.13 },
  { t: 0.58, top: '#101830', mid: '#1c2440', hor: '#3a3a5c', grade: '#203060', ga: 0.16 },
  { t: 0.75, top: '#05070f', mid: '#0a1020', hor: '#131a2e', grade: '#101a3a', ga: 0.2 },
  { t: 0.92, top: '#0c1428', mid: '#1c2440', hor: '#2e3450', grade: '#1a2848', ga: 0.16 },
  { t: 1.0, top: '#1b2542', mid: '#6b5b7c', hor: '#f2a86e', grade: '#ff9a5a', ga: 0.1 },
];

const hexRgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a, b, t) => [
  Math.round(lerp(a[0], b[0], t)),
  Math.round(lerp(a[1], b[1], t)),
  Math.round(lerp(a[2], b[2], t)),
];
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export class Background {
  constructor(seed = 1) {
    this.seed = seed | 0;
    this.hillNoise = new Noise(this.seed + 501);
    this.farNoise = new Noise(this.seed + 502);
    const rng = mulberry32(this.seed + 77);
    this.stars = [];
    for (let i = 0; i < 150; i++) {
      this.stars.push({
        x: rng(),
        y: rng() * 0.75,
        s: rng() < 0.85 ? 1 : 2,
        p: rng() * TAU,
        b: 0.4 + rng() * 0.6,
      });
    }
    this.clouds = [];
    for (let i = 0; i < 12; i++) {
      this.clouds.push({
        x: rng() * 4000,
        y: 0.06 + rng() * 0.3,
        s: 0.6 + rng() * 1.1,
        v: 4 + rng() * 10,
        puffs: 3 + Math.floor(rng() * 3),
      });
    }
    this.birds = [];
    for (let i = 0; i < 4; i++) {
      this.birds.push({ x: rng(), y: 0.12 + rng() * 0.2, v: 0.006 + rng() * 0.01, p: rng() * TAU });
    }
    this.time = 0;
  }

  palette(time) {
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].t <= time) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const t = clamp((time - a.t) / (b.t - a.t), 0, 1);
    return {
      top: mix(hexRgb(a.top), hexRgb(b.top), t),
      mid: mix(hexRgb(a.mid), hexRgb(b.mid), t),
      hor: mix(hexRgb(a.hor), hexRgb(b.hor), t),
      grade: mix(hexRgb(a.grade), hexRgb(b.grade), t),
      gradeAlpha: lerp(a.ga, b.ga, t),
    };
  }

  draw(ctx, w, h, world, cam, dt) {
    const pal = this.palette(world.time);
    this.time += dt;
    const horizonY = SEA_LEVEL * TILE - cam.y;
    const night = clamp((0.55 - world.daylight()) * 1.8, 0, 1);

    // --- sky gradient -----------------------------------------------------
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, css(pal.top));
    g.addColorStop(0.55, css(pal.mid));
    g.addColorStop(1, css(pal.hor));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // --- stars ------------------------------------------------------------
    if (night > 0.02) {
      for (const s of this.stars) {
        const tw = 0.6 + 0.4 * Math.sin(this.time * 2 + s.p);
        ctx.fillStyle = `rgba(255,255,245,${(night * s.b * tw * 0.9).toFixed(3)})`;
        ctx.fillRect((s.x * w) | 0, (s.y * h) | 0, s.s, s.s);
      }
    }

    // --- sun & moon -------------------------------------------------------
    const ang = (world.time - 0.25) * TAU;
    const sx = w * 0.5 + Math.sin(ang) * w * 0.62;
    const sy = h * 0.62 - Math.cos(ang) * h * 0.5;
    const mx = w * 0.5 + Math.sin(ang + Math.PI) * w * 0.62;
    const my = h * 0.62 - Math.cos(ang + Math.PI) * h * 0.5;

    if (sy > -80) {
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 120);
      glow.addColorStop(0, 'rgba(255,236,180,0.55)');
      glow.addColorStop(0.4, 'rgba(255,190,110,0.18)');
      glow.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - 130, sy - 130, 260, 260);
      ctx.fillStyle = '#fff4c9';
      ctx.beginPath();
      ctx.arc(sx, sy, 22, 0, TAU);
      ctx.fill();
    }
    if (my > -80) {
      const glow = ctx.createRadialGradient(mx, my, 0, mx, my, 90);
      glow.addColorStop(0, 'rgba(200,225,255,0.35)');
      glow.addColorStop(1, 'rgba(180,210,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(mx - 100, my - 100, 200, 200);
      ctx.fillStyle = '#e8f0ff';
      ctx.beginPath();
      ctx.arc(mx, my, 16, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(180,195,225,0.65)';
      ctx.beginPath();
      ctx.arc(mx - 5, my - 3, 3.4, 0, TAU);
      ctx.arc(mx + 5, my + 4, 2.4, 0, TAU);
      ctx.arc(mx + 1, my - 6, 1.8, 0, TAU);
      ctx.fill();
    }

    // --- clouds -----------------------------------------------------------
    for (const c of this.clouds) {
      const cx = ((c.x + this.time * c.v - cam.x * 0.05) % (w + 900)) - 450;
      const cy = c.y * h + Math.sin(this.time * 0.22 + c.x) * 3;
      const s = c.s;
      const puffs = [
        [-58, 6, 20], [-30, -4, 25], [-2, -12, 29], [28, -6, 25], [56, 4, 19], [76, 9, 13],
      ];
      ctx.beginPath();
      for (const [dx, dy, r] of puffs) {
        const px = cx + dx * s;
        const py = cy + dy * s;
        ctx.moveTo(px + r * s, py);
        ctx.arc(px, py, r * s, 0, TAU);
      }
      const grad = ctx.createLinearGradient(0, cy - 40 * s, 0, cy + 26 * s);
      grad.addColorStop(0, `rgba(255,255,255,${(0.92 - night * 0.62).toFixed(3)})`);
      grad.addColorStop(0.62, `rgba(240,247,255,${(0.86 - night * 0.6).toFixed(3)})`);
      grad.addColorStop(1, `rgba(196,214,236,${(0.62 - night * 0.5).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // --- birds (daytime only) ---------------------------------------------
    if (night < 0.5) {
      ctx.strokeStyle = `rgba(40,40,55,${(0.5 - night) * 0.9})`;
      ctx.lineWidth = 1.5;
      for (const b of this.birds) {
        const bx = (((b.x + this.time * b.v) % 1.2) - 0.1) * w;
        const by = b.y * h + Math.sin(this.time * 1.2 + b.p) * 6;
        const flap = Math.sin(this.time * 8 + b.p) * 3;
        ctx.beginPath();
        ctx.moveTo(bx - 5, by + flap);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + 5, by + flap);
        ctx.stroke();
      }
    }

    // --- parallax hills ---------------------------------------------------
    if (horizonY > -260) {
      this.drawHills(ctx, w, h, cam, horizonY, pal, night);
    }
  }

  drawHills(ctx, w, h, cam, horizonY, pal, night) {
    const layers = [
      { par: 0.07, amp: 96, freq: 0.0014, off: -66, col: mix(pal.mid, [66, 88, 124], 0.5), seed: 0, base: 0 },
      { par: 0.14, amp: 74, freq: 0.0025, off: -28, col: mix(pal.mid, [50, 72, 100], 0.64), seed: 1000, base: 0 },
      { par: 0.26, amp: 50, freq: 0.0044, off: 2, col: mix(pal.mid, [36, 54, 74], 0.78), seed: 2000, base: 0 },
    ];
    for (const L of layers) {
      const baseY = horizonY + L.off;
      const step = 12;
      ctx.fillStyle = css(L.col, 1);
      ctx.beginPath();
      ctx.moveTo(-step, h + 10);
      for (let sx = -step; sx <= w + step; sx += step) {
        const wx = (cam.x * L.par + sx) * L.freq + L.seed;
        const n = this.hillNoise.fbm(wx, 0.5, 4, 2, 0.5);
        const ridge = this.farNoise.ridged(wx * 1.7, 3.3, 3);
        const y = baseY - (n * 0.6 + ridge * 0.4) * L.amp;
        ctx.lineTo(sx, y);
      }
      ctx.lineTo(w + step, h + 10);
      ctx.closePath();
      ctx.fill();

      // haze over the ridge line
      ctx.fillStyle = `rgba(${pal.hor[0]},${pal.hor[1]},${pal.hor[2]},0.05)`;
      ctx.fillRect(0, baseY - L.amp * 1.2, w, L.amp * 1.4);
    }
  }

  /** Near-black tree line used behind menus for depth. */
  drawForeground(ctx, w, h, cam) {
    const baseY = h * 0.82;
    const off = cam.x * 0.6;
    const step = 9;
    const pts = [];
    ctx.fillStyle = '#0b1512';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + step; x += step) {
      const n = this.hillNoise.fbm((x + off) * 0.0042, 7.7, 3);
      const y = baseY - n * h * 0.09;
      pts.push([x, y]);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    for (let i = 0; i < pts.length; i += 2) {
      const [x, y] = pts[i];
      const n = this.hillNoise.fbm((x + off) * 0.021, 2.2, 2);
      if (n < 0.5) continue;
      const th = 24 + n * 52;
      const tw = 10 + n * 16;
      ctx.beginPath();
      ctx.moveTo(x - tw * 0.5, y + 3);
      ctx.lineTo(x, y - th);
      ctx.lineTo(x + tw * 0.5, y + 3);
      ctx.closePath();
      ctx.fill();
    }
  }
}
