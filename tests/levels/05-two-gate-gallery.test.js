import { describe, expect, it } from 'vitest';
import { loadRegisteredLevel, replaySolution, sampleWorld, windowTicks } from '../helpers/level-harness.js';
import { legOf, openHours, routeOpen, withGateClosed, withoutMechanisms } from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('two-gate-gallery');
const G2 = [8.5, 10];
const G1 = [11, 13];
const H_F = 12;
const H_R = 9.25;
const START = { x: -8, y: -9 };
const ROOM = { x: -8, y: 5 };
const EXIT = { x: 10.5, y: 5 };
const YARD = { x: -8, y: -16.5 };
const TICK = 1 / 60;
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 20000;
const BAR_ROLES = ['gate-bar', 'gate-rail'];
const LINE = [START, { x: -8, y: -2 }, ROOM, { x: 7, y: 5 }, EXIT];

const solutionWith = (advance, rewind) => [
  { advanceTo: advance },
  { walkTo: [ROOM.x, ROOM.y] },
  { rewindTo: rewind },
  { walkTo: [EXIT.x, EXIT.y] },
];
const closedAt = (stage, id, hour) => sampleWorld(stage, hour).colliders.some((part) => part.structureId === id);

describe('Stage 5: The Two-Gate Gallery', () => {
  it('uses exactly two gates and solves with one advance and one rewind', () => {
    const stage = fixture();
    expect(stage.level.mechanisms.map((item) => item.type)).toEqual(['gate', 'gate']);
    expect(stage.level.solution.map((step) => Object.keys(step)[0])).toEqual([
      'advanceTo',
      'walkTo',
      'rewindTo',
      'walkTo',
    ]);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => event.type === 'pushed')).toBe(false);
  });

  it('opens each gate exactly on its interval, never together', () => {
    const stage = fixture();
    for (const [id, [from, to]] of [
      ['outer-portcullis', G1],
      ['inner-portcullis', G2],
    ]) {
      expect(closedAt(stage, id, from - TICK)).toBe(true);
      expect(closedAt(stage, id, from)).toBe(false);
      expect(closedAt(stage, id, to - TICK)).toBe(false);
      expect(closedAt(stage, id, to)).toBe(true);
    }
    for (const hour of windowTicks(stage)) {
      expect(closedAt(stage, 'outer-portcullis', hour) || closedAt(stage, 'inner-portcullis', hour)).toBe(true);
    }
  });

  it('has no frozen-clock route, and each leg opens at its own gate interval', () => {
    const stage = fixture();
    expect(openHours(stage)).toEqual([]);
    expect(routeOpen(legOf(stage, START, ROOM), H_F)).toBe(true);
    expect(routeOpen(legOf(stage, ROOM, EXIT), H_R)).toBe(true);
    expect(routeOpen(legOf(stage, START, ROOM), H_R)).toBe(false);
    expect(routeOpen(legOf(stage, ROOM, EXIT), H_F)).toBe(false);
  });

  it('needs a rewind: forward-only fails where the same search with rewinding succeeds', () => {
    const stage = fixture();
    expect(searchTimeExpanded(stage, { ...SEARCH, forwardOnly: true }).found).toBe(false);
    expect(searchTimeExpanded(stage, SEARCH).found).toBe(true);
    expect(searchTimeExpanded(legOf(stage, START, ROOM), { ...SEARCH, forwardOnly: true }).found).toBe(true);
    const fromRoom = legOf(stage, ROOM, EXIT);
    expect(searchTimeExpanded(fromRoom, { ...SEARCH, forwardOnly: true, hourMin: H_F }).found).toBe(false);
    expect(searchTimeExpanded(fromRoom, { ...SEARCH, hourMin: H_R }).found).toBe(true);
  }, SEARCH_BUDGET_MS);

  it('keeps the start and the room safe at every tick without bar shade', () => {
    const stage = fixture();
    for (const hour of windowTicks(stage)) {
      const sample = sampleWorld(stage, hour, 0, { excludeRoles: BAR_ROLES });
      expect(sample.isSafe(START), `${hour}`).toBe(true);
      expect(sample.isSafe(ROOM), `${hour}`).toBe(true);
    }
    const hold = replaySolution(stage, {
      solution: [
        { advanceTo: H_F },
        { walkTo: [ROOM.x, ROOM.y] },
        { advanceTo: stage.window.max },
        { rewindTo: stage.window.min },
      ],
    });
    expect(hold.died).toBe(false);
  });

  it('keeps the walking line safe all day with both gates open, and each gate is required', () => {
    const stage = fixture();
    const open = withoutMechanisms(stage, 'gates-open', ['outer-portcullis', 'inner-portcullis']);
    expect(openHours(open, 0.5).length).toBeGreaterThan(0);
    for (const hour of windowTicks(open)) {
      for (const point of LINE) expect(sampleWorld(open, hour).isSafe(point), `${hour}`).toBe(true);
    }
    const noOuter = legOf(withGateClosed(stage, 'outer-closed', 'outer-portcullis'), START, ROOM);
    expect(searchTimeExpanded(noOuter, SEARCH).found).toBe(false);
    const noInner = legOf(withGateClosed(stage, 'inner-closed', 'inner-portcullis'), ROOM, EXIT);
    expect(searchTimeExpanded(noInner, SEARCH).found).toBe(false);
  }, SEARCH_BUDGET_MS);

  it('keeps the yard beside the entrance lethal while the route survives', () => {
    const stage = fixture();
    expect(sampleWorld(stage, H_F).isSafe(YARD)).toBe(false);
    const result = replaySolution(stage, {
      solution: [{ advanceTo: H_F }, { walkTo: [YARD.x, YARD.y] }],
    });
    expect(result.died).toBe(true);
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

  it('recovers from overshooting either gate interval while sheltered', () => {
    const stage = fixture();
    const pastOuter = replaySolution(stage, {
      solution: [{ advanceTo: 14 }, { rewindTo: H_F }, ...solutionWith(H_F, H_R)],
    });
    expect(pastOuter.completed).toBe(true);
    const pastInner = replaySolution(stage, {
      solution: [
        { advanceTo: H_F },
        { walkTo: [ROOM.x, ROOM.y] },
        { advanceTo: 14 },
        { rewindTo: 8 },
        { advanceTo: H_R },
        { walkTo: [EXIT.x, EXIT.y] },
      ],
    });
    expect(pastInner.completed).toBe(true);
    expect(pastInner.died).toBe(false);
  });
});
