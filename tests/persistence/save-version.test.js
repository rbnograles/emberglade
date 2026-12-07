import { describe, it, expect, vi, afterEach } from 'vitest';
import { SAVE_VERSION, saveVersion, upgradeSave } from '../../src/game/persistence/save-version.js';
import { loadSave, readSlot, slotInfo, writeSave, writeRaw, importSave, holdsNewerSave } from '../../src/game/persistence/save.js';
import { planSlotSync } from '../../src/game/persistence/cloud-sync.js';
import { Game } from '../../src/game/simulation/game.js';
import { DEFAULT_LOOK } from '../../src/game/equipment/looks.js';

// Slot 1 and slot 2 as save.js names them in localStorage.
const KEY1 = 'emberglade-save-v1', KEY2 = 'emberglade-save-v1-slot2';
const world = (extra = {}) => ({ seed: 7, player: { x: 1, z: 2 }, inv: [], day: 3, ...extra });

function fakeStorage(entries = {}) {
  const store = new Map(Object.entries(entries).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
  return store;
}

afterEach(() => vi.unstubAllGlobals());

describe('save versions', () => {
  it('counts a save from before versioning as version 1', () => {
    expect(saveVersion({ seed: 1 })).toBe(1);
    expect(saveVersion({ version: 3 })).toBe(3);
    expect(saveVersion({ version: 'junk' })).toBe(1);
    const up = upgradeSave(world());
    expect(up.status).toBe('ok');
    expect(up.save.version).toBe(SAVE_VERSION);
    expect(up.save.day).toBe(3);
  });

  it('runs every migration step in order, from the save version up to the current one', () => {
    const order = [];
    const migrations = {
      1: (d) => { order.push(1); d.flags = d.done.map((id) => [id, true]); delete d.done; return d; },
      2: (d) => { order.push(2); d.difficulty ??= 'standard'; return d; },
    };
    const up = upgradeSave({ done: ['gate'] }, { migrations, current: 3 });
    expect(order).toEqual([1, 2]);
    expect(up).toMatchObject({ status: 'ok', version: 3, save: { version: 3, flags: [['gate', true]], difficulty: 'standard' } });
    expect(up.save).not.toHaveProperty('done');

    order.length = 0;
    expect(upgradeSave({ version: 2, flags: [] }, { migrations, current: 3 }).save.difficulty).toBe('standard');
    expect(order).toEqual([2]);
  });

  it('puts the version first, so the start of the stored text says which build wrote it', () => {
    const up = upgradeSave({ day: 1, version: 1 });
    expect(Object.keys(up.save)[0]).toBe('version');
  });

  it('preserves the XP bar fraction when it loads a world on the old curve', () => {
    const old = world({ version: 2, progress: { level: 600, xp: 181680 } });
    fakeStorage({ [KEY1]: old });
    const save = loadSave(1);
    const progress = { level: 600, xp: 153525 };
    expect(save.progress).toEqual(progress);
    expect(upgradeSave(save).save.progress).toEqual(progress);
    expect(upgradeSave(world({ progress: { level: 99, xp: 400 } })).save.progress)
      .toEqual({ level: 99, xp: 400 });
  });

  it('refuses a save from a newer build and leaves it untouched', () => {
    const data = world({ version: SAVE_VERSION + 1 });
    expect(upgradeSave(data)).toEqual({ status: 'newer', version: SAVE_VERSION + 1, save: data });
  });

  it('calls a save broken when it is not an object or a migration step is missing', () => {
    expect(upgradeSave(null).status).toBe('broken');
    expect(upgradeSave([1, 2]).status).toBe('broken');
    expect(upgradeSave({ version: 1 }, { migrations: {}, current: 2 })).toMatchObject({ status: 'broken', version: 1 });
  });

  it('stamps the version as the first thing a world saves', () => {
    const g = new Game(null, { seed: 1, character: { name: 'Wren', cls: 'forager', look: { ...DEFAULT_LOOK } } });
    const save = g.serialize();
    expect(Object.keys(save)[0]).toBe('version');
    expect(save.version).toBe(SAVE_VERSION);
  });
});

describe('save slots and newer builds', () => {
  const newer = () => world({ version: SAVE_VERSION + 1, day: 40 });

  it('loads an old unversioned world, brought up to the current version', () => {
    fakeStorage({ [KEY1]: world() });
    expect(loadSave(1)).toMatchObject({ version: SAVE_VERSION, seed: 7, day: 3 });
  });

  it('does not open a world saved by a newer build, but still lists it as taken', () => {
    fakeStorage({ [KEY1]: newer() });
    expect(loadSave(1)).toBe(null);
    expect(readSlot(1)).toMatchObject({ status: 'newer', version: SAVE_VERSION + 1 });
    expect(slotInfo(1)).toMatchObject({ day: 40, newer: true });
    expect(slotInfo(2)).toBe(null);
  });

  it('never writes this build’s world over a newer save', () => {
    const store = fakeStorage({ [KEY1]: newer(), [KEY2]: world() });
    const before = store.get(KEY1);
    // what keeps cloud sync from uploading over it too
    expect(holdsNewerSave(1)).toBe(true);
    expect(holdsNewerSave(2)).toBe(false);
    expect(holdsNewerSave(3)).toBe(false);
    writeSave({ serialize: () => ({ version: SAVE_VERSION, ...world() }) }, 1, 123);
    expect(store.get(KEY1)).toBe(before);
    // an older cloud copy is not pulled over it either
    expect(writeRaw(world(), 1, 456)).toBe(false);
    expect(store.get(KEY1)).toBe(before);
    // a copy at least as new as the stored one is fine
    expect(writeRaw(world({ version: SAVE_VERSION + 1, day: 41 }), 1, 789)).toBe(true);
    expect(JSON.parse(store.get(KEY1)).day).toBe(41);
  });

  it('writes normally over an older or current save, version first', () => {
    const store = fakeStorage({ [KEY1]: world(), [KEY2]: world({ version: SAVE_VERSION }) });
    writeSave({ serialize: () => ({ version: SAVE_VERSION, ...world({ day: 9 }) }) }, 1, 123);
    expect(store.get(KEY1).startsWith(`{"version":${SAVE_VERSION},`)).toBe(true);
    expect(JSON.parse(store.get(KEY1))).toMatchObject({ day: 9, savedAt: 123 });
    // a cloud row comes back with its keys reordered: the version still goes first
    expect(writeRaw({ seed: 7, inv: [], player: {}, day: 12 }, 2, 500)).toBe(true);
    expect(store.get(KEY2).startsWith(`{"version":1,`)).toBe(true);
  });

  it('refuses to import a world file from a newer build', async () => {
    const store = fakeStorage({ [KEY1]: world() });
    const before = store.get(KEY1);
    const file = (data) => ({ text: async () => JSON.stringify(data) });
    expect(await importSave(file(newer()))).toBe(false);
    expect(store.get(KEY1)).toBe(before);
    expect(await importSave(file(world({ day: 5 })))).toBe(true);
    expect(JSON.parse(store.get(KEY1)).day).toBe(5);
  });

  it('pulls instead of pushing when the cloud copy is from a newer build', () => {
    const localSave = { ...world(), version: SAVE_VERSION, savedAt: 9_000_000 };
    const cloudRow = { data: { ...world(), version: SAVE_VERSION + 1, savedAt: 1_000 }, updated_at: new Date(1_000).toISOString() };
    expect(planSlotSync({ localSave, cloudRow }).action).toBe('pull');
    // same version: the newer local copy is still pushed as before
    const sameVersion = { ...cloudRow, data: { ...cloudRow.data, version: SAVE_VERSION } };
    expect(planSlotSync({ localSave, cloudRow: sameVersion }).action).toBe('push');
  });
});
