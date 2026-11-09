import { describe, expect, it } from 'vitest';
import { createAppController } from '../src/app/controller.js';
import { createEffectRunner } from '../src/app/effects.js';

describe('app controller', () => {
  it('passes the current state, event, and fresh context to the reducer', () => {
    const calls = [];
    let version = 0;
    const initialState = { count: 0 };
    const controller = createAppController({
      initialState,
      getContext: () => ({ version: ++version }),
      runner: createEffectRunner(),
      reduce(state, event, ctx) {
        calls.push([state, event, ctx]);
        return { state: { count: state.count + 1 }, effects: [] };
      },
    });
    controller.dispatch({ type: 'one' });
    const first = controller.getState();
    controller.dispatch({ type: 'two' });
    expect(calls).toEqual([
      [initialState, { type: 'one' }, { version: 1 }],
      [first, { type: 'two' }, { version: 2 }],
    ]);
  });

  it('notifies subscribers only when the state reference changes and supports unsubscribe', () => {
    const states = [];
    const controller = createAppController({
      initialState: {},
      getContext: () => ({}),
      runner: createEffectRunner(),
      reduce: (state, event) => ({ state: event.type === 'change' ? {} : state, effects: [] }),
    });
    const off = controller.subscribe((state, prev) => states.push([state, prev]));
    const original = controller.getState();
    controller.dispatch({ type: 'idle' });
    controller.dispatch({ type: 'change' });
    expect(states).toEqual([[controller.getState(), original]]);
    off();
    controller.dispatch({ type: 'change' });
    expect(states).toHaveLength(1);
  });

  it('finishes all effects and the persisted-presentation hook before a reentrant event', () => {
    const log = [];
    const runner = createEffectRunner();
    runner.register('save', (_, api) => {
      log.push('save');
      api.dispatch({ type: 'loaded' });
    });
    runner.register('load', () => {
      log.push('load');
    });
    const controller = createAppController({
      initialState: {},
      getContext: () => ({}),
      runner,
      reduce(state, event) {
        log.push(event.type);
        return { state, effects: event.type === 'start' ? [{ type: 'save' }, { type: 'load' }] : [] };
      },
      afterDispatch: (_, __, event) => {
        log.push(`present:${event.type}`);
      },
    });
    controller.dispatch({ type: 'start' });
    expect(log).toEqual(['start', 'save', 'load', 'present:start', 'loaded', 'present:loaded']);
  });

  it('isolates a throwing subscriber and ignores dispatch after disposal', () => {
    const log = [];
    const runner = createEffectRunner();
    runner.register('save', () => {
      log.push('save');
    });
    const controller = createAppController({
      initialState: {},
      getContext: () => ({}),
      runner,
      onError: () => {
        log.push('error');
      },
      reduce: () => ({ state: {}, effects: [{ type: 'save' }] }),
    });
    controller.subscribe(() => {
      throw new Error('subscriber');
    });
    controller.subscribe(() => {
      log.push('subscriber');
    });
    controller.dispatch({ type: 'start' });
    expect(log).toEqual(['error', 'subscriber', 'save']);
    const state = controller.getState();
    controller.dispose();
    controller.dispatch({ type: 'start' });
    expect(controller.getState()).toBe(state);
    expect(log).toHaveLength(3);
  });
});

describe('effect runner', () => {
  it('reports unknown effects and isolates throwing handlers while preserving order', () => {
    const log = [];
    const runner = createEffectRunner({
      onUnknown: (e) => log.push(`unknown:${e.type}`),
      onError: () => log.push('error'),
    });
    runner.register('broken', () => {
      throw new Error('handler');
    });
    runner.register('save', () => {
      log.push('save');
    });
    runner.run([{ type: 'missing' }, { type: 'broken' }, { type: 'save' }], { dispatch() {} });
    expect(log).toEqual(['unknown:missing', 'error', 'save']);
  });

  it('rejects duplicate handlers and unregisters only its own registration', () => {
    const runner = createEffectRunner();
    const off = runner.register('save', () => {});
    expect(() => runner.register('save', () => {})).toThrow('Effect handler already registered: save');
    off();
    expect(runner.has('save')).toBe(false);
    runner.register('save', () => {});
    off();
    expect(runner.has('save')).toBe(true);
  });

  it('observes a rejected promise without delaying subsequent effects', async () => {
    const log = [];
    const runner = createEffectRunner({ onError: () => log.push('error') });
    runner.register('async', () => Promise.reject(new Error('async')));
    runner.register('save', () => {
      log.push('save');
    });
    runner.run([{ type: 'async' }, { type: 'save' }], { dispatch() {} });
    expect(log).toEqual(['save']);
    await Promise.resolve();
    expect(log).toEqual(['save', 'error']);
  });
});
