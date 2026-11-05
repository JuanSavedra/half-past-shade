import { describe, expect, it } from 'vitest';
import { LAMP } from '../src/config.js';
import { findInteractableLamp, getLampStates, pruneLampLog, toggleLampInLog } from '../src/game/lamps.js';
import { buildLampPost } from '../src/level/lamp-post.js';
import { compileLevel } from '../src/level/compile.js';

const lamp = (id, x, y, initiallyOn = true) => ({ id, x, y, h: 3, radius: 5, initiallyOn });
const lamps = [lamp('north', 0, 4), lamp('south', 0, -4, false)];
const activeOf = (log, step) => getLampStates(lamps, log, step).map((state) => state.active);

describe('lamp states from the toggle log', () => {
  it('returns initiallyOn for every lamp when the log is empty', () => {
    expect(getLampStates(lamps, [], 500)).toEqual([
      { id: 'north', x: 0, y: 4, h: 3, radius: 5, active: true },
      { id: 'south', x: 0, y: -4, h: 3, radius: 5, active: false },
    ]);
  });

  it('flips a lamp once per log entry at or before the clock step', () => {
    const log = [
      { lampId: 'north', step: 10 },
      { lampId: 'south', step: 20 },
      { lampId: 'north', step: 30 },
    ];
    expect(activeOf(log, 25)).toEqual([false, true]);
    expect(activeOf(log, 40)).toEqual([true, true]);
  });

  it('ignores log entries after the queried clock step', () => {
    const log = [{ lampId: 'south', step: 100 }];
    expect(activeOf(log, 99)).toEqual([true, false]);
  });

  it('applies an entry exactly at its own clock step', () => {
    const log = [{ lampId: 'south', step: 100 }];
    expect(activeOf(log, 100)).toEqual([true, true]);
  });

  it('ignores log entries for unknown lamp ids', () => {
    expect(activeOf([{ lampId: 'ghost', step: 0 }], 10)).toEqual([true, false]);
  });
});

describe('lamp log pruning and toggling', () => {
  it('prunes entries after the current clock step and keeps entries at the current step', () => {
    const log = [
      { lampId: 'north', step: 10 },
      { lampId: 'south', step: 20 },
      { lampId: 'north', step: 21 },
    ];
    expect(pruneLampLog(log, 20)).toEqual([
      { lampId: 'north', step: 10 },
      { lampId: 'south', step: 20 },
    ]);
    expect(pruneLampLog(log, 19)).toEqual([{ lampId: 'north', step: 10 }]);
    expect(log).toHaveLength(3);
  });

  it('returns the same log array when pruning removes nothing', () => {
    const log = [{ lampId: 'north', step: 10 }];
    expect(pruneLampLog(log, 10)).toBe(log);
  });

  it('cancels a second toggle of the same lamp at the same clock step', () => {
    const once = toggleLampInLog([], 'north', 50);
    expect(once).toEqual([{ lampId: 'north', step: 50 }]);
    const other = toggleLampInLog(once, 'south', 50);
    const twice = toggleLampInLog(other, 'north', 50);
    expect(twice).toEqual([{ lampId: 'south', step: 50 }]);
    expect(other).toHaveLength(2);
    // A toggle at a later step appends instead.
    expect(toggleLampInLog(once, 'north', 51)).toEqual([
      { lampId: 'north', step: 50 },
      { lampId: 'north', step: 51 },
    ]);
  });
});

describe('interactable lamp', () => {
  it('finds the nearest lamp within the interaction radius', () => {
    expect(findInteractableLamp(lamps, { x: 0, y: 2.5 })?.id).toBe('north');
    expect(findInteractableLamp(lamps, { x: 0, y: -1.5 })?.id).toBe('south');
    expect(findInteractableLamp(lamps, { x: 3, y: 0 })).toBe(null);
  });

  it('treats the interaction radius as inclusive', () => {
    const single = [lamp('only', 0, 0)];
    expect(findInteractableLamp(single, { x: LAMP.interactRadius, y: 0 })?.id).toBe('only');
    expect(findInteractableLamp(single, { x: LAMP.interactRadius + 1e-6, y: 0 })).toBe(null);
  });

  it('breaks exact distance ties by lamp order', () => {
    expect(findInteractableLamp([lamp('b', 1, 0), lamp('a', -1, 0)], { x: 0, y: 0 })?.id).toBe('b');
    expect(findInteractableLamp([lamp('a', -1, 0), lamp('b', 1, 0)], { x: 0, y: 0 })?.id).toBe('a');
  });
});

describe('lamp post', () => {
  it('builds a colliding lamp post owned by its lamp', () => {
    const { parts, colliders } = buildLampPost(lamp('yard-lamp', 2, -1));
    expect(parts).toEqual([
      expect.objectContaining({
        structureId: 'yard-lamp',
        role: 'lamp-post',
        x: 2,
        y: -1,
        w: LAMP.postWidth,
        d: LAMP.postWidth,
        z0: 0,
        z1: 3,
      }),
    ]);
    expect(colliders).toEqual(parts);
    const compiled = compileLevel({
      bounds: { minX: -10, maxX: 10, minY: -10, maxY: 10 },
      structures: [],
      lamps: [lamp('yard-lamp', 2, -1)],
    });
    expect(compiled.parts).toEqual(parts);
    expect(compiled.colliders).toEqual(parts);
    expect(compiled.lamps).toEqual([lamp('yard-lamp', 2, -1)]);
  });
});
