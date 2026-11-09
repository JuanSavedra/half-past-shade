// @ts-check
import { SETTINGS } from '../config.js';

/** @import { Settings, VolumeSettings } from '../types.js' */
/** @typedef {Partial<Omit<Settings, 'volumes'>> & { volumes?: Partial<VolumeSettings> }} SettingsPatch */
/** @typedef {(settings: Readonly<Settings>, changed: Array<keyof Settings>) => void} SettingsListener */
/**
 * @typedef {object} SettingsService
 * @property {() => Readonly<Settings>} get
 * @property {(patch: SettingsPatch) => Readonly<Settings>} update
 * @property {(listener: SettingsListener) => () => void} subscribe
 * @property {() => void} flush
 * @property {() => void} dispose
 */

/** @template T @param {T} value @returns {T} */
function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

/**
 * Settings are applied immediately, persisted after quiet time, and flushed before leaving Options.
 * Persistence is injected and must merge into the latest save rather than an earlier profile snapshot.
 * @param {{ initial: Settings, persist: (settings: Readonly<Settings>) => void,
 *   sanitize: (raw: unknown) => Settings, debounceMs?: number,
 *   timers?: { set: (callback: () => void, delay: number) => unknown, clear: (handle: unknown) => void } }} options
 * @returns {SettingsService}
 */
export function createSettingsService({
  initial,
  persist,
  sanitize,
  debounceMs = SETTINGS.commitDebounceMs,
  timers = { set: (callback, delay) => setTimeout(callback, delay), clear: (handle) => clearTimeout(handle) },
}) {
  let current = freeze(sanitize(initial));
  let pending = false;
  let disposed = false;
  /** @type {unknown} */
  let timer = null;
  /** @type {Set<SettingsListener>} */
  const listeners = new Set();

  function clearTimer() {
    if (timer !== null) timers.clear(timer);
    timer = null;
  }
  function flush() {
    if (!pending) return;
    clearTimer();
    pending = false;
    try {
      persist(current);
    } catch (error) {
      console.error(error);
    }
  }

  return {
    get: () => current,
    update(patch) {
      if (disposed) return current;
      const source = patch && typeof patch === 'object' ? patch : {};
      const next = sanitize({ ...current, ...source, volumes: { ...current.volumes, ...source.volumes } });
      // Sanitization recreates nested objects, including bindings. Compare their values to keep no-ops clean.
      const changed = /** @type {Array<keyof Settings>} */ (Object.keys(next)).filter(
        (key) => JSON.stringify(next[key]) !== JSON.stringify(current[key]),
      );
      if (!changed.length) return current;
      current = freeze(next);
      pending = true;
      clearTimer();
      timer = timers.set(flush, debounceMs);
      const snapshot = current;
      for (const listener of [...listeners]) {
        try {
          listener(snapshot, changed);
        } catch (error) {
          console.error(error);
        }
      }
      return current;
    },
    subscribe(listener) {
      if (!disposed) listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    flush,
    dispose() {
      if (disposed) return;
      flush();
      disposed = true;
      listeners.clear();
    },
  };
}

/** @param {Readonly<Settings>} settings @returns {import('../input/bindings.js').InputPrefs} */
export function inputPrefsFromSettings(settings) {
  return { shiftMode: settings.shiftMode === 'toggle' ? 'toggle' : 'hold' };
}
