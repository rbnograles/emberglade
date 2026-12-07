import { stackSize } from './items.js';
import { LEGACY_FLOOR_BLOCKS } from '../../world/terrain/blocks.js';

export const CURRENCY = 'coin';

// Fixed number of slots, each null or {id, n}. `slots` may be a shared array (chests).
// `coins`, when a number, is a purse: coins added go there and take no slot (the player's own pack).
export class Inventory {
  constructor(size = 36, slots = null, coins = null) {
    this.slots = slots ?? Array(size).fill(null);
    this.slots.forEach((slot) => {
      if (slot && Object.hasOwn(LEGACY_FLOOR_BLOCKS, slot.id)) slot.id = LEGACY_FLOOR_BLOCKS[slot.id];
    });
    this.limit = this.slots.length; // add() only fills slots below this (bags raise it; Infinity grows the list as needed)
    this.coins = coins;
    if (coins !== null) this.pocketCoins();
  }

  // Coins lying in slots (saves from before the purse) go into the purse.
  pocketCoins() {
    this.slots.forEach((s, i) => {
      if (s?.id !== CURRENCY) return;
      this.coins += s.n;
      this.slots[i] = null;
    });
  }

  // Adds up to n items; returns how many did not fit.
  add(id, n = 1) {
    if (Object.hasOwn(LEGACY_FLOOR_BLOCKS, id)) id = LEGACY_FLOOR_BLOCKS[id];
    if (id === CURRENCY && this.coins !== null) {
      this.coins += Math.max(0, n);
      return 0;
    }
    const max = stackSize(id);
    for (const s of this.slots.slice(0, this.limit)) {
      if (n <= 0) break;
      if (s && s.id === id && s.n < max) {
        const take = Math.min(n, max - s.n);
        s.n += take;
        n -= take;
      }
    }
    for (let i = 0; i < this.limit && n > 0; i++) {
      if (!this.slots[i]) {
        const take = Math.min(n, max);
        this.slots[i] = { id, n: take };
        n -= take;
      }
    }
    return n;
  }

  count(id) {
    let c = 0;
    for (const s of this.slots) if (s && s.id === id) c += s.n;
    if (id === CURRENCY && this.coins !== null) c += this.coins;
    return c;
  }

  has(id, n = 1) { return this.count(id) >= n; }

  remove(id, n = 1) {
    if (!this.has(id, n)) return false;
    if (id === CURRENCY && this.coins !== null) {
      const take = Math.min(n, this.coins);
      this.coins -= take;
      n -= take;
    }
    for (let i = this.slots.length - 1; i >= 0 && n > 0; i--) {
      const s = this.slots[i];
      if (s && s.id === id) {
        const take = Math.min(n, s.n);
        s.n -= take;
        n -= take;
        if (s.n === 0) this.slots[i] = null;
      }
    }
    return true;
  }

  removeAt(i, n = 1) {
    const s = this.slots[i];
    if (!s || s.n < n) return false;
    s.n -= n;
    if (s.n === 0) this.slots[i] = null;
    return true;
  }

  swap(i, j) {
    [this.slots[i], this.slots[j]] = [this.slots[j], this.slots[i]];
  }

  // Put one single item (a tool or a piece of armour) into the first free slot as it is, keeping its
  // enchantment and wear. Returns how many did not fit: 0, or its n when there was no room.
  put(item) {
    let free = this.slots.findIndex((x, j) => !x && j < this.limit);
    if (free < 0 && this.limit > this.slots.length) free = this.slots.length;
    if (free < 0) return item.n;
    this.slots[free] = item;
    return 0;
  }

  // Move a whole slot into another inventory; whatever does not fit stays.
  moveTo(i, other) {
    const s = this.slots[i];
    if (!s) return;
    if (stackSize(s.id) === 1) {
      // single items (tools, armor) move as they are, so wear and tear travels with them
      let free = other.slots.findIndex((x, j) => !x && j < other.limit);
      if (free < 0 && other.limit > other.slots.length) free = other.slots.length;
      if (free < 0) return;
      other.slots[free] = s;
      this.slots[i] = null;
      return;
    }
    const left = other.add(s.id, s.n);
    if (left === 0) this.slots[i] = null;
    else s.n = left;
  }
}
