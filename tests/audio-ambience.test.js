import { describe, expect, it } from 'vitest';
import { ambienceForLighting } from '../src/audio/ambience.js';
import { DEFAULT_SKY, getLighting } from '../src/time/lighting.js';
import { audioHarness } from './helpers/audio-context.js';

function setup(state = 'running') {
  const harness = audioHarness(state);
  const morning = { ...harness.buffer, duration: 30 };
  const night = { ...harness.buffer, duration: 30 };
  harness.engine.registerBuffers('ambienceMorning', [morning]);
  harness.engine.registerBuffers('ambienceNight', [night]);
  return { ...harness, morning, night };
}

describe('day and night ambience selection', () => {
  it.each([
    [0, 'ambienceNight'],
    [5.99, 'ambienceNight'],
    [6, 'ambienceMorning'],
    [17.99, 'ambienceMorning'],
    [18, 'ambienceNight'],
    [24, 'ambienceNight'],
    [29.99, 'ambienceNight'],
    [30, 'ambienceMorning'],
    [42, 'ambienceNight'],
  ])('follows the sun at unwrapped hour %s', (hour, expected) => {
    expect(ambienceForLighting(getLighting(hour))).toBe(expected);
  });
  it('uses night ambience after sunset even without a moon', () => {
    expect(ambienceForLighting(getLighting(20, { ...DEFAULT_SKY, moon: null }))).toBe('ambienceNight');
  });
});

describe('exclusive ambience lifetimes', () => {
  it('waits for unlock, starts one faded loop, and retains it across unchanged selections', async () => {
    const { engine, sources, morning } = setup('suspended');
    engine.setAmbience('ambienceMorning');
    expect(sources).toHaveLength(0);
    await engine.unlock();
    expect(sources).toHaveLength(1);
    expect(sources[0].buffer).toBe(morning);
    expect(sources[0].loop).toBe(true);
    expect(sources[0].start.mock.calls[0][0]).toBe(0);
    engine.setAmbience('ambienceMorning');
    engine.handle([{ type: 'stopLoops' }]);
    expect(sources).toHaveLength(1);
    expect(sources[0].stop).not.toHaveBeenCalled();
    engine.dispose();
  });

  it('fades the outgoing track to zero before the incoming track starts', async () => {
    const { engine, sources, context, night } = setup();
    engine.setAmbience('ambienceMorning');
    await engine.unlock();
    context.currentTime = 1;
    engine.setAmbience('ambienceNight');
    expect(sources[1].buffer).toBe(night);
    const previousEnd = sources[0].stop.mock.calls[0][0];
    const nextStart = sources[1].start.mock.calls[0][0];
    expect(previousEnd).toBeGreaterThan(context.currentTime);
    expect(nextStart).toBeGreaterThanOrEqual(previousEnd);
    engine.dispose();
  });

  it('cancels a not-yet-started night loop when the clock rapidly reverses back to day', async () => {
    const { engine, sources, context, morning } = setup();
    engine.setAmbience('ambienceMorning');
    await engine.unlock();
    context.currentTime = 1;
    engine.setAmbience('ambienceNight');
    const nightStart = sources[1].start.mock.calls[0][0];
    context.currentTime = 1.1;
    engine.setAmbience('ambienceMorning');
    expect(sources[1].stop.mock.calls.at(-1)[0]).toBeLessThan(nightStart);
    expect(sources[2].buffer).toBe(morning);
    expect(sources[2].start.mock.calls[0][0]).toBeGreaterThanOrEqual(sources[0].stop.mock.calls[0][0]);
    engine.dispose();
  });

  it('does not play the wrong period while selected content is still loading', async () => {
    const { engine, sources, buffer } = audioHarness();
    engine.setAmbience('ambienceNight');
    engine.registerBuffers('ambienceMorning', [buffer]);
    await engine.unlock();
    expect(sources).toHaveLength(0);
    engine.registerBuffers('ambienceNight', [buffer]);
    expect(sources).toHaveLength(1);
    engine.dispose();
  });

  it('mutes hidden-tab ambience, keeps music alive, and restores only the selected ambience', async () => {
    const { engine, sources, context, buffer, night } = setup();
    engine.setMusic('gameMusic');
    engine.registerBuffers('gameMusic', [buffer]);
    engine.setAmbience('ambienceMorning');
    await engine.unlock();
    const music = sources[0];
    engine.setMode('suspended');
    engine.setAmbience('ambienceNight');
    expect(engine.getBusInput('ambience').gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.03);
    expect(music.stop).not.toHaveBeenCalled();
    expect(context.suspend).not.toHaveBeenCalled();
    engine.setMode('running');
    expect(sources.at(-1).buffer).toBe(night);
    expect(sources).toHaveLength(3);
    engine.dispose();
    expect(music.stop).toHaveBeenCalledOnce();
  });

  it('preserves the ambience source when its slider is muted and disposes a pending transition', async () => {
    const { engine, sources, context } = setup();
    engine.setAmbience('ambienceMorning');
    await engine.unlock();
    engine.setVolumes({ master: 0.05, music: 0.7, sfx: 0.9, ambience: 0 });
    expect(sources[0].stop).not.toHaveBeenCalled();
    context.currentTime = 1;
    engine.setAmbience('ambienceNight');
    engine.dispose();
    expect(sources[1].stop.mock.calls.at(-1)[0]).toBeLessThan(sources[1].start.mock.calls[0][0]);
    engine.setAmbience('ambienceMorning');
    await engine.unlock();
    expect(sources).toHaveLength(2);
  });
});
