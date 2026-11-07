// @ts-check
// Portcullis gate: closed outside [openFrom, openTo), when its bars cast a lattice shadow and its footprint is
// solid. Closing on the creature (advancing or rewinding) always pushes it to the declared `pushTo` side.
import { GATE, PLAYER } from '../config.js';
import { compileLevel } from '../level/compile.js';
import { clockHour, getClockMaxStep, resolveTimeWindow } from '../time/clock.js';

/** @import { Bounds, Collider, GateDef, GateState, KitPiece, MechanismMark, MechanismOutput, MechanismRegistry, Part, Point2 } from '../types.js' */

/**
 * @typedef {object} GateValidationContext
 * @property {Bounds} bounds
 * @property {readonly number[]} hours Every clock tick hour of the window.
 * @property {number} radius Creature radius.
 * @property {(hour: number, excludeId: string) => readonly Collider[]} collidersAt Static plus other mechanisms' colliders.
 */

const KEYS = ['id', 'type', 'x', 'y', 'w', 'd', 'h', 'openFrom', 'openTo', 'pushTo', 'bars', 'rewindPrompt'];
const PUSH_DIRECTIONS = ['+x', '-x', '+y', '-y'];
const MAX_HOUR = 48;

/** @param {unknown} value @returns {value is number} */
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** @param {number} value @param {number} min @param {number} max */
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** @param {number} value */
const formatNumber = (value) => String(Number(value.toFixed(3)));

/** Derived geometry shared by every export; recomputed per call so the module keeps no state. */
function describeGate(/** @type {GateDef} */ def) {
  const lengthAxis = /** @type {'x' | 'y'} */ (def.d >= def.w ? 'y' : 'x');
  const normalAxis = /** @type {'x' | 'y'} */ (lengthAxis === 'y' ? 'x' : 'y');
  const length = Math.max(def.w, def.d);
  const thickness = Math.min(def.w, def.d);
  return {
    lengthAxis,
    normalAxis,
    length,
    thickness,
    barCount: def.bars ?? Math.max(2, Math.round(length / GATE.barSpacing) + 1),
    pushSign: def.pushTo[0] === '+' ? 1 : -1,
    lateralCenter: def[lengthAxis],
    normalCenter: def[normalAxis],
  };
}

/** @typedef {ReturnType<typeof describeGate>} GateGeometry */

/** @param {GateGeometry} gate @param {number} lateral @param {number} normal @returns {Point2} */
const pointAt = (gate, lateral, normal) =>
  gate.lengthAxis === 'y' ? { x: normal, y: lateral } : { x: lateral, y: normal };

/** Circle-rectangle overlap with the moveCircle convention: touching is not overlapping. */
function overlapsRect(/** @type {Point2} */ point, /** @type {Collider} */ rect, /** @type {number} */ radius) {
  const dx = Math.max(0, Math.abs(point.x - rect.x) - rect.w / 2);
  const dy = Math.max(0, Math.abs(point.y - rect.y) - rect.d / 2);
  return Math.hypot(dx, dy) < radius;
}

/** @param {Point2} point @param {Bounds} bounds @param {number} radius */
const fitsBounds = (point, bounds, radius) =>
  point.x >= bounds.minX + radius &&
  point.x <= bounds.maxX - radius &&
  point.y >= bounds.minY + radius &&
  point.y <= bounds.maxY - radius;

/** The single push-target rule shared by resolveGatePlayer, gatePushProbes and the free-side validation. */
function pushTarget(/** @type {GateGeometry} */ gate, /** @type {number} */ lateral, /** @type {number} */ radius) {
  const normal = gate.normalCenter + gate.pushSign * (gate.thickness / 2 + radius + GATE.pushClearance);
  return pointAt(gate, lateral, normal);
}

/**
 * Evenly spaced samples from lo to hi, never farther apart than `step`; endpoints optional.
 * @param {number} lo @param {number} hi @param {number} step @param {boolean} inclusive
 */
function samples(lo, hi, step, inclusive) {
  const count = Math.max(1, Math.ceil((hi - lo) / step - 1e-9));
  const values = [];
  for (let index = inclusive ? 0 : 1; index <= (inclusive ? count : count - 1); index++) {
    values.push(lo + ((hi - lo) * index) / count);
  }
  return values;
}

/**
 * Every creature center that can overlap the gate, by lateral coordinate; normals run from the gate plane outward.
 * @param {GateGeometry} gate @param {number} radius
 * @returns {{ lateral: number, origins: Point2[] }[]}
 */
function originRows(gate, radius) {
  const reach = gate.thickness / 2 + radius;
  const normals = samples(gate.normalCenter - reach, gate.normalCenter + reach, GATE.validationStep, false).sort(
    (a, b) => Math.abs(a - gate.normalCenter) - Math.abs(b - gate.normalCenter) || a - b,
  );
  const half = gate.length / 2 + radius;
  return samples(gate.lateralCenter - half, gate.lateralCenter + half, GATE.validationStep, true).map((lateral) => ({
    lateral,
    origins: normals.map((normal) => pointAt(gate, lateral, normal)),
  }));
}

/** @param {GateDef} def @returns {Collider} */
const footprintOf = (def) => ({ x: def.x, y: def.y, w: def.w, d: def.d });

/**
 * @param {GateDef} def
 * @param {number} hour Unwrapped stage hour.
 */
export function isGateOpen(def, hour) {
  return def.openFrom <= hour && hour < def.openTo;
}

/**
 * Cosmetic bar lift in [0, 1]: 1 while open, ramping only inside the closed period so partly raised bars
 * always still collide.
 * @param {GateDef} def @param {number} hour
 */
export function gateLift(def, hour) {
  if (isGateOpen(def, hour)) return 1;
  const rise = hour < def.openFrom ? clamp((hour - (def.openFrom - GATE.viewRiseHours)) / GATE.viewRiseHours, 0, 1) : 0;
  const drop = hour >= def.openTo ? clamp(1 - (hour - def.openTo) / GATE.viewDropHours, 0, 1) : 0;
  return Math.max(rise, drop);
}

/**
 * Open: nothing. Closed: one full-footprint collider plus non-collidable bar and rail occluders.
 * @param {GateDef} def @param {number} hour
 * @returns {MechanismOutput & { state: GateState }}
 */
export function resolveGate(def, hour) {
  const state = { open: isGateOpen(def, hour), lift: gateLift(def, hour) };
  if (state.open) return { parts: [], colliders: [], state };
  const gate = describeGate(def);
  const { id, h } = def;
  const start = gate.lateralCenter - gate.length / 2;
  const spacing = (gate.length - GATE.barWidth) / (gate.barCount - 1);
  /** @param {string} role @param {number} lateral @param {number} size @param {number} z0 @param {number} z1 @returns {Part} */
  const prism = (role, lateral, size, z0, z1) => {
    const center = pointAt(gate, lateral, gate.normalCenter);
    const along = gate.lengthAxis === 'y';
    return {
      structureId: id,
      role,
      x: center.x,
      y: center.y,
      w: along ? gate.thickness : size,
      d: along ? size : gate.thickness,
      z0,
      z1,
      appearance: 'metal',
      collidable: false,
    };
  };
  /** @type {Part[]} */
  const parts = [];
  for (let index = 0; index < gate.barCount; index++) {
    parts.push(prism('gate-bar', start + GATE.barWidth / 2 + index * spacing, GATE.barWidth, 0, h));
  }
  for (const fraction of GATE.railHeights) {
    const middle = fraction * h;
    const half = GATE.railThickness / 2;
    parts.push(prism('gate-rail', gate.lateralCenter, gate.length, Math.max(0, middle - half), middle + half));
  }
  /** @type {Part} */
  const collider = { structureId: id, role: 'gate', x: def.x, y: def.y, w: def.w, d: def.d, z0: 0, z1: h };
  return { parts, colliders: [collider], state };
}

/**
 * Pushes an overlapping creature to the pushTo side when the gate is closed at `hour`. The lateral coordinate,
 * distance and heading are kept; there is no runtime fallback because the validator guarantees the target.
 * @template {Point2} P
 * @param {GateDef} def @param {number} hour @param {P} player @param {number} radius
 * @returns {{ player: P, pushed: null | { mechanismId: string, from: Point2, to: Point2 } }}
 */
export function resolveGatePlayer(def, hour, player, radius) {
  if (isGateOpen(def, hour) || !overlapsRect(player, footprintOf(def), radius)) return { player, pushed: null };
  const gate = describeGate(def);
  const to = pushTarget(gate, player[gate.lengthAxis], radius);
  return {
    player: { ...player, ...to, moving: false },
    pushed: { mechanismId: def.id, from: { x: player.x, y: player.y }, to },
  };
}

/**
 * Level-test hook: every sampled creature center overlapping the closed gate at `hour`, with its push target.
 * @param {GateDef} def @param {number} hour
 * @returns {{ from: Point2, to: Point2 }[]}
 */
export function gatePushProbes(def, hour) {
  if (isGateOpen(def, hour)) return [];
  const gate = describeGate(def);
  const footprint = footprintOf(def);
  const probes = [];
  for (const { lateral, origins } of originRows(gate, PLAYER.radius)) {
    const to = pushTarget(gate, lateral, PLAYER.radius);
    for (const from of origins) if (overlapsRect(from, footprint, PLAYER.radius)) probes.push({ from, to });
  }
  return probes;
}

/** @param {GateDef} def @returns {MechanismMark[]} Opening, then closing. */
export function gateMarks(def) {
  return [
    { hour: def.openFrom, kind: 'open' },
    { hour: def.openTo, kind: 'close' },
  ];
}

/** @param {readonly Collider[]} a @param {readonly Collider[]} b */
function sameColliders(a, b) {
  if (a === b) return true;
  return (
    a.length === b.length &&
    a.every((rect, index) => {
      const other = b[index];
      return rect.x === other.x && rect.y === other.y && rect.w === other.w && rect.d === other.d;
    })
  );
}

/**
 * Field rules, then the free-side rule: at every closed hour, each lateral with a reachable origin (overlapping the
 * gate, inside bounds, clear of other colliders) must have a push target inside bounds and clear of every other
 * collider, including other mechanisms at that hour.
 * @param {Record<string, any>} def
 * @param {GateValidationContext | null} context null skips the free-side rule (the level itself is not compilable).
 * @returns {string[]}
 */
export function validateGate(def, context) {
  const messages = [];
  for (const key of Object.keys(def)) if (!KEYS.includes(key)) messages.push(`unknown key "${key}"`);
  for (const key of ['x', 'y']) if (!isFiniteNumber(def[key])) messages.push(`${key} must be a finite number`);
  for (const key of ['w', 'd', 'h']) {
    if (!(isFiniteNumber(def[key]) && def[key] > 0)) messages.push(`${key} must be a finite number > 0`);
  }
  if (isFiniteNumber(def.w) && def.w === def.d) messages.push('w and d must differ (the smaller one is the thickness)');
  const hoursValid = ['openFrom', 'openTo'].every((key) => {
    const ok = isFiniteNumber(def[key]) && def[key] >= 0 && def[key] <= MAX_HOUR;
    if (!ok) messages.push(`${key} must be an hour in [0, ${MAX_HOUR}]`);
    return ok;
  });
  if (hoursValid && def.openFrom >= def.openTo) messages.push('openFrom must be lower than openTo');
  if (!PUSH_DIRECTIONS.includes(def.pushTo)) {
    messages.push(`pushTo must be one of ${PUSH_DIRECTIONS.map((value) => `"${value}"`).join(', ')}`);
  } else if (isFiniteNumber(def.w) && isFiniteNumber(def.d) && def.w !== def.d) {
    const normalAxis = def.d > def.w ? 'x' : 'y';
    if (def.pushTo[1] !== normalAxis) {
      messages.push(`pushTo must lie on the thickness axis ("+${normalAxis}" or "-${normalAxis}")`);
    }
  }
  if (def.bars !== undefined) {
    const length = Math.max(def.w, def.d);
    if (!(Number.isInteger(def.bars) && def.bars >= 2)) messages.push('bars must be an integer >= 2');
    else if (isFiniteNumber(length) && def.bars * GATE.barWidth > length) {
      messages.push(`bars (${def.bars}) of width ${GATE.barWidth} do not fit the gate length ${length}`);
    }
  }
  if (messages.length > 0 || !context) return messages;

  const gateDef = /** @type {GateDef} */ (def);
  const gate = describeGate(gateDef);
  const footprint = footprintOf(gateDef);
  const { bounds, radius } = context;
  const rows = originRows(gate, radius);
  /** @param {Point2} point @param {readonly Collider[]} colliders */
  const free = (point, colliders) =>
    fitsBounds(point, bounds, radius) && !colliders.some((collider) => overlapsRect(point, collider, radius));
  /** @type {readonly Collider[] | null} */
  let checked = null;
  for (const hour of context.hours) {
    if (isGateOpen(gateDef, hour)) continue;
    const colliders = context.collidersAt(hour, gateDef.id);
    if (checked && sameColliders(checked, colliders)) continue;
    checked = colliders;
    for (const { lateral, origins } of rows) {
      if (!origins.some((origin) => overlapsRect(origin, footprint, radius) && free(origin, colliders))) continue;
      if (!free(pushTarget(gate, lateral, radius), colliders)) {
        return [
          `push target at ${gate.lengthAxis}=${formatNumber(lateral)} overlaps a collider or leaves bounds at hour ${formatNumber(hour)} (pushTo "${gateDef.pushTo}")`,
        ];
      }
    }
  }
  return [];
}

/**
 * Builds the free-side context from raw level data: compiled static colliders plus every other mechanism's colliders
 * at the hour. Returns null when the level cannot be compiled; its own errors are reported elsewhere.
 * @param {any} level
 * @param {{ registry?: MechanismRegistry, kit?: Readonly<Record<string, KitPiece>> }} [options]
 * @returns {GateValidationContext | null}
 */
export function gateValidationContext(level, { registry, kit } = {}) {
  const bounds = level?.bounds;
  if (!bounds || !['minX', 'maxX', 'minY', 'maxY'].every((axis) => isFiniteNumber(bounds[axis]))) return null;
  let window;
  /** @type {readonly Collider[]} */
  let staticColliders;
  try {
    window = resolveTimeWindow(level.time);
    staticColliders = compileLevel(level, kit ? { kit } : undefined).colliders;
  } catch {
    return null;
  }
  const specs = Array.isArray(level.mechanisms) ? level.mechanisms : [];
  const maxStep = getClockMaxStep(window);
  const hours = Array.from({ length: maxStep + 1 }, (_, step) => clockHour({ step }, window));
  return {
    bounds,
    hours,
    radius: PLAYER.radius,
    collidersAt(hour, excludeId) {
      /** @type {Collider[]} */
      const extra = [];
      for (const spec of specs) {
        if (spec?.id === excludeId) continue;
        const definition = registry?.get(spec?.type);
        if (!definition) continue;
        try {
          extra.push(...definition.evaluate(spec, hour).colliders);
        } catch {
          // An invalid neighbor reports its own errors.
        }
      }
      return extra.length ? [...staticColliders, ...extra] : staticColliders;
    },
  };
}

/**
 * Presentation opt-in only; never changes bars, pushes, collisions, or the clock schedule.
 * @param {Record<string,unknown>} spec
 * @param {Pick<import('../types.js').Level,'start'|'exit'|'mechanisms'>} level
 * @returns {string[]}
 */
export function validateRewindPrompt(spec, level) {
  if (spec.rewindPrompt === undefined) return [];
  if (typeof spec.rewindPrompt !== 'boolean') return ['rewindPrompt must be a boolean'];
  if (!spec.rewindPrompt) return [];
  const messages = [];
  const specs = Array.isArray(level?.mechanisms) ? level.mechanisms : [];
  const referenceIndex = specs.findIndex((item) => item === spec);
  const index = referenceIndex >= 0 ? referenceIndex : specs.findIndex((item) => item?.id === spec.id);
  const earlier = specs.slice(0, index < 0 ? 0 : index).find((item) => item?.rewindPrompt === true);
  if (earlier) messages.push(`only one mechanism may set rewindPrompt (already set by "${earlier.id}")`);
  // Exit is optional in the level schema, but the lesson needs it to define the correct side.
  if (level?.exit === undefined) {
    messages.push('rewindPrompt requires start and exit on opposite sides of the gate plane');
    return messages;
  }
  if (![level?.start?.x, level?.start?.y, level?.exit?.x, level?.exit?.y, spec.w, spec.d].every(isFiniteNumber))
    return messages;
  const axis = Number(spec.w) < Number(spec.d) ? 'x' : 'y';
  const start = level?.start?.[axis],
    exit = level?.exit?.[axis],
    plane = spec[axis];
  if (isFiniteNumber(start) && isFiniteNumber(exit) && isFiniteNumber(plane)) {
    if ((start - plane) * (exit - plane) >= 0)
      messages.push('rewindPrompt requires start and exit on opposite sides of the gate plane');
  }
  return messages;
}

export default {
  type: 'gate',
  validate: (
    /** @type {Record<string, any>} */ spec,
    /** @type {any} */ level,
    /** @type {{ registry?: MechanismRegistry, kit?: Readonly<Record<string, KitPiece>> }} */ options,
  ) => {
    const fieldErrors = validateGate(spec, null);
    return [
      ...(fieldErrors.length ? fieldErrors : validateGate(spec, gateValidationContext(level, options))),
      ...validateRewindPrompt(spec, level),
    ];
  },
  evaluate: resolveGate,
  resolvePlayer: (
    /** @type {GateDef} */ spec,
    /** @type {Point2} */ player,
    /** @type {number} */ _prevHour,
    /** @type {number} */ hour,
    /** @type {{ playerRadius: number }} */ context,
  ) => resolveGatePlayer(spec, hour, player, context.playerRadius).pushed?.to ?? null,
  marks: gateMarks,
  pushProbes: gatePushProbes,
};
