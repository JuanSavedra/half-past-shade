// @ts-check
import { NO_PARTS } from '../shadow/query.js';
import { createMechanismRegistry } from '../mechanisms/registry.js';

/** @import { Collider, MechanismChange, MechanismData, MechanismFrame, MechanismPush, MechanismRegistry, MechanismState, MechanismSystem, Part } from '../types.js' */

/** @type {readonly Collider[]} */
const NO_COLLIDERS = Object.freeze([]);
/** @type {Readonly<Record<string, MechanismState>>} */
const NO_STATES = Object.freeze({});

/** @param {MechanismState | undefined} a @param {MechanismState | undefined} b */
function sameState(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => key in b && a[key] === b[key]);
}

/**
 * Per-stage mechanism evaluation: the frame is a pure function of the unwrapped stage hour.
 * @param {{ specs: readonly MechanismData[], registry: MechanismRegistry, staticColliders: readonly Collider[] }} options
 * @returns {MechanismSystem}
 */
export function createMechanismSystem({ specs, registry, staticColliders }) {
  const entries = specs.map((spec) => {
    const definition = registry.get(spec.type);
    if (!definition) throw new Error(`Mechanism "${spec.id}" has unregistered type "${spec.type}"`);
    return { spec, definition };
  });

  /** @type {MechanismSystem['frameAt']} */
  function frameAt(hour, previous) {
    if (previous && previous.hour === hour) return previous;
    if (entries.length === 0) {
      return { hour, parts: NO_PARTS, colliders: NO_COLLIDERS, solidColliders: staticColliders, states: NO_STATES };
    }
    /** @type {Part[]} */
    const parts = [];
    /** @type {Collider[]} */
    const colliders = [];
    /** @type {Record<string, MechanismState>} */
    const states = {};
    for (const { spec, definition } of entries) {
      const output = definition.evaluate(spec, hour);
      parts.push(...output.parts);
      colliders.push(...output.colliders);
      states[spec.id] = output.state;
    }
    return {
      hour,
      parts: parts.length ? parts : NO_PARTS,
      colliders,
      solidColliders: colliders.length ? [...staticColliders, ...colliders] : staticColliders,
      states: Object.freeze(states),
    };
  }

  /** @type {MechanismSystem['changes']} */
  function changes(previous, next) {
    /** @type {MechanismChange[]} */
    const changed = [];
    for (const { spec } of entries) {
      const before = previous.states[spec.id];
      const after = next.states[spec.id];
      if (!sameState(before, after)) {
        changed.push({ mechanismId: spec.id, mechanismType: spec.type, state: after, previous: before });
      }
    }
    return changed;
  }

  /** @type {MechanismSystem['resolvePlayer']} */
  function resolvePlayer(player, prevHour, hour, frame, bounds, playerRadius) {
    /** @type {MechanismPush[]} */
    const pushes = [];
    if (prevHour === hour) return { player, pushes };
    const context = { colliders: frame.solidColliders, bounds, playerRadius };
    let current = player;
    for (const { spec, definition } of entries) {
      if (!definition.resolvePlayer) continue;
      const target = definition.resolvePlayer(spec, { x: current.x, y: current.y }, prevHour, hour, context);
      if (!target || (target.x === current.x && target.y === current.y)) continue;
      if (!Number.isFinite(target.x) || !Number.isFinite(target.y)) {
        throw new Error(`Mechanism "${spec.id}" resolved the player to a non-finite position`);
      }
      const from = { x: current.x, y: current.y };
      const to = { x: target.x, y: target.y };
      pushes.push({ mechanismId: spec.id, from, to });
      current = { ...current, ...to };
    }
    return { player: current, pushes };
  }

  return { specs, frameAt, resolvePlayer, changes };
}

/** System without mechanisms, for hand-written test worlds. Its solidColliders are not the world colliders. */
export const NO_MECHANISMS = createMechanismSystem({
  specs: [],
  registry: createMechanismRegistry([]),
  staticColliders: NO_COLLIDERS,
});
