import { describe, expect, it } from 'vitest';
import {
  DEV_SAVE_NAMESPACE,
  SAVE_NAMESPACE,
  clearSave,
  createMemoryStorageAdapter,
  createWebStorageAdapter,
  probeStorage,
  saveKeys,
} from '../src/save/storage.js';

function namedError(name, code) {
  const error = new Error(name);
  error.name = name;
  if (code !== undefined) error.code = code;
  return error;
}

/** A Web Storage double; `fail` maps a method name to the error it throws. */
function fakeStorage(fail = {}) {
  const map = new Map();
  return {
    map,
    getItem(key) {
      if (fail.getItem) throw fail.getItem;
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      if (fail.setItem) throw fail.setItem;
      map.set(key, String(value));
    },
    removeItem(key) {
      if (fail.removeItem) throw fail.removeItem;
      map.delete(key);
    },
  };
}

describe('web storage adapter', () => {
  it('never throws when the storage accessor itself throws a SecurityError', () => {
    const adapter = createWebStorageAdapter(() => {
      throw namedError('SecurityError');
    });
    expect(adapter.read('k')).toEqual({ ok: false, error: 'security' });
    expect(adapter.write('k', 'v')).toEqual({ ok: false, error: 'security' });
    expect(adapter.remove('k')).toEqual({ ok: false, error: 'security' });
  });

  it('reports unavailable storage without a storage object', () => {
    expect(createWebStorageAdapter(() => null).read('k')).toEqual({ ok: false, error: 'unavailable' });
    const missingWindow = createWebStorageAdapter(() => {
      throw new ReferenceError('window is not defined');
    });
    expect(missingWindow.write('k', 'v')).toEqual({ ok: false, error: 'unavailable' });
  });

  it('classifies QuotaExceededError on write as quota', () => {
    for (const error of [
      namedError('QuotaExceededError'),
      namedError('NS_ERROR_DOM_QUOTA_REACHED'),
      namedError('X', 22),
    ]) {
      const adapter = createWebStorageAdapter(() => fakeStorage({ setItem: error }));
      expect(adapter.write('k', 'v')).toEqual({ ok: false, error: 'quota' });
    }
    const odd = createWebStorageAdapter(() => fakeStorage({ setItem: namedError('WeirdError') }));
    expect(odd.write('k', 'v')).toEqual({ ok: false, error: 'unknown' });
  });

  it('returns null for a missing key without failing', () => {
    const storage = fakeStorage();
    const adapter = createWebStorageAdapter(() => storage);
    expect(adapter.read('missing')).toEqual({ ok: true, value: null });
    expect(adapter.write('k', 'v')).toEqual({ ok: true });
    expect(adapter.read('k')).toEqual({ ok: true, value: 'v' });
    expect(adapter.remove('k')).toEqual({ ok: true });
    expect(storage.map.size).toBe(0);
  });
});

describe('storage probe', () => {
  it('probe reports readable but not writable when setItem throws', () => {
    const adapter = createWebStorageAdapter(() => fakeStorage({ setItem: namedError('QuotaExceededError') }));
    expect(probeStorage(adapter, 'p')).toEqual({ readable: true, writable: false, error: 'quota' });
  });

  it('reports unreadable storage and leaves no probe key behind when it works', () => {
    const blocked = createWebStorageAdapter(() => fakeStorage({ getItem: namedError('SecurityError') }));
    expect(probeStorage(blocked, 'p')).toEqual({ readable: false, writable: false, error: 'security' });
    const memory = createMemoryStorageAdapter();
    expect(probeStorage(memory, 'p')).toEqual({ readable: true, writable: true });
    expect(memory.dump()).toEqual({});
  });
});

describe('save keys', () => {
  it('builds every key under the given namespace', () => {
    expect(saveKeys(SAVE_NAMESPACE)).toEqual({
      main: 'backlabs.half-past-shade/save',
      backup: 'backlabs.half-past-shade/save.bak',
      corrupt: 'backlabs.half-past-shade/save.corrupt',
      probe: 'backlabs.half-past-shade/probe',
    });
    for (const key of Object.values(saveKeys(DEV_SAVE_NAMESPACE))) {
      expect(key.startsWith('backlabs.half-past-shade.dev/')).toBe(true);
    }
  });

  it('clearSave removes only the save documents of its namespace', () => {
    const prod = saveKeys(SAVE_NAMESPACE);
    const dev = saveKeys(DEV_SAVE_NAMESPACE);
    const memory = createMemoryStorageAdapter({
      [dev.main]: 'a',
      [dev.backup]: 'b',
      [dev.corrupt]: 'c',
      [prod.main]: 'keep',
      other: 'keep',
    });
    clearSave(memory, DEV_SAVE_NAMESPACE);
    expect(memory.dump()).toEqual({ [prod.main]: 'keep', other: 'keep' });
  });
});
