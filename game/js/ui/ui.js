import { Textures } from '../gfx/textures.js';
import { RECIPES, RECIPE_CATS } from '../data/recipes.js';
import { getItem, itemName } from '../data/items.js';
import { Save } from '../core/save.js';
import { SEA_LEVEL, TILE } from '../world/worldgen.js';
import { clamp } from '../core/util.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(game) {
    this.game = game;
    this.current = 'menu';
    this.screens = {
      menu: $('screen-menu'),
      newworld: $('screen-newworld'),
      settings: $('screen-settings'),
      pause: $('screen-pause'),
      inventory: $('screen-inventory'),
      dead: $('screen-dead'),
    };
    this.el = {
      hud: $('hud'),
      hearts: $('hearts'),
      airbar: $('airbar'),
      clock: $('clock-canvas'),
      clockLabel: $('clock-label'),
      depth: $('depth-label'),
      hotbar: $('hotbar'),
      toast: $('toast-area'),
      invGrid: $('inv-grid'),
      invHotbar: $('inv-hotbar'),
      craftList: $('craft-list'),
      ghost: $('drag-ghost'),
      tooltip: $('tooltip'),
      loading: $('loading'),
      itemLabel: $('item-label'),
      deathStats: $('death-stats'),
      pauseStats: $('pause-stats'),
      deathCause: $('death-cause'),
      seedInput: $('seed-input'),
    };
    this.held = null;
    this.dragOrigin = null;
    this.lastHealth = -1;
    this.lastAir = -1;
    this.lastSelected = -1;
    this.lastVersion = -1;
    this.hotbarSlots = [];
    this.invSlots = [];
    this.recipeEls = [];
    this.settingsReturn = 'menu';
    this.buildHotbar();
    this.buildInventory();
    this.buildCrafting();
    this.buildHearts();
    this.bind();
    this.refreshMenu();
  }

  /* ------------------------------------------------------------- building */
  buildHotbar() {
    this.el.hotbar.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const d = document.createElement('div');
      d.className = 'slot';
      d.innerHTML = '<img class="slot-icon hidden" alt=""><span class="slot-count"></span><span class="slot-dur hidden"><i></i></span>';
      d.addEventListener('mousedown', (e) => {
        e.preventDefault();
        if (this.game.state === 'playing' || this.game.state === 'inventory') {
          this.game.inventory.selected = i;
          this.game.audio.click();
          this.refreshSlots(true);
        }
      });
      this.el.hotbar.appendChild(d);
      this.hotbarSlots.push(d);
    }
  }

  makeSlot(index, forInventory) {
    const d = document.createElement('div');
    d.className = 'slot';
    d.dataset.index = index;
    d.innerHTML = '<img class="slot-icon hidden" alt=""><span class="slot-count"></span><span class="slot-dur hidden"><i></i></span>';
    if (forInventory) {
      d.addEventListener('mousedown', (e) => this.onSlotDown(e, index));
      d.addEventListener('mouseup', (e) => this.onSlotUp(e, index));
      d.addEventListener('mouseenter', (e) => this.showTooltip(e, index));
      d.addEventListener('mousemove', (e) => this.moveTooltip(e));
      d.addEventListener('mouseleave', () => this.hideTooltip());
      d.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    return d;
  }

  buildInventory() {
    this.el.invGrid.innerHTML = '';
    this.el.invHotbar.innerHTML = '';
    this.invSlots = [];
    for (let i = 9; i < 36; i++) {
      const d = this.makeSlot(i, true);
      this.el.invGrid.appendChild(d);
      this.invSlots.push(d);
    }
    for (let i = 0; i < 9; i++) {
      const d = this.makeSlot(i, true);
      this.el.invHotbar.appendChild(d);
      this.invSlots.push(d);
    }
  }

  buildCrafting() {
    this.el.craftList.innerHTML = '';
    this.recipeEls = [];
    let lastCat = null;
    for (const r of RECIPES) {
      if (r.cat !== lastCat) {
        lastCat = r.cat;
        const h = document.createElement('div');
        h.className = 'craft-cat';
        h.style.cssText = 'font-size:10px;letter-spacing:2px;color:#8e9483;text-transform:uppercase;margin:6px 0 2px;';
        h.textContent = r.cat;
        this.el.craftList.appendChild(h);
      }
      const outDef = getItem(r.out.id);
      const el = document.createElement('div');
      el.className = 'recipe locked';
      const ing = r.in
        .map((i) => `<span data-ing="${i.id}"><img src="${Textures.iconUrl(i.id)}" alt="">${i.count}</span>`)
        .join('');
      el.innerHTML = `
        <img class="r-icon" src="${Textures.iconUrl(r.out.id)}" alt="">
        <div class="r-body">
          <div class="r-name">${outDef ? outDef.name : r.out.id}<span class="r-count"> x${r.out.count}</span></div>
          <div class="r-ing">${ing}</div>
        </div>`;
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.craft(r, e.shiftKey);
      });
      this.el.craftList.appendChild(el);
      this.recipeEls.push({ recipe: r, el, ingEls: [...el.querySelectorAll('[data-ing]')] });
    }
  }

  buildHearts() {
    this.el.hearts.innerHTML = '';
    this.heartEls = [];
    for (let i = 0; i < 10; i++) {
      const img = document.createElement('img');
      img.src = Textures.uiUrl('heartFull');
      img.alt = '';
      this.el.hearts.appendChild(img);
      this.heartEls.push(img);
    }
    this.el.airbar.innerHTML = '';
    this.airEls = [];
    for (let i = 0; i < 10; i++) {
      const img = document.createElement('img');
      img.src = Textures.uiUrl('bubble');
      img.alt = '';
      img.style.width = '16px';
      img.style.height = '16px';
      this.el.airbar.appendChild(img);
      this.airEls.push(img);
    }
  }

  /* --------------------------------------------------------------- events */
  bind() {
    const click = (id, fn) => {
      const el = $(id);
      if (el) el.addEventListener('click', (e) => {
        e.preventDefault();
        this.game.audio.click();
        fn(e);
      });
    };

    click('btn-new', () => this.setScreen('newworld'));
    click('btn-continue', () => this.game.loadGame());
    click('btn-settings', () => {
      this.settingsReturn = 'menu';
      this.setScreen('settings');
    });
    click('btn-create', () => {
      const seed = this.el.seedInput.value;
      const diff = $('difficulty-input').value;
      this.setScreen(null);
      this.game.newWorld(seed, diff);
    });
    click('btn-new-back', () => this.setScreen('menu'));
    click('btn-settings-back', () => this.setScreen(this.settingsReturn));
    click('btn-resume', () => this.game.resume());
    click('btn-save', () => this.game.saveGame(true));
    click('btn-pause-settings', () => {
      this.settingsReturn = 'pause';
      this.setScreen('settings');
    });
    click('btn-quit', () => this.game.quitToMenu());
    click('btn-inv-close', () => this.game.closeInventory());
    click('btn-respawn', () => this.game.respawn());
    click('btn-dead-quit', () => this.game.quitToMenu());

    const slider = (id, key, outId, transform = (v) => v) => {
      const el = $(id);
      const out = $(outId);
      const apply = () => {
        const v = Number(el.value) / 100;
        this.game.settings[key] = transform(v);
        if (out) out.textContent = el.value;
        this.game.applySettings();
      };
      el.addEventListener('input', apply);
      this.sliderUpdaters = this.sliderUpdaters || [];
      this.sliderUpdaters.push(() => {
        const raw = Math.round((key === 'shake' ? this.game.settings.shake : this.game.settings[key]) * 100);
        el.value = raw;
        if (out) out.textContent = raw;
      });
    };
    slider('vol-master', 'master', 'vol-master-out');
    slider('vol-music', 'music', 'vol-music-out');
    slider('vol-sfx', 'sfx', 'vol-sfx-out');
    slider('opt-shake', 'shake', 'opt-shake-out');

    document.addEventListener('mousemove', (e) => {
      if (this.held) {
        this.el.ghost.style.left = e.clientX + 'px';
        this.el.ghost.style.top = e.clientY + 'px';
      }
    });
    document.addEventListener('mouseup', () => {
      this.dragOrigin = null;
    });
    this.el.seedInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('btn-create').click();
      e.stopPropagation();
    });
  }

  syncSliders() {
    if (this.sliderUpdaters) for (const fn of this.sliderUpdaters) fn();
  }

  /* --------------------------------------------------------------- screens */
  setScreen(name) {
    this.current = name;
    for (const [k, el] of Object.entries(this.screens)) {
      if (el) el.classList.toggle('hidden', k !== name);
    }
    const hudVisible = name === null || name === 'pause' || name === 'inventory';
    this.el.hud.classList.toggle('hidden', !hudVisible);
    if (name === 'settings') this.syncSliders();
    if (name === 'inventory') this.renderInventory();
    if (name !== 'inventory') this.hideTooltip();
    if (name === 'menu') this.refreshMenu();
    document.body.style.cursor = name === null ? 'crosshair' : 'default';
  }

  refreshMenu() {
    const btn = $('btn-continue');
    if (!btn) return;
    const has = Save.has();
    btn.disabled = !has;
    btn.textContent = has ? 'Continue Game' : 'No Saved World';
  }

  showLoading(text = 'generating terrain...') {
    this.el.loading.classList.remove('hidden');
    const t = this.el.loading.querySelector('.loading-text');
    if (t) t.textContent = text;
    const f = this.el.loading.querySelector('.loading-fill');
    if (f) f.style.width = '30%';
  }

  hideLoading() {
    const f = this.el.loading.querySelector('.loading-fill');
    if (f) f.style.width = '100%';
    setTimeout(() => this.el.loading.classList.add('hidden'), 120);
  }

  setDeathCause(text) {
    this.el.deathCause.textContent = text;
  }

  flashItemName(name) {
    const el = this.el.itemLabel;
    if (!el) return;
    el.textContent = name || '';
    el.classList.toggle('show', !!name);
    clearTimeout(this._itemTimer);
    this._itemTimer = setTimeout(() => el.classList.remove('show'), 1300);
  }

  showStats(target, game) {
    const el = target === 'death' ? this.el.deathStats : this.el.pauseStats;
    if (!el) return;
    const st = game.stats || {};
    const depth = Math.max(0, Math.round((game.player.ty - SEA_LEVEL)));
    el.innerHTML =
      `Day <b>${game.world.day}</b> · Depth <b>${depth}m</b> · Mined <b>${st.blocksMined || 0}</b> · ` +
      `Placed <b>${st.blocksPlaced || 0}</b> · Slain <b>${st.mobsKilled || 0}</b>`;
  }

  /* --------------------------------------------------------------- toasts */
  toast(text) {
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = text;
    this.el.toast.appendChild(d);
    setTimeout(() => d.classList.add('fade'), 1900);
    setTimeout(() => d.remove(), 2400);
    while (this.el.toast.children.length > 4) this.el.toast.firstChild.remove();
  }

  /* ------------------------------------------------------------- inventory */
  onSlotDown(e, index) {
    e.preventDefault();
    e.stopPropagation();
    const inv = this.game.inventory;
    const slot = inv.slots[index];
    this.dragOrigin = index;
    if (!this.held) {
      if (!slot) return;
      if (e.button === 2) {
        const half = Math.ceil(slot.count / 2);
        this.held = { id: slot.id, count: half, dur: slot.dur };
        slot.count -= half;
        if (slot.count <= 0) inv.slots[index] = null;
      } else {
        this.held = { id: slot.id, count: slot.count, dur: slot.dur };
        inv.slots[index] = null;
      }
      inv.touch();
      this.updateGhost();
    } else {
      this.dropInto(index, e.button === 2);
    }
    this.renderInventory();
    this.refreshSlots(true);
    this.refreshCrafting();
  }

  onSlotUp(e, index) {
    if (!this.held) return;
    if (this.dragOrigin !== null && index !== this.dragOrigin) {
      this.dropInto(index, false);
      this.renderInventory();
      this.refreshSlots(true);
      this.refreshCrafting();
    }
    this.dragOrigin = null;
  }

  dropInto(index, single) {
    const inv = this.game.inventory;
    const slot = inv.slots[index];
    const held = this.held;
    if (!held) return;
    const def = getItem(held.id);
    const max = def ? def.maxStack : 99;
    if (!slot) {
      if (single) {
        inv.slots[index] = { id: held.id, count: 1, dur: held.dur };
        held.count -= 1;
        if (held.count <= 0) this.held = null;
      } else {
        inv.slots[index] = { ...held };
        this.held = null;
      }
    } else if (slot.id === held.id && slot.count < max) {
      const n = single ? 1 : Math.min(max - slot.count, held.count);
      slot.count += n;
      held.count -= n;
      if (held.count <= 0) this.held = null;
    } else {
      // swap
      inv.slots[index] = { ...held };
      this.held = slot;
    }
    inv.touch();
    this.updateGhost();
  }

  updateGhost() {
    if (this.held) {
      this.el.ghost.classList.remove('hidden');
      this.el.ghost.innerHTML = `<img src="${Textures.iconUrl(this.held.id)}" alt="">`;
    } else {
      this.el.ghost.classList.add('hidden');
      this.el.ghost.innerHTML = '';
    }
  }

  returnHeld() {
    if (!this.held) return;
    const inv = this.game.inventory;
    const left = inv.add(this.held.id, this.held.count);
    this.held = null;
    this.updateGhost();
    return left;
  }

  showTooltip(e, index) {
    const slot = this.game.inventory.slots[index];
    if (!slot) {
      this.hideTooltip();
      return;
    }
    const def = getItem(slot.id);
    if (!def) return;
    let html = `<div>${def.name}</div>`;
    if (def.tool) html += `<div class="tt-sub">${def.desc || ''}</div>`;
    else if (def.food) html += `<div class="tt-sub">${def.desc || 'Food'}</div>`;
    else if (def.block !== undefined) html += '<div class="tt-sub">Placeable block</div>';
    if (slot.dur !== undefined && def.tool) {
      html += `<div class="tt-sub">Durability ${Math.max(0, Math.ceil(slot.dur))}/${def.tool.durability}</div>`;
    }
    this.el.tooltip.innerHTML = html;
    this.el.tooltip.classList.remove('hidden');
    this.moveTooltip(e);
  }

  moveTooltip(e) {
    const pad = 14;
    const tt = this.el.tooltip;
    tt.style.left = Math.min(window.innerWidth - tt.offsetWidth - 8, e.clientX + pad) + 'px';
    tt.style.top = Math.min(window.innerHeight - tt.offsetHeight - 8, e.clientY + pad) + 'px';
  }

  hideTooltip() {
    this.el.tooltip.classList.add('hidden');
  }

  renderInventory() {
    const inv = this.game.inventory;
    for (const el of this.invSlots) {
      const idx = Number(el.dataset.index);
      this.updateSlotEl(el, inv.slots[idx], idx === inv.selected);
    }
    this.refreshCrafting();
  }

  updateSlotEl(el, slot, selected) {
    el.classList.toggle('selected', !!selected);
    const img = el.querySelector('.slot-icon');
    const count = el.querySelector('.slot-count');
    const durEl = el.querySelector('.slot-dur');
    if (!slot) {
      img.classList.add('hidden');
      count.textContent = '';
      durEl.classList.add('hidden');
      return;
    }
    const def = getItem(slot.id);
    img.src = Textures.iconUrl(slot.id);
    img.classList.remove('hidden');
    count.textContent = slot.count > 1 ? String(slot.count) : '';
    if (slot.dur !== undefined && def && def.tool) {
      durEl.classList.remove('hidden');
      const f = clamp(slot.dur / def.tool.durability, 0, 1);
      const bar = durEl.querySelector('i');
      bar.style.width = (f * 100).toFixed(0) + '%';
      bar.style.background = f > 0.5 ? '#6fc04b' : f > 0.22 ? '#e0b040' : '#d1493f';
    } else {
      durEl.classList.add('hidden');
    }
  }

  refreshSlots(force = false) {
    const inv = this.game.inventory;
    if (!force && inv.version === this.lastVersion && inv.selected === this.lastSelected) return;
    this.lastVersion = inv.version;
    this.lastSelected = inv.selected;
    for (let i = 0; i < 9; i++) {
      this.updateSlotEl(this.hotbarSlots[i], inv.slots[i], i === inv.selected);
    }
    if (this.current === 'inventory') {
      for (const el of this.invSlots) {
        const idx = Number(el.dataset.index);
        this.updateSlotEl(el, inv.slots[idx], idx === inv.selected);
      }
    }
  }

  refreshCrafting() {
    if (this.current !== 'inventory') return;
    const inv = this.game.inventory;
    for (const { recipe, el, ingEls } of this.recipeEls) {
      const ok = inv.canCraft(recipe);
      el.classList.toggle('locked', !ok);
      for (const span of ingEls) {
        const id = span.dataset.ing;
        const need = recipe.in.find((i) => i.id === id);
        const have = inv.countOf(id);
        span.classList.toggle('ok', have >= need.count);
        span.classList.toggle('bad', have < need.count);
        span.title = `${itemName(id)}: ${have}/${need.count}`;
      }
    }
  }

  craft(recipe, all) {
    const inv = this.game.inventory;
    let made = 0;
    const limit = all ? 20 : 1;
    for (let i = 0; i < limit; i++) {
      const res = inv.craft(recipe);
      if (!res.ok) break;
      made++;
      if (res.leftover > 0) {
        this.game.spawnDrops([{ id: recipe.out.id, count: res.leftover }], this.game.player.cx, this.game.player.cy);
      }
    }
    if (made > 0) {
      this.game.audio.craft();
      this.toast(`Crafted ${itemName(recipe.out.id)}${made > 1 ? ' x' + made * recipe.out.count : ''}`);
    } else {
      this.game.audio.click();
    }
    this.renderInventory();
    this.refreshSlots(true);
  }

  /* --------------------------------------------------------------- hud */
  updateHUD() {
    const game = this.game;
    const p = game.player;
    if (!p) return;
    const hp = Math.ceil(p.health);
    if (hp !== this.lastHealth) {
      this.lastHealth = hp;
      for (let i = 0; i < 10; i++) {
        const v = hp - i * 2;
        const src = v >= 2 ? 'heartFull' : v >= 1 ? 'heartHalf' : 'heartEmpty';
        this.heartEls[i].src = Textures.uiUrl(src);
      }
    }
    const air = Math.ceil(p.air);
    if (air !== this.lastAir) {
      this.lastAir = air;
      const showAir = air < p.maxAir;
      this.el.airbar.classList.toggle('hidden', !showAir);
      if (showAir) {
        for (let i = 0; i < 10; i++) this.airEls[i].style.opacity = i < air ? '1' : '0.18';
      }
    }
    this.refreshSlots();
    this.clockTimer = (this.clockTimer || 0) - (this.game.dt || 0.016);
    if (this.clockTimer <= 0) {
      this.clockTimer = 0.1;
      this.drawClock();
    }
    const depth = Math.max(0, p.ty - SEA_LEVEL);
    const biome = game.world.biomeAt(p.tx).name;
    this.el.depth.textContent = depth > 0 ? `DEPTH ${depth}m · ${biome.toUpperCase()}` : biome.toUpperCase();
    this.el.clockLabel.textContent = `DAY ${game.world.day}`;
  }

  drawClock() {
    const c = this.el.clock;
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    const t = this.game.world ? this.game.world.time : 0.1;
    ctx.clearRect(0, 0, w, h);
    const day = this.game.world ? this.game.world.daylight() : 1;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, day > 0.5 ? '#4f8fd8' : '#101a33');
    grad.addColorStop(1, day > 0.5 ? '#a8d8f0' : '#1c2440');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // sun / moon arc
    const ang = (t - 0.25) * Math.PI * 2;
    const sx = w / 2 + Math.sin(ang) * (w * 0.32);
    const sy = h / 2 - Math.cos(ang) * (h * 0.32);
    ctx.fillStyle = '#ffd85e';
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fill();
    const mx = w / 2 + Math.sin(ang + Math.PI) * (w * 0.32);
    const my = h / 2 - Math.cos(ang + Math.PI) * (h * 0.32);
    ctx.fillStyle = '#e8f0ff';
    ctx.beginPath();
    ctx.arc(mx, my, 4, 0, Math.PI * 2);
    ctx.fill();
    // horizon line
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(4, h / 2);
    ctx.lineTo(w - 4, h / 2);
    ctx.stroke();
  }
}
