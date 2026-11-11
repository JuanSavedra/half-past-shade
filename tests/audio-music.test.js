import { describe, expect, it, vi } from 'vitest';
import { createAudioEngine } from '../src/audio/engine.js';
import { mapFlowChange } from '../src/audio/dispatch.js';

function setup(initialState = 'running') {
  const sources = [];
  const param = () => ({ value: 1, setValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() });
  const context = {
    state: initialState,
    currentTime: 0,
    destination: {},
    createGain: () => ({ gain: param(), connect: vi.fn(), disconnect: vi.fn() }),
    createBufferSource() {
      const source = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), loop: false };
      sources.push(source);
      return source;
    },
    resume: vi.fn(async () => {
      context.state = 'running';
    }),
    suspend: vi.fn(async () => {
      context.state = 'suspended';
    }),
    close: vi.fn(async () => {
      context.state = 'closed';
    }),
  };
  const engine = createAudioEngine({ createContext: () => context });
  engine.setVolumes({ master: 0.05, music: 0.7, sfx: 0.9, ambience: 0.8 });
  const buffer = { duration: 68, getChannelData: () => new Float32Array(1) };
  return { engine, context, sources, buffer };
}

describe('continuous background music lifecycle', () => {
  it('waits for gesture unlock and content in either order, then starts only one looping voice', async () => {
    for (const contentFirst of [true, false]) {
      const { engine, sources, buffer } = setup('suspended');
      engine.setMusic('gameMusic');
      if (contentFirst) engine.registerBuffers('gameMusic', [buffer]);
      expect(sources).toHaveLength(0);
      await engine.unlock();
      if (!contentFirst) engine.registerBuffers('gameMusic', [buffer]);
      expect(sources).toHaveLength(1);
      expect(sources[0].loop).toBe(true);
      await engine.unlock();
      engine.setMusic('gameMusic');
      engine.registerBuffers('uiHover', [buffer]);
      expect(sources).toHaveLength(1);
      engine.dispose();
    }
  });

  it('keeps the same source through every menu, stage, ending, and hidden-tab change', async () => {
    const { engine, sources, buffer, context } = setup();
    engine.setMusic('gameMusic');
    engine.registerBuffers('gameMusic', [buffer]);
    await engine.unlock();
    let previous = null;
    for (const screen of [
      'title',
      'profiles',
      'profileCreate',
      'levelSelect',
      'options',
      'transition',
      'playing',
      'paused',
      'victory',
      'reunion',
      'immunityLap',
      'credits',
      'title',
    ]) {
      const next = { screen, returnTo: null, running: screen === 'playing' || screen === 'immunityLap' };
      engine.handle(mapFlowChange(previous, next));
      engine.setMode('running');
      previous = next;
    }
    engine.setMode('suspended');
    engine.handle([{ type: 'play', cue: 'uiHover' }]);
    expect(context.suspend).not.toHaveBeenCalled();
    expect(engine.getBusInput('sfx').gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.03);
    engine.setMode('running');
    expect(sources).toHaveLength(1);
    expect(sources[0].stop).not.toHaveBeenCalled();
    engine.dispose();
    expect(sources[0].stop).toHaveBeenCalledOnce();
    expect(context.close).toHaveBeenCalledOnce();
    engine.registerBuffers('gameMusic', [buffer]);
    engine.setMusic('gameMusic');
    await engine.unlock();
    expect(sources).toHaveLength(1);
  });

  it('keeps a muted music source alive and restores its volume without restarting', async () => {
    const { engine, sources, buffer } = setup();
    engine.setMusic('gameMusic');
    engine.registerBuffers('gameMusic', [buffer]);
    await engine.unlock();
    engine.setVolumes({ master: 0, music: 0, sfx: 0.9, ambience: 0.8 });
    expect(engine.getBusInput('music').gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.03);
    engine.setVolumes({ master: 0.05, music: 0.7, sfx: 0.9, ambience: 0.8 });
    expect(sources).toHaveLength(1);
    expect(sources[0].stop).not.toHaveBeenCalled();
    engine.dispose();
  });
});
