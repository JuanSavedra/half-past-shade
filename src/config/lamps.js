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
