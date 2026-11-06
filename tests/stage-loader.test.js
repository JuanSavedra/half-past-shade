import { describe, expect, it } from 'vitest';
import { createStageLoader } from '../src/app/stage-loader.js';
import { LevelLoadError } from '../src/app/scene-manager.js';

const CLOSE = 0.25;

/** A loader with recording fakes; `rendered` mimics the app's update → render → afterRender frame order. */
function setup({ closeSeconds = CLOSE, loadLevel } = {}) {
  const log = [];
  const loader = createStageLoader({
    closeSeconds,
    curtain: { close: (options) => log.push(['close', options]) },
    dispatch: (event) => log.push(['dispatch', event]),
    loadLevel:
      loadLevel ??
      ((stageId, options) => {
        log.push(['load', stageId, options]);
      }),
    onError: (error, stageId) => log.push(['error', stageId]),
  });
  const frame = (seconds) => {
    loader.update(seconds);
    log.push(['render']);
    loader.afterRender();
  };
  const of = (kind) => log.filter((entry) => entry[0] === kind);
  return { loader, log, frame, of };
}

describe('stage loader', () => {
  it('does not load the stage before the curtain has fully closed', () => {
    const { loader, frame, of } = setup();
    loader.request('forest-entrance');
    expect(of('close')).toHaveLength(1);
    frame(0.1);
    frame(0.1);
    expect(of('load')).toEqual([]);
    frame(0.05);
    expect(of('load')).toEqual([['load', 'forest-entrance', {}]]);
  });

  it('dispatches stageReady only after the loaded stage has rendered one frame', () => {
    const { loader, log } = setup({ closeSeconds: 0 });
    loader.request('gatehouse');
    loader.update(1 / 60);
    expect(log.map(([kind]) => kind)).toEqual(['close', 'load']);
    expect(loader.busy).toBe(true);
    log.push(['render']);
    loader.afterRender();
    expect(log.slice(-2)).toEqual([['render'], ['dispatch', { type: 'stageReady', stageId: 'gatehouse' }]]);
    expect(loader.busy).toBe(false);
  });

  it('loads only the latest stage when a new request arrives while covering', () => {
    const { loader, frame, of } = setup();
    loader.request('arcade');
    frame(0.2);
    loader.request('summit', { immune: true });
    // The curtain keeps closing; the second request neither restarts nor reopens it.
    frame(0.05);
    frame(0.2);
    expect(of('close')).toHaveLength(1);
    expect(of('load')).toEqual([['load', 'summit', { immune: true }]]);
    expect(of('dispatch')).toEqual([['dispatch', { type: 'stageReady', stageId: 'summit' }]]);
  });

  it('drops the pending stageReady when another request arrives after loading', () => {
    const { loader, log, frame, of } = setup();
    loader.request('arcade');
    loader.update(CLOSE);
    loader.request('summit');
    log.push(['render']);
    loader.afterRender();
    frame(0);
    expect(of('load').map(([, id]) => id)).toEqual(['arcade', 'summit']);
    expect(of('dispatch')).toEqual([['dispatch', { type: 'stageReady', stageId: 'summit' }]]);
  });

  it('dispatches stageFailed and returns to idle when loading throws', () => {
    const failures = [
      [new LevelLoadError('missing', 'unknown-level', []), 'unknown-level'],
      [new LevelLoadError('broken', 'invalid-level', []), 'invalid-level'],
      [new Error('WebGL build error'), 'build-failed'],
    ];
    for (const [error, reason] of failures) {
      const { loader, frame, of } = setup({
        loadLevel: () => {
          throw error;
        },
      });
      loader.request('gatehouse');
      frame(CLOSE);
      expect(of('error')).toEqual([['error', 'gatehouse']]);
      expect(of('dispatch')).toEqual([['dispatch', { type: 'stageFailed', stageId: 'gatehouse', reason }]]);
      expect(loader.busy).toBe(false);
      frame(1);
      expect(of('dispatch')).toHaveLength(1);
    }
  });

  it('loads on the first update when the close duration is zero', () => {
    const { loader, frame, of } = setup({ closeSeconds: 0 });
    loader.request('first-shade');
    frame(0);
    expect(of('load')).toEqual([['load', 'first-shade', {}]]);
    expect(of('dispatch')).toEqual([['dispatch', { type: 'stageReady', stageId: 'first-shade' }]]);
  });

  it('loads each request exactly once at any frame rate', () => {
    for (const fps of [30, 60, 144]) {
      const { loader, frame, of } = setup();
      loader.request('covered-walk');
      for (let i = 0; i < fps; i += 1) frame(1 / fps);
      expect(of('load')).toEqual([['load', 'covered-walk', {}]]);
      expect(of('dispatch')).toEqual([['dispatch', { type: 'stageReady', stageId: 'covered-walk' }]]);
    }
  });

  it('never dispatches after dispose', () => {
    const { loader, frame, of } = setup();
    loader.request('arcade');
    loader.update(CLOSE);
    loader.dispose();
    loader.afterRender();
    loader.request('summit');
    frame(1);
    expect(of('dispatch')).toEqual([]);
    expect(of('load')).toEqual([['load', 'arcade', {}]]);
  });
});
