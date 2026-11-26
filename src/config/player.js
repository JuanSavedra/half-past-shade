// @ts-check
// Creature movement, collision radius, shadow probes, and death timing.
export const PLAYER = {
  speed: 5,
  radius: 0.7,
  // Clear height the creature needs over every reachable center: its 2.3-high body stretched by the walk bounce,
  // plus a small margin. No overhead part (roof, slab, awning fabric, sail) may come down below it.
  headroom: 2.7,
  sampleRadiusFactor: 0.6,
  start: { x: 0, y: 0 },
  initialHeading: 0.35,
};

export const DEATH = {
  durationSeconds: 2,
};

// Edge danger warning: evenly spaced edge samples at PLAYER.sampleRadiusFactor * PLAYER.radius. Warning only;
// death stays decided by the creature center.
export const EXPOSURE = {
  edgeSampleCount: 4,
};
