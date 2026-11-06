// @ts-check
import { compileLevel } from './compile.js';
import { createLightField } from '../shadow/query.js';
import { createMechanismSystem } from '../game/mechanisms.js';
import { mechanismRegistry, prepareMechanisms } from '../mechanisms/registry.js';
import { resolveTimeWindow } from '../time/clock.js';
import { resolveSunSettings } from '../time/sun.js';
import { resolveMoonOverrides } from '../time/moon.js';

/** @import { CompiledLevel, Level, World } from '../types.js' */

/**
 * Builds the world consumed by createSession/stepSession: the compiled level plus its exit,
 * clock window, sky (sun settings and moon), rules, analytical light field, and clock-driven mechanism system
 * (whose specs are the prepared ones; see prepareMechanisms).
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
    sky: { sun: resolveSunSettings(level.sun), moon: resolveMoonOverrides(level.moon) },
    rules: { lethalLight: level.rules?.lethalLight !== false },
    lightField: createLightField(compiled.parts, level.bounds),
    mechanisms: createMechanismSystem({
      specs: prepareMechanisms(compiled.mechanisms, level, mechanismRegistry),
      registry: mechanismRegistry,
      staticColliders: compiled.colliders,
    }),
  };
}
