// @ts-check
// Creature movement, collision radius, shadow probes, and death timing.
export const PLAYER = {
  speed: 5,
  radius: 0.7,
  sampleRadiusFactor: 0.6,
  start: { x: 0, y: 0 },
  initialHeading: 0.35,
};

export const DEATH = {
  durationSeconds: 0.28,
};

// Edge danger warning: evenly spaced edge samples at PLAYER.sampleRadiusFactor * PLAYER.radius. Warning only;
// death stays decided by the creature center.
export const EXPOSURE = {
  edgeSampleCount: 4,
};
