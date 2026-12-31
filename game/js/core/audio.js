/**
 * All audio is synthesised with the Web Audio API: no assets to download, and the
 * mix can react to time of day, biome and depth.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.noiseBuf = null;
    this.vol = { master: 0.8, music: 0.55, sfx: 0.85 };
    this.wind = null;
    this.timers = { music: 3, cricket: 1.2, groan: 6 };
    this.state = { night: false, underground: false, paused: true };
    this.lastDig = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.vol.master;
    this.masterGain.connect(ctx.destination);

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.vol.sfx;
    this.sfxGain.connect(this.masterGain);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.vol.music * 0.6;
    this.musicGain.connect(this.masterGain);

    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    this.startWind();
    return ctx;
  }

  setVolumes(v) {
    Object.assign(this.vol, v);
    if (!this.ctx) return;
    this.masterGain.gain.value = this.vol.master;
    this.sfxGain.gain.value = this.vol.sfx;
    this.musicGain.gain.value = this.vol.music * 0.6;
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  noise({ dur = 0.15, gain = 0.2, freq = 1000, q = 1, type = 'bandpass', slideTo = null, delay = 0 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(freq, t0);
    if (slideTo) filt.frequency.exponentialRampToValueAtTime(Math.max(60, slideTo), t0 + dur);
    filt.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt).connect(g).connect(this.sfxGain);
    src.start(t0, Math.random() * 1.5, dur + 0.05);
  }

  tone({ freq = 440, dur = 0.15, gain = 0.1, type = 'sine', slideTo = null, delay = 0, dest = null }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.02, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(dest || this.sfxGain);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  /* ------------------------------------------------------------ ambience */
  startWind() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 380;
    filt.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    src.connect(filt).connect(g).connect(this.musicGain);
    src.start();

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 170;
    lfo.connect(lfoGain).connect(filt.frequency);
    lfo.start();

    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.13;
    const lfo2Gain = ctx.createGain();
    lfo2Gain.gain.value = 0.02;
    lfo2.connect(lfo2Gain).connect(g.gain);
    lfo2.start();

    this.wind = { src, filt, g };
  }

  /** Called every frame by the game loop. */
  update(dt, state) {
    if (!this.ctx) return;
    Object.assign(this.state, state);
    const { night, underground, paused } = this.state;
    const target = paused ? 0.0001 : underground ? 0.012 : night ? 0.05 : 0.032;
    this.wind.g.gain.setTargetAtTime(target, this.ctx.currentTime, 0.8);
    this.wind.filt.frequency.setTargetAtTime(underground ? 200 : night ? 320 : 420, this.ctx.currentTime, 1.5);
    if (paused) return;

    this.timers.music -= dt;
    if (this.timers.music <= 0) {
      this.timers.music = 14 + Math.random() * 12;
      this.playPad(night);
    }
    this.timers.cricket -= dt;
    if (this.timers.cricket <= 0) {
      this.timers.cricket = 0.6 + Math.random() * 2.4;
      if (night && !underground) this.cricket();
    }
    this.timers.groan -= dt;
    if (this.timers.groan <= 0) {
      this.timers.groan = 12 + Math.random() * 16;
      if (night && !underground) this.distantGroan();
    }
  }

  playPad(night) {
    const ctx = this.ctx;
    const roots = night ? [110, 130.81, 98, 116.54] : [130.81, 146.83, 174.61, 196];
    const root = roots[(Math.random() * roots.length) | 0];
    const ratios = night ? [1, 1.1892, 1.4983] : [1, 1.25, 1.5];
    const now = ctx.currentTime;
    const dur = 9;
    for (let i = 0; i < ratios.length; i++) {
      const o = ctx.createOscillator();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.value = root * ratios[i] * 2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.05 / (i + 1), now + 2.5);
      g.gain.linearRampToValueAtTime(0.0001, now + dur);
      o.connect(g).connect(this.musicGain);
      o.start(now);
      o.stop(now + dur + 0.1);
    }
    // sparse melody
    const scale = night ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    for (let n = 0; n < 3; n++) {
      const delay = 1.5 + Math.random() * 5;
      const step = scale[(Math.random() * scale.length) | 0];
      const f = root * 4 * Math.pow(2, step / 12);
      this.tone({ freq: f, dur: 1.6, gain: 0.035, type: 'sine', delay, dest: this.musicGain });
    }
  }

  cricket() {
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 3900 + Math.random() * 500;
      const g = ctx.createGain();
      const s = t0 + i * 0.085;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.linearRampToValueAtTime(0.012, s + 0.01);
      g.gain.linearRampToValueAtTime(0.0001, s + 0.06);
      o.connect(g).connect(this.musicGain);
      o.start(s);
      o.stop(s + 0.08);
    }
  }

  distantGroan() {
    this.tone({ freq: 90, dur: 1.4, gain: 0.03, type: 'sawtooth', slideTo: 60, dest: this.musicGain });
  }

  /* ------------------------------------------------------------ effects */
  step(material, water) {
    if (water) return this.noise({ dur: 0.14, gain: 0.07, freq: 900, q: 0.8 });
    const map = {
      grass: [1400, 0.055],
      stone: [800, 0.06],
      wood: [520, 0.06],
      sand: [2400, 0.04],
      snow: [1800, 0.04],
      gravel: [1100, 0.055],
      glass: [2200, 0.05],
    };
    const [f, g] = map[material] || map.stone;
    this.noise({ dur: 0.075, gain: g, freq: f * (0.9 + Math.random() * 0.2), q: 1.2 });
  }

  dig(material) {
    const now = performance.now();
    if (now - this.lastDig < 110) return;
    this.lastDig = now;
    const f = material === 'wood' ? 420 : material === 'sand' ? 1500 : 700;
    this.noise({ dur: 0.09, gain: 0.08, freq: f, q: 1.4 });
    this.tone({ freq: 130, dur: 0.05, gain: 0.05, type: 'triangle', slideTo: 90 });
  }

  blockBreak(material) {
    const f = material === 'wood' ? 500 : material === 'glass' ? 2600 : 900;
    this.noise({ dur: 0.26, gain: 0.16, freq: f, slideTo: f * 0.4, q: 1 });
    this.tone({ freq: 150, dur: 0.16, gain: 0.09, type: 'triangle', slideTo: 70 });
  }

  place() {
    this.tone({ freq: 240, dur: 0.09, gain: 0.09, type: 'square', slideTo: 130 });
    this.noise({ dur: 0.08, gain: 0.07, freq: 700 });
  }

  jump() {
    this.tone({ freq: 320, dur: 0.12, gain: 0.05, type: 'sine', slideTo: 520 });
  }

  land() {
    this.noise({ dur: 0.12, gain: 0.08, freq: 420, type: 'lowpass' });
  }

  hurt() {
    this.tone({ freq: 240, dur: 0.22, gain: 0.11, type: 'sawtooth', slideTo: 90 });
    this.noise({ dur: 0.16, gain: 0.08, freq: 1200 });
  }

  attack() {
    this.noise({ dur: 0.09, gain: 0.09, freq: 2200, q: 2 });
  }

  pickup() {
    this.tone({ freq: 880, dur: 0.07, gain: 0.06, type: 'sine' });
    this.tone({ freq: 1320, dur: 0.09, gain: 0.05, type: 'sine', delay: 0.06 });
  }

  craft() {
    [523, 659, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.16, gain: 0.06, type: 'triangle', delay: i * 0.07 }));
  }

  click() {
    this.tone({ freq: 620, dur: 0.04, gain: 0.05, type: 'square' });
  }

  eat() {
    for (let i = 0; i < 3; i++) this.noise({ dur: 0.09, gain: 0.06, freq: 500, type: 'lowpass', delay: i * 0.1 });
  }

  splash() {
    this.noise({ dur: 0.32, gain: 0.11, freq: 1400, slideTo: 400, q: 0.7 });
  }

  mobHurt(type) {
    const base = type === 'slime' ? 200 : type === 'crawler' ? 300 : 150;
    this.tone({ freq: base, dur: 0.18, gain: 0.07, type: 'sawtooth', slideTo: base * 0.6 });
  }

  mobDeath(type) {
    const base = type === 'slime' ? 260 : 180;
    this.tone({ freq: base, dur: 0.4, gain: 0.09, type: 'sawtooth', slideTo: base * 0.25 });
    this.noise({ dur: 0.3, gain: 0.07, freq: 800, slideTo: 200 });
  }

  mobSpawn(type) {
    this.tone({ freq: 110, dur: 0.6, gain: 0.05, type: 'sawtooth', slideTo: 70 });
  }

  respawn() {
    [392, 523, 659].forEach((f, i) => this.tone({ freq: f, dur: 0.5, gain: 0.06, type: 'sine', delay: i * 0.12 }));
  }

  levelUp() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.22, gain: 0.06, type: 'triangle', delay: i * 0.08 }));
  }
}
