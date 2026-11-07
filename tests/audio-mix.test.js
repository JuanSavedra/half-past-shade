import { describe, expect, it } from 'vitest';
import {
  volumeToDb,
  dbToGain,
  busGains,
  equalPowerCrossfade,
  duckEnvelopeDb,
  combinedDuckDb,
  pruneDucks,
  canRetrigger,
} from '../src/audio/mix.js';

describe('audio mix rules', () => {
  it('maps slider endpoints to true silence and unity, clamping finite over-range values', () => {
    expect(volumeToDb(0)).toBe(-Infinity);
    expect(volumeToDb(1)).toBe(0);
    expect(volumeToDb(2)).toBe(0);
    expect(dbToGain(-Infinity)).toBe(0);
    expect(dbToGain(0)).toBe(1);
  });
  it.each([-1, NaN, Infinity, undefined, null, '0.5'])('treats invalid slider %s as silence', (value) => {
    expect(dbToGain(volumeToDb(value))).toBe(0);
  });
  it('is linear in decibels and strictly increasing across positive slider values', () => {
    expect(volumeToDb(0.5, -40)).toBe(-20);
    expect(volumeToDb(0.8, -40)).toBeCloseTo(-8);
    expect(volumeToDb(0.01, -40)).toBeCloseTo(-39.6);
    for (let i = 1; i < 100; i++) expect(volumeToDb((i + 1) / 100)).toBeGreaterThan(volumeToDb(i / 100));
    expect(dbToGain(-20)).toBeCloseTo(0.1);
  });
  it('applies bus trims once and leaves the master separate from every other bus', () => {
    const config = { sliderFloorDb: -40, busTrimDb: { master: -2, music: -6, sfx: -3, ambience: -9 } };
    const full = busGains({ master: 1, music: 1, sfx: 1, ambience: 1 }, config);
    for (const key of Object.keys(full)) expect(full[key]).toBeCloseTo(dbToGain(config.busTrimDb[key]));
    const masterMuted = busGains({ master: 0, music: 1, sfx: 1, ambience: 1 }, config);
    expect(masterMuted).toEqual({ ...full, master: 0 });
    expect(busGains({ master: 0, music: 0, sfx: 0, ambience: 0 }, config)).toEqual({
      master: 0,
      music: 0,
      sfx: 0,
      ambience: 0,
    });
    expect(busGains({ master: 1, music: NaN }, config)).toEqual({ master: full.master, music: 0, sfx: 0, ambience: 0 });
    expect(busGains(null, config)).toEqual({ master: 0, music: 0, sfx: 0, ambience: 0 });
  });
  it('preserves equal power throughout crossfades and returns exact clamped endpoints', () => {
    for (let i = 0; i <= 100; i++) {
      const gains = equalPowerCrossfade(i / 100);
      expect(gains.from ** 2 + gains.to ** 2).toBeCloseTo(1);
    }
    for (const mix of [-1, NaN, -Infinity]) expect(equalPowerCrossfade(mix)).toEqual({ from: 1, to: 0 });
    expect(equalPowerCrossfade(2)).toEqual({ from: 0, to: 1 });
  });
  it('ducks through attack, hold, and release and always returns to neutral', () => {
    const duck = { depthDb: -10, attackSeconds: 1, releaseSeconds: 2 };
    const request = { start: 5, holdSeconds: 2 };
    for (const [time, expected] of [
      [4, 0],
      [5, 0],
      [5.5, -5],
      [6, -10],
      [7, -10],
      [8, -10],
      [9, -5],
      [10, 0],
      [20, 0],
    ])
      expect(duckEnvelopeDb(request, time, duck)).toBeCloseTo(expected);
  });
  it('supports zero-length attack and release without non-finite gains', () => {
    const duck = { depthDb: -10, attackSeconds: 0, releaseSeconds: 0 };
    expect(duckEnvelopeDb({ start: 0, holdSeconds: 1 }, 0, duck)).toBe(-10);
    expect(duckEnvelopeDb({ start: 0, holdSeconds: 1 }, 1, duck)).toBe(0);
    expect(duckEnvelopeDb({ start: 0, holdSeconds: 0 }, 0, duck)).toBe(0);
  });
  it('uses the deepest duck without adding attenuation, expires requests, and preserves inputs', () => {
    const duck = { depthDb: -10, attackSeconds: 0, releaseSeconds: 1 };
    const requests = Object.freeze([
      Object.freeze({ start: 0, holdSeconds: 1 }),
      Object.freeze({ start: 1, holdSeconds: 2 }),
    ]);
    expect(combinedDuckDb(requests, 1.5, duck)).toBe(-10);
    expect(pruneDucks(requests, 1.5, duck)).toBe(requests);
    expect(pruneDucks(requests, 2, duck)).toEqual([requests[1]]);
    expect(pruneDucks(requests, 4, duck)).toEqual([]);
    expect(combinedDuckDb(requests, 4, duck)).toBe(0);
    expect(combinedDuckDb([], 0, duck)).toBe(0);
  });
  it('allows the first cue and rejects retriggers inside the minimum interval', () => {
    expect(canRetrigger(null, 0, 0.2)).toBe(true);
    expect(canRetrigger(0, 0.199, 0.2)).toBe(false);
    expect(canRetrigger(0, 0.2, 0.2)).toBe(true);
    expect(canRetrigger(1, 0.5, 0)).toBe(false);
  });
});
