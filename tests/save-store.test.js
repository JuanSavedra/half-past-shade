import { describe, expect, it } from 'vitest';
import { createSaveStore } from '../src/save/save-store.js';
import { createMemoryStorageAdapter, createWebStorageAdapter, saveKeys } from '../src/save/storage.js';
import { SAVE_SCHEMA, SAVE_VERSION, createDefaultSave } from '../src/save/schema.js';
import { createProfile, recordStageComplete, updateSettings } from '../src/game/progress.js';

const NS = 'test.ns';
const KEYS = saveKeys(NS);
const NOW = '2026-11-04T12:00:00.000Z';
const now = () => NOW;

function namedError(name) {
  const error = new Error(name);
  error.name = name;
  return error;
}

/** Web Storage double that records writes and removals; `fail` maps a method to the error it throws. */
function fakeStorage(seed = {}, fail = {}) {
  const map = new Map(Object.entries(seed));
  const calls = [];
  return {
    map,
    calls,
    fail,
    getItem(key) {
      if (fail.getItem) throw fail.getItem;
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      calls.push(['setItem', key]);
      if (fail.setItem && fail.setItemKeys?.includes(key) !== false) throw fail.setItem;
      map.set(key, String(value));
    },
    removeItem(key) {
      calls.push(['removeItem', key]);
      map.delete(key);
    },
  };
}

function storeOver(storage) {
  return createSaveStore({ adapter: createWebStorageAdapter(() => storage), namespace: NS, now });
}

function savedDoc(mutate = (save) => save) {
  return JSON.stringify(mutate(createProfileSave()));
}

function createProfileSave(name = 'Ana') {
  return createProfile(createDefaultSave(NOW), 0, name, NOW);
}

const addProfile = (save, time) => createProfile(save, 0, 'Ana', time);

describe('save store load', () => {
  it('loads a fresh default save from empty storage', () => {
    const storage = fakeStorage();
    const store = storeOver(storage);
    expect(store.load()).toEqual({ save: createDefaultSave(NOW), status: 'fresh', persistent: true });
    expect(store.dirty).toBe(false);
    // Loading never writes a save document (only the probe key, which is removed again).
    expect([...storage.map.keys()]).toEqual([]);
  });

  it('round-trips commit and load with equal data', () => {
    const storage = fakeStorage();
    const store = storeOver(storage);
    store.load();
    store.update(addProfile);
    store.update((save, time) => recordStageComplete(save, 'first-shade', time));
    store.update((save) => updateSettings(save, { volumes: { music: 0.25 }, shiftMode: 'toggle' }));
    expect(store.dirty).toBe(true);
    expect(store.commit()).toEqual({ ok: true });
    expect(store.dirty).toBe(false);
    const reloaded = storeOver(storage);
    expect(reloaded.load()).toEqual({ save: store.get(), status: 'loaded', persistent: true });
    expect(JSON.parse(storage.map.get(KEYS.main))).toMatchObject({ schema: SAVE_SCHEMA, version: SAVE_VERSION });
  });

  it('reports migrated when a document needed a migration step, then saves at the new version', () => {
    const storage = fakeStorage({ [KEYS.main]: savedDoc() });
    const migrations = { 1: (doc) => ({ ...doc, slots: doc.slots.map((p) => p && { ...p, name: 'Moved' }) }) };
    const store = createSaveStore({
      adapter: createWebStorageAdapter(() => storage),
      namespace: NS,
      now,
      migrations,
      targetVersion: 2,
    });
    const result = store.load();
    expect(result.status).toBe('migrated');
    expect(result.persistent).toBe(true);
    expect(result.save.slots[0].name).toBe('Moved');
  });

  it('falls back to memory-only when storage cannot be read and keeps working', () => {
    const storage = fakeStorage({ [KEYS.main]: savedDoc() }, { getItem: namedError('SecurityError') });
    const store = storeOver(storage);
    expect(store.load()).toEqual({ save: createDefaultSave(NOW), status: 'memory-only', persistent: false });
    store.update(addProfile);
    expect(store.get().slots[0].name).toBe('Ana');
    expect(store.commit()).toEqual({ ok: false, reason: 'not-persistent' });
    expect(storage.calls).toEqual([]);
    const throwingAccessor = createSaveStore({
      adapter: createWebStorageAdapter(() => {
        throw namedError('SecurityError');
      }),
      namespace: NS,
      now,
    });
    expect(throwingAccessor.load().status).toBe('memory-only');
  });

  it('keeps loaded data but reports memory-only when storage is readable but not writable', () => {
    const doc = savedDoc();
    const storage = fakeStorage({ [KEYS.main]: doc }, { setItem: namedError('QuotaExceededError') });
    const store = storeOver(storage);
    const result = store.load();
    expect(result.status).toBe('memory-only');
    expect(result.persistent).toBe(false);
    expect(result.save.slots[0].name).toBe('Ana');
    expect(store.commit()).toEqual({ ok: false, reason: 'not-persistent' });
    expect(storage.map.get(KEYS.main)).toBe(doc);
  });

  it('recovers from backup when the main document is unparsable', () => {
    const backup = savedDoc();
    const storage = fakeStorage({ [KEYS.main]: '{garbage', [KEYS.backup]: backup });
    const store = storeOver(storage);
    const result = store.load();
    expect(result.status).toBe('recovered-backup');
    expect(result.persistent).toBe(true);
    expect(result.save.slots[0].name).toBe('Ana');
    // The main key is not rewritten on load; its raw value is kept for diagnosis.
    expect(storage.map.get(KEYS.main)).toBe('{garbage');
    expect(storage.map.get(KEYS.corrupt)).toBe('{garbage');
  });

  it('recovers from backup when the main document is missing', () => {
    const storage = fakeStorage({ [KEYS.backup]: savedDoc() });
    expect(storeOver(storage).load().status).toBe('recovered-backup');
  });

  it('resets to defaults and preserves the raw value in the corrupt key when main and backup are invalid', () => {
    const newerBackup = JSON.stringify({ schema: SAVE_SCHEMA, version: SAVE_VERSION + 1, slots: [] });
    for (const backup of ['also bad', newerBackup]) {
      const storage = fakeStorage({ [KEYS.main]: '{"schema":', [KEYS.backup]: backup });
      const store = storeOver(storage);
      expect(store.load()).toEqual({ save: createDefaultSave(NOW), status: 'corrupt-reset', persistent: true });
      expect(storage.map.get(KEYS.corrupt)).toBe('{"schema":');
    }
    const huge = `{${'x'.repeat(70000)}`;
    const storage = fakeStorage({ [KEYS.main]: huge, [KEYS.corrupt]: 'older' });
    expect(storeOver(storage).load().status).toBe('corrupt-reset');
    expect(storage.map.get(KEYS.corrupt)).toBe('older');
  });

  it('treats a foreign schema in the main key as corrupt', () => {
    for (const main of [
      JSON.stringify({ schema: 'someone-else', version: 1 }),
      JSON.stringify({ schema: SAVE_SCHEMA, version: 'one' }),
      '42',
    ]) {
      const storage = fakeStorage({ [KEYS.main]: main });
      expect(storeOver(storage).load().status).toBe('corrupt-reset');
      expect(storage.map.get(KEYS.corrupt)).toBe(main);
    }
  });

  it('enters read-only newer-version mode and never writes any key', () => {
    const future = savedDoc((save) => ({ ...save, version: SAVE_VERSION + 98, futureField: { a: 1 } }));
    const storage = fakeStorage({ [KEYS.main]: future, [KEYS.backup]: savedDoc() });
    const store = storeOver(storage);
    const result = store.load();
    expect(result.status).toBe('newer-version');
    expect(result.persistent).toBe(false);
    expect(result.save.version).toBe(SAVE_VERSION);
    expect(result.save.slots[0].name).toBe('Ana');
    storage.calls.length = 0;
    store.update((save, time) => recordStageComplete(save, 'first-shade', time));
    expect(store.dirty).toBe(true);
    expect(store.commit()).toEqual({ ok: false, reason: 'not-persistent' });
    expect(store.commitIfDirty()).toEqual({ ok: false, reason: 'not-persistent' });
    expect(storage.calls).toEqual([]);
    expect(storage.map.get(KEYS.main)).toBe(future);
    expect(storage.map.has(KEYS.corrupt)).toBe(false);
  });
});

describe('save store commit', () => {
  it('switches to memory-only without throwing when commit hits the quota', () => {
    const storage = fakeStorage();
    const store = storeOver(storage);
    store.load();
    store.update(addProfile);
    storage.fail.setItem = namedError('QuotaExceededError');
    expect(store.commit()).toEqual({ ok: false, reason: 'quota' });
    expect(store.status).toBe('memory-only');
    expect(store.persistent).toBe(false);
    expect(store.dirty).toBe(true);
    expect(store.get().slots[0].name).toBe('Ana');
    // No retries for the rest of the session, even once storage recovers.
    delete storage.fail.setItem;
    storage.calls.length = 0;
    expect(store.commitIfDirty()).toEqual({ ok: false, reason: 'not-persistent' });
    expect(storage.calls).toEqual([]);
  });

  it('copies the previous valid main document to the backup key before overwriting', () => {
    const storage = fakeStorage();
    const store = storeOver(storage);
    store.load();
    store.update(addProfile);
    store.commit();
    expect(storage.map.has(KEYS.backup)).toBe(false);
    const first = storage.map.get(KEYS.main);
    store.update((save, time) => recordStageComplete(save, 'first-shade', time));
    store.commit();
    expect(storage.map.get(KEYS.backup)).toBe(first);
    expect(storage.calls.filter(([, key]) => key === KEYS.backup || key === KEYS.main).map(([, key]) => key)).toEqual([
      KEYS.main,
      KEYS.backup,
      KEYS.main,
    ]);
    expect(JSON.parse(storage.map.get(KEYS.main)).slots[0].stages['first-shade'].completed).toBe(true);
  });

  it('still writes the main document when the backup write fails', () => {
    const storage = fakeStorage({ [KEYS.main]: savedDoc() });
    const store = storeOver(storage);
    store.load();
    store.update((save, time) => recordStageComplete(save, 'first-shade', time));
    storage.fail.setItem = namedError('QuotaExceededError');
    storage.fail.setItemKeys = [KEYS.backup];
    expect(store.commit()).toEqual({ ok: true });
    expect(JSON.parse(storage.map.get(KEYS.main)).slots[0].stages['first-shade'].completed).toBe(true);
  });

  it('never rotates an invalid main document into the backup', () => {
    const backup = savedDoc();
    const storage = fakeStorage({ [KEYS.main]: '{garbage', [KEYS.backup]: backup });
    const store = storeOver(storage);
    store.load();
    store.update((save, time) => recordStageComplete(save, 'first-shade', time));
    expect(store.commit()).toEqual({ ok: true });
    expect(storage.map.get(KEYS.backup)).toBe(backup);
    expect(storeOver(storage).load().status).toBe('loaded');
  });

  it('commitIfDirty does not write when nothing changed', () => {
    const storage = fakeStorage();
    const store = storeOver(storage);
    store.load();
    storage.calls.length = 0;
    expect(store.commitIfDirty()).toEqual({ ok: true });
    // A reducer that returns the same reference leaves the store clean.
    store.update((save) => updateSettings(save, { hintNotice: true }));
    expect(store.dirty).toBe(false);
    expect(store.commitIfDirty()).toEqual({ ok: true });
    expect(storage.calls).toEqual([]);
  });

  it('works over the memory adapter and re-reads storage on a second load', () => {
    const adapter = createMemoryStorageAdapter();
    const store = createSaveStore({ adapter, namespace: NS, now });
    store.load();
    store.update(addProfile);
    store.commit();
    store.update((save, time) => recordStageComplete(save, 'first-shade', time));
    expect(store.load().save.slots[0].stages).toEqual({});
    expect(store.dirty).toBe(false);
    expect(Object.keys(adapter.dump()).sort()).toEqual([KEYS.main]);
  });
});
