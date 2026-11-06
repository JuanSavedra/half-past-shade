// @ts-check
// Save store: loads, holds, and writes the single save document through a StorageAdapter. Never throws on storage
// failures: unreadable storage falls back to memory, a failed write switches to memory for the rest of the session,
// and a document from a newer game version is read-only (no key is ever written). It emits no events and schedules
// nothing: consumers call update/commit at the moments their features define, never every frame.
import { createMemoryStorageAdapter, probeStorage, saveKeys, SAVE_NAMESPACE } from './storage.js';
import { SAVE_VERSION, createDefaultSave, migrateSave, sanitizeSave } from './schema.js';

/** @import { SaveMigrations } from './schema.js' */
/** @import { SaveCommitResult, SaveData, SaveLoadResult, SaveStatus, SaveStore, StorageAdapter } from '../types.js' */

const CORRUPT_MAX_LENGTH = 65536;

/**
 * @param {string} text
 * @returns {{ ok: true, value: unknown } | { ok: false }}
 */
function parseJson(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

/**
 * @param {{ adapter: StorageAdapter, namespace?: string, now?: () => string,
 *   migrations?: SaveMigrations, targetVersion?: number }} options
 *   namespace defaults to SAVE_NAMESPACE; now defaults to the system clock as an ISO string. migrations and
 *   targetVersion default to the schema's and exist only so tests can exercise a migration.
 * @returns {SaveStore}
 */
export function createSaveStore({
  adapter,
  namespace = SAVE_NAMESPACE,
  now = () => new Date().toISOString(),
  migrations,
  targetVersion,
}) {
  const keys = saveKeys(namespace);
  /** @param {unknown} raw */
  const migrate = (raw) => migrateSave(raw, { migrations, targetVersion });

  /**
   * @param {string | null} text
   * @returns {boolean} True when text parses and migrates to the current version.
   */
  function isValidDocument(text) {
    if (text === null) return false;
    const parsed = parseJson(text);
    return parsed.ok && migrate(parsed.value).ok;
  }

  let effective = adapter;
  /** @type {SaveData} */
  let save = createDefaultSave(now());
  /** @type {SaveStatus} */
  let status = 'fresh';
  let persistent = false;
  let dirty = false;

  /** @returns {SaveData | null} The backup, sanitized, when it parses and migrates. */
  function readBackup() {
    const backup = effective.read(keys.backup);
    if (!backup.ok || backup.value === null) return null;
    const parsed = parseJson(backup.value);
    if (!parsed.ok) return null;
    const migrated = migrate(parsed.value);
    return migrated.ok ? sanitizeSave(migrated.value, now()) : null;
  }

  /**
   * @param {SaveStatus} fallbackStatus Used when no backup is usable.
   */
  function useBackupOr(fallbackStatus) {
    const backup = readBackup();
    save = backup ?? createDefaultSave(now());
    status = backup ? 'recovered-backup' : fallbackStatus;
  }

  /** @returns {SaveLoadResult} */
  function load() {
    effective = adapter;
    dirty = false;
    const probe = probeStorage(effective, keys.probe);
    if (!probe.readable) {
      effective = createMemoryStorageAdapter();
      save = createDefaultSave(now());
      status = 'memory-only';
      persistent = false;
      return { save, status, persistent };
    }
    const main = effective.read(keys.main);
    const text = main.ok ? main.value : null;
    if (text === null) {
      useBackupOr('fresh');
    } else {
      const parsed = parseJson(text);
      const migrated = parsed.ok ? migrate(parsed.value) : null;
      if (parsed.ok && migrated?.ok) {
        save = sanitizeSave(migrated.value, now());
        status = migrated.migrated ? 'migrated' : 'loaded';
      } else if (parsed.ok && migrated?.ok === false && migrated.reason === 'newer-version') {
        // Best-effort read of the known fields; nothing is ever written in this state.
        const raw = /** @type {Record<string, unknown>} */ (parsed.value);
        save = sanitizeSave({ ...raw, version: SAVE_VERSION }, now());
        status = 'newer-version';
        persistent = false;
        return { save, status, persistent };
      } else {
        if (text.length <= CORRUPT_MAX_LENGTH) effective.write(keys.corrupt, text);
        useBackupOr('corrupt-reset');
      }
    }
    if (!probe.writable) {
      status = 'memory-only';
      persistent = false;
    } else {
      persistent = true;
    }
    return { save, status, persistent };
  }

  /** @returns {SaveCommitResult} */
  function commit() {
    if (!persistent) return { ok: false, reason: 'not-persistent' };
    const json = JSON.stringify(save);
    const previous = effective.read(keys.main);
    // Only a valid main document ever becomes the backup; a failed backup write does not block the main write.
    if (previous.ok && isValidDocument(previous.value)) {
      effective.write(keys.backup, /** @type {string} */ (previous.value));
    }
    const written = effective.write(keys.main, json);
    if (written.ok) {
      dirty = false;
      return { ok: true };
    }
    // No retries for the rest of the session; the next boot tries again.
    persistent = false;
    status = 'memory-only';
    return { ok: false, reason: written.error };
  }

  return {
    load,
    get: () => save,
    get status() {
      return status;
    },
    get persistent() {
      return persistent;
    },
    get dirty() {
      return dirty;
    },
    now: () => now(),
    update(reducer) {
      const next = reducer(save, now());
      if (next !== save) {
        save = next;
        dirty = true;
      }
      return save;
    },
    commit,
    commitIfDirty: () => (dirty ? commit() : { ok: true }),
  };
}
