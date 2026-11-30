// Simulation benchmarks: `npm run bench`. Not part of `npm test` or CI (timings vary by machine).
// Worlds are built through the production path (registry, validateLevel, compileLevel, createWorld), plus a
// night stress fixture that is not registered anywhere: four lit lamps, the moon, and one mechanism of each type.
// Benchmarks never assert on time; the per-step table printed at the end feeds the performance budget in docs/performance.md.
// Vitest runs these through Vite's module runner, whose export getters make every cross-module call slower than
// in the bundled game: read the absolute numbers as an upper bound and compare runs on the same machine.
import { afterAll, test } from 'vitest';
import { SIM } from '../src/config.js';
import { levelRegistry } from '../src/level/registry.js';
import { compileLevel } from '../src/level/compile.js';
import { formatLevelErrors, validateLevel } from '../src/level/validate.js';
import { createWorld } from '../src/level/world.js';
import { previousStageIds } from '../src/game/campaign.js';
import { createSession, stepSession } from '../src/game/session.js';
import { EMPTY_LAMP_LOG, getLampStates } from '../src/game/lamps.js';
import { directionalLighting, getLighting } from '../src/time/lighting.js';
import { clockHour, getClockMaxStep } from '../src/time/clock.js';
import nightStress from './fixtures/night-stress.json';

/** Tinybench run options: a few full sweeps per case keep `npm run bench` to a few minutes. */
const RUN = { time: 0, iterations: 8, warmupTime: 0, warmupIterations: 2 };
/** Instrumented sweeps per world for the per-step table (each sweep goes forward to max and back to min). */
const TABLE_SWEEPS = 5;
const TIMEOUT_MS = 300_000;

/** @param {any} level */
function buildWorld(level) {
  const { ok, errors } = validateLevel(level);
  if (!ok) throw new Error(formatLevelErrors(level.id, errors));
  return createWorld(level, compileLevel(level));
}

const worlds = [
  ...levelRegistry.allIds.map((id) => ({
    id,
    level: levelRegistry.getLevel(id),
    world: buildWorld(levelRegistry.getLevel(id)),
    // Earlier campaign islands drawn below the stage; each keeps its own light field (src/world/island-backdrop.js).
    history: previousStageIds(levelRegistry.order, id).map((earlier) => buildWorld(levelRegistry.getLevel(earlier))),
  })),
  { id: 'night-stress', level: nightStress, world: buildWorld(nightStress), history: [] },
];

/**
 * Holds time forward from the window start to max, then backward to min, standing still. A death (a start lit at
 * some hour) is counted and the sweep continues through the reset, as the game would.
 * @param {any} world @param {(ms: number) => void} [record] Receives each step's duration when instrumenting.
 * @returns {{ steps: number, deaths: number }}
 */
function sweepSession(world, record) {
  let session = createSession(world);
  const maxStep = getClockMaxStep(world.time);
  let steps = 0;
  let deaths = 0;
  for (const timeDirection of [1, -1]) {
    const target = timeDirection === 1 ? maxStep : 0;
    // A death reset sends the clock back to the start; the guard bounds the sweep.
    for (let guard = 0; session.clock.step !== target && guard < maxStep * 4; guard += 1) {
      const input = { movement: { x: 0, y: 0, timeMode: true }, timeDirection, restart: false, interact: false };
      const t0 = record ? performance.now() : 0;
      const result = stepSession(session, input, SIM.stepSeconds, world);
      if (record) record(performance.now() - t0);
      session = result.session;
      steps += 1;
      if (result.events.some((event) => event.type === 'died')) deaths += 1;
    }
  }
  return { steps, deaths };
}

/**
 * Light field inputs for every clock step of the window, forward then backward, with the stage's initial lamps.
 * @param {any} world
 */
function fieldInputs(world) {
  const lamps = getLampStates(world.lamps ?? [], EMPTY_LAMP_LOG, 0);
  const maxStep = getClockMaxStep(world.time);
  const inputs = [];
  for (let step = 0; step <= maxStep; step += 1) {
    const hour = clockHour({ step }, world.time);
    inputs.push({ lighting: getLighting(hour, world.sky, lamps), parts: world.mechanisms.frameAt(hour).parts });
  }
  return [...inputs, ...inputs.slice(0, -1).reverse()];
}

/** @param {any} world @param {ReturnType<typeof fieldInputs>} inputs */
function sweepField(world, inputs) {
  for (const { lighting, parts } of inputs) world.lightField.update(lighting, parts);
}

/**
 * What the island backdrop recomputes on every rendered frame while the clock moves: each earlier island's field
 * under the stage's directional lights.
 * @param {any[]} history @param {ReturnType<typeof fieldInputs>} inputs
 */
function sweepBackdrop(history, inputs) {
  for (const { lighting } of inputs) {
    const directional = directionalLighting(lighting);
    for (const world of history) world.lightField.update(directional);
  }
}

/** @param {number[]} values @param {number} q */
function quantile(values, q) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
}

/** @param {() => void} run @returns {number} Mean milliseconds per call. */
function timeEach(run, count) {
  const t0 = performance.now();
  for (let index = 0; index < count; index += 1) run();
  return (performance.now() - t0) / count;
}

for (const { id, world } of worlds) {
  test(
    id,
    async ({ bench }) => {
      await bench(`stepSession sweep: ${id}`, () => {
        sweepSession(world);
      }).run(RUN);
      const inputs = fieldInputs(world);
      await bench(`light field update: ${id}`, () => sweepField(world, inputs)).run(RUN);
    },
    TIMEOUT_MS,
  );
}

afterAll(() => {
  const rows = worlds.map(({ id, level, history }) => {
    /** @type {number[]} */
    const samples = [];
    let result = { steps: 0, deaths: 0 };
    // A fresh world per sweep, as on a stage load.
    for (let sweep = 0; sweep < TABLE_SWEEPS; sweep += 1) {
      result = sweepSession(buildWorld(level), (ms) => samples.push(ms));
    }
    const world = buildWorld(level);
    const inputs = fieldInputs(world);
    const fresh = Array.from({ length: TABLE_SWEEPS }, () => buildWorld(level));
    const field = timeEach(() => sweepField(/** @type {any} */ (fresh.pop()), inputs), TABLE_SWEEPS) / inputs.length;
    const backdrop = history.length ? timeEach(() => sweepBackdrop(history, inputs), TABLE_SWEEPS) / inputs.length : 0;
    const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
    const ms = (/** @type {number} */ value) => Number(value.toFixed(4));
    return {
      stage: id,
      stepsPerSweep: result.steps,
      deathsPerSweep: result.deaths,
      stepMeanMs: ms(mean),
      stepP99Ms: ms(quantile(samples, 0.99)),
      stepMaxMs: ms(Math.max(...samples)),
      fieldUpdateMeanMs: ms(field),
      backdropIslands: history.length,
      backdropFrameMs: ms(backdrop),
    };
  });
  console.info(`Per clock step while time is held forward then backward (${TABLE_SWEEPS} sweeps per stage):`);
  console.table(rows);
}, TIMEOUT_MS);
