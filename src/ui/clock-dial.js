// @ts-check
import { CLOCK, CLOCK_DIAL } from '../config.js';
import { resolveTimeWindow } from '../time/clock.js';
import { collectMarks } from '../mechanisms/registry.js';

/** @import { TimeWindow, CollectedMark, Level, CompiledLevel, SessionEvent } from '../types.js' */
/** @typedef {'open' | 'close' | 'other'} MarkFlavor */
/** @typedef {{start:number, span:number, end:number, largeArc:boolean}} DialArc */
/** @typedef {{edge:'min'|'max', hour:number, angle:number}} DialEdge */
/** @typedef {CollectedMark & {angle:number, flavor:MarkFlavor, stack:number}} DialMark */
/** @typedef {{full:boolean, window:DialArc, remainder:DialArc|null, edges:[DialEdge,DialEdge], marks:DialMark[]}} DialLayout */
/** @typedef {{phase:number}} DialMoon */
/** @typedef {{time:TimeWindow, layout:DialLayout, moon:DialMoon|null}} DialStage */
const TAU = Math.PI * 2;
/** @param {number} value @param {number} modulus */
const wrap = (value, modulus) => ((value % modulus) + modulus) % modulus;

/** Stage hour on the clockwise dial: midnight below, dawn left, noon above. @param {number} hour */
export function dialAngle(hour) {
  return wrap(Math.PI / 2 + (wrap(hour, CLOCK.hoursPerDay) / CLOCK.hoursPerDay) * TAU, TAU);
}

/** @param {unknown} kind @returns {MarkFlavor} */
export function classifyMark(kind) {
  if (typeof kind !== 'string') return 'other';
  if (kind === 'open' || kind.endsWith('-open')) return 'open';
  if (kind === 'close' || kind.endsWith('-close')) return 'close';
  return 'other';
}

/** @param {TimeWindow} time @param {readonly CollectedMark[]} [marks] @returns {DialLayout} */
export function computeDialLayout(time, marks = []) {
  if (!Number.isFinite(time.min) || !Number.isFinite(time.max) || time.min >= time.max)
    throw new Error('computeDialLayout: invalid time window');
  /** @param {number} start @param {number} span @returns {DialArc} */
  const arc = (start, span) => ({ start, span, end: start + span, largeArc: span > Math.PI });
  const full = time.max - time.min >= CLOCK.hoursPerDay - 1e-9;
  const window = arc(dialAngle(time.min), full ? TAU : ((time.max - time.min) / CLOCK.hoursPerDay) * TAU);
  /** @type {{angle:number, count:number}[]} */
  const groups = [];
  return {
    full,
    window,
    remainder: full ? null : arc(wrap(window.end, TAU), TAU - window.span),
    edges: [
      { edge: 'min', hour: time.min, angle: dialAngle(time.min) },
      { edge: 'max', hour: time.max, angle: dialAngle(time.max) },
    ],
    marks: marks.map((mark) => {
      const angle = dialAngle(mark.hour);
      let group = groups.find(
        (item) => Math.min(Math.abs(item.angle - angle), TAU - Math.abs(item.angle - angle)) < 1e-6,
      );
      if (!group) {
        group = { angle, count: 0 };
        groups.push(group);
      }
      return { ...mark, angle, flavor: classifyMark(mark.kind), stack: group.count++ };
    }),
  };
}

/** @param {Level['moon']} moon @param {number} [defaultPhase] @returns {DialMoon|null} */
export function resolveDialMoon(moon, defaultPhase = CLOCK_DIAL.defaultMoonPhase) {
  return moon === null ? null : { phase: wrap(moon?.phase ?? defaultPhase, 1) };
}

/** Wall-clock time for the screen-reader description only. @param {number} hour */
export function formatDialHour(hour) {
  const minutes = wrap(Math.round(hour * 60), CLOCK.hoursPerDay * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/**
 * Uses the session's window resolver and the mechanism registry's shared schedule.
 * @param {Pick<Level, 'time'|'moon'>} level
 * @param {Partial<Pick<CompiledLevel, 'mechanisms'>>} compiled
 * @param {{collect?:typeof collectMarks, defaultPhase?:number}} [options]
 * @returns {DialStage}
 */
export function createDialStage(
  level,
  compiled,
  { collect = collectMarks, defaultPhase = CLOCK_DIAL.defaultMoonPhase } = {},
) {
  const time = resolveTimeWindow(level.time);
  return {
    time,
    layout: computeDialLayout(time, collect(compiled.mechanisms ?? [], time)),
    moon: resolveDialMoon(level.moon, defaultPhase),
  };
}

/** Last limit arrival still relevant after any reset in this frame. @param {readonly SessionEvent[]} events */
export function latestLimitEdge(events) {
  /** @type {'min'|'max'|null} */
  let edge = null;
  for (const event of events) {
    if (event.type === 'reset') edge = null;
    if (event.type === 'timeLimitReached') edge = event.edge;
  }
  return edge;
}
