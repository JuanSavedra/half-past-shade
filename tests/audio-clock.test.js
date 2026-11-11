import { describe, expect, it } from 'vitest';
import { audioHarness } from './helpers/audio-context.js';
import { clockAudioDirection } from '../src/audio/clock.js';

async function readyClock() {
  const harness = audioHarness();
  harness.base = { ...harness.buffer, duration: 8 };
  harness.future = { ...harness.buffer, duration: 12 };
  harness.past = { ...harness.buffer, duration: 12 };
  harness.engine.registerBuffers('clockBase', [harness.base]);
  harness.engine.registerBuffers('clockFuture', [harness.future]);
  harness.engine.registerBuffers('clockPast', [harness.past]);
  await harness.engine.unlock();
  return harness;
}

describe('layered clock feedback', () => {
  it('starts a synchronized pair, ramps only the base, and never retriggers a held direction', async () => {
    const { engine, context, sources, base, future } = await readyClock();
    engine.setClock(1);
    expect(sources.map((s) => s.buffer)).toEqual([base, future]);
    expect(sources.every((s) => s.loop)).toBe(true);
    expect(sources[0].start.mock.calls[0]).toEqual(sources[1].start.mock.calls[0]);
    const initial = sources[0].playbackRate.setValueAtTime.mock.calls[0];
    const final = sources[0].playbackRate.linearRampToValueAtTime.mock.calls[0];
    expect(initial[0]).toBeGreaterThan(1);
    expect(final[0]).toBeGreaterThan(initial[0]);
    expect(final[1]).toBeGreaterThan(initial[1]);
    expect(sources[1].playbackRate.linearRampToValueAtTime).not.toHaveBeenCalled();
    context.currentTime = 1;
    engine.setClock(1);
    engine.setClock(1);
    expect(sources).toHaveLength(2);
    engine.dispose();
  });

  it('ends the outgoing overlay before the opposite layer starts, including rapid release/repress', async () => {
    const { engine, context, sources, past } = await readyClock();
    engine.setClock(1);
    context.currentTime = 0.2;
    engine.setClock(-1);
    expect(sources[3].buffer).toBe(past);
    expect(sources[1].stop.mock.calls[0][0]).toBeLessThanOrEqual(sources[3].start.mock.calls[0][0]);
    context.currentTime = 0.205;
    engine.setClock(0);
    engine.setClock(1);
    expect(sources[3].stop.mock.calls[0][0]).toBeLessThanOrEqual(sources[5].start.mock.calls[0][0]);
    engine.dispose();
  });

  it('clears both layers on suspension, stage cleanup, and disposal while preserving music', async () => {
    const { engine, context, sources, buffer } = await readyClock();
    engine.setMusic('gameMusic');
    engine.registerBuffers('gameMusic', [buffer]);
    const music = sources[0];
    engine.setClock(1);
    engine.setMode('suspended');
    expect(sources[1].stop).toHaveBeenCalledOnce();
    expect(sources[2].stop).toHaveBeenCalledOnce();
    expect(music.stop).not.toHaveBeenCalled();
    expect(context.suspend).not.toHaveBeenCalled();
    engine.setMode('running');
    engine.setClock(-1);
    engine.handle([{ type: 'stopLoops' }]);
    expect(sources[3].stop).toHaveBeenCalledOnce();
    expect(sources[4].stop).toHaveBeenCalledOnce();
    engine.setClock(1);
    expect(sources[4].stop.mock.calls[0][0]).toBeLessThanOrEqual(sources[6].start.mock.calls[0][0]);
    expect(music.stop).not.toHaveBeenCalled();
    engine.dispose();
    expect(sources[5].stop).toHaveBeenCalled();
    expect(sources[6].stop).toHaveBeenCalled();
  });

  it('requires both decoded layers and active playback; missing content is never partly played or queued', async () => {
    const { engine, sources, buffer } = audioHarness();
    engine.registerBuffers('clockBase', [buffer]);
    engine.setClock(1);
    await engine.unlock();
    engine.setClock(1);
    expect(sources).toHaveLength(0);
    engine.registerBuffers('clockFuture', [buffer]);
    expect(sources).toHaveLength(0);
    engine.setClock(1);
    expect(sources).toHaveLength(2);
    engine.dispose();
    engine.setClock(-1);
    expect(sources).toHaveLength(2);
  });
});

describe('clock audio availability', () => {
  const window = { min: 6, max: 17.75 };
  it('is silent at the blocked bound but can immediately run back into the window', () => {
    expect(clockAudioDirection(1, 17.75, window, true)).toBe(0);
    expect(clockAudioDirection(-1, 6, window, true)).toBe(0);
    expect(clockAudioDirection(-1, 17.75, window, true)).toBe(-1);
    expect(clockAudioDirection(1, 6, window, true)).toBe(1);
  });
  it('stays silent during pause, death, reset, loading, and completion', () => {
    for (const direction of [-1, 0, 1]) expect(clockAudioDirection(direction, 12, window, false)).toBe(0);
    expect(clockAudioDirection(0, 12, window, true)).toBe(0);
  });
});
