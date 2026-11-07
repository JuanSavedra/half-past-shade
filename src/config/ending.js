// @ts-check
// Ending sequence.
export const ENDING = {
  reunion: {
    awakenEnd: 0.12,
    descentEnd: 0.55,
    meetingEnd: 0.8,
    cardFadeFraction: 0.05,
    arcLift: 2.5,
    hopHeight: 0.35,
    squash: 0.16,
    glowPulse: 0.4,
  },
  offset: { x: -0.9, y: 0, z: 1 },
  lap: { followRate: 4, bobHeight: 0.15, bobHz: 0.6 },
  sun: {
    radius: 0.45,
    rayCount: 8,
    rayRadius: 0.14,
    rayLengths: [0.42, 0.3],
    rayTurnRate: 0.12,
    blinkPeriod: 4.2,
    blinkDuration: 0.16,
    haloRadius: 0.95,
    haloOpacity: 0.12,
  },
  sunColors: {
    body: 0xffcb55,
    rays: 0xf6a63d,
    face: 0x51312a,
    halo: 0xffd778,
    emissive: 0xe99432,
    emissiveIntensity: 0.4,
  },
  creatureWarmTint: 0x392b30,
};
