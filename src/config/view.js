// @ts-check
import { MOON } from './sun.js';

export const CLOCK_DIAL = {
  center: { x: 56, y: 56 },
  trackRadius: 36,
  markInnerRadius: 39,
  markOuterRadius: 43,
  markStackStep: 3,
  stopLength: 7,
  joltMs: 220,
  joltDegrees: 3,
  defaultMoonPhase: MOON.defaultPhase,
};

// Camera, frame timing, and creature presentation.
export const VIEW = {
  cameraOffset: { x: 24, y: 34, z: 36 },
  cameraSpan: 27,
  cameraFocus: { x: 0, y: 0.7, z: 0 },
  cameraFollowRate: 8, // exponential smoothing of the follow camera, per second
  cameraFollowInset: 0.45, // fraction of the half view kept between the camera target and each stage bound
  maxPixelRatio: 2,
  maxFrameDelta: 0.05,
  body: 0x25232b,
  eyes: 0xfff5df,
  pupils: 0x17151c,
  walkFrequency: 11,
  hopHeight: 0.22,
  turnRate: 12,
  armRestAngle: 0.16,
  armRaisedAngle: 2.45,
  armRaiseRate: 12,
  armLowerRate: 7,
  armSwingAmplitude: 0.16,
  contactShadowColor: 0x493b3e,
  contactShadowOpacity: 0.2,
  contactShadowRadius: 1.03,
  contactShadowDepth: 0.8,
  contactShadowHeight: 0.012,
};

// Automatic render quality (presentation only; the simulation never reads it). The mean frame time over a full
// sample window above downgradeAboveMs moves one step down the ladder: the pixel ratio caps below the starting
// ratio, then the CRT filter off. It never steps back up on the same page. `?quality=high|low` pins a level.
export const QUALITY = {
  pixelRatioSteps: [2, 1.5, 1, 0.75], // descending caps; effective = min(devicePixelRatio, VIEW.maxPixelRatio, cap)
  sampleWindowSeconds: 2, // frame times averaged per decision
  downgradeAboveMs: 20, // mean frame time that triggers one downgrade
  cooldownSeconds: 2, // samples ignored after a downgrade
  warmupSeconds: 1, // samples ignored after a stage load, a resize, or the tab becoming visible
  maxSampleMs: 250, // longer gaps (tab switch, breakpoint) are discarded
  probeIntervalSeconds: 5, // ?perf console report period
};

export const MECHANISM_VIEW = {
  fallbackColor: 0xd94fd0, // development placeholder, deliberately outside the palette
};

// Structures marked `cutaway: true` (camera-side walls and roofs of interiors) are always drawn at this opacity,
// so the fixed camera sees the floor, beams and creature inside. Presentation only (prototype value).
export const CUTAWAY = {
  opacity: 0.28, // walls
  roofOpacity: 0.1, // roofs
};
