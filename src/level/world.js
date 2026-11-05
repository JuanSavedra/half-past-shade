// @ts-check
import { compileLevel } from './compile.js';
import { createShadowField } from '../shadow/query.js';
import { resolveTimeWindow } from '../time/clock.js';
import { resolveSunSettings } from '../time/sun.js';

/** @import { CompiledLevel, Level, World } from '../types.js' */

/**
 * Builds the world consumed by createSession/stepSession: the compiled level plus its exit,
 * clock window, sun settings, rules, and analytical shadow field.
 * @param {Level} level A validated level.
 * @param {CompiledLevel} [compiled] compileLevel(level); computed when omitted.
 * @returns {World}
 */
export function createWorld(level, compiled = compileLevel(level)) {
  return {
    ...compiled,
    start: /** @type {import('../types.js').Point2} */ (level.start),
    bounds: level.bounds,
    exit: level.exit,
    time: resolveTimeWindow(level.time),
    sun: resolveSunSettings(level.sun),
    rules: level.rules,
    shadowField: createShadowField(compiled.parts, level.bounds),
  };
}
