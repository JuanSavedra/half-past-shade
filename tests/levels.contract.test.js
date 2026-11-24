import { describe, expect, it } from 'vitest';
import {
  LEVEL_TEST_BUDGET_MS,
  START_POLICIES,
  allLampMasks,
  assertMechanismFramesDeterministic,
  assertNoUnlitSteps,
  assertPushFreeSides,
  assertPushReplays,
  assertReplayDeterministic,
  assertSolutionCompletes,
  assertStartClearAndCovered,
  assertStartSafeThroughWindow,
  assertStartSurvivesClockSweep,
  assertValid,
  campaignIds,
  loadAllRegisteredLevels,
  loadRegisteredLevel,
  sweepStaticRoutes,
} from './helpers/level-harness.js';
import { levelRegistry } from '../src/level/registry.js';

const campaign = new Set(campaignIds());

/** Sweep cost grows with the walkable grid, so the larger follow-camera stages get a proportional budget. */
const SWEEP_BASE_AREA = 1500;
const sweepScale = ({ level: { bounds } }) =>
  Math.max(1, Math.ceil(((bounds.maxX - bounds.minX) * (bounds.maxY - bounds.minY)) / SWEEP_BASE_AREA));

describe('level contract', () => {
  it('declares an ending only on the final campaign stage', () => {
    const finalStageId = levelRegistry.plannedOrder.at(-1);
    for (const id of campaignIds()) {
      expect(Boolean(loadRegisteredLevel(id).level.ending), id).toBe(id === finalStageId);
    }
  });
  it('declares start policy exceptions only for registered levels', () => {
    const registered = new Set(loadAllRegisteredLevels().map((fixture) => fixture.id));
    for (const id of Object.keys(START_POLICIES)) expect(registered.has(id), id).toBe(true);
  });
});

for (const { id } of loadAllRegisteredLevels()) {
  describe(`level ${id}`, () => {
    const fixture = () => loadRegisteredLevel(id);

    it('passes structural validation', () => assertValid(fixture()), LEVEL_TEST_BUDGET_MS.start);

    it(
      'starts clear of colliders and under the required cover',
      () => assertStartClearAndCovered(fixture()),
      LEVEL_TEST_BUDGET_MS.start,
    );

    it(
      'has an active light at every tick of its window',
      () => assertNoUnlitSteps(fixture()),
      LEVEL_TEST_BUDGET_MS.start,
    );

    it(
      'keeps the start safe at every tick its start policy requires, with all lamps on',
      () => assertStartSafeThroughWindow(fixture()),
      LEVEL_TEST_BUDGET_MS.start,
    );

    it(
      'survives the start clock sweep required by its start policy',
      () => assertStartSurvivesClockSweep(fixture()),
      LEVEL_TEST_BUDGET_MS.start,
    );

    it(
      'keeps a free side for every pushing mechanism',
      () => assertPushFreeSides(fixture()),
      LEVEL_TEST_BUDGET_MS.start,
    );

    it(
      'pushes the creature through stepSession in both time directions at every pushing mark',
      () => assertPushReplays(fixture()),
      LEVEL_TEST_BUDGET_MS.start,
    );

    it(
      'resolves the same mechanism frames when advancing and rewinding',
      () => assertMechanismFramesDeterministic(fixture()),
      LEVEL_TEST_BUDGET_MS.replay,
    );

    if (!campaign.has(id)) return;

    it(
      'replays its solution to completion without dying',
      () => {
        const result = assertSolutionCompletes(fixture());
        expect(result.completed).toBe(true);
      },
      LEVEL_TEST_BUDGET_MS.replay,
    );

    it(
      'replays deterministically across runs and frame rates',
      () => assertReplayDeterministic(fixture()),
      LEVEL_TEST_BUDGET_MS.replay,
    );

    it(
      'runs the static exploit sweep within budget',
      () => {
        const results = sweepStaticRoutes(fixture());
        expect(results.length).toBeGreaterThan(0);
      },
      (allLampMasks(loadRegisteredLevel(id)).length > 1
        ? LEVEL_TEST_BUDGET_MS.sweepWithLamps
        : LEVEL_TEST_BUDGET_MS.sweep) * sweepScale(loadRegisteredLevel(id)),
    );
  });
}
