// @ts-check

/** @import { LevelRules, RuleOverrides, Session, StageLoadOptions, World } from '../types.js' */

/** Rules of a level that declares none: every active light (sun, moon, lit lamps) is lethal. */
export const DEFAULT_RULES = /** @type {Readonly<LevelRules>} */ (Object.freeze({ lethalLight: true }));

/** @type {readonly (keyof LevelRules)[]} */
const RULE_KEYS = /** @type {(keyof LevelRules)[]} */ (Object.keys(DEFAULT_RULES));

/**
 * Effective rules: defaults, then the level's rules, then runtime overrides. Only boolean values are applied;
 * unknown keys and other value types are ignored. Pure: inputs are never mutated.
 * @param {Partial<LevelRules> | null | undefined} levelRules world.rules
 * @param {RuleOverrides | null | undefined} overrides
 * @returns {Readonly<LevelRules>} A new frozen object.
 */
export function resolveRules(levelRules, overrides) {
  /** @type {LevelRules} */
  const rules = { ...DEFAULT_RULES };
  for (const key of RULE_KEYS) {
    if (typeof levelRules?.[key] === 'boolean') rules[key] = levelRules[key];
    if (typeof overrides?.[key] === 'boolean') rules[key] = overrides[key];
  }
  return Object.freeze(rules);
}

/**
 * Shallow copy of the recognized boolean override keys, or null when none remain.
 * @param {RuleOverrides | null | undefined} overrides
 * @returns {Readonly<RuleOverrides> | null}
 */
export function normalizeRuleOverrides(overrides) {
  /** @type {RuleOverrides} */
  const copy = {};
  let any = false;
  for (const key of RULE_KEYS) {
    if (typeof overrides?.[key] === 'boolean') {
      copy[key] = overrides[key];
      any = true;
    }
  }
  return any ? Object.freeze(copy) : null;
}

/**
 * Runtime overrides requested by a stage load. Only an explicit `immune: true` creates one, so no
 * override survives a load that does not ask for it.
 * @param {StageLoadOptions} [options]
 * @returns {Readonly<RuleOverrides> | null}
 */
export function stageRuleOverrides(options) {
  return options?.immune === true ? normalizeRuleOverrides({ lethalLight: false }) : null;
}

/**
 * Mid-scene rule switch, called by the loop owner between fixed steps (never inside stepSession).
 * Merges `overrides` into session.ruleOverrides and recomputes session.rules; every other field,
 * including phase and deathElapsed, is kept, so a death already in progress still resets.
 * @param {Session} session
 * @param {RuleOverrides} overrides
 * @param {World} world
 * @returns {Session}
 */
export function withRuleOverrides(session, overrides, world) {
  const ruleOverrides = normalizeRuleOverrides({ ...session.ruleOverrides, ...normalizeRuleOverrides(overrides) });
  return { ...session, ruleOverrides, rules: resolveRules(world.rules, ruleOverrides) };
}
