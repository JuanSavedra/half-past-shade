// @ts-check
// Save document schema v1: envelope constants, defaults, sanitization, and sequential migrations.
// Sanitization never throws and always returns a valid SaveData. Output objects are built field by field and
// dynamic keys must match a pattern, so `__proto__` and other unexpected keys are never copied.
import { SETTINGS_DEFAULTS } from '../config.js';
import { resolveLocale } from '../i18n.js';
import { BINDING_ACTIONS, DEFAULT_INPUT_PREFS } from '../input/bindings.js';

/** @import { Profile, SaveData, Settings, SlotIndex, StageRecord } from '../types.js' */
/** @import { Binding, BindingAction } from '../input/bindings.js' */

export const SAVE_SCHEMA = 'half-past-shade.save';
// Any incompatible format change (renaming, removing, retyping, or redefining a field) increments SAVE_VERSION and
// adds MIGRATIONS[previous] with a test. New flags or new stage ids never need a migration.
export const SAVE_VERSION = 1;
export const SLOT_COUNT = 3;
export const DEFAULT_PROFILE_NAME_PREFIX = 'Shade';
export const PROFILE_NAME_MAX_LENGTH = 16;
export const STAGE_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const STAGE_ID_MAX_LENGTH = 64;
export const MAX_STAGE_RECORDS = 64;
export const FLAG_NAME_PATTERN = /^[a-z][a-zA-Z0-9]{0,31}$/;
export const MAX_FLAGS = 32;
export const MAX_BINDINGS_PER_ACTION = 8;
const TIMESTAMP_MAX_LENGTH = 40;
const INVISIBLE_CHARACTERS = /[\p{Cc}‎‏‪-‮⁦-⁩]/gu;

/**
 * @typedef {Readonly<Record<number, (raw: Record<string, unknown>) => Record<string, unknown>>>} SaveMigrations
 */

/**
 * Migration n upgrades a raw document from version n to n + 1. Empty in v1.
 * @type {SaveMigrations}
 */
export const MIGRATIONS = Object.freeze({});

/**
 * @template T
 * @param {T} value
 * @returns {T}
 */
function deepFreeze(value) {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) deepFreeze(/** @type {Record<string, unknown>} */ (value)[key]);
    Object.freeze(value);
  }
  return value;
}

/** @type {Readonly<Settings>} */
export const DEFAULT_SETTINGS = deepFreeze({
  locale: resolveLocale(SETTINGS_DEFAULTS.locale),
  shiftMode: DEFAULT_INPUT_PREFS.shiftMode,
  volumes: { ...SETTINGS_DEFAULTS.volumes },
  highContrast: SETTINGS_DEFAULTS.highContrast,
  crt: SETTINGS_DEFAULTS.crt,
  hintNotice: SETTINGS_DEFAULTS.hintNotice,
  bindings: {},
});

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>} True for non-null, non-array objects.
 */
export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * @param {unknown} slot
 * @returns {slot is SlotIndex}
 */
export function isSlotIndex(slot) {
  return Number.isInteger(slot) && /** @type {number} */ (slot) >= 0 && /** @type {number} */ (slot) < SLOT_COUNT;
}

/**
 * @param {unknown} id
 * @returns {id is string}
 */
export function isValidStageId(id) {
  return typeof id === 'string' && id.length <= STAGE_ID_MAX_LENGTH && STAGE_ID_PATTERN.test(id);
}

/**
 * @param {unknown} flag
 * @returns {flag is string}
 */
export function isValidFlagName(flag) {
  return typeof flag === 'string' && FLAG_NAME_PATTERN.test(flag);
}

/**
 * @param {number} slot
 * @returns {string} 'Shade 1' | 'Shade 2' | 'Shade 3'
 */
export function defaultProfileName(slot) {
  return `${DEFAULT_PROFILE_NAME_PREFIX} ${slot + 1}`;
}

/**
 * NFC, control and bidirectional formatting characters removed, whitespace collapsed and trimmed; not truncated.
 * @param {string} name
 * @returns {string}
 */
function cleanProfileName(name) {
  return name.normalize('NFC').replace(INVISIBLE_CHARACTERS, '').replace(/\s+/g, ' ').trim();
}

/**
 * Name-field check for the profile creation screen: any string whose cleaned text fits the length limit.
 * The empty name is valid, because the slot's default name is applied when the profile is created.
 * @param {unknown} name
 * @returns {boolean}
 */
export function isValidProfileName(name) {
  return typeof name === 'string' && Array.from(cleanProfileName(name)).length <= PROFILE_NAME_MAX_LENGTH;
}

/**
 * Never escapes HTML: anything that displays a name must use textContent.
 * @param {unknown} name
 * @param {string} [fallback] The slot default from defaultProfileName; 'Shade 1' when missing.
 * @returns {string} Always 1..16 code points; empty or non-string input yields the fallback.
 */
export function sanitizeProfileName(name, fallback) {
  const safeFallback = typeof fallback === 'string' && fallback.length > 0 ? fallback : defaultProfileName(0);
  if (typeof name !== 'string') return safeFallback;
  const text = Array.from(cleanProfileName(name)).slice(0, PROFILE_NAME_MAX_LENGTH).join('').trim();
  return text.length > 0 ? text : safeFallback;
}

/**
 * @param {unknown} value
 * @returns {value is string}
 */
function isTimestamp(value) {
  return typeof value === 'string' && value.length <= TIMESTAMP_MAX_LENGTH && Number.isFinite(Date.parse(value));
}

/**
 * @param {unknown} raw
 * @returns {Record<string, StageRecord>}
 */
function sanitizeStages(raw) {
  /** @type {Record<string, StageRecord>} */
  const stages = {};
  if (!isPlainObject(raw)) return stages;
  let count = 0;
  for (const id of Object.keys(raw)) {
    if (count >= MAX_STAGE_RECORDS) break;
    const entry = raw[id];
    if (!isValidStageId(id) || !isPlainObject(entry)) continue;
    stages[id] = {
      completed: entry.completed === true,
      firstCompletedAt: isTimestamp(entry.firstCompletedAt) ? entry.firstCompletedAt : null,
    };
    count += 1;
  }
  return stages;
}

/**
 * @param {unknown} raw
 * @returns {Record<string, boolean>}
 */
function sanitizeFlags(raw) {
  /** @type {Record<string, boolean>} */
  const flags = {};
  if (!isPlainObject(raw)) return flags;
  let count = 0;
  for (const name of Object.keys(raw)) {
    if (count >= MAX_FLAGS) break;
    const value = raw[name];
    if (!isValidFlagName(name) || typeof value !== 'boolean') continue;
    flags[name] = value;
    count += 1;
  }
  return flags;
}

/**
 * @param {Record<string, unknown>} raw
 * @param {number} slot
 * @param {string} now
 * @returns {Profile}
 */
function sanitizeProfile(raw, slot, now) {
  const createdAt = isTimestamp(raw.createdAt) ? raw.createdAt : now;
  return {
    name: sanitizeProfileName(raw.name, defaultProfileName(slot)),
    createdAt,
    updatedAt: isTimestamp(raw.updatedAt) ? raw.updatedAt : createdAt,
    lastPlayedAt: isTimestamp(raw.lastPlayedAt) ? raw.lastPlayedAt : createdAt,
    lastStageId: isValidStageId(raw.lastStageId) ? raw.lastStageId : null,
    stages: sanitizeStages(raw.stages),
    flags: sanitizeFlags(raw.flags),
  };
}

/**
 * @param {unknown} value
 * @param {number} max
 * @returns {value is number}
 */
function isIntegerIn(value, max) {
  return Number.isInteger(value) && /** @type {number} */ (value) >= 0 && /** @type {number} */ (value) <= max;
}

/**
 * @param {unknown} raw
 * @returns {Binding | null} A field-by-field copy, or null when malformed.
 */
function sanitizeSavedBinding(raw) {
  if (!isPlainObject(raw)) return null;
  if (raw.device === 'keyboard') {
    const { code } = raw;
    return typeof code === 'string' && code.length >= 1 && code.length <= 32 ? { device: 'keyboard', code } : null;
  }
  if (raw.device !== 'gamepad') return null;
  if ('button' in raw) return isIntegerIn(raw.button, 31) ? { device: 'gamepad', button: raw.button } : null;
  const { axis, direction } = raw;
  if (isIntegerIn(axis, 7) && (direction === -1 || direction === 1)) return { device: 'gamepad', axis, direction };
  return null;
}

/**
 * @param {unknown} raw
 * @returns {Settings['bindings']}
 */
function sanitizeBindings(raw) {
  /** @type {Partial<Record<BindingAction, Binding[]>>} */
  const bindings = {};
  if (!isPlainObject(raw)) return bindings;
  for (const action of BINDING_ACTIONS) {
    const list = Object.hasOwn(raw, action) ? raw[action] : undefined;
    if (!Array.isArray(list)) continue;
    // An empty array stays: an action without bindings is a valid player choice.
    bindings[action] = list
      .map(sanitizeSavedBinding)
      .filter((binding) => binding !== null)
      .slice(0, MAX_BINDINGS_PER_ACTION);
  }
  return bindings;
}

/**
 * @param {unknown} raw
 * @returns {Settings} Defaults with every valid value from raw copied over.
 */
export function sanitizeSettings(raw) {
  const source = isPlainObject(raw) ? raw : {};
  const rawVolumes = isPlainObject(source.volumes) ? source.volumes : {};
  const volumes = { ...DEFAULT_SETTINGS.volumes };
  for (const key of /** @type {(keyof Settings['volumes'])[]} */ (Object.keys(volumes))) {
    const value = rawVolumes[key];
    if (typeof value === 'number' && Number.isFinite(value)) volumes[key] = Math.min(1, Math.max(0, value));
  }
  return {
    locale: resolveLocale(source.locale),
    shiftMode:
      source.shiftMode === 'hold' || source.shiftMode === 'toggle' ? source.shiftMode : DEFAULT_SETTINGS.shiftMode,
    volumes,
    highContrast: typeof source.highContrast === 'boolean' ? source.highContrast : DEFAULT_SETTINGS.highContrast,
    crt: source.crt === true || source.crt === false ? source.crt : null,
    hintNotice: typeof source.hintNotice === 'boolean' ? source.hintNotice : DEFAULT_SETTINGS.hintNotice,
    bindings: sanitizeBindings(source.bindings),
  };
}

/**
 * @param {string} _now ISO timestamp; unused in v1 (a new save has no profiles to date).
 * @returns {SaveData}
 */
export function createDefaultSave(_now) {
  return {
    schema: SAVE_SCHEMA,
    version: SAVE_VERSION,
    activeSlot: null,
    slots: [null, null, null],
    settings: sanitizeSettings(DEFAULT_SETTINGS),
  };
}

/**
 * @param {number} slot
 * @param {unknown} name Empty or invalid yields the slot default.
 * @param {string} now ISO timestamp.
 * @returns {Profile}
 */
export function createDefaultProfile(slot, name, now) {
  return {
    name: sanitizeProfileName(name, defaultProfileName(slot)),
    createdAt: now,
    updatedAt: now,
    lastPlayedAt: now,
    lastStageId: null,
    stages: {},
    flags: {},
  };
}

/**
 * @param {unknown} raw A document already migrated to SAVE_VERSION.
 * @param {string} now ISO timestamp used for missing or invalid creation times.
 * @returns {SaveData}
 */
export function sanitizeSave(raw, now) {
  const source = isPlainObject(raw) ? raw : {};
  const rawSlots = Array.isArray(source.slots) ? source.slots : [];
  /** @type {(Profile | null)[]} */
  const slots = [];
  for (let slot = 0; slot < SLOT_COUNT; slot += 1) {
    const entry = rawSlots[slot];
    slots.push(isPlainObject(entry) ? sanitizeProfile(entry, slot, now) : null);
  }
  const { activeSlot } = source;
  return {
    schema: SAVE_SCHEMA,
    version: SAVE_VERSION,
    activeSlot: isSlotIndex(activeSlot) && slots[activeSlot] !== null ? activeSlot : null,
    slots,
    settings: sanitizeSettings(source.settings),
  };
}

/**
 * @typedef {{ ok: true, value: Record<string, unknown>, migrated: boolean }
 *   | { ok: false, reason: 'foreign-schema' | 'bad-version' | 'newer-version' | 'missing-migration'
 *     | 'migration-failed' }} MigrateResult
 */

/**
 * Upgrades a parsed document step by step to the target version. Never mutates raw.
 * @param {unknown} raw Parsed JSON.
 * @param {{ migrations?: SaveMigrations,
 *   targetVersion?: number }} [options] Injectable for tests.
 * @returns {MigrateResult}
 */
export function migrateSave(raw, { migrations = MIGRATIONS, targetVersion = SAVE_VERSION } = {}) {
  if (!isPlainObject(raw) || raw.schema !== SAVE_SCHEMA) return { ok: false, reason: 'foreign-schema' };
  const { version } = raw;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, reason: 'bad-version' };
  }
  if (version > targetVersion) return { ok: false, reason: 'newer-version' };
  /** @type {Record<string, unknown>} */
  let doc = structuredClone(raw);
  for (let current = version; current < targetVersion; current += 1) {
    const migration = Object.hasOwn(migrations, current) ? migrations[current] : undefined;
    if (typeof migration !== 'function') return { ok: false, reason: 'missing-migration' };
    try {
      const next = migration(doc);
      if (!isPlainObject(next)) return { ok: false, reason: 'migration-failed' };
      doc = { ...next, version: current + 1 };
    } catch {
      return { ok: false, reason: 'migration-failed' };
    }
  }
  return { ok: true, value: doc, migrated: version < targetVersion };
}
