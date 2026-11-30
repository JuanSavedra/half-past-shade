// @ts-check
// Clock-driven mechanism types. Every other file in this folder (subfolders excluded) default-exports
// one MechanismType whose `type` equals its file name; see docs/level-authoring.md for the contract.

/** @import { CollectedMark, KitPiece, Level, LevelIssue, MechanismData, MechanismOutput, MechanismRegistry, MechanismType, TimeWindow } from '../types.js' */

const OPTIONAL_HOOKS = /** @type {const} */ (['resolvePlayer', 'marks', 'pushProbes', 'prepare']);

/** @param {unknown} value @returns {value is Record<string, any>} */
const isPlainObject = (value) =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.getPrototypeOf(value) === Object.prototype;

/** @param {unknown} value */
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/**
 * Builds a registry from type definitions. Throws for malformed definitions (programming errors, not level data).
 * @param {readonly MechanismType[]} definitions
 * @returns {MechanismRegistry}
 */
export function createMechanismRegistry(definitions) {
  /** @type {Map<string, MechanismType>} */
  const byType = new Map();
  for (const definition of definitions) {
    const type = definition?.type;
    if (typeof type !== 'string' || type === '') {
      throw new Error(`Mechanism type must be a non-empty string (got ${JSON.stringify(type)})`);
    }
    if (byType.has(type)) throw new Error(`Mechanism type "${type}" is registered twice`);
    for (const hook of ['validate', 'evaluate']) {
      if (typeof (/** @type {any} */ (definition)[hook]) !== 'function') {
        throw new Error(`Mechanism type "${type}" must define ${hook}()`);
      }
    }
    for (const hook of OPTIONAL_HOOKS) {
      const value = definition[hook];
      if (value !== undefined && typeof value !== 'function') {
        throw new Error(`Mechanism type "${type}": ${hook} must be a function when present`);
      }
    }
    byType.set(type, definition);
  }
  const sorted = [...byType.keys()].sort();
  return Object.freeze({
    get: (/** @type {string} */ type) => byType.get(type),
    has: (/** @type {string} */ type) => byType.has(type),
    types: () => [...sorted],
  });
}

/**
 * @param {Record<string, unknown>} modules Result of import.meta.glob(..., { eager: true }).
 * @returns {MechanismRegistry}
 */
export function registryFromGlob(modules) {
  const definitions = Object.entries(modules).map(([path, module]) => {
    const stem = path.slice(path.lastIndexOf('/') + 1).replace(/\.js$/, '');
    const definition = /** @type {{ default?: MechanismType }} */ (module)?.default;
    if (!definition) throw new Error(`Mechanism module ${path} has no default export`);
    if (definition.type !== stem) {
      throw new Error(`Mechanism module ${path} declares type ${JSON.stringify(definition.type)}; expected "${stem}"`);
    }
    return definition;
  });
  return createMechanismRegistry(definitions);
}

export const mechanismRegistry = registryFromGlob(import.meta.glob(['./*.js', '!./registry.js'], { eager: true }));

/**
 * Specs as evaluated: each spec is replaced by its type's prepare(spec, level) result when the type defines one, so
 * evaluate can use level geometry it does not receive. Originals are never mutated. Call only on a validated level.
 * @param {readonly MechanismData[]} specs compiled.mechanisms.
 * @param {Level} level
 * @param {MechanismRegistry} [registry]
 * @returns {MechanismData[]}
 */
export function prepareMechanisms(specs, level, registry = mechanismRegistry) {
  return specs.map((spec) => registry.get(spec.type)?.prepare?.(spec, level) ?? spec);
}

/**
 * Type-specific validation of level.mechanisms. List shape, ids and non-finite numbers are checked by validateLevel.
 * Never throws.
 * @param {unknown} level
 * @param {MechanismRegistry} [registry]
 * @param {{ kit?: Readonly<Record<string, KitPiece>> }} [options] Structure kit the level compiles with.
 * @returns {LevelIssue[]}
 */
export function validateMechanisms(level, registry = mechanismRegistry, { kit } = {}) {
  /** @type {LevelIssue[]} */
  const issues = [];
  const specs = isPlainObject(level) ? level.mechanisms : undefined;
  if (!Array.isArray(specs)) return issues;
  const known = registry.types();

  specs.forEach((spec, index) => {
    if (!isPlainObject(spec)) return;
    const path = `mechanisms[${index}]`;
    const label = typeof spec.id === 'string' ? JSON.stringify(spec.id) : '(missing id)';
    const definition = typeof spec.type === 'string' ? registry.get(spec.type) : undefined;
    if (!definition) {
      const list = known.length ? `known: ${known.join(', ')}` : 'no mechanism types are registered';
      issues.push({
        path: `${path}.type`,
        message: `${label}: unknown mechanism type ${JSON.stringify(spec.type) ?? String(spec.type)} (${list})`,
      });
      return;
    }
    /** @type {unknown} */
    let messages;
    try {
      messages = definition.validate(spec, level, { registry, kit });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      issues.push({ path, message: `${label}: validator threw: ${reason}` });
      return;
    }
    if (!Array.isArray(messages) || messages.some((message) => typeof message !== 'string')) {
      issues.push({ path, message: `${label}: validator must return an array of strings` });
      return;
    }
    for (const message of messages) issues.push({ path, message: `${label}: ${message}` });
  });
  return issues;
}

/**
 * Dial rim marks of every mechanism inside the time window (inclusive), sorted by hour then mechanism id.
 * @param {readonly Record<string, any>[]} specs Validated mechanism specs.
 * @param {TimeWindow} time
 * @param {MechanismRegistry} [registry]
 * @returns {CollectedMark[]}
 */
export function collectMarks(specs, time, registry = mechanismRegistry) {
  /** @type {CollectedMark[]} */
  const marks = [];
  for (const spec of specs) {
    const definition = registry.get(spec.type);
    if (!definition?.marks) continue;
    for (const mark of definition.marks(spec)) {
      if (!isFiniteNumber(mark.hour) || mark.hour < time.min || mark.hour > time.max) continue;
      marks.push({ hour: mark.hour, kind: mark.kind, mechanismId: spec.id, mechanismType: spec.type });
    }
  }
  return marks.sort(
    (a, b) => a.hour - b.hour || (a.mechanismId < b.mechanismId ? -1 : a.mechanismId > b.mechanismId ? 1 : 0),
  );
}

/**
 * Throws a descriptive Error when an evaluate() result breaks the MechanismOutput format. Used by tests only.
 * @param {unknown} output
 * @param {{ id: string }} spec
 */
export function assertMechanismOutput(output, spec) {
  /** @param {string} message @returns {never} */
  const fail = (message) => {
    throw new Error(`Mechanism "${spec.id}": ${message}`);
  };
  if (!isPlainObject(output)) fail('output must be an object');
  const { parts, colliders, state } = /** @type {MechanismOutput} */ (output);
  if (!Array.isArray(parts)) fail('parts must be an array');
  if (!Array.isArray(colliders)) fail('colliders must be an array');
  if (!isPlainObject(state)) fail('state must be a plain object');
  for (const [key, value] of Object.entries(state)) {
    if (value !== null && !['number', 'string', 'boolean'].includes(typeof value)) {
      fail(`state.${key} must be a primitive`);
    }
  }
  parts.forEach((part, index) => {
    const label = `parts[${index}]`;
    for (const key of ['x', 'y', 'w', 'd', 'z0', 'z1']) {
      if (!isFiniteNumber(/** @type {any} */ (part)[key])) fail(`${label}.${key} must be a finite number`);
    }
    if (part.w <= 0 || part.d <= 0) fail(`${label} must have w > 0 and d > 0`);
    if (part.z0 < 0 || part.z1 < part.z0) fail(`${label} must have 0 <= z0 <= z1`);
    if (part.structureId !== spec.id) fail(`${label}.structureId must be "${spec.id}"`);
    for (const vertex of part.vertices ?? []) {
      if (![vertex.x, vertex.y, vertex.z].every(isFiniteNumber) || vertex.z < 0) {
        fail(`${label} has a vertex with a non-finite coordinate or z < 0`);
      }
    }
  });
  colliders.forEach((collider, index) => {
    const label = `colliders[${index}]`;
    for (const key of ['x', 'y', 'w', 'd']) {
      if (!isFiniteNumber(/** @type {any} */ (collider)[key])) fail(`${label}.${key} must be a finite number`);
    }
    if (collider.w <= 0 || collider.d <= 0) fail(`${label} must have w > 0 and d > 0`);
  });
}
