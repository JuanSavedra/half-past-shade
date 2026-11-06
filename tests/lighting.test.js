import { describe, expect, it } from 'vitest';
import { SUN } from '../src/config.js';
import { DEFAULT_SKY, getLighting } from '../src/time/lighting.js';

const ids = (hour, sky) => getLighting(hour, sky).lights.map((light) => light.id);

describe('active lights by hour', () => {
  it('hands lighting from the sun to the moon at 18:00', () => {
    expect(ids(18 - 1 / 60)).toEqual(['sun']);
    expect(ids(18)).toEqual(['moon']);
    expect(ids(42)).toEqual(['moon']);
  });

  it('hands lighting from the moon to the sun at 06:00', () => {
    expect(ids(6 - 1 / 60)).toEqual(['moon']);
    expect(ids(6)).toEqual(['sun']);
    expect(ids(30 - 1 / 60)).toEqual(['moon']);
    expect(ids(30)).toEqual(['sun']);
  });

  it('has exactly one active directional light at every step of a full day with the default moon', () => {
    for (let step = 0; step <= 48 * 60; step++) {
      const { lights, sun, moon } = getLighting(step / 60);
      expect(lights, `hour ${step / 60}`).toHaveLength(1);
      const [light] = lights;
      expect(light.reach).toBe(null);
      expect(light.direction).toBe(light.kind === 'sun' ? sun.direction : moon?.direction);
      expect(light.direction.z).toBeGreaterThan(0);
    }
  });

  it('has no active light at night when the stage declares no moon', () => {
    const sky = { ...DEFAULT_SKY, moon: null };
    expect(ids(20, sky)).toEqual([]);
    expect(ids(26, sky)).toEqual([]);
    expect(ids(12, sky)).toEqual(['sun']);
    expect(getLighting(20, sky).moon).toBe(null);
  });

  it('uses the stage sun and moon settings', () => {
    const sky = { sun: { ...SUN, azimuthOffsetDegrees: 30 }, moon: { azimuthOffsetDegrees: -45, phase: 0.2 } };
    const day = getLighting(9, sky);
    expect(day.sun.azimuth).toBeCloseTo(Math.PI / 4 + Math.PI / 6);
    const night = getLighting(21, sky);
    expect(night.moon.azimuth).toBeCloseTo(Math.PI / 4 - Math.PI / 4);
    expect(night.moon.phase).toBe(0.2);
  });

  it('produces deep-equal lighting for the same hour regardless of query order', () => {
    const hours = [6, 17.99, 18, 23.5, 29.99, 30, 41];
    const forward = hours.map((hour) => getLighting(hour));
    const backward = [...hours]
      .reverse()
      .map((hour) => getLighting(hour))
      .reverse();
    expect(backward).toEqual(forward);
    expect(getLighting(18)).not.toBe(getLighting(18));
  });
});
