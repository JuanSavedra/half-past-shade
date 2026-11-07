// @ts-check
import { advance, resetAccumulator } from './fixed-step.js';
import { isSimulationRunning } from './flow.js';

/** @param {boolean} running @param {number} acc @param {number} seconds @param {number} step @param {number} maxSteps */
export function frameSteps(running, acc, seconds, step, maxSteps) {
  return running ? advance(acc, seconds, step, maxSteps) : { steps: 0, acc: resetAccumulator() };
}

/** @param {string} eventType @param {boolean} hidden */
export function shouldAutoPause(eventType, hidden) {
  return eventType === 'blur' || eventType === 'fullscreenchange' || (eventType === 'visibilitychange' && hidden);
}

/** @param {import('../types.js').FlowState} state @returns {{ type: 'pause' } | null} */
export function pauseRequestFor(state) {
  return isSimulationRunning(state) ? { type: 'pause' } : null;
}

/** @param {number} seconds @param {string} screen @param {number} deltaSeconds */
export function trackPausedSeconds(seconds, screen, deltaSeconds) {
  return screen === 'paused' ? seconds + (Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? deltaSeconds : 0) : 0;
}

/**
 * @param {import('../ui/screens/navigation.js').MenuNav} nav
 * @param {string} screen @param {number} pausedSeconds @param {number} guardSeconds
 */
export function guardResumeNav(nav, screen, pausedSeconds, guardSeconds) {
  return screen === 'paused' && nav.back && pausedSeconds < guardSeconds ? { ...nav, back: false } : nav;
}
