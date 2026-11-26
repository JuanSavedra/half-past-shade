// @ts-check
// How far a shutter's leaves cover their opening at a given stage hour. Presentation only: the simulation's shutter
// (src/mechanisms/shutter.js) stays a binary occluder and never reads this. The pose is a pure function of the
// unwrapped hour, so the same hour always shows the same pose and rewinding plays the swing backwards.
//
// Timing rule: the leaves never fully cover the opening while the gameplay shutter is open. The closing swing runs
// over [closeFrom - d, closeFrom] and ends fully closed exactly when the occluder appears; the opening swing runs over
// [closeTo - d, closeTo] and ends fully open exactly when the occluder disappears. During the opening swing the
// opening is still shaded in gameplay while the leaves already show it partly open, which errs toward looking less
// safe than it is, never more.

/**
 * Swing duration in hours for one schedule: `swingHours`, clamped to half the closed interval so the opening swing
 * never starts before the closing swing ends.
 * @param {{ closeFrom: number, closeTo: number }} spec @param {number} swingHours
 */
export function shutterSwingDuration(spec, swingHours) {
  return Math.max(0, Math.min(swingHours, (spec.closeTo - spec.closeFrom) / 2));
}

/** @param {number} t */
const smoothstep = (t) => t * t * (3 - 2 * t);

/**
 * Opening progress curve: an ease-in-out that reaches the wall at 1 - settleFraction, then rebounds by at most
 * settleAmplitude and comes back to rest at t = 1.
 * @param {number} t @param {number} settleFraction @param {number} settleAmplitude
 */
function openingCurve(t, settleFraction, settleAmplitude) {
  const knock = 1 - settleFraction;
  if (t <= knock || settleFraction <= 0) return smoothstep(Math.min(1, t / Math.max(knock, 1e-9)));
  return 1 - settleAmplitude * Math.sin((Math.PI * (t - knock)) / settleFraction);
}

/**
 * Pure. Closure of the leaves at `hour`: 1 covers the opening, 0 lies folded open against the wall. It equals 1 only
 * while closeFrom <= hour < closeTo (the gameplay shutter is closed), is 1 at closeFrom, and is 0 at and after
 * closeTo and at and before closeFrom - d. The closing swing is a plain ease-in-out (the leaves meet without
 * bouncing); the opening swing ends with a small rebound off the wall.
 * @param {{ closeFrom: number, closeTo: number }} spec
 * @param {number} hour Unwrapped stage hour.
 * @param {{ swingHours: number, settleFraction?: number, settleAmplitude?: number }} options
 */
export function shutterClosure(spec, hour, { swingHours, settleFraction = 0, settleAmplitude = 0 }) {
  const { closeFrom, closeTo } = spec;
  const d = shutterSwingDuration(spec, swingHours);
  if (hour >= closeTo) return 0;
  if (hour >= closeFrom) {
    if (d <= 0 || hour < closeTo - d) return 1;
    return 1 - openingCurve((hour - (closeTo - d)) / d, settleFraction, settleAmplitude);
  }
  if (d <= 0 || hour <= closeFrom - d) return 0;
  // Strictly below 1 before closeFrom: smoothstep(t) < 1 for t < 1.
  return Math.min(smoothstep((hour - (closeFrom - d)) / d), 1 - 1e-9);
}
