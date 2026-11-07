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
  minCameraSpan: 17,
  maxCameraSpan: 40,
  cameraFocus: { x: 0, y: 0.7, z: 0 },
  cameraFollowInfluence: 0.12,
  cameraFollowRate: 8,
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

export const MECHANISM_VIEW = {
  fallbackColor: 0xd94fd0, // development placeholder, deliberately outside the palette
};

// Structures marked `cutaway: true` (camera-side walls and roofs of interiors) are always drawn at this opacity,
// so the fixed camera sees the floor, beams and creature inside. Presentation only (prototype value).
export const CUTAWAY = {
  opacity: 0.28, // walls
  roofOpacity: 0.1, // roofs
};
