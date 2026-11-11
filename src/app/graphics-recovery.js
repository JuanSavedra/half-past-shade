// @ts-check
// WebGL context recovery: a pure reducer over context loss, restore, and visible frame time. The app freezes the
// simulation and every flow timer while the context is not ready, rebuilds the stage view on restore, and goes fatal
// when the context does not come back in time or is lost too often.
import { GRAPHICS } from '../config.js';
import { isSimulationRunning } from './flow.js';

/**
 * @typedef {'ok' | 'lost' | 'failed'} GraphicsStatus
 * @typedef {object} GraphicsRecoveryState
 * @property {GraphicsStatus} status
 * @property {number} lostSeconds Visible seconds since the current loss (0 when ok).
 * @property {number} losses Context losses seen in this page load.
 *
 * @typedef {{ type: 'lost' } | { type: 'restored' } | { type: 'rebuildFailed' }
 *   | { type: 'tick', seconds: number }} GraphicsRecoveryEvent
 *
 * @typedef {{ type: 'suspend' } | { type: 'rebuild' } | { type: 'fail', reason: 'contextLost' }} GraphicsRecoveryEffect
 *
 * @typedef {{ restoreTimeoutSeconds: number, maxContextLosses: number, maxTickSeconds: number }} GraphicsLimits
 */

/** @returns {GraphicsRecoveryState} */
export function createGraphicsRecovery() {
  return { status: 'ok', lostSeconds: 0, losses: 0 };
}

/** @type {GraphicsRecoveryEffect} */
const FAIL = Object.freeze({ type: 'fail', reason: 'contextLost' });

/**
 * Never mutates `state`; when nothing changes it returns the same state object and no effects.
 * @param {GraphicsRecoveryState} state
 * @param {GraphicsRecoveryEvent} event
 * @param {GraphicsLimits} [limits]
 * @returns {{ state: GraphicsRecoveryState, effects: GraphicsRecoveryEffect[] }}
 */
export function reduceGraphicsRecovery(state, event, limits = GRAPHICS) {
  const same = { state, effects: [] };
  if (state.status === 'failed' || !event || typeof event !== 'object') return same;
  switch (event.type) {
    case 'lost': {
      if (state.status === 'lost') return same;
      const losses = state.losses + 1;
      if (losses > limits.maxContextLosses)
        return { state: { status: 'failed', lostSeconds: 0, losses }, effects: [FAIL] };
      return { state: { status: 'lost', lostSeconds: 0, losses }, effects: [{ type: 'suspend' }] };
    }
    case 'restored':
      if (state.status !== 'lost') return same;
      return { state: { status: 'ok', lostSeconds: 0, losses: state.losses }, effects: [{ type: 'rebuild' }] };
    case 'tick': {
      if (state.status !== 'lost') return same;
      const seconds = Number.isFinite(event.seconds) ? Math.min(Math.max(event.seconds, 0), limits.maxTickSeconds) : 0;
      if (seconds === 0) return same;
      const lostSeconds = state.lostSeconds + seconds;
      if (lostSeconds >= limits.restoreTimeoutSeconds)
        return { state: { status: 'failed', lostSeconds, losses: state.losses }, effects: [FAIL] };
      return { state: { ...state, lostSeconds }, effects: [] };
    }
    case 'rebuildFailed':
      return { state: { status: 'failed', lostSeconds: 0, losses: state.losses }, effects: [FAIL] };
    default:
      return same;
  }
}

/** @param {GraphicsRecoveryState} state */
export function isGraphicsReady(state) {
  return state.status === 'ok';
}

/**
 * Flow event to dispatch when the context is lost: `pause` only while the simulation runs. On the pause screen
 * `pause` would resume the game, timed screens ignore it, and menus have no simulation to stop.
 * @param {import('../types.js').FlowState} flowState
 * @returns {{ type: 'pause' } | null}
 */
export function pauseEventForContextLoss(flowState) {
  return isSimulationRunning(flowState) ? { type: 'pause' } : null;
}
