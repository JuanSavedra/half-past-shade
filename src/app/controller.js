// @ts-check
/** @import { FlowContext, FlowEvent, FlowResult, FlowState } from '../types.js' */

/**
 * A synchronous event queue. Reentrant events wait until the current event's effects are finished.
 * @param {{ initialState: FlowState, reduce: (state: FlowState, event: FlowEvent, ctx: FlowContext) => FlowResult,
 *   getContext: () => FlowContext, runner: { run: (effects: FlowResult['effects'], api: { dispatch: (event: FlowEvent) => void }) => void },
 *   onError?: (error: unknown) => void,
 *   afterDispatch?: (state: FlowState, previous: FlowState, event: FlowEvent) => void }} deps
 */
export function createAppController({
  initialState,
  reduce,
  getContext,
  runner,
  onError = console.error,
  afterDispatch,
}) {
  let state = initialState;
  let processing = false;
  let disposed = false;
  /** @type {FlowEvent[]} */
  const queue = [];
  /** @type {Set<(state: FlowState, previous: FlowState) => void>} */
  const listeners = new Set();

  /** @param {FlowEvent} event */
  function dispatch(event) {
    if (disposed) return;
    queue.push(event);
    if (processing) return;
    processing = true;
    try {
      while (queue.length && !disposed) {
        const nextEvent = /** @type {FlowEvent} */ (queue.shift());
        const previous = state;
        const result = reduce(state, nextEvent, getContext());
        state = result.state;
        if (state !== previous) {
          for (const listener of [...listeners]) {
            try {
              listener(state, previous);
            } catch (error) {
              onError(error);
            }
          }
        }
        if (disposed) break;
        runner.run(result.effects, { dispatch });
        // Presentation that depends on a persisted completion runs after all effects, before the next event.
        afterDispatch?.(state, previous, nextEvent);
      }
    } finally {
      processing = false;
    }
  }
  return {
    getState: () => state,
    dispatch,
    /** @param {(state: FlowState, previous: FlowState) => void} listener */
    subscribe(listener) {
      if (!disposed) listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      disposed = true;
      queue.length = 0;
      listeners.clear();
    },
  };
}
