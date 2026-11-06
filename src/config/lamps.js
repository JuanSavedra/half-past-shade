// @ts-check
// Lamps and point lights.

// Player-toggled lamps: interaction reach, post size, and the per-stage limit.
export const LAMP = {
  interactRadius: 2.6, // interact reaches the nearest lamp whose post center is within this distance (edge inclusive)
  postWidth: 0.3, // square post from the ground to the lamp height; collides and occludes other lights
  maxPerLevel: 4, // bounds the exploit sweep's 2^n lamp masks
};

// Lamp view (cosmetic only; the simulation never reads it). Lit heads are both warmer and brighter.
export const LAMP_VIEW = {
  postColor: 0x3b353b, // same iron as the castle metal
  litColor: 0xffd27a,
  unlitColor: 0x3a3f4a,
  emissiveColor: 0xffb852,
  emissiveIntensity: 1.8,
  headSize: 0.42, // glass box edge
  capHeight: 0.28,
};

// Lamp light on the ground (cosmetic only; the simulation never reads it). A lit lamp draws a warm pool over its
// reach disk with its analytical shadows cut out, and a point light without shadow maps that warms nearby models.
export const LAMP_LIGHT_VIEW = {
  poolColor: 0xffc86a,
  poolOpacity: 0.34,
  poolSegments: 48, // the drawn pool circumscribes the reach disk, so it never shows less danger than the rule
  rimColor: 0xffe2a8, // sharp line at the lethal reach edge, drawn outside the lamp's own shadows
  rimOpacity: 0.85,
  rimWidth: 0.08, // world units outside the drawn pool
  poolLift: 0.004, // above the ground shadows, so the pool tints moon-shaded ground too
  pointLightColor: 0xffb45c,
  pointLightIntensity: 14, // candela (physical light units)
  pointLightDistanceScale: 1.6, // light falls to zero at radius x this
  pointLightDecay: 1.4,
};
