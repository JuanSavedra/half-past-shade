// @ts-check
// Audio mix and ambience.
export const AUDIO = {
  sliderFloorDb: -40,
  busTrimDb: { master: 0, music: -9, sfx: 0, ambience: -22 },
  smoothingSeconds: 0.03,
  loopFadeSeconds: 0.08,
  duck: { depthDb: -3, attackSeconds: 0.04, releaseSeconds: 0.5 },
  maxVoicesPerCue: 4,
  clock: { startRate: 1.5, maxRate: 4, rampSeconds: 2.5, overlayRate: 0.9, edgeFadeSeconds: 0.01 },
  ambience: { fadeSeconds: 0.4 },
};
