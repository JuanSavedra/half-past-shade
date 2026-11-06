// @ts-check
// Storage adapters for the local save. This is the only module that touches browser storage, and only through an
// injectable accessor evaluated lazily inside try/catch: reading `localStorage` itself can throw a SecurityError
// (blocked cookies, partitioned iframes). No adapter method ever throws.

/** @import { StorageAdapter, StorageErrorCode, StorageReadResult, StorageWriteResult } from '../types.js' */

/**
 * The subset of the Web Storage API the adapter uses.
 * @typedef {object} WebStorageLike
 * @property {(key: string) => string | null} getItem
 * @property {(key: string, value: string) => void} setItem
 * @property {(key: string) => void} removeItem
 */

export const SAVE_NAMESPACE = 'backlabs.half-past-shade';
// Development builds use their own namespace, so `npm run dev` never touches a production save on localhost.
export const DEV_SAVE_NAMESPACE = 'backlabs.half-past-shade.dev';

/**
 * The single place that builds storage key names. The save version lives inside the document, never in a key.
 * @param {string} namespace
 * @returns {{ main: string, backup: string, corrupt: string, probe: string }}
 */
export function saveKeys(namespace) {
  return {
    main: `${namespace}/save`,
    backup: `${namespace}/save.bak`,
    corrupt: `${namespace}/save.corrupt`,
    probe: `${namespace}/probe`,
  };
}

/**
 * @param {unknown} error
 * @returns {StorageErrorCode}
 */
function classifyStorageError(error) {
  const { name, code } = /** @type {{ name?: unknown, code?: unknown }} */ (
    error !== null && typeof error === 'object' ? error : {}
  );
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22 || code === 1014) {
    return 'quota';
  }
  if (name === 'SecurityError') return 'security';
  if (error instanceof ReferenceError || error instanceof TypeError) return 'unavailable';
  return 'unknown';
}

/** @returns {WebStorageLike | undefined} */
function defaultGetStorage() {
  return /** @type {{ localStorage?: WebStorageLike }} */ (/** @type {unknown} */ (globalThis)).localStorage;
}

/**
 * Adapter over Web Storage. The storage object is never cached: every call re-reads it inside one try.
 * @param {() => WebStorageLike | null | undefined} [getStorage] Defaults to the global localStorage.
 * @returns {StorageAdapter}
 */
export function createWebStorageAdapter(getStorage = defaultGetStorage) {
  return {
    read(key) {
      try {
        const storage = getStorage();
        if (!storage) return { ok: false, error: 'unavailable' };
        return { ok: true, value: storage.getItem(key) };
      } catch (error) {
        return { ok: false, error: classifyStorageError(error) };
      }
    },
    write(key, value) {
      try {
        const storage = getStorage();
        if (!storage) return { ok: false, error: 'unavailable' };
        storage.setItem(key, value);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: classifyStorageError(error) };
      }
    },
    remove(key) {
      try {
        const storage = getStorage();
        if (!storage) return { ok: false, error: 'unavailable' };
        storage.removeItem(key);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: classifyStorageError(error) };
      }
    },
  };
}

/**
 * In-memory adapter: the fallback when the browser refuses storage, and the test double. Never fails.
 * @param {Record<string, string>} [seed]
 * @returns {StorageAdapter & { dump(): Record<string, string> }}
 */
export function createMemoryStorageAdapter(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    /** @returns {StorageReadResult} */
    read: (key) => ({ ok: true, value: map.get(key) ?? null }),
    /** @returns {StorageWriteResult} */
    write(key, value) {
      map.set(key, String(value));
      return { ok: true };
    },
    /** @returns {StorageWriteResult} */
    remove(key) {
      map.delete(key);
      return { ok: true };
    },
    dump: () => Object.fromEntries(map),
  };
}

/**
 * Checks that storage can be read and written by round-tripping a temporary key, then removes it.
 * @param {StorageAdapter} adapter
 * @param {string} probeKey
 * @returns {{ readable: boolean, writable: boolean, error?: StorageErrorCode }}
 */
export function probeStorage(adapter, probeKey) {
  const first = adapter.read(probeKey);
  if (!first.ok) return { readable: false, writable: false, error: first.error };
  const written = adapter.write(probeKey, '1');
  if (!written.ok) return { readable: true, writable: false, error: written.error };
  const check = adapter.read(probeKey);
  if (!check.ok || check.value !== '1') return { readable: true, writable: false, error: 'unknown' };
  adapter.remove(probeKey);
  return { readable: true, writable: true };
}

/**
 * Removes the main, backup, and corrupt documents of a namespace (the development `?resetSave=1` path).
 * @param {StorageAdapter} adapter
 * @param {string} namespace
 */
export function clearSave(adapter, namespace) {
  const keys = saveKeys(namespace);
  for (const key of [keys.main, keys.backup, keys.corrupt]) adapter.remove(key);
}
