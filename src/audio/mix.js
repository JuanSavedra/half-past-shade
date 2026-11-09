// @ts-check
import { AUDIO } from '../config.js';
/** @import { AudioVolumes, AudioBus, DuckRequest } from '../types.js' */

/** @param {number} value @param {number} [floorDb] */
export function volumeToDb(value, floorDb = AUDIO.sliderFloorDb) {
  if (!Number.isFinite(value) || value <= 0) return -Infinity;
  return value >= 1 ? 0 : floorDb * (1 - value);
}
/** Invalid decibels always fail silent. @param {number} db */
export function dbToGain(db) {
  return Number.isFinite(db) ? 10 ** (db / 20) : 0;
}
/** The master is applied once by the graph, never folded into other buses.
 * @param {Partial<AudioVolumes>|null|undefined} volumes @param {typeof AUDIO} [config] @returns {AudioVolumes}
 */
export function busGains(volumes, config = AUDIO) {
  const gain = (/** @type {AudioBus} */ bus) =>
    dbToGain(volumeToDb(volumes?.[bus] ?? 0, config.sliderFloorDb) + config.busTrimDb[bus]);
  return { master: gain('master'), music: gain('music'), sfx: gain('sfx'), ambience: gain('ambience') };
}
/** @param {number} mix */
export function equalPowerCrossfade(mix) {
  const m = Number.isFinite(mix) ? Math.max(0, Math.min(1, mix)) : 0;
  const from = Math.cos((m * Math.PI) / 2),
    to = Math.sin((m * Math.PI) / 2);
  return { from: from < 1e-12 ? 0 : from, to: to < 1e-12 ? 0 : to };
}
/** @param {DuckRequest} request @param {number} now @param {typeof AUDIO.duck} [duck] */
export function duckEnvelopeDb(request, now, duck = AUDIO.duck) {
  const t = now - request.start,
    a = Math.max(0, duck.attackSeconds),
    r = Math.max(0, duck.releaseSeconds),
    hold = Math.max(0, request.holdSeconds);
  if (t < 0) return 0;
  if (t < a) return (duck.depthDb * t) / a;
  if (t < a + hold) return duck.depthDb;
  if (t < a + hold + r) return duck.depthDb * (1 - (t - a - hold) / r);
  return 0;
}
/** @param {readonly DuckRequest[]} requests @param {number} now @param {typeof AUDIO.duck} [duck] */
export function combinedDuckDb(requests, now, duck = AUDIO.duck) {
  return requests.reduce((deepest, request) => Math.min(deepest, duckEnvelopeDb(request, now, duck)), 0);
}
/** @param {readonly DuckRequest[]} requests @param {number} now @param {typeof AUDIO.duck} [duck] */
export function pruneDucks(requests, now, duck = AUDIO.duck) {
  const remaining = requests.filter(
    (request) =>
      now <
      request.start +
        Math.max(0, duck.attackSeconds) +
        Math.max(0, request.holdSeconds) +
        Math.max(0, duck.releaseSeconds),
  );
  return remaining.length === requests.length ? requests : remaining;
}
/** @param {number|null} lastPlayedAt @param {number} now @param {number} minIntervalSeconds */
export const canRetrigger = (lastPlayedAt, now, minIntervalSeconds) =>
  lastPlayedAt === null || now - lastPlayedAt >= minIntervalSeconds;
