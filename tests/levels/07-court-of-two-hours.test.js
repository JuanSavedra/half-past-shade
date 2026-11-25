import { describe, expect, it } from 'vitest';
import { loadRegisteredLevel, replaySolution, sampleWorld, windowTicks } from '../helpers/level-harness.js';
import {
  crossingWidth,
  legOf,
  openHours,
  routeOpen,
  variantOf,
  withGateClosed,
  withoutMechanisms,
} from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('court-of-two-hours');
const H_F = 15.25;
const H_R = 10.75;
const START = { x: -9, y: -14 };
const REST = { x: -11.5, y: 6 };
const EXIT = { x: 14, y: 5 };
const ON_A = { x: -9, y: -8 };
const ON_B = { x: 7, y: 5 };
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 25000;
const IGNORED = ['awning', 'gate-bar', 'gate-rail'];

const toRest = [{ walkTo: [-9, 0.8] }, { walkTo: [-11.5, 1.4] }, { walkTo: [REST.x, REST.y] }];
const solutionWith = (advance, rewind) => [
  { advanceTo: advance },
  ...toRest,
  { rewindTo: rewind },
  { walkTo: [-8, 5] },
  { walkTo: [EXIT.x, EXIT.y] },
];
const closedAt = (stage, id, hour) => sampleWorld(stage, hour).colliders.some((part) => part.structureId === id);
const withoutOccluder = (stage, id, pieceId) => {
  const piece = stage.level.structures.find((item) => item.id === pieceId);
  return variantOf(stage, id, {
    structures: [
      ...stage.level.structures.filter((item) => item.id !== pieceId),
      { id: `${pieceId}-collider`, type: 'block', x: piece.x, y: piece.y, w: piece.w, d: piece.d, h: 0.05 },
    ],
  });
};

describe('Stage 7: The Court of Two Hours', () => {
  it('uses exactly two gates and two awnings and solves with one advance and one rewind', () => {
    const stage = fixture();
    expect(stage.level.mechanisms.map((item) => item.type).sort()).toEqual(['awning', 'awning', 'gate', 'gate']);
    expect(stage.level.solution.filter((step) => 'advanceTo' in step)).toHaveLength(1);
    expect(stage.level.solution.filter((step) => 'rewindTo' in step)).toHaveLength(1);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => event.type === 'pushed')).toBe(false);
  });

  it('measures an early second band and a later first band, disjoint and around their targets', () => {
    const stage = fixture();
    const first = openHours(legOf(stage, START, REST));
    const second = openHours(legOf(stage, REST, EXIT));
    expect(Math.max(...second)).toBeLessThan(Math.min(...first));
    for (const hour of [H_F - 0.25, H_F, H_F + 0.25]) expect(first).toContain(hour);
    for (const hour of [H_R - 0.25, H_R, H_R + 0.25]) expect(second).toContain(hour);
    expect(stage.level.mechanisms.find((item) => item.id === 'second-gate').openTo).toBeLessThan(Math.min(...first));
  });

  it('keeps the first crossing dark only with its fabric, even with both gates open at the early target', () => {
    const stage = fixture();
    expect(closedAt(stage, 'first-gate', H_R)).toBe(false);
    expect(closedAt(stage, 'second-gate', H_R)).toBe(false);
    expect(sampleWorld(stage, H_R).isSafe(ON_A)).toBe(false);
    expect(routeOpen(legOf(stage, START, REST), H_R)).toBe(false);
    expect(closedAt(stage, 'second-gate', H_F)).toBe(true);
    expect(openHours(stage)).toEqual([]);
  });

  it(
    'needs a rewind: forward-only fails where rewinding succeeds',
    () => {
      const stage = fixture();
      expect(searchTimeExpanded(stage, { ...SEARCH, forwardOnly: true }).found).toBe(false);
      expect(searchTimeExpanded(stage, SEARCH).found).toBe(true);
      expect(searchTimeExpanded(legOf(stage, START, REST), { ...SEARCH, forwardOnly: true }).found).toBe(true);
      const fromRest = legOf(stage, REST, EXIT);
      expect(searchTimeExpanded(fromRest, { ...SEARCH, forwardOnly: true, hourMin: H_F }).found).toBe(false);
    },
    SEARCH_BUDGET_MS * 2,
  );

  it('keeps the start and the lodge safe at every tick without fabric or bar shade', () => {
    const stage = fixture();
    for (const hour of windowTicks(stage)) {
      const sample = sampleWorld(stage, hour, 0, { excludeRoles: IGNORED });
      expect(sample.isSafe(START), `${hour}`).toBe(true);
      expect(sample.isSafe(REST), `${hour}`).toBe(true);
    }
    const hold = replaySolution(stage, {
      solution: [{ advanceTo: H_F }, ...toRest, { advanceTo: stage.window.max }, { rewindTo: stage.window.min }],
    });
    expect(hold.died).toBe(false);
  });

  it('has open-but-lit and closed-but-shaded witnesses for each gate', () => {
    const stage = fixture();
    expect(closedAt(stage, 'first-gate', 12)).toBe(false);
    expect(sampleWorld(stage, 12).isSafe(ON_A)).toBe(false);
    expect(closedAt(stage, 'first-gate', 15.65)).toBe(true);
    expect(routeOpen(legOf(stage, START, REST), 15.65)).toBe(false);
    const firstOpen = withoutMechanisms(stage, 'first-open', ['first-gate']);
    expect(routeOpen(legOf(firstOpen, START, REST), 15.65)).toBe(true);

    expect(closedAt(stage, 'second-gate', 12.5)).toBe(false);
    expect(sampleWorld(stage, 12.5).isSafe(ON_B)).toBe(false);
    expect(closedAt(stage, 'second-gate', 9.75)).toBe(true);
    expect(routeOpen(legOf(stage, REST, EXIT), 9.75)).toBe(false);
    const secondOpen = withoutMechanisms(stage, 'second-open', ['second-gate']);
    expect(routeOpen(legOf(secondOpen, REST, EXIT), 9.75)).toBe(true);
  });

  it(
    'needs each awning and each gate',
    () => {
      const stage = fixture();
      for (const id of ['first-awning', 'second-awning']) {
        expect(searchTimeExpanded(withoutMechanisms(stage, `no-${id}`, [id]), SEARCH).found, id).toBe(false);
      }
      for (const id of ['first-gate', 'second-gate']) {
        expect(searchTimeExpanded(withGateClosed(stage, `closed-${id}`, id), SEARCH).found, id).toBe(false);
      }
    },
    SEARCH_BUDGET_MS * 2,
  );

  it('needs the low wall and the buttress shadows at their targets', () => {
    const stage = fixture();
    for (const hour of [H_F - 0.25, H_F, H_F + 0.25]) {
      expect(routeOpen(legOf(withoutOccluder(stage, 'no-low-wall', 'low-wall'), START, REST), hour)).toBe(false);
    }
    for (const hour of [H_R - 0.25, H_R, H_R + 0.25]) {
      expect(routeOpen(legOf(withoutOccluder(stage, 'no-buttress', 'buttress'), REST, EXIT), hour)).toBe(false);
    }
  });

  it('needs the buttress hood, which bridges the buttress shadow and the fabric where the buttress steps down', () => {
    const stage = fixture();
    const noHood = variantOf(stage, 'no-hood', {
      structures: stage.level.structures.filter((item) => item.id !== 'buttress-hood'),
    });
    for (const hour of [H_R - 0.25, H_R, H_R + 0.25]) {
      expect(crossingWidth(sampleWorld(noHood, hour), 'x', [-4, 10], [3, 7]), `${hour}`).toBeLessThan(3);
    }
    expect(replaySolution(noHood).completed).toBe(false);
  });

  it.each([
    ['first', H_F - 0.25, 'y', [-10.5, -1], [-12.5, -7.5]],
    ['first', H_F, 'y', [-10.5, -1], [-12.5, -7.5]],
    ['first', H_F + 0.25, 'y', [-10.5, -1], [-12.5, -7.5]],
    ['second', H_R - 0.25, 'x', [-4, 10], [3, 7]],
    ['second', H_R, 'x', [-4, 10], [3, 7]],
    ['second', H_R + 0.25, 'x', [-4, 10], [3, 7]],
  ])('keeps the %s crossing 3 units wide at %s', (_name, hour, axis, span, across) => {
    expect(crossingWidth(sampleWorld(fixture(), hour), axis, span, across)).toBeGreaterThanOrEqual(3);
  });

  it.each([
    [H_F - 0.25, H_R],
    [H_F + 0.25, H_R],
    [H_F, H_R - 0.25],
    [H_F, H_R + 0.25],
    [H_F - 0.25, H_R - 0.25],
    [H_F - 0.25, H_R + 0.25],
    [H_F + 0.25, H_R - 0.25],
    [H_F + 0.25, H_R + 0.25],
  ])('completes with targets %s and %s', (advance, rewind) => {
    expect(replaySolution(fixture(), { solution: solutionWith(advance, rewind) }).completed).toBe(true);
  });

  it('recovers from an overshoot at the start and from a wrong rewind in the lodge', () => {
    const stage = fixture();
    const overshoot = replaySolution(stage, {
      solution: [{ advanceTo: 16 }, { rewindTo: H_F }, ...solutionWith(H_F, H_R).slice(1)],
    });
    expect(overshoot.completed).toBe(true);
    const wrongRewind = replaySolution(stage, {
      solution: [
        { advanceTo: H_F },
        ...toRest,
        { rewindTo: 9 },
        { advanceTo: H_R },
        { walkTo: [-8, 5] },
        { walkTo: [EXIT.x, EXIT.y] },
      ],
    });
    expect(wrongRewind.completed).toBe(true);
    expect(wrongRewind.died).toBe(false);
  });
});
