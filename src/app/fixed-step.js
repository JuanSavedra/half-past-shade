// @ts-check

// Absorbs floating-point drift so frame rates that evenly divide a step
// (for example 144 Hz) still produce whole steps.
const STEP_EPSILON = 1e-9;

/**
 * @typedef {object} FixedStepResult
 * @property {number} steps  Integer in [0, maxSteps]: fixed steps to run this frame.
 * @property {number} acc    Leftover seconds carried to the next frame, in [0, step).
 */

/**
 * Accumulates real frame time and returns how many fixed simulation steps to run.
 * Frame time above step * maxSteps is discarded (the game slows down instead of
 * bursting). Invalid or negative frame times count as 0.
 * @param {number} acc            Accumulator from the previous call (seconds).
 * @param {number} frameSeconds   Real time elapsed since the previous frame (seconds).
 * @param {number} [step=1/60]    Fixed step length (seconds), > 0.
 * @param {number} [maxSteps=5]   Maximum steps per call, integer >= 1.
 * @returns {FixedStepResult}
 */
export function advance(acc, frameSeconds, step = 1 / 60, maxSteps = 5) {
  const frame = Number.isFinite(frameSeconds) && frameSeconds > 0 ? frameSeconds : 0;
  const carried = Number.isFinite(acc) && acc > 0 ? acc : 0;
  const total = carried + Math.min(frame, step * maxSteps);
  const steps = Math.min(maxSteps, Math.floor((total + STEP_EPSILON) / step));
  return { steps, acc: Math.max(0, total - steps * step) };
}

/**
 * Initial/cleared accumulator value. Used on startup, pause, resume, focus loss,
 * stage switch, and stage arrival.
 * @returns {number} Always 0.
 */
export function resetAccumulator() {
  return 0;
}
