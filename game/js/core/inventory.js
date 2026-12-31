import { getItem, maxStack } from '../data/items.js';

export class Inventory {
  constructor(size = 36) {
    this.size = size;
    this.slots = new Array(size).fill(null);
    this.selected = 0;
    this.version = 0;
  }

  touch() {
    this.version++;
  }

  get held() {
    return this.slots[this.selected] || null;
  }

  /** Adds items, returning how many could not fit. */
  add(id, count) {
    const def = getItem(id);
    if (!def || count <= 0) return count;
    let left = count;
    const max = def.maxStack;
    if (max > 1) {
      for (let i = 0; i < this.size && left > 0; i++) {
        const s = this.slots[i];
        if (s && s.id === id && s.count < max) {
          const n = Math.min(max - s.count, left);
          s.count += n;
          left -= n;
        }
      }
    }
    for (let i = 0; i < this.size && left > 0; i++) {
      if (!this.slots[i]) {
        const n = Math.min(max, left);
        this.slots[i] = {
          id,
          count: n,
          dur: def.tool ? def.tool.durability : undefined,
        };
        left -= n;
      }
    }
    if (left !== count) this.touch();
    return left;
  }

  countOf(id) {
    let n = 0;
    for (const s of this.slots) if (s && s.id === id) n += s.count;
    return n;
  }

  /** Removes `count` of an item id from anywhere. Returns true on success. */
  remove(id, count) {
    if (this.countOf(id) < count) return false;
    let left = count;
    for (let i = this.size - 1; i >= 0 && left > 0; i--) {
      const s = this.slots[i];
      if (!s || s.id !== id) continue;
      const n = Math.min(s.count, left);
      s.count -= n;
      left -= n;
      if (s.count <= 0) this.slots[i] = null;
    }
    this.touch();
    return true;
  }

  /** Free space for a given item id. */
  spaceFor(id, count = 1) {
    const def = getItem(id);
    if (!def) return 0;
    const max = def.maxStack;
    let space = 0;
    for (const s of this.slots) {
      if (!s) space += max;
      else if (s.id === id && s.count < max) space += max - s.count;
      if (space >= count) return count;
    }
    return space;
  }

  canCraft(recipe) {
    return recipe.in.every((i) => this.countOf(i.id) >= i.count);
  }

  craft(recipe) {
    if (!this.canCraft(recipe)) return { ok: false, leftover: 0 };
    for (const i of recipe.in) this.remove(i.id, i.count);
    const leftover = this.add(recipe.out.id, recipe.out.count);
    this.touch();
    return { ok: true, leftover };
  }

  /** Consume one item from the selected slot. */
  consumeSelected(n = 1) {
    const s = this.slots[this.selected];
    if (!s) return false;
    s.count -= n;
    if (s.count <= 0) this.slots[this.selected] = null;
    this.touch();
    return true;
  }

  /** Applies tool wear; returns true when the tool broke. */
  damageTool(amount = 1) {
    const s = this.slots[this.selected];
    if (!s) return false;
    const def = getItem(s.id);
    if (!def || !def.tool || def.tool.durability === Infinity) return false;
    s.dur = (s.dur === undefined ? def.tool.durability : s.dur) - amount;
    if (s.dur <= 0) {
      this.slots[this.selected] = null;
      this.touch();
      return true;
    }
    this.touch();
    return false;
  }

  slotIndexWith(id) {
    for (let i = 0; i < this.size; i++) if (this.slots[i] && this.slots[i].id === id) return i;
    return -1;
  }

  swap(a, b) {
    const tmp = this.slots[a];
    this.slots[a] = this.slots[b];
    this.slots[b] = tmp;
    this.touch();
  }

  serialize() {
    return this.slots.map((s) => (s ? [s.id, s.count, s.dur === undefined ? -1 : s.dur] : 0));
  }

  load(arr) {
    if (!Array.isArray(arr)) return;
    for (let i = 0; i < this.size; i++) {
      const v = arr[i];
      if (!v || v === 0) {
        this.slots[i] = null;
      } else if (Array.isArray(v)) {
        const def = getItem(v[0]);
        this.slots[i] = def ? { id: v[0], count: v[1], dur: v[2] >= 0 ? v[2] : undefined } : null;
      }
    }
    this.touch();
  }

  clear() {
    this.slots.fill(null);
    this.selected = 0;
    this.touch();
  }
}

export { maxStack };
