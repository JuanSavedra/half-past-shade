import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../src/config.js';
import {
  fixtureFromLevel,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  staticRoute,
  windowTicks,
} from '../helpers/level-harness.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('reaching-the-castle');
const H_F = 9.75;
const H_R = 7.4;
const REST = { x: -1, y: 3.4 };
const GATE = { x: -17.5, y: 3.4 };
const LIT_ON_B = { x: -8, y: 3.4 };
const LIT_ON_A = { x: 6, y: 3.4 };
const SWEEP_STEP = 0.05;

const leg = (from, to) => {
  const { level } = fixture();
  return fixtureFromLevel({
    ...level,
    id: 'leg',
    start: from,
    exit: { x: to.x, y: to.y, w: 1, d: 1 },
    solution: undefined,
  });
};
const routeOpen = (stage, hour) => staticRoute(stage, sampleWorld(stage, hour)) !== null;
const sweep = (stage) => {
  const open = [];
  for (let step = 0; ; step++) {
    const hour = stage.window.min + step * SWEEP_STEP;
    if (hour > stage.window.max + 1e-9) return open;
    if (routeOpen(stage, hour)) open.push(hour);
  }
};
const solutionWith = (advance, rewind) => [
  { advanceTo: advance },
  { walkTo: [REST.x, REST.y] },
  { rewindTo: rewind },
  { walkTo: [GATE.x, GATE.y] },
];

describe('Stage 3: Reaching the Castle', () => {
  it('completes in the order advance, first crossing, rest, rewind, second crossing', () => {
    const stage = fixture();
    expect(Object.keys(stage.level.solution[0])).toEqual(['advanceTo']);
    expect(Object.keys(stage.level.solution[2])).toEqual(['rewindTo']);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('has no complete static route at any sampled hour', () => {
    expect(sweep(fixture())).toEqual([]);
  });

  it('closes the gate crossing before the first crossing opens', () => {
    const first = sweep(leg(fixture().level.start, REST));
    const second = sweep(leg(REST, GATE));
    expect(first.length).toBeGreaterThan(0);
    expect(second.length).toBeGreaterThan(0);
    expect(Math.max(...second)).toBeLessThan(Math.min(...first));
    expect(first.some((hour) => Math.abs(hour - H_F) < 1e-9)).toBe(true);
    expect(second.some((hour) => Math.abs(hour - H_R) < 1e-9)).toBe(true);
  });

  it('needs a rewind: a forward-only search fails where a rewinding search succeeds', () => {
    const stage = fixture();
    expect(searchTimeExpanded(stage, { forwardOnly: true }).found).toBe(false);
    expect(searchTimeExpanded(stage).found).toBe(true);
    const fromRest = leg(REST, GATE);
    expect(searchTimeExpanded(fromRest, { forwardOnly: true, hourMin: H_F }).found).toBe(false);
  });

  it('keeps the rest pocket safe at every tick and through real clock holds', () => {
    const stage = fixture();
    for (const hour of windowTicks(stage)) expect(sampleWorld(stage, hour).isSafe(REST), `${hour}`).toBe(true);
    const result = replaySolution(stage, {
      solution: [
        { advanceTo: H_F },
        { walkTo: [REST.x, REST.y] },
        { advanceTo: stage.window.max },
        { rewindTo: stage.window.min },
      ],
    });
    expect(result.died).toBe(false);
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
    const result = replaySolution(fixture(), { solution: solutionWith(advance, rewind) });
    expect(result.completed).toBe(true);
  });

  it.each([
    ['first', H_F - 0.25, 2.5, 9.5],
    ['first', H_F, 2.5, 9.5],
    ['first', H_F + 0.25, 2.5, 9.5],
    ['second', H_R - 0.25, -12.5, -4.5],
    ['second', H_R, -12.5, -4.5],
    ['second', H_R + 0.25, -12.5, -4.5],
  ])('keeps the %s crossing 3 units wide at %s', (_name, hour, fromX, toX) => {
    const sample = sampleWorld(fixture(), hour);
    const open = (x, y) =>
      sample.isSafe({ x, y }) &&
      !sample.colliders.some(
        (part) =>
          Math.abs(x - part.x) < part.w / 2 + PLAYER.radius && Math.abs(y - part.y) < part.d / 2 + PLAYER.radius,
      );
    let widest = 0;
    let run = 0;
    for (let y = -2; y <= 8; y += 0.25) {
      let clear = true;
      for (let x = fromX; x <= toX && clear; x += 0.25) clear = open(x, y);
      run = clear ? run + 0.25 : 0;
      widest = Math.max(widest, run);
    }
    expect(widest).toBeGreaterThanOrEqual(3);
  });

  it('kills on the second crossing at the later hour and on the first crossing at the start', () => {
    const stage = fixture();
    expect(sampleWorld(stage, H_F).isSafe(LIT_ON_B)).toBe(false);
    expect(sampleWorld(stage, stage.window.min).isSafe(LIT_ON_A)).toBe(false);
    const late = replaySolution(stage, {
      solution: [{ advanceTo: H_F }, { walkTo: [REST.x, REST.y] }, { walkTo: [LIT_ON_B.x, LIT_ON_B.y] }],
    });
    expect(late.died).toBe(true);
    const early = replaySolution(stage, { solution: [{ walkTo: [LIT_ON_A.x, LIT_ON_A.y] }] });
    expect(early.died).toBe(true);
  });

  it('closes the gate perimeter so the arch is the only way in', () => {
    const stage = fixture();
    const blocked = fixtureFromLevel({
      ...stage.level,
      id: 'arch-blocked',
      structures: [
        ...stage.level.structures,
        { id: 'arch-plug', type: 'wall', x: -14, y: 3.4, w: 0.9, d: 4.6, h: 4.6 },
      ],
      solution: undefined,
    });
    for (const hour of [H_R, H_F]) expect(routeOpen(leg(REST, GATE), hour) && routeOpen(blocked, hour)).toBe(false);
    const plugged = fixtureFromLevel({ ...blocked.level, id: 'arch-blocked-rest', start: REST });
    expect(routeOpen(plugged, H_R)).toBe(false);
  });
});
