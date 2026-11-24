import { describe, expect, it } from 'vitest';
import { loadRegisteredLevel, replaySolution, sampleWorld, windowTicks } from '../helpers/level-harness.js';
import { crossingWidth, legOf, openHours, routeOpen, variantOf, withoutMechanisms } from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('three-window-gallery');
const H_A = 9.4;
const H_B = 8.6;
const H_C = 10.2;
const START = { x: -17.5, y: -29.5 };
const REST_1 = { x: -17, y: -4 };
const REST_2 = { x: 16.8, y: -4 };
const EXIT = { x: 15.8, y: 18 };
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 30000;
const SHUTTERS = { 'first-window': 'first-shutter', 'second-window': 'second-shutter', 'third-window': 'third-shutter' };

const solutionWith = (first, second, third) => [
  { advanceTo: first },
  { walkTo: [-17, -29] },
  { walkTo: [REST_1.x, REST_1.y] },
  { rewindTo: second },
  { walkTo: [-4, -4] },
  { walkTo: [REST_2.x, REST_2.y] },
  { advanceTo: third },
  { walkTo: [EXIT.x, EXIT.y] },
];

/** The stage with one window wall replaced by a solid wall of the same footprint. */
function withSolidWall(stage, wallId) {
  const wall = stage.level.structures.find((item) => item.id === wallId);
  return variantOf(stage, `solid-${wallId}`, {
    mechanisms: stage.level.mechanisms.filter((item) => item.id !== SHUTTERS[wallId]),
    structures: stage.level.structures.map((item) =>
      item.id === wallId ? { id: wallId, type: 'wall', x: wall.x, y: wall.y, w: wall.w, d: wall.d, h: wall.h } : item,
    ),
  });
}

describe('Stage 8: The Three-Window Gallery', () => {
  it('uses exactly three shutters and solves with advance, rewind, advance', () => {
    const stage = fixture();
    expect(stage.level.mechanisms.map((item) => item.type)).toEqual(['shutter', 'shutter', 'shutter']);
    expect(
      stage.level.solution.filter((step) => !('walkTo' in step)).map((step) => Object.keys(step)[0]),
    ).toEqual(['advanceTo', 'rewindTo', 'advanceTo']);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('measures the second band before the first, and the first before the third', () => {
    const stage = fixture();
    const first = openHours(legOf(stage, START, REST_1));
    const second = openHours(legOf(stage, REST_1, REST_2));
    const third = openHours(legOf(stage, REST_2, EXIT));
    expect(Math.max(...second)).toBeLessThan(Math.min(...first));
    expect(Math.max(...first)).toBeLessThan(Math.min(...third));
    for (const [band, hour] of [
      [first, H_A],
      [second, H_B],
      [third, H_C],
    ]) {
      for (const at of [hour - 0.25, hour, hour + 0.25]) {
        expect(band.some((value) => Math.abs(value - at) < 1e-6), `${at}`).toBe(true);
      }
    }
  });

  it(
    'has no frozen-clock or forward-only route, and rewinding solves it',
    () => {
      const stage = fixture();
      expect(openHours(stage)).toEqual([]);
      expect(searchTimeExpanded(stage, { ...SEARCH, forwardOnly: true }).found).toBe(false);
      expect(searchTimeExpanded(stage, SEARCH).found).toBe(true);
      expect(searchTimeExpanded(legOf(stage, START, REST_1), { ...SEARCH, forwardOnly: true }).found).toBe(true);
    },
    SEARCH_BUDGET_MS * 2,
  );

  it(
    'needs the rewind from the first rest and the final advance from the second',
    () => {
      const stage = fixture();
      const middle = legOf(stage, REST_1, REST_2);
      expect(searchTimeExpanded(middle, { ...SEARCH, forwardOnly: true, hourMin: H_A }).found).toBe(false);
      expect(searchTimeExpanded(middle, SEARCH).found).toBe(true);
      const last = legOf(stage, REST_2, EXIT);
      expect(searchTimeExpanded(last, { ...SEARCH, hourMax: H_B }).found).toBe(false);
      expect(searchTimeExpanded(last, { ...SEARCH, forwardOnly: true, hourMin: H_B }).found).toBe(true);
    },
    SEARCH_BUDGET_MS * 2,
  );

  it('keeps the start and both rests safe at every tick with all shutters open', () => {
    const stage = fixture();
    const open = withoutMechanisms(stage, 'all-open', ['first-shutter', 'second-shutter', 'third-shutter']);
    for (const hour of windowTicks(open)) {
      const sample = sampleWorld(open, hour);
      for (const point of [START, REST_1, REST_2]) expect(sample.isSafe(point), `${hour}`).toBe(true);
    }
    const hold = replaySolution(stage, {
      solution: [
        ...solutionWith(H_A, H_B, H_C).slice(0, 3),
        { advanceTo: stage.window.max },
        { rewindTo: stage.window.min },
      ],
    });
    expect(hold.died).toBe(false);
  });

  it('needs each shutter: an always-open window blocks its leg at every hour', () => {
    const stage = fixture();
    for (const [id, from, to] of [
      ['first-shutter', START, REST_1],
      ['second-shutter', REST_1, REST_2],
      ['third-shutter', REST_2, EXIT],
    ]) {
      expect(openHours(legOf(withoutMechanisms(stage, `no-${id}`, [id]), from, to)), id).toEqual([]);
    }
  });

  it('isolates each closure with solid-wall controls', () => {
    const stage = fixture();
    const solidFirst = withSolidWall(stage, 'first-window');
    expect(routeOpen(legOf(solidFirst, START, REST_1), H_B)).toBe(true);
    expect(routeOpen(legOf(solidFirst, REST_1, REST_2), H_B)).toBe(true);
    const solidSecond = withSolidWall(stage, 'second-window');
    expect(routeOpen(legOf(solidSecond, START, REST_1), H_A)).toBe(true);
    expect(routeOpen(legOf(solidSecond, REST_1, REST_2), H_A)).toBe(true);
    const solidThird = withSolidWall(stage, 'third-window');
    expect(routeOpen(legOf(solidThird, REST_1, REST_2), H_B)).toBe(true);
    expect(routeOpen(legOf(solidThird, REST_2, EXIT), H_B)).toBe(true);
  });

  it.each([
    ['first', H_A, 'y', [-25, -11], [-20, -15.5]],
    ['second', H_B, 'x', [-5.5, 10], [-7, -2.5]],
    ['third', H_C, 'y', [3, 14], [13.5, 18]],
  ])('keeps the %s crossing 3 units wide at its target and margins', (_name, hour, axis, span, across) => {
    for (const at of [hour - 0.25, hour, hour + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('completes for all eight margin combinations', () => {
    for (const first of [H_A - 0.25, H_A + 0.25]) {
      for (const second of [H_B - 0.25, H_B + 0.25]) {
        for (const third of [H_C - 0.25, H_C + 0.25]) {
          expect(replaySolution(fixture(), { solution: solutionWith(first, second, third) }).completed).toBe(true);
        }
      }
    }
  });

  it('recovers from overshoots at each shelter', () => {
    const stage = fixture();
    const steps = solutionWith(H_A, H_B, H_C);
    const result = replaySolution(stage, {
      solution: [
        { advanceTo: stage.window.max },
        { rewindTo: H_A },
        ...steps.slice(1, 3),
        { rewindTo: stage.window.min },
        { advanceTo: H_B },
        ...steps.slice(4, 6),
        { advanceTo: stage.window.max },
        { rewindTo: H_C },
        steps[7],
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });
});
