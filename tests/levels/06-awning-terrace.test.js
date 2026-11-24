import { describe, expect, it } from 'vitest';
import { loadRegisteredLevel, replaySolution, sampleWorld, windowTicks } from '../helpers/level-harness.js';
import { crossingWidth, legOf, openHours, routeOpen, withoutMechanisms } from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('awning-terrace');
const H_A = 10;
const H_B = 13.5;
const START = { x: -16, y: -2.5 };
const REST = { x: -1.5, y: -2.5 };
const EXIT = { x: 13.5, y: 1.5 };
const ON_A = { x: -8.5, y: 1.8 };
const ON_B = { x: 6, y: 1.8 };
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 20000;
const FABRIC = ['awning'];

const solutionWith = (first, second) => [
  { advanceTo: first },
  { walkTo: [START.x, 1.8] },
  { walkTo: [REST.x, 1.8] },
  { walkTo: [REST.x, REST.y] },
  { advanceTo: second },
  { walkTo: [REST.x, 1.8] },
  { walkTo: [EXIT.x, 1.8] },
];

describe('Stage 6: The Awning Terrace', () => {
  it('uses exactly two awnings and solves with two advances and no rewind', () => {
    const stage = fixture();
    expect(stage.level.mechanisms.map((item) => item.type)).toEqual(['awning', 'awning']);
    expect(stage.level.solution.filter((step) => 'advanceTo' in step)).toHaveLength(2);
    expect(stage.level.solution.some((step) => 'rewindTo' in step || 'interact' in step)).toBe(false);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('orders the two crossings in disjoint bands around their targets', () => {
    const stage = fixture();
    const first = openHours(legOf(stage, START, REST));
    const second = openHours(legOf(stage, REST, EXIT));
    expect(Math.max(...first)).toBeLessThan(Math.min(...second));
    for (const hour of [H_A - 0.25, H_A, H_A + 0.25]) expect(first).toContain(hour);
    for (const hour of [H_B - 0.25, H_B, H_B + 0.25]) expect(second).toContain(hour);
  });

  it(
    'has no frozen-clock route, but a forward-only route',
    () => {
      const stage = fixture();
      expect(openHours(stage)).toEqual([]);
      expect(searchTimeExpanded(stage, { ...SEARCH, forwardOnly: true }).found).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it('keeps both shelters safe at every tick with the fabric ignored', () => {
    const stage = fixture();
    for (const hour of windowTicks(stage)) {
      const sample = sampleWorld(stage, hour, 0, { excludeRoles: FABRIC });
      expect(sample.isSafe(START), `${hour}`).toBe(true);
      expect(sample.isSafe(REST), `${hour}`).toBe(true);
    }
    const hold = replaySolution(stage, {
      solution: [...solutionWith(H_A, H_A).slice(0, 4), { advanceTo: stage.window.max }, { rewindTo: stage.window.min }],
    });
    expect(hold.died).toBe(false);
  });

  it.each([
    ['first', H_A - 0.25, [-12.5, -4.5]],
    ['first', H_A, [-12.5, -4.5]],
    ['first', H_A + 0.25, [-12.5, -4.5]],
    ['second', H_B - 0.25, [1.5, 10.5]],
    ['second', H_B, [1.5, 10.5]],
    ['second', H_B + 0.25, [1.5, 10.5]],
  ])('keeps the %s crossing 3 units wide at %s', (_name, hour, span) => {
    expect(crossingWidth(sampleWorld(fixture(), hour), 'x', span, [-0.5, 4.5])).toBeGreaterThanOrEqual(3);
  });

  it(
    'needs both awnings, even with rewinding',
    () => {
      const stage = fixture();
      expect(routeOpen(legOf(withoutMechanisms(stage, 'no-first', ['first-awning']), START, REST), H_A)).toBe(false);
      expect(routeOpen(legOf(withoutMechanisms(stage, 'no-second', ['second-awning']), REST, EXIT), H_B)).toBe(false);
      expect(searchTimeExpanded(withoutMechanisms(stage, 'no-first', ['first-awning']), SEARCH).found).toBe(false);
      expect(searchTimeExpanded(withoutMechanisms(stage, 'no-second', ['second-awning']), SEARCH).found).toBe(false);
      expect(searchTimeExpanded(stage, SEARCH).found).toBe(true);
    },
    SEARCH_BUDGET_MS * 2,
  );

  it('makes each crossing lethal while its awning is rolled up', () => {
    const stage = fixture();
    expect(sampleWorld(stage, 12).isSafe(ON_A)).toBe(false);
    expect(sampleWorld(stage, H_A).isSafe(ON_A)).toBe(true);
    expect(sampleWorld(stage, H_A).isSafe(ON_B)).toBe(false);
    expect(sampleWorld(stage, H_B).isSafe(ON_B)).toBe(true);
    const early = replaySolution(stage, {
      solution: [{ advanceTo: 12 }, { walkTo: [START.x, 1.8] }, { walkTo: [ON_A.x, ON_A.y] }],
    });
    expect(early.died).toBe(true);
  });

  it.each([
    [H_A - 0.25, H_B],
    [H_A + 0.25, H_B],
    [H_A, H_B - 0.25],
    [H_A, H_B + 0.25],
    [H_A - 0.25, H_B - 0.25],
    [H_A - 0.25, H_B + 0.25],
    [H_A + 0.25, H_B - 0.25],
    [H_A + 0.25, H_B + 0.25],
  ])('completes with targets %s and %s', (first, second) => {
    expect(replaySolution(fixture(), { solution: solutionWith(first, second) }).completed).toBe(true);
  });

  it('recovers from overshooting either awning while sheltered', () => {
    const stage = fixture();
    const pastFirst = replaySolution(stage, {
      solution: [{ advanceTo: 12 }, { rewindTo: H_A }, ...solutionWith(H_A, H_B).slice(1)],
    });
    expect(pastFirst.completed).toBe(true);
    const steps = solutionWith(H_A, H_B);
    const pastSecond = replaySolution(stage, {
      solution: [...steps.slice(0, 4), { advanceTo: 15.5 }, { rewindTo: H_B }, ...steps.slice(5)],
    });
    expect(pastSecond.completed).toBe(true);
    expect(pastSecond.died).toBe(false);
  });
});
