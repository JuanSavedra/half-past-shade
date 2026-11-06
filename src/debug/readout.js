// @ts-check
// Development-only F1 readout: turns the live game state into typed ground segments, probe statuses, and text
// lines. Pure and renderer-independent; it only reads the state the simulation already computed and calls the same
// predicates the session uses, so the overlay can never feed gameplay. Text arrives through `copy` (DEBUG_COPY).
import { isPointLitBy, isPointSafe } from '../shadow/query.js';
import { isPointInLightReach } from '../shadow/geometry.js';
import { findInteractableLamp } from '../game/lamps.js';
import { NO_EXPOSURE } from '../game/exposure.js';
import { clockHour } from '../time/clock.js';
import { LAMP, PLAYER } from '../config.js';

/** @import { Lamp, LampState, Level, LevelExit, LightField, Lighting, Point2, Session, SessionEvent, SolutionStep, World } from '../types.js' */

/**
 * @typedef {'sun' | 'moon' | 'lamp' | 'lamp-reach-on' | 'lamp-reach-off' | 'interact-range' | 'interact-target'
 *   | 'ray' | 'exit' | 'solution' | 'solution-mark'} DebugSegmentKind
 * @typedef {{ a: Point2, b: Point2, kind: DebugSegmentKind }} DebugSegment
 * @typedef {'lit' | 'shaded' | 'inactive'} DebugProbeStatus
 * @typedef {{ dx: number, dy: number, status: DebugProbeStatus }} DebugProbe
 * @typedef {{ dx: number, dy: number }} DebugOffset
 * @typedef {{ status: string, persistent: boolean, dirty: boolean, version: number | null, activeSlot: number | null }} DebugSaveInfo
 *   activeSlot is zero-based; the readout shows it one-based.
 * @typedef {object} DebugEventEntry
 * @property {number} hour Unwrapped clock hour of the latest occurrence.
 * @property {string} type
 * @property {string} subject Lamp, mechanism, or light id, crossed hour (HH:MM), limit edge, or reset cause; '' when
 *   none.
 * @property {boolean | null} on Resulting lamp state for lampToggled; null otherwise.
 * @property {number} count Consecutive occurrences collapsed into this entry.
 * @typedef {object} DebugSnapshot
 * @property {Session} session Active session (read only).
 * @property {{ levelId: string, level: Level, world: World }} stage The loaded stage.
 * @property {readonly SessionEvent[]} events Events of this frame.
 * @property {LevelExit} [exit] Active exit; defaults to stage.world.exit.
 * @property {DebugSaveInfo | null} [save] Absent or null while no save system exists.
 */

/**
 * Every DEBUG_COPY string the readout uses.
 * @typedef {object} DebugCopy
 * @property {string} stage @property {string} rules @property {string} lethalOn @property {string} lethalOff
 * @property {string} radius @property {string} samples @property {string} phase
 * @property {Readonly<Record<string, string>>} phases
 * @property {string} time @property {string} step @property {string} window @property {string} limit
 * @property {string} limitNone
 * @property {string} lights @property {string} sunLabel @property {string} moonLabel @property {string} noLight
 * @property {string} moonDown @property {string} noMoon @property {string} polygons @property {string} centerShaded
 * @property {string} centerLit @property {string} centerOutOfReach
 * @property {string} centerSafety @property {string} safe @property {string} unsafe @property {string} mismatch
 * @property {string} safetyLethal @property {string} safetyImmune
 * @property {string} edge @property {string} edgeNotMeasured @property {string} noValue
 * @property {string} exit @property {string} exitFlag @property {string} exitRect @property {string} exitNone
 * @property {string} lamps @property {string} lampOn @property {string} lampOff @property {string} lampLog
 * @property {string} logEmpty @property {string} interact @property {string} interactNone
 * @property {string} mechanisms @property {string} none @property {string} next @property {string} continuous
 * @property {string} events @property {string} solution @property {string} solutionMissing
 * @property {string} save @property {string} saveVersion @property {string} persistent @property {string} memoryOnly
 * @property {string} dirty @property {string} clean @property {string} slot @property {string} noSlot
 * @property {string} notImplemented @property {string} notImplementedList
 * @property {Readonly<Record<'edge' | 'save' | 'mechanisms' | 'lamps', string>>} notImplementedItems
 * @property {string} collisions @property {string} contact
 */

/** Segments per lamp reach ring and exit contact ring. */
const RING_SEGMENTS = 48;
/** Segments per interaction ring and flag circle. */
const SMALL_RING_SEGMENTS = 32;
/** Half-length of the cross marking a solution step that does not move the creature. */
const MARK_HALF = 0.15;
/** Most recent lamp log entries and solution steps listed in the readout. */
const MAX_LOG_ENTRIES = 8;
const MAX_SOLUTION_STEPS = 12;

/** @param {number} value */
const fixed = (value) => value.toFixed(2);
/** @param {number} radians */
const degrees = (radians) => ((radians * 180) / Math.PI).toFixed(1);

/**
 * "HH:MM" of an unwrapped hour: total minutes Math.round(hour * 60) modulo one day (28 → "04:00").
 * @param {number} hour
 * @returns {string}
 */
export function formatDebugHour(hour) {
  const day = 24 * 60;
  const minutes = ((Math.round(hour * 60) % day) + day) % day;
  const pad = (/** @type {number} */ value) => String(value).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** @param {number} hour */
const hourLabel = (hour) => `${fixed(hour)} (${formatDebugHour(hour)})`;

/**
 * @param {Point2} center @param {number} radius @param {number} count @param {DebugSegmentKind} kind
 * @param {DebugSegment[]} out
 */
function pushCircle(center, radius, count, kind, out) {
  for (let index = 0; index < count; index++) {
    const a0 = (2 * Math.PI * index) / count;
    const a1 = (2 * Math.PI * (index + 1)) / count;
    out.push({
      a: { x: center.x + radius * Math.cos(a0), y: center.y + radius * Math.sin(a0) },
      b: { x: center.x + radius * Math.cos(a1), y: center.y + radius * Math.sin(a1) },
      kind,
    });
  }
}

/** @param {Point2} point @param {DebugSegment[]} out */
function pushCross(point, out) {
  const { x, y } = point;
  out.push({
    a: { x: x - MARK_HALF, y: y - MARK_HALF },
    b: { x: x + MARK_HALF, y: y + MARK_HALF },
    kind: 'solution-mark',
  });
  out.push({
    a: { x: x - MARK_HALF, y: y + MARK_HALF },
    b: { x: x + MARK_HALF, y: y - MARK_HALF },
    kind: 'solution-mark',
  });
}

/**
 * Typed ground segments for every shadow polygon of every active light, in field order. Mechanism shadows belong to
 * the light that cast them.
 * @param {Pick<LightField, 'lights'>} field
 * @returns {DebugSegment[]}
 */
export function lightPolygonSegments(field) {
  /** @type {DebugSegment[]} */
  const segments = [];
  for (const light of field.lights) {
    for (const { polygon } of light.shadows) {
      if (polygon.length < 2) continue;
      for (let index = 0; index < polygon.length; index++) {
        segments.push({ a: polygon[index], b: polygon[(index + 1) % polygon.length], kind: light.kind });
      }
    }
  }
  return segments;
}

/**
 * The lamp the session would toggle on an interact press at this position: the same findInteractableLamp over the
 * world's lamps that stepSession uses.
 * @param {World} world @param {Point2} player
 * @returns {Lamp | null}
 */
export function interactTarget(world, player) {
  return findInteractableLamp(world.lamps ?? [], player, LAMP.interactRadius);
}

/**
 * Reach ring (lit or unlit) and interaction ring of every lamp, plus a highlight ring and a post-to-creature segment
 * for the interaction target.
 * @param {readonly LampState[] | undefined} lamps
 * @param {Point2} player
 * @param {number} interactRadius
 * @param {string | null} targetId Id returned by interactTarget.
 * @returns {DebugSegment[]}
 */
export function lampSegments(lamps, player, interactRadius, targetId) {
  if (!lamps?.length) return [];
  /** @type {DebugSegment[]} */
  const segments = [];
  for (const lamp of lamps) {
    pushCircle(lamp, lamp.radius, RING_SEGMENTS, lamp.active ? 'lamp-reach-on' : 'lamp-reach-off', segments);
    pushCircle(lamp, interactRadius, SMALL_RING_SEGMENTS, 'interact-range', segments);
    if (lamp.id !== targetId) continue;
    pushCircle(lamp, interactRadius * 0.9, SMALL_RING_SEGMENTS, 'interact-target', segments);
    segments.push({ a: { x: lamp.x, y: lamp.y }, b: { x: player.x, y: player.y }, kind: 'interact-target' });
  }
  return segments;
}

/**
 * One ray per active directional light from the creature toward the light (skipped when it is overhead), and one
 * segment from each lamp whose reach contains the creature center (edge inclusive) to the creature.
 * @param {Pick<Lighting, 'lights'>} lighting
 * @param {Pick<LightField, 'lights'>} field
 * @param {Point2} player
 * @param {number} rayLength
 * @returns {DebugSegment[]}
 */
export function raySegments(lighting, field, player, rayLength) {
  /** @type {DebugSegment[]} */
  const segments = [];
  const origin = { x: player.x, y: player.y };
  for (const light of field.lights) {
    if (light.kind === 'lamp') {
      if (light.reach && isPointInLightReach(origin, light.reach))
        segments.push({ a: { x: light.reach.x, y: light.reach.y }, b: origin, kind: 'ray' });
      continue;
    }
    const direction = lighting.lights.find((candidate) => candidate.id === light.id)?.direction;
    if (!direction) continue;
    const length = Math.hypot(direction.x, direction.y);
    if (length < 1e-6) continue;
    segments.push({
      a: origin,
      b: { x: origin.x + (direction.x / length) * rayLength, y: origin.y + (direction.y / length) * rayLength },
      kind: 'ray',
    });
  }
  return segments;
}

/**
 * Outline of the exit: a flag circle plus the contact ring where the creature center completes the stage
 * (exit radius + creature radius, as hasReachedExit), or the rectangle the center must enter. [] without an exit.
 * @param {LevelExit | undefined} exit
 * @param {number} playerRadius
 * @returns {DebugSegment[]}
 */
export function exitSegments(exit, playerRadius) {
  if (!exit) return [];
  /** @type {DebugSegment[]} */
  const segments = [];
  if (exit.kind === 'flag') {
    pushCircle(exit, exit.radius, SMALL_RING_SEGMENTS, 'exit', segments);
    pushCircle(exit, exit.radius + playerRadius, RING_SEGMENTS, 'exit', segments);
    return segments;
  }
  const x0 = exit.x - exit.w / 2;
  const x1 = exit.x + exit.w / 2;
  const y0 = exit.y - exit.d / 2;
  const y1 = exit.y + exit.d / 2;
  const corners = [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
  corners.forEach((corner, index) => segments.push({ a: corner, b: corners[(index + 1) % 4], kind: 'exit' }));
  return segments;
}

/**
 * Straight-line approximation of the level's solution from the start: walkTo steps draw segments, clock and
 * interact steps a cross at the current point. Pushes and deaths are not simulated; unknown steps read "i ?".
 * @param {readonly SolutionStep[] | undefined} solution
 * @param {Point2} start
 * @returns {{ segments: DebugSegment[], steps: string[] }}
 */
export function solutionPath(solution, start) {
  /** @type {DebugSegment[]} */
  const segments = [];
  /** @type {string[]} */
  const steps = [];
  if (!Array.isArray(solution)) return { segments, steps };
  let point = { x: start.x, y: start.y };
  solution.forEach((step, index) => {
    const number = index + 1;
    const push = step?.expectPush === true ? ' · push' : '';
    if (Array.isArray(step?.walkTo) && step.walkTo.length === 2) {
      const next = { x: step.walkTo[0], y: step.walkTo[1] };
      segments.push({ a: point, b: next, kind: 'solution' });
      point = next;
      steps.push(`${number} walkTo (${fixed(next.x)}, ${fixed(next.y)})${push}`);
    } else if (typeof step?.advanceTo === 'number') {
      pushCross(point, segments);
      steps.push(`${number} advanceTo ${hourLabel(step.advanceTo)}${push}`);
    } else if (typeof step?.rewindTo === 'number') {
      pushCross(point, segments);
      steps.push(`${number} rewindTo ${hourLabel(step.rewindTo)}${push}`);
    } else if (typeof step?.interact === 'string') {
      pushCross(point, segments);
      steps.push(`${number} interact ${step.interact}${push}`);
    } else if (typeof step?.wait === 'number') {
      steps.push(`${number} wait ${step.wait}${push}`);
    } else {
      steps.push(`${number} ?`);
    }
  });
  return { segments, steps };
}

/**
 * Probe offsets: the session's exposure samples when it measured any, otherwise the given edge offsets.
 * @param {Session} session @param {readonly DebugOffset[]} edgeOffsets
 * @returns {readonly DebugOffset[]}
 */
export function probeOffsets(session, edgeOffsets) {
  const samples = session.exposure?.samples;
  return samples && samples.length ? samples : edgeOffsets;
}

/**
 * Center probe followed by the edge probes, colored by the game's own queries: session.exposure when it was measured,
 * otherwise isPointSafe on the session's field. Every probe is inactive while light is not lethal (immunity), while
 * the creature is crumbling or done, and when no light is active.
 * @param {Session} session
 * @param {readonly DebugOffset[]} edgeOffsets Used when session.exposure has no samples.
 * @returns {DebugProbe[]}
 */
export function probeStatuses(session, edgeOffsets) {
  const offsets = probeOffsets(session, edgeOffsets);
  const center = { x: session.player.x, y: session.player.y };
  const inactive =
    session.rules?.lethalLight === false || session.phase !== 'alive' || session.field.lights.length === 0;
  /** @type {(lit: boolean) => DebugProbeStatus} */
  const status = (lit) => (inactive ? 'inactive' : lit ? 'lit' : 'shaded');
  const exposure = session.exposure;
  const measured = exposure && exposure !== NO_EXPOSURE && exposure.samples.length > 0;
  /** @type {DebugProbe[]} */
  const probes = [
    { dx: 0, dy: 0, status: status(measured ? exposure.centerLit : !isPointSafe(center, session.field)) },
  ];
  offsets.forEach((offset, index) => {
    const lit = measured
      ? exposure.samples[index].lit
      : !isPointSafe({ x: center.x + offset.dx, y: center.y + offset.dy }, session.field);
    probes.push({ dx: offset.dx, dy: offset.dy, status: status(lit) });
  });
  return probes;
}

/** @param {SessionEvent} event */
function eventSubject(event) {
  if ('lampId' in event) return event.lampId;
  if ('mechanismId' in event) return event.mechanismId;
  if ('lightId' in event) return event.lightId;
  if ('edge' in event) return event.edge;
  if ('cause' in event) return event.cause;
  if (event.type === 'hourCrossed') return formatDebugHour(event.hour);
  return '';
}

/**
 * Appends this frame's events, collapsing consecutive events with the same type and subject (a mechanism changing
 * every tick of a transition, or the same hour crossed back and forth) into one entry with a count. Keeps the last `limit` entries. Never mutates `history`;
 * returns the same array when `events` is empty.
 * @param {readonly DebugEventEntry[]} history
 * @param {readonly SessionEvent[]} events
 * @param {number} hour Unwrapped clock hour of this frame.
 * @param {number} limit
 * @returns {readonly DebugEventEntry[]}
 */
export function appendEventHistory(history, events, hour, limit) {
  if (events.length === 0) return history;
  const next = [...history];
  for (const event of events) {
    const subject = eventSubject(event);
    const on = event.type === 'lampToggled' ? event.on : null;
    const last = next[next.length - 1];
    if (last && last.type === event.type && last.subject === subject) {
      next[next.length - 1] = { ...last, hour, on, count: last.count + 1 };
    } else {
      next.push({ hour, type: event.type, subject, on, count: 1 });
    }
  }
  return next.length > limit ? next.slice(next.length - limit) : next;
}

/** @param {number | string | boolean | null} value @param {DebugCopy} copy */
function stateValue(value, copy) {
  if (value === null) return copy.noValue;
  return typeof value === 'number' ? fixed(value) : String(value);
}

/**
 * Every readout line, formatted with the given strings. Reads only; the snapshot is never stored or changed.
 * @param {DebugSnapshot} snapshot
 * @param {readonly DebugEventEntry[]} history
 * @param {DebugCopy} copy
 * @returns {string[]}
 */
export function buildDebugLines(snapshot, history, copy) {
  const { session, stage } = snapshot;
  const world = stage.world;
  const { player, lighting, field } = session;
  const center = { x: player.x, y: player.y };
  const lethal = session.rules?.lethalLight !== false;
  /** @type {Array<keyof DebugCopy['notImplementedItems']>} */
  const missing = [];
  const lines = [];

  lines.push(`${copy.stage}: ${stage.levelId} · ${copy.rules}: ${lethal ? copy.lethalOn : copy.lethalOff}`);
  lines.push(`x: ${fixed(player.x)}  y: ${fixed(player.y)} · ${copy.radius}: ${PLAYER.radius} · ${copy.samples}`);
  lines.push(`${copy.phase}: ${copy.phases[session.phase] ?? session.phase}`);

  const window = world.time;
  const hour = clockHour(session.clock, window);
  const min = window?.min ?? clockHour({ step: 0 });
  const max = window?.max;
  const windowLabel =
    max === undefined
      ? hourLabel(min)
      : `${fixed(min)}–${fixed(max)} (${formatDebugHour(min)}–${formatDebugHour(max)})`;
  lines.push(
    `${copy.time}: ${hourLabel(hour)} · ${copy.step} ${session.clock.step} · ${copy.window} ${windowLabel} · ${copy.limit}: ${session.clock.limit ?? copy.limitNone}`,
  );

  // Per-light result at the center, with the same predicate the death rule uses.
  lines.push(`${copy.lights}: ${field.lights.length}`);
  let anyLit = false;
  for (const light of field.lights) {
    const lit = isPointLitBy(center, light);
    anyLit ||= lit;
    const result =
      light.reach && !isPointInLightReach(center, light.reach)
        ? copy.centerOutOfReach
        : lit
          ? copy.centerLit
          : copy.centerShaded;
    const polygons = `${light.shadows.length} ${copy.polygons}`;
    if (light.kind === 'sun') {
      lines.push(
        `  ${copy.sunLabel}: az ${degrees(lighting.sun.azimuth)}° / el ${degrees(lighting.sun.elevation)}° · ${polygons} · ${result}`,
      );
    } else if (light.kind === 'moon' && lighting.moon) {
      lines.push(
        `  ${copy.moonLabel}: az ${degrees(lighting.moon.azimuth)}° / el ${degrees(lighting.moon.elevation)}° · ${polygons} · ${result}`,
      );
    } else {
      const lamp = session.lamps?.find((candidate) => candidate.id === light.id);
      const shape = lamp ? ` · h ${fixed(lamp.h)} r ${fixed(lamp.radius)}` : '';
      lines.push(`  ${light.id}: ${copy.lampOn}${shape} · ${polygons} · ${result}`);
    }
  }
  if (field.lights.length === 0) lines.push(`  ${copy.noLight}`);
  if (lighting.moon === null) lines.push(`  ${copy.noMoon}`);
  else if (!field.lights.some((light) => light.kind === 'moon')) lines.push(`  ${copy.moonDown}`);

  const safe = isPointSafe(center, field);
  const exposure = session.exposure;
  const measured = exposure && exposure !== NO_EXPOSURE;
  lines.push(`${copy.centerSafety}: ${safe ? copy.safe : copy.unsafe}`);
  if (anyLit === safe || (measured && exposure.centerLit === safe)) lines.push(copy.mismatch);
  lines.push(lethal ? copy.safetyLethal : copy.safetyImmune);

  if (!exposure) {
    missing.push('edge');
    lines.push(`${copy.edge}: ${copy.notImplemented}`);
  } else if (!measured) {
    lines.push(`${copy.edge}: ${copy.edgeNotMeasured}`);
  } else {
    lines.push(`${copy.edge}: ${exposure.litCount}/${exposure.sampleCount} · ${exposure.lightId ?? copy.noValue}`);
  }

  const exit = snapshot.exit ?? world.exit;
  if (!exit) lines.push(`${copy.exit}: ${copy.exitNone}`);
  else if (exit.kind === 'flag')
    lines.push(
      `${copy.exit}: ${copy.exitFlag} (${fixed(exit.x)}, ${fixed(exit.y)}) r ${fixed(exit.radius)} + ${PLAYER.radius}`,
    );
  else
    lines.push(`${copy.exit}: ${copy.exitRect} (${fixed(exit.x)}, ${fixed(exit.y)}) ${fixed(exit.w)}×${fixed(exit.d)}`);

  const lamps = session.lamps;
  if (!lamps) {
    missing.push('lamps');
    lines.push(`${copy.lamps}: ${copy.notImplemented}`);
  } else if (lamps.length === 0) {
    lines.push(`${copy.lamps}: ${copy.none}`);
  } else {
    const on = lamps.filter((lamp) => lamp.active).length;
    const states = lamps.map((lamp) => `${lamp.id} ${lamp.active ? copy.lampOn : copy.lampOff}`).join(', ');
    lines.push(`${copy.lamps}: ${on}/${lamps.length} · ${states}`);
    const log = session.lampLog ?? [];
    if (log.length === 0) lines.push(`${copy.lampLog}: ${copy.logEmpty}`);
    else {
      const shown = log.slice(-MAX_LOG_ENTRIES);
      const hidden = log.length - shown.length;
      const entries = shown.map(
        (entry) => `${entry.lampId} @ ${formatDebugHour(clockHour({ step: entry.step }, window))}`,
      );
      lines.push(`${copy.lampLog} (${log.length}): ${hidden > 0 ? `… +${hidden} · ` : ''}${entries.join(' · ')}`);
    }
    const target = interactTarget(world, center);
    lines.push(`${copy.interact}: ${target ? target.id : copy.interactNone}`);
  }

  const specs = world.mechanisms?.specs;
  if (!specs) {
    missing.push('mechanisms');
    lines.push(`${copy.mechanisms}: ${copy.notImplemented}`);
  } else if (specs.length === 0) {
    lines.push(`${copy.mechanisms}: ${copy.none}`);
  } else {
    lines.push(`${copy.mechanisms} (${specs.length}):`);
    for (const spec of specs) {
      const state = session.mechanisms?.states[spec.id] ?? {};
      const pairs = Object.entries(state).map(([key, value]) => {
        if (key !== 'nextChangeHour') return `${key}=${stateValue(value, copy)}`;
        return typeof value === 'number' ? `${copy.next} ${formatDebugHour(value)}` : copy.continuous;
      });
      lines.push(`  ${spec.id} (${spec.type}): ${pairs.join(' ')}`);
    }
  }

  if (history.length === 0) lines.push(`${copy.events}: ${copy.noValue}`);
  else {
    lines.push(`${copy.events}:`);
    for (let index = history.length - 1; index >= 0; index--) {
      const entry = history[index];
      const details = [entry.subject];
      if (entry.on !== null) details.push(entry.on ? copy.lampOn : copy.lampOff);
      const detail = details.filter(Boolean).join(' ');
      const count = entry.count > 1 ? ` ×${entry.count}` : '';
      lines.push(`  ${formatDebugHour(entry.hour)} ${entry.type}${detail ? ` ${detail}` : ''}${count}`);
    }
  }

  const solution = stage.level?.solution;
  if (!Array.isArray(solution) || solution.length === 0) lines.push(`${copy.solution}: ${copy.solutionMissing}`);
  else {
    const { steps } = solutionPath(solution, world.start);
    lines.push(`${copy.solution} (${steps.length}):`);
    for (const step of steps.slice(0, MAX_SOLUTION_STEPS)) lines.push(`  ${step}`);
    if (steps.length > MAX_SOLUTION_STEPS) lines.push(`  … +${steps.length - MAX_SOLUTION_STEPS}`);
  }

  const save = snapshot.save;
  if (!save) {
    missing.push('save');
    lines.push(`${copy.save}: ${copy.notImplemented}`);
  } else {
    const version = save.version === null ? copy.noValue : `${copy.saveVersion}${save.version}`;
    const slot = save.activeSlot === null ? copy.noSlot : `${copy.slot} ${save.activeSlot + 1}`;
    lines.push(
      `${copy.save}: ${save.status} · ${version} · ${save.persistent ? copy.persistent : copy.memoryOnly} · ${slot} · ${save.dirty ? copy.dirty : copy.clean}`,
    );
  }

  lines.push(copy.collisions, copy.contact);
  if (missing.length)
    lines.push(`${copy.notImplementedList}: ${missing.map((key) => copy.notImplementedItems[key]).join(' · ')}`);
  return lines;
}
