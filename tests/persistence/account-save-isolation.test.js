/**
 * @fileoverview Unit and integration tests verifying per-account local save isolation during
 * sign-out, account switching, and brand-new account sign-up.
 *
 * ## How
 * - Tests `shouldClearLocalSaves()` across new signups, different-account logins, legacy unowned
 *   saves, and returning signed-in startup sessions.
 * - Tests `saveOwner()`, `setSaveOwner()`, and `clearAllSaves()` in `src/game/persistence/save.js` against
 *   mocked `localStorage`.
 * - Drives `FrontDoor.reconcile()`, `FrontDoor.titleScreen()`, and `FrontDoor.leaveAccount()` with
 *   a mocked cloud layer to prove a brand-new account never inherits another user's Continue button
 *   or uploads leftover worlds to Supabase.
 *
 * ## Why
 * - Prevents regressions where signing in or signing up a new account on a browser with leftover
 *   saves showed a previous account's `Continue` world and synced it into the new account's cloud.
 *
 * ## Benefits
 * - Fast, deterministic Vitest coverage of all account transition paths without requiring a live
 *   Supabase server.
 *
 * @module tests/account-save-isolation.test
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  SLOTS,
  currentSlot,
  setSlot,
  slotInfo,
  saveOwner,
  setSaveOwner,
  clearAllSaves,
  stashNewGame,
  takeNewGame,
} from '../../src/game/persistence/save.js';
import { shouldClearLocalSaves } from '../../src/game/persistence/cloud-sync.js';

const KEY1 = 'emberglade-save-v1';
const KEY2 = 'emberglade-save-v1-slot2';
const KEY3 = 'emberglade-save-v1-slot3';
const SETTINGS_KEY = 'emberglade-settings';

const sampleWorld = (name = 'Linden', day = 14, level = 16) => ({
  version: 1,
  seed: 42,
  day,
  player: { x: 1, z: 2 },
  inv: [],
  progress: { level },
  character: { name, cls: 'warrior' },
  savedAt: 1700000000000,
});

function fakeStorage(entries = {}) {
  const store = new Map(
    Object.entries(entries).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]),
  );
  vi.stubGlobal('localStorage', {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  });
  return store;
}

/**
 * Minimal DOM element mock supporting the subset of DOM APIs used by `FrontDoor`.
 *
 * How: Tracks tag, className, textContent, children, attributes, dataset, and click listeners.
 * Why: Allows testing `FrontDoor` screens and flows in Vitest's Node environment without jsdom.
 * Benefits:
 * - Zero extra devDependencies and sub-millisecond test execution.
 *
 * @param {string} tag
 * @returns {Object}
 */
function makeElement(tag = 'div') {
  const classes = new Set();
  const attrs = new Map();
  const listeners = new Map();
  const node = {
    tagName: tag.toUpperCase(),
    className: '',
    textContent: '',
    type: '',
    disabled: false,
    dataset: {},
    children: [],
    classList: {
      add: (...vals) => vals.forEach((v) => classes.add(v)),
      remove: (...vals) => vals.forEach((v) => classes.delete(v)),
      toggle: (v, on) => (on ? classes.add(v) : classes.delete(v)),
      contains: (v) => classes.has(v),
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => attrs.get(k) ?? null,
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    append(...items) {
      for (const item of items) if (item) this.children.push(item);
    },
    prepend(...items) {
      for (const item of [...items].reverse()) if (item) this.children.unshift(item);
    },
    replaceChildren(...items) {
      this.children = items.filter(Boolean);
    },
    querySelector(selector) {
      const match = (el) => {
        if (selector === '[data-first]') return 'first' in (el.dataset ?? {});
        if (selector.startsWith('.')) return (el.className || '').split(/\s+/).includes(selector.slice(1));
        return false;
      };
      const walk = (el) => {
        for (const child of el.children ?? []) {
          if (match(child)) return child;
          const found = walk(child);
          if (found) return found;
        }
        return null;
      };
      return walk(this);
    },
    focus: () => {},
    getBoundingClientRect: () => ({ right: 0 }),
  };
  return node;
}

function collectTexts(node, out = []) {
  if (!node) return out;
  if (node.textContent) out.push(node.textContent);
  for (const child of node.children ?? []) collectTexts(child, out);
  return out;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('account save ownership policy', () => {
  it('clears local saves on brand-new account signup regardless of previous owner', () => {
    expect(shouldClearLocalSaves({ localOwner: null, userId: 'user-zeliot', isNewAccount: true, isFreshLogin: true })).toBe(true);
    expect(shouldClearLocalSaves({ localOwner: 'user-a', userId: 'user-zeliot', isNewAccount: true, isFreshLogin: true })).toBe(true);
  });

  it('clears local saves when switching to a different account or logging in over legacy unowned saves', () => {
    expect(shouldClearLocalSaves({ localOwner: 'user-a', userId: 'user-b', isNewAccount: false, isFreshLogin: true })).toBe(true);
    expect(shouldClearLocalSaves({ localOwner: 'user-a', userId: 'user-b', isNewAccount: false, isFreshLogin: false })).toBe(true);
    expect(shouldClearLocalSaves({ localOwner: null, userId: 'user-b', isNewAccount: false, isFreshLogin: true })).toBe(true);
  });

  it('keeps local saves when the same account returns or adopts an already-signed-in startup session', () => {
    expect(shouldClearLocalSaves({ localOwner: 'user-a', userId: 'user-a', isNewAccount: false, isFreshLogin: false })).toBe(false);
    expect(shouldClearLocalSaves({ localOwner: 'user-a', userId: 'user-a', isNewAccount: false, isFreshLogin: true })).toBe(false);
    expect(shouldClearLocalSaves({ localOwner: null, userId: 'user-a', isNewAccount: false, isFreshLogin: false })).toBe(false);
    expect(shouldClearLocalSaves({ localOwner: 'user-a', userId: null, isNewAccount: false, isFreshLogin: true })).toBe(false);
  });
});

describe('local save owner and clearAllSaves helpers', () => {
  it('tracks save ownership and wipes all world slots without touching device settings', () => {
    const store = fakeStorage({
      [KEY1]: sampleWorld('Wren', 2, 3),
      [KEY2]: sampleWorld('Bram', 5, 7),
      [KEY3]: sampleWorld('Linden', 14, 16),
      [SETTINGS_KEY]: { graphics: 'high', sfx: 0.6 },
    });
    setSlot(3);
    stashNewGame({ slot: 3, seed: 42 });
    setSaveOwner('user-a');

    expect(saveOwner()).toBe('user-a');
    expect(currentSlot()).toBe(3);
    expect(slotInfo(3)?.name).toBe('Linden');

    clearAllSaves();

    expect(saveOwner()).toBe(null);
    expect(currentSlot()).toBe(1);
    for (let s = 1; s <= SLOTS; s++) expect(slotInfo(s)).toBe(null);
    expect(takeNewGame()).toBe(null);
    expect(JSON.parse(store.get(SETTINGS_KEY))).toEqual({ graphics: 'high', sfx: 0.6 });
  });
});

describe('FrontDoor signup and sign-out Continue isolation', () => {
  async function loadFrontDoorWithCloudMock({ cloudUserId, cloudAccount, cloudRows = [] }) {
    const root = makeElement('div');
    vi.stubGlobal('document', {
      getElementById: (id) => (id === 'front' ? root : null),
      createElement: (tag) => makeElement(tag),
    });
    vi.stubGlobal('addEventListener', () => {});
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('innerWidth', 1280);

    const mockCloud = {
      enabled: true,
      status: 'Signed in as ' + cloudAccount,
      userId: cloudUserId,
      account: cloudAccount,
      invited: true,
      hold: false,
      lastSync: null,
      onChange: () => {},
    };
    const syncWorld = vi.fn(async () => true);
    const fetchAllWorlds = vi.fn(async () => cloudRows);
    const signOut = vi.fn(async () => {
      clearAllSaves();
      mockCloud.userId = null;
      mockCloud.account = null;
      mockCloud.invited = false;
    });

    vi.doMock('../../src/core/cloud.js', () => ({
      cloud: mockCloud,
      createAccount: vi.fn(),
      signIn: vi.fn(),
      signOut,
      claimInvite: vi.fn(),
      fetchAllWorlds,
      syncWorld,
      deleteWorld: vi.fn(async () => true),
      NAME_RULE: /^[A-Za-z0-9_]{3,20}$/,
    }));
    vi.doMock('../../src/core/audio.js', () => ({ sfx: () => {}, unlockAudio: () => {} }));
    vi.doMock('../../src/ui/hud/hud.js', () => ({ drawFace: () => {} }));
    vi.doMock('../../src/ui/menus/dialog.js', () => ({ ask: vi.fn(async () => false) }));

    const { FrontDoor } = await import('../../src/ui/menus/frontdoor.js');
    return { FrontDoor, root, mockCloud, syncWorld, fetchAllWorlds, signOut };
  }

  it('hides Continue and never uploads leftover worlds when signing up a brand-new account', async () => {
    fakeStorage({
      [KEY3]: sampleWorld('Linden', 14, 16),
      'emberglade-slot': '3',
    });

    const { FrontDoor, root, syncWorld } = await loadFrontDoorWithCloudMock({
      cloudUserId: 'user-zeliot',
      cloudAccount: 'zeliot',
      cloudRows: [],
    });

    const beforeLeave = vi.fn();
    const hooks = {
      game: { serialize: () => sampleWorld('Linden', 14, 16) },
      hasWorld: true,
      creator: { mount: () => {} },
      onContinue: vi.fn(),
      onSettings: vi.fn(),
      beforeLeave,
    };

    const front = new FrontDoor(hooks);
    await front.enter({ isNewAccount: true, isFreshLogin: true });

    expect(hooks.hasWorld).toBe(false);
    expect(beforeLeave).toHaveBeenCalledWith(true);
    expect(syncWorld).not.toHaveBeenCalled();
    expect(saveOwner()).toBe('user-zeliot');
    expect(slotInfo(3)).toBe(null);

    const texts = collectTexts(root);
    expect(texts).not.toContain('Continue');
    expect(texts).toContain('New Game');
    expect(texts).toContain('Signed in as zeliot');
  });

  it('clears cached saves and resets hasWorld on leaveAccount so the next user starts clean', async () => {
    fakeStorage({
      [KEY3]: sampleWorld('Linden', 14, 16),
      'emberglade-slot': '3',
      'emberglade-save-owner': 'user-a',
    });

    const { FrontDoor, signOut } = await loadFrontDoorWithCloudMock({
      cloudUserId: 'user-a',
      cloudAccount: 'alpha',
      cloudRows: [],
    });

    const beforeLeave = vi.fn();
    const hooks = {
      game: { serialize: () => sampleWorld('Linden', 14, 16) },
      hasWorld: true,
      creator: { mount: () => {} },
      onContinue: vi.fn(),
      onSettings: vi.fn(),
      beforeLeave,
    };

    const front = new FrontDoor(hooks);
    await front.leaveAccount();

    expect(beforeLeave).toHaveBeenCalledWith(true);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(hooks.hasWorld).toBe(false);
    expect(slotInfo(3)).toBe(null);
    expect(saveOwner()).toBe(null);
    expect(front.screen).toBe('account');
  });

  it('preserves local saves and claims ownership on startup for an already-signed-in legacy session', async () => {
    fakeStorage({
      [KEY3]: sampleWorld('Linden', 14, 16),
      'emberglade-slot': '3',
    });

    const { FrontDoor, root, syncWorld } = await loadFrontDoorWithCloudMock({
      cloudUserId: 'user-a',
      cloudAccount: 'alpha',
      cloudRows: [],
    });

    const hooks = {
      game: { serialize: () => sampleWorld('Linden', 14, 16) },
      hasWorld: true,
      creator: { mount: () => {} },
      onContinue: vi.fn(),
      onSettings: vi.fn(),
      beforeLeave: vi.fn(),
    };

    const front = new FrontDoor(hooks);
    // Startup auto-adopt: neither new signup nor fresh login
    await front.enter();

    expect(hooks.hasWorld).toBe(true);
    expect(saveOwner()).toBe('user-a');
    expect(slotInfo(3)?.name).toBe('Linden');
    expect(syncWorld).toHaveBeenCalledTimes(1);

    const texts = collectTexts(root);
    expect(texts).toContain('Continue');
  });
});
