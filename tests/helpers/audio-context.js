import { vi } from 'vitest';
import { createAudioEngine } from '../../src/audio/engine.js';

/** Small Web Audio port for verifying source lifetimes and scheduled transitions, without a browser. */
export function audioHarness(initialState = 'running') {
  const sources = [];
  const param = () => ({
    value: 1,
    setValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });
  const context = {
    state: initialState,
    currentTime: 0,
    destination: {},
    createGain: () => ({ gain: param(), connect: vi.fn(), disconnect: vi.fn() }),
    createBufferSource() {
      const source = {
        start: vi.fn(),
        stop: vi.fn(),
        connect: vi.fn(),
        disconnect: vi.fn(),
        playbackRate: param(),
        loop: false,
      };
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
