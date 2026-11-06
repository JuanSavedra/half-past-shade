// @ts-check
// Curtain-covered stage loading. Pure: no Three.js, DOM, or timers; the app drives it once per frame.
// A stage is built only while the curtain fully covers the screen, and readiness is reported only after one frame
// of the new stage has been rendered behind it, so no frame ever shows a half-built stage.

/** @import { StageLoadOptions } from '../types.js' */

/**
 * @typedef {{ close(options?: { instant?: boolean }): void }} CurtainPort
 * @typedef {{ type: 'stageReady', stageId: string }
 *   | { type: 'stageFailed', stageId: string, reason?: string }} LoaderFlowEvent
 * @typedef {object} StageLoaderDeps
 * @property {(stageId: string, options: StageLoadOptions) => void} loadLevel Synchronous; may throw.
 * @property {CurtainPort} curtain
 * @property {(event: LoaderFlowEvent) => void} dispatch
 * @property {number} closeSeconds Curtain closing time; 0 loads on the first update after a request.
 * @property {boolean} [instant] Closes the curtain without animation (reduced motion).
 * @property {(error: unknown, stageId: string) => void} [onError]
 * @typedef {object} StageLoader
 * @property {(stageId: string, options?: StageLoadOptions) => void} request The latest request wins.
 * @property {(frameSeconds: number) => void} update Call once per frame before rendering.
 * @property {() => void} afterRender Call once per frame after rendering.
 * @property {boolean} busy True while a request is covering or waiting for its first rendered frame.
 * @property {() => void} dispose Drops any pending request; nothing is dispatched afterwards.
 */

/**
 * @param {unknown} error
 * @returns {string} The scene manager's LevelLoadError reason, or 'build-failed' for any other failure.
 */
function failureReason(error) {
  if (error instanceof Error && error.name === 'LevelLoadError' && 'reason' in error) {
    const { reason } = /** @type {{ reason: unknown }} */ (error);
    if (typeof reason === 'string') return reason;
  }
  return 'build-failed';
}

/**
 * @param {StageLoaderDeps} deps
 * @returns {StageLoader}
 */
export function createStageLoader({ loadLevel, curtain, dispatch, closeSeconds, instant = false, onError }) {
  /** @type {{ kind: 'idle' } | { kind: 'covering', stageId: string, options: StageLoadOptions, t: number }
   *   | { kind: 'loaded', stageId: string }} */
  let state = { kind: 'idle' };
  let disposed = false;
  const close = Math.max(0, closeSeconds);

  return {
    request(stageId, options = {}) {
      if (disposed) return;
      if (state.kind === 'idle') {
        curtain.close({ instant });
        state = { kind: 'covering', stageId, options, t: 0 };
      } else if (state.kind === 'covering') {
        state = { ...state, stageId, options };
      } else {
        // The curtain is still closed over the previous load, whose stageReady is dropped.
        state = { kind: 'covering', stageId, options, t: close };
      }
    },
    update(frameSeconds) {
      if (state.kind !== 'covering') return;
      const t = state.t + (Number.isFinite(frameSeconds) ? Math.max(0, frameSeconds) : 0);
      if (t < close) {
        state = { ...state, t };
        return;
      }
      const { stageId, options } = state;
      try {
        loadLevel(stageId, options);
      } catch (error) {
        state = { kind: 'idle' };
        onError?.(error, stageId);
        dispatch({ type: 'stageFailed', stageId, reason: failureReason(error) });
        return;
      }
      state = { kind: 'loaded', stageId };
    },
    afterRender() {
      if (state.kind !== 'loaded') return;
      const { stageId } = state;
      state = { kind: 'idle' };
      dispatch({ type: 'stageReady', stageId });
    },
    get busy() {
      return state.kind !== 'idle';
    },
    dispose() {
      disposed = true;
      state = { kind: 'idle' };
    },
  };
}
