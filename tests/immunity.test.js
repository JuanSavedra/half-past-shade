import { describe, expect, it } from 'vitest';
import { DEATH, SIM } from '../src/config.js';
import { createSession, stepSession } from '../src/game/session.js';
import { DEFAULT_RULES, resolveRules, stageRuleOverrides, withRuleOverrides } from '../src/game/rules.js';
import { advanceCampaign, createCampaign, stepCampaign } from '../src/game/campaign.js';
import { levelRegistry } from '../src/level/registry.js';
import { validateLevel } from '../src/level/validate.js';
import { createWorld } from '../src/level/world.js';
import { isPointSafe } from '../src/shadow/query.js';

// Small real worlds (compiled levels with the analytical light field). Each death test pairs the immune
// session with a lethal control under the same conditions, so a point that is actually shaded cannot pass.
const ROOF_SPOT = { x: 0, y: 0 }; // under a floating roof slab
const OPEN_SPOT = { x: 7, y: -7 }; // nothing between it and the sky
const LAMP_SPOT = { x: -2, y: 0 }; // inside the lamp's reach, outside the pillar's wedge
const IMMUNE = { lethalLight: false };

function yardLevel(overrides = {}) {
  return {
    schemaVersion: 1,
    id: 'immunity-yard',
    theme: 'castle',
    bounds: { minX: -10, maxX: 10, minY: -10, maxY: 10 },
    start: OPEN_SPOT,
    exit: { x: 9, y: 9, w: 1, d: 1 },
    time: { min: 11, max: 13 },
    moon: null,
    rules: { lethalLight: true },
    structures: [{ id: 'roof', type: 'block', x: 0, y: 0, w: 6, d: 6, z0: 2.5, h: 3 }],
    ...overrides,
  };
}

const yard = (overrides) => createWorld(yardLevel(overrides));
const sunWorld = (start = OPEN_SPOT) => yard({ start });
// Night under the default moon, no lamps.
const moonWorld = () => yard({ time: { min: 20, max: 22 }, moon: undefined });
// Moonless night lit only by a lamp at the origin; the pillar casts a wedge east of it.
const lampWorld = () =>
  yard({
    start: LAMP_SPOT,
    time: { min: 20, max: 22 },
    lamps: [{ id: 'yard-lamp', x: 0, y: 0, h: 3, radius: 5, initiallyOn: false }],
    structures: [{ id: 'pillar', type: 'block', x: 1.2, y: 0, w: 0.6, d: 0.6, h: 4 }],
  });

const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false };
const press = { ...idle, interact: true };
const restart = { ...idle, restart: true };
const advance = { movement: { x: 0, y: 0, timeMode: true }, timeDirection: 1, restart: false };
const rewind = { ...advance, timeDirection: -1 };
const deathSteps = Math.ceil(DEATH.durationSeconds / SIM.stepSeconds) + 1;

/** Runs `count` fixed steps with the same input and returns the last session and every event. */
function run(session, input, count, world) {
  const events = [];
  let current = session;
  for (let index = 0; index < count; index++) {
    const result = stepSession(current, input, SIM.stepSeconds, world);
    current = result.session;
    events.push(...result.events);
  }
  return { session: current, events };
}

const types = (events) => events.map((event) => event.type);
const immuneSession = (world) => createSession(world, { ruleOverrides: IMMUNE });

/** Every session field except the rules themselves. */
const withoutRules = ({ rules: _rules, ruleOverrides: _overrides, ...rest }) => rest;
/** Every session field that does not depend on the rules (the edge warning only exists while light is lethal). */
const withoutRuleEffects = ({ exposure: _exposure, ...rest }) => withoutRules(rest);
const DANGER_EVENTS = ['dangerStarted', 'dangerEnded'];
const withoutDanger = (events) => events.filter((event) => !DANGER_EVENTS.includes(event.type));

describe('resolveRules', () => {
  it('defaults to lethal light when the level declares no rules', () => {
    expect(resolveRules(undefined, null)).toEqual({ lethalLight: true });
    expect(resolveRules({}, undefined)).toEqual(DEFAULT_RULES);
    expect(Object.isFrozen(resolveRules(undefined, null))).toBe(true);
  });

  it('applies a boolean lethalLight override over the level rules', () => {
    expect(resolveRules({ lethalLight: true }, IMMUNE)).toEqual({ lethalLight: false });
    expect(resolveRules({ lethalLight: false }, { lethalLight: true })).toEqual({ lethalLight: true });
    expect(resolveRules({ lethalLight: false }, {})).toEqual({ lethalLight: false });
    expect(resolveRules({ lethalLight: false }, null)).toEqual({ lethalLight: false });
  });

  it('ignores non-boolean and unknown override keys', () => {
    const overrides = /** @type {any} */ ({ lethalLight: 'false', sunlightKills: false });
    expect(resolveRules({ lethalLight: true }, overrides)).toEqual({ lethalLight: true });
    expect(createSession(sunWorld(), { ruleOverrides: overrides }).ruleOverrides).toBe(null);
  });

  it('never mutates the level rules or the overrides', () => {
    const levelRules = Object.freeze({ lethalLight: true });
    const overrides = Object.freeze({ lethalLight: false });
    expect(() => resolveRules(levelRules, overrides)).not.toThrow();
    expect(resolveRules(levelRules, overrides)).not.toBe(overrides);
  });

  it('creates an override only for an explicit immune stage load', () => {
    expect(stageRuleOverrides({ immune: true })).toEqual({ lethalLight: false });
    expect(stageRuleOverrides({ immune: false })).toBe(null);
    expect(stageRuleOverrides({})).toBe(null);
    expect(stageRuleOverrides(undefined)).toBe(null);
  });
});

describe('light death with immunity', () => {
  it('immune session does not die with its center in direct sunlight', () => {
    const world = sunWorld();
    const lethal = run(createSession(world), idle, 1, world);
    expect(lethal.session.field.lights.map((light) => light.kind)).toEqual(['sun']);
    expect(types(lethal.events)).toEqual(['died']);

    const immune = run(immuneSession(world), advance, 60, world);
    expect(types(immune.events)).not.toContain('died');
    expect(immune.session.phase).toBe('alive');
    expect(isPointSafe(immune.session.player, immune.session.field)).toBe(false);
  });

  it('immune session does not die in moonlight', () => {
    const world = moonWorld();
    const lethal = run(createSession(world), idle, 1, world);
    expect(lethal.session.lighting.lights.map((light) => light.id)).toEqual(['moon']);
    expect(types(lethal.events)).toEqual(['died']);

    const immune = run(immuneSession(world), advance, 60, world);
    expect(types(immune.events)).not.toContain('died');
    expect(immune.session.phase).toBe('alive');
    expect(isPointSafe(immune.session.player, immune.session.field)).toBe(false);
  });

  it("immune session does not die inside an active lamp's reach outside its shadows", () => {
    const world = lampWorld();
    const lethal = stepSession(createSession(world), press, SIM.stepSeconds, world);
    expect(types(lethal.events)).toEqual(['lampToggled', 'died']);

    const lit = stepSession(immuneSession(world), press, SIM.stepSeconds, world);
    expect(types(lit.events)).toEqual(['lampToggled']);
    expect(lit.session.lighting.lights.map((light) => light.kind)).toEqual(['lamp']);
    const immune = run(lit.session, idle, 60, world);
    expect(types(immune.events)).not.toContain('died');
    expect(immune.session.phase).toBe('alive');
    expect(isPointSafe(immune.session.player, immune.session.field)).toBe(false);
  });

  it('level json with lethalLight false disables light death without overrides', () => {
    const level = yardLevel({ rules: { lethalLight: false } });
    expect(validateLevel(level).ok).toBe(true);
    const world = createWorld(level);
    const session = createSession(world);
    expect(session.rules).toEqual({ lethalLight: false });
    expect(session.ruleOverrides).toBe(null);
    const result = run(session, advance, 60, world);
    expect(types(result.events)).not.toContain('died');
    expect(run(result.session, restart, 1, world).session.rules).toEqual({ lethalLight: false });
    // The JSON rule and an immune stage load yield the same effective rule.
    expect(createSession(sunWorld(), { ruleOverrides: stageRuleOverrides({ immune: true }) }).rules).toEqual(
      session.rules,
    );
  });

  it('immune session still completes when its center enters the exit in light', () => {
    const world = sunWorld({ x: 7.5, y: 9 });
    const walk = { ...idle, movement: { x: 1, y: 0, timeMode: false } };
    const lethal = run(createSession(world), walk, 60, world);
    expect(types(lethal.events)[0]).toBe('died');

    const immune = run(immuneSession(world), walk, 60, world);
    expect(types(immune.events)).toEqual(['completed']);
    expect(immune.session.phase).toBe('complete');
  });
});

describe('immunity scope', () => {
  it('restart keeps the runtime override within the same stage load', () => {
    const world = sunWorld();
    const moved = run(immuneSession(world), advance, 40, world).session;
    const { session, events } = stepSession(moved, restart, SIM.stepSeconds, world);
    expect(events).toEqual([{ type: 'reset', cause: 'restart' }]);
    expect(session).toEqual(immuneSession(world));
    expect(types(run(session, idle, 30, world).events)).not.toContain('died');
  });

  it('death reset keeps the runtime override within the same stage load', () => {
    const world = sunWorld();
    // Dying first, then switching mid-death: the death stands, and the following reset is immune.
    const dying = stepSession(createSession(world), idle, SIM.stepSeconds, world).session;
    expect(dying.phase).toBe('dying');
    const switched = withRuleOverrides(dying, IMMUNE, world);
    expect(switched.phase).toBe('dying');
    expect(switched.deathElapsed).toBe(dying.deathElapsed);
    const { session, events } = run(switched, idle, deathSteps, world);
    expect(events).toContainEqual({ type: 'reset', cause: 'death' });
    expect(session).toEqual(immuneSession(world));
    expect(types(run(session, idle, 30, world).events)).not.toContain('died');
  });

  it('session created without overrides resets to lethal light', () => {
    const world = sunWorld();
    const dying = stepSession(createSession(world), idle, SIM.stepSeconds, world).session;
    const reset = run(dying, idle, deathSteps - 1, world).session;
    expect(reset.clock.step).toBe(0);
    expect(reset.phase).toBe('alive');
    expect(reset.rules).toEqual({ lethalLight: true });
    expect(reset.ruleOverrides).toBe(null);
    expect(types(run(reset, idle, 1, world).events)).toEqual(['died']);
  });

  it('a fresh session for the same world without overrides is lethal again', () => {
    const world = sunWorld();
    run(immuneSession(world), advance, 30, world);
    expect(types(run(createSession(world), idle, 1, world).events)).toEqual(['died']);
  });

  it('mid-scene withRuleOverrides makes the next step immune without changing player, clock or lamps', () => {
    const world = lampWorld();
    // Stand in the pillar's wedge, light the lamp, and move the clock before switching.
    let session = { ...createSession(world), player: { ...createSession(world).player, x: 2.3 } };
    session = run(stepSession(session, press, SIM.stepSeconds, world).session, advance, 20, world).session;
    expect(session.phase).toBe('alive');
    const switched = withRuleOverrides(session, IMMUNE, world);
    expect(withoutRules(switched)).toEqual(withoutRules(session));
    expect(switched.player).toBe(session.player);
    expect(switched.clock).toBe(session.clock);
    expect(switched.lampLog).toBe(session.lampLog);
    expect(switched.rules).toEqual({ lethalLight: false });
    expect(switched.ruleOverrides).toEqual(IMMUNE);

    const exposed = (state) => ({ ...state, player: { ...state.player, x: LAMP_SPOT.x } });
    expect(types(stepSession(exposed(session), idle, SIM.stepSeconds, world).events)).toEqual(['died']);
    expect(types(stepSession(exposed(switched), idle, SIM.stepSeconds, world).events)).toEqual([]);
    // The switch is symmetric.
    const lethalAgain = withRuleOverrides(switched, { lethalLight: true }, world);
    expect(types(stepSession(exposed(lethalAgain), idle, SIM.stepSeconds, world).events)).toEqual(['died']);
  });

  it('rewinding to before a mid-scene switch keeps the immunity', () => {
    const world = sunWorld(ROOF_SPOT);
    const later = run(createSession(world), advance, 60, world).session;
    expect(later.phase).toBe('alive');
    const switched = withRuleOverrides(later, IMMUNE, world);
    const rewound = run(switched, rewind, 120, world).session;
    expect(rewound.clock.step).toBe(0);
    expect(rewound.rules).toEqual({ lethalLight: false });
    const walked = { ...rewound, player: { ...rewound.player, ...OPEN_SPOT } };
    expect(types(run(walked, idle, 10, world).events)).not.toContain('died');
  });

  it('never carries immunity into the next stage', () => {
    const worlds = { a: sunWorld({ x: 7.5, y: 9 }), b: sunWorld() };
    const order = ['a', 'b'];
    let state = createCampaign('a', worlds, { immune: true });
    expect(state.session.rules).toEqual({ lethalLight: false });
    for (let index = 0; index < 60 && state.session.phase !== 'complete'; index++) {
      state = stepCampaign(
        state,
        { ...idle, movement: { x: 1, y: 0, timeMode: false } },
        SIM.stepSeconds,
        worlds,
      ).campaign;
    }
    expect(state.session.phase).toBe('complete');
    const next = advanceCampaign(state, worlds, order);
    expect(next.stageId).toBe('b');
    expect(next.session.ruleOverrides).toBe(null);
    expect(next.session.rules).toEqual({ lethalLight: true });
    expect(createCampaign('b', worlds).session.ruleOverrides).toBe(null);
  });

  it('keeps every registered stage lethal by default', () => {
    for (const id of levelRegistry.allIds) {
      const session = createSession(createWorld(levelRegistry.getLevel(id)));
      expect(session.rules, id).toEqual({ lethalLight: true });
      expect(session.ruleOverrides, id).toBe(null);
    }
  });
});

describe('immunity determinism', () => {
  const script = [
    [press, 1],
    [advance, 30],
    [{ ...idle, movement: { x: -1, y: 0.5, timeMode: false } }, 40],
    [rewind, 20],
    [advance, 25],
    [restart, 1],
    [advance, 15],
  ];

  /** @param {any} world @param {any} initial */
  function replay(world, initial) {
    const sessions = [];
    const events = [];
    let session = initial;
    for (const [input, count] of script) {
      const result = run(session, input, count, world);
      session = result.session;
      sessions.push(session);
      events.push(...result.events);
    }
    return { sessions, events };
  }

  it('same overrides and inputs produce identical sessions and events', () => {
    const world = lampWorld();
    const first = replay(world, immuneSession(world));
    expect(types(first.events)).toContain('lampToggled');
    expect(types(first.events)).not.toContain('died');
    expect(replay(world, immuneSession(world))).toEqual(first);
  });

  it('immunity does not change clock, light field, lamp log or mechanism parts for the same inputs', () => {
    // A sheltered creature never dies, so both runs see the same inputs take effect.
    const world = sunWorld(ROOF_SPOT);
    const still = [
      [advance, 50],
      [rewind, 30],
      [restart, 1],
      [advance, 70],
    ];
    const lethal = [];
    const immune = [];
    let a = createSession(world);
    let b = immuneSession(world);
    for (const [input, count] of still) {
      const left = run(a, input, count, world);
      const right = run(b, input, count, world);
      a = left.session;
      b = right.session;
      lethal.push(withoutRuleEffects(a), withoutDanger(left.events));
      immune.push(withoutRuleEffects(b), withoutDanger(right.events));
    }
    expect(a.phase).toBe('alive');
    expect(immune).toEqual(lethal);
  });
});
