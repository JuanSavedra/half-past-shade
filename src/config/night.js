// @ts-check
// Night presentation (visual only; gameplay reads the analytical light field). Prototype values to tune by playing.
export const NIGHT_VIEW = {
  // The rendered directional light while the moon is the active light.
  moonlight: { color: 0xa9b8ff, intensity: 0.8 },
  // Ground shadows drawn while the moon (and not the sun) is the active directional light.
  moonShadow: { color: 0x1d1a2e, opacity: 0.45 },
  // Silver wash over the ground the moon lights (stage bounds minus the moon shadows and chasm voids): lethal.
  moonLitOverlay: { color: 0xd6e0ff, opacity: 0.3, lift: 0.001 },
  // Moon disc in the night sky, pinned to the fixed camera view and drawn behind the whole scene.
  sky: {
    moonColor: 0xf3ead2,
    radiusFraction: 0.035, // of the camera's vertical span
    // Fractions of the half view size. The disc sits left or right of center by the moon's side in the camera view,
    // never closer than innerX, so it stays clear of the clock dial at the top center.
    band: { innerX: 0.2, outerX: 0.42, minY: 0.62, maxY: 0.86 },
    segments: 24,
  },
};
