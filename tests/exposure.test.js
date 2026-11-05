import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config.js';
import { getExposure, isExposureActive, NO_EXPOSURE } from '../src/game/exposure.js';
import { createLightField, isPointSafe } from '../src/shadow/query.js';
import { getLighting } from '../src/time/lighting.js';

const SAMPLE_RADIUS = PLAYER.radius * PLAYER.sampleRadiusFactor;
const CENTER = { x: 0, y: 0 };

/** Axis-aligned rectangle polygon. */
const rect = (minX, minY, maxX, maxY) => ({
  polygon: [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ],
});
const COVER = rect(-5, -5, 5, 5);
/** Covers x <= 0.2 around the center: only the +x sample (x = 0.42) stays out. */
const WEST_OF_EDGE = rect(-5, -5, 0.2, 5);

/** Directional light region (sun or moon) with the given shadows. */
const directional = (kind, shadows) => ({ id: kind, kind, reach: null, shadows });
/** Lamp region with its reach disk and shadows. */
const lamp = (id, x, y, radius, shadows = []) => ({ id, kind: 'lamp', reach: { x, y, radius }, shadows });
const field = (...lights) => ({ hour: 12, lights });

describe('getExposure', () => {
  it('returns zero exposure when every edge sample is shaded', () => {
    const exposure = getExposure(CENTER, field(directional('sun', [COVER])));
    expect(exposure).toMatchObject({ fraction: 0, litCount: 0, sampleCount: 4, lightId: null, lightKind: null });
    expect(exposure.centerLit).toBe(false);
    expect(isExposureActive(exposure)).toBe(false);
  });

  it('reports partial sun exposure when only one edge sample is lit', () => {
    const exposure = getExposure(CENTER, field(directional('sun', [WEST_OF_EDGE])));
    expect(exposure).toMatchObject({ fraction: 0.25, litCount: 1, lightId: 'sun', lightKind: 'sun', centerLit: false });
    expect(exposure.samples.map((sample) => sample.lit)).toEqual([true, false, false, false]);
    expect(exposure.samples[0]).toMatchObject({ dx: SAMPLE_RADIUS, dy: 0, lightIds: ['sun'] });
    expect(isExposureActive(exposure)).toBe(true);
  });

  it('uses world axes for the samples, starting on +x and going counterclockwise', () => {
    const exposure = getExposure({ x: 3, y: -2 }, field(directional('sun', [])));
    expect(exposure.samples.map(({ dx, dy }) => [dx, dy])).toEqual([
      [SAMPLE_RADIUS, 0],
      [0, SAMPLE_RADIUS],
      [-SAMPLE_RADIUS, 0],
      [0, -SAMPLE_RADIUS],
    ]);
  });

  it('reports full sun exposure in open light', () => {
    const exposure = getExposure(CENTER, field(directional('sun', [])));
    expect(exposure).toMatchObject({ fraction: 1, litCount: 4, lightKind: 'sun', centerLit: true });
  });

  it.each([
    ['shaded', [COVER], 0],
    ['partially lit', [WEST_OF_EDGE], 0.25],
    ['open', [], 1],
  ])('reports %s moon exposure', (_case, shadows, fraction) => {
    const exposure = getExposure(CENTER, field(directional('moon', shadows)));
    expect(exposure.fraction).toBe(fraction);
    expect(exposure.lightKind).toBe(fraction ? 'moon' : null);
  });

  it('treats a shadow edge through a sample as shade', () => {
    // The +x sample lies exactly on the shadow's east edge.
    const exposure = getExposure(CENTER, field(directional('sun', [rect(-5, -5, SAMPLE_RADIUS, 5)])));
    expect(exposure.litCount).toBe(0);
  });

  it('ignores a lamp whose reach does not include any sample', () => {
    const radius = 2;
    const exposure = getExposure(CENTER, field(lamp('lamp-a', radius + SAMPLE_RADIUS + 0.1, 0, radius)));
    expect(exposure.fraction).toBe(0);
  });

  it('treats the lamp reach edge as lit', () => {
    // The +x sample sits exactly on the reach circle; every other sample is farther away.
    const radius = 2;
    const exposure = getExposure(CENTER, field(lamp('lamp-a', SAMPLE_RADIUS + radius, 0, radius)));
    expect(exposure).toMatchObject({ litCount: 1, lightId: 'lamp-a', lightKind: 'lamp', centerLit: false });
    expect(exposure.samples[0].lit).toBe(true);
  });

  it('reports full exposure inside an unshadowed lamp reach', () => {
    expect(getExposure(CENTER, field(lamp('lamp-a', 0.5, 0.5, 3))).fraction).toBe(1);
  });

  it('counts a sample shaded from the moon but reached by a lamp as lit', () => {
    // The lamp reach just covers the -y sample (0, -0.42) and no other.
    const exposure = getExposure(CENTER, field(directional('moon', [COVER]), lamp('lamp-a', 0, -1.5, 1.1)));
    expect(exposure.litCount).toBe(1);
    expect(exposure.samples[3].lightIds).toEqual(['lamp-a']);
    expect(exposure).toMatchObject({ lightId: 'lamp-a', lightKind: 'lamp', centerLit: false });
  });

  it('drops a lamp switched off in the lamp states', () => {
    const lit = getLighting(24, undefined, [{ id: 'lamp-a', x: 0, y: 0, h: 2, radius: 3, active: true }]);
    const off = getLighting(24, undefined, [{ id: 'lamp-a', x: 0, y: 0, h: 2, radius: 3, active: false }]);
    const builder = createLightField([], { minX: -10, maxX: 10, minY: -10, maxY: 10 });
    const litField = builder.update(lit);
    expect(getExposure(CENTER, litField).samples.every((sample) => sample.lightIds.includes('lamp-a'))).toBe(true);
    const offField = builder.update(off);
    expect(offField.lights.some((light) => light.id === 'lamp-a')).toBe(false);
    expect(getExposure(CENTER, offField).samples.some((sample) => sample.lightIds.includes('lamp-a'))).toBe(false);
  });

  it('picks the light that lights the most samples and breaks ties by field order', () => {
    // lamp-a reaches +x and +y; lamp-b reaches only -x.
    const lampA = lamp('lamp-a', 1, 1, 1.2);
    const lampB = lamp('lamp-b', -1.2, 0, 0.8);
    expect(getExposure(CENTER, field(lampB, lampA)).lightId).toBe('lamp-a');
    // lamp-c reaches -x and -y: tied with lamp-a, so the first in field order wins.
    const lampC = lamp('lamp-c', -1, -1, 1.2);
    expect(getExposure(CENTER, field(lampA, lampC)).lightId).toBe('lamp-a');
    expect(getExposure(CENTER, field(lampC, lampA)).lightId).toBe('lamp-c');
  });

  it('returns no exposure when the field has no lights', () => {
    const exposure = getExposure(CENTER, field());
    expect(exposure).toMatchObject({ fraction: 0, litCount: 0, centerLit: false, lightId: null, lightKind: null });
  });

  it('does not depend on the player heading and never mutates its inputs', () => {
    const lights = field(directional('sun', [WEST_OF_EDGE]), lamp('lamp-a', 0, -1.5, 1.1));
    const snapshot = structuredClone(lights);
    const first = getExposure({ x: 0, y: 0, heading: 0 }, lights);
    expect(getExposure({ x: 0, y: 0, heading: 2 }, lights)).toEqual(first);
    expect(lights).toEqual(snapshot);
  });

  it('agrees with isPointSafe at the center and every sample on a deterministic grid', () => {
    const lights = field(
      directional('sun', [rect(-2, -1, 1, 3), rect(1.5, -4, 4, -0.5)]),
      lamp('lamp-a', -1, -1, 2.5, [rect(-3, -3, -1, -1.5)]),
    );
    let lit = 0;
    let partial = 0;
    for (let x = -4; x <= 4; x += 0.25) {
      for (let y = -4; y <= 4; y += 0.25) {
        const exposure = getExposure({ x, y }, lights);
        expect(exposure.centerLit).toBe(!isPointSafe({ x, y }, lights));
        for (const sample of exposure.samples) {
          expect(sample.lit).toBe(!isPointSafe({ x: x + sample.dx, y: y + sample.dy }, lights));
        }
        if (exposure.litCount > 0) lit++;
        if (exposure.litCount > 0 && exposure.litCount < exposure.sampleCount) partial++;
      }
    }
    // The grid must actually cross shadow edges for the agreement to mean anything.
    expect(lit).toBeGreaterThan(0);
    expect(partial).toBeGreaterThan(0);
  });

  it('keeps NO_EXPOSURE frozen and inactive', () => {
    expect(Object.isFrozen(NO_EXPOSURE)).toBe(true);
    expect(isExposureActive(NO_EXPOSURE)).toBe(false);
  });

  it('rejects invalid sample settings', () => {
    const lights = field(directional('sun', []));
    for (const sampleCount of [0, 1.5, Number.NaN]) {
      expect(() => getExposure(CENTER, lights, { sampleCount })).toThrow(RangeError);
    }
    expect(() => getExposure(CENTER, lights, { radius: -0.1 })).toThrow(RangeError);
    expect(getExposure(CENTER, lights, { radius: 0 }).fraction).toBe(1);
  });
});

describe('dusk transition at 18:00', () => {
  // A tall north-south wall shades the east side from the low western sun.
  const wall = { structureId: 'wall', role: 'wall', x: 0, y: 0, w: 1, d: 6, z0: 0, z1: 3 };
  const bounds = { minX: -30, maxX: 30, minY: -30, maxY: 30 };
  const fieldAt = (builder, hour) => builder.update(getLighting(hour));

  it('switches the responsible light from sun to moon across 18:00', () => {
    const builder = createLightField([wall], bounds);
    const open = { x: 0, y: 20 };
    expect(getExposure(open, fieldAt(builder, 17.95))).toMatchObject({ lightKind: 'sun', fraction: 1 });
    expect(getExposure(open, fieldAt(builder, 18.05))).toMatchObject({ lightKind: 'moon', fraction: 1 });
  });

  it('never blames the sun after the flip or the moon before it', () => {
    const builder = createLightField([wall], bounds);
    // Beside the wall's east face: shaded from the western sun, open to the eastern moon.
    const point = { x: 0.5 + SAMPLE_RADIUS / 2, y: 0 };
    const kinds = new Set();
    for (let step = 0; step <= 60; step++) {
      const hour = 17.5 + step / 60;
      const { lightKind } = getExposure(point, fieldAt(builder, hour));
      kinds.add(lightKind);
      expect([null, hour < 18 ? 'sun' : 'moon']).toContain(lightKind);
    }
    expect([...kinds].sort()).toEqual(['moon', null].sort());
  });
});
