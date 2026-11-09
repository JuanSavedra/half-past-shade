// @ts-check
// Automatic render quality: a pure controller that reads only raw frame times and decides the pixel ratio cap and
// whether the CRT filter may run. It never sees the session, the world, the light field, or the fixed-step
// accumulator, so the quality level cannot change gameplay.
import { QUALITY } from '../config.js';

/**
 * @typedef {'auto' | 'high' | 'low'} QualityMode
 * @typedef {{ pixelRatioCap: number, allowsCrt: boolean }} QualityStep
 * @typedef {object} QualityState
 * @property {QualityMode} mode
 * @property {number} level Index into `ladder`; 0 is the best quality.
 * @property {readonly QualityStep[]} ladder Level 0 first; only 'auto' has more than one step.
 * @property {number} pixelRatioCap Current cap (Infinity means no cap below VIEW.maxPixelRatio).
 * @property {boolean} allowsCrt False on the last 'auto' step and in 'low'.
 * @property {number} sampleSum Milliseconds summed in the current window.
 * @property {number} sampleCount Frames in the current window.
 * @property {number} ignoreSeconds Remaining warmup or cooldown.
 */

/** @typedef {typeof QUALITY} QualitySettings */

const MODES = /** @type {const} */ (['auto', 'high', 'low']);

/**
 * `?quality=high` → 'high'; unknown or absent → 'auto'.
 * @param {string} search Query string such as window.location.search.
 * @returns {QualityMode}
 */
export function parseQualityMode(search) {
  const value = (new URLSearchParams(search).get('quality') ?? '').trim().toLowerCase();
  return /** @type {readonly string[]} */ (MODES).includes(value) ? /** @type {QualityMode} */ (value) : 'auto';
}

/**
 * Initial state. In 'auto' the ladder is: no cap, then every configured cap strictly below the starting ratio, then
 * the same last cap with the CRT off (with a starting ratio of 1: none, 0.75, 0.75 without CRT).
 * @param {QualityMode} mode
 * @param {number} initialRatio min(devicePixelRatio, VIEW.maxPixelRatio) at startup.
 * @param {QualitySettings} [settings]
 * @returns {QualityState}
 */
export function createQualityState(mode, initialRatio, settings = QUALITY) {
  /** @type {QualityStep[]} */
  const ladder = [{ pixelRatioCap: Infinity, allowsCrt: mode !== 'low' }];
  if (mode === 'low') ladder[0].pixelRatioCap = 1;
  if (mode === 'auto') {
    for (const cap of settings.pixelRatioSteps)
      if (cap < initialRatio) ladder.push({ pixelRatioCap: cap, allowsCrt: true });
    ladder.push({ pixelRatioCap: ladder[ladder.length - 1].pixelRatioCap, allowsCrt: false });
  }
  return {
    mode,
    level: 0,
    ladder,
    pixelRatioCap: ladder[0].pixelRatioCap,
    allowsCrt: ladder[0].allowsCrt,
    sampleSum: 0,
    sampleCount: 0,
    ignoreSeconds: settings.warmupSeconds,
  };
}

/**
 * Feeds one raw frame time. Samples are averaged over consecutive windows of `sampleWindowSeconds`; a window whose
 * mean exceeds `downgradeAboveMs` moves one step down the ladder and starts a cooldown. Never steps back up.
 * @param {QualityState} state
 * @param {number} frameMs Time since the previous frame, before any accumulator cap.
 * @param {QualitySettings} [settings]
 * @returns {QualityState} The same state when nothing changes (other modes, discarded samples).
 */
export function sampleFrame(state, frameMs, settings = QUALITY) {
  if (state.mode !== 'auto') return state;
  if (!(frameMs > 0) || frameMs > settings.maxSampleMs) return state;
  if (state.ignoreSeconds > 0) return { ...state, ignoreSeconds: Math.max(0, state.ignoreSeconds - frameMs / 1000) };
  const sampleSum = state.sampleSum + frameMs;
  const sampleCount = state.sampleCount + 1;
  if (sampleSum / 1000 < settings.sampleWindowSeconds) return { ...state, sampleSum, sampleCount };
  const empty = { sampleSum: 0, sampleCount: 0 };
  const level = state.level + 1;
  if (sampleSum / sampleCount <= settings.downgradeAboveMs || level >= state.ladder.length)
    return { ...state, ...empty };
  const step = state.ladder[level];
  return { ...state, ...empty, level, ...step, ignoreSeconds: settings.cooldownSeconds };
}

/**
 * Ignores samples for at least `seconds` (stage load, resize, tab visible again) and drops the partial window.
 * @param {QualityState} state @param {number} seconds
 * @returns {QualityState}
 */
export function holdQuality(state, seconds) {
  if (state.mode !== 'auto') return state;
  return { ...state, sampleSum: 0, sampleCount: 0, ignoreSeconds: Math.max(state.ignoreSeconds, seconds) };
}
