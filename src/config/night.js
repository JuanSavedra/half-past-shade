// @ts-check
// Night presentation.
export const NIGHT_VIEW = {
  moonlight: { color: 0xb8c6ff, intensity: 0.9, distance: 100 },
  moonShadow: { color: 0x1d1a2e, opacity: 0.55 },
  moonLitOverlay: { color: 0xc9d4f2, opacity: 0.32, height: 0.007 },
  pool: {
    color: 0xffb35c,
    opacity: 0.45,
    height: 0.008,
    segments: 40,
    rimColor: 0xffe2a8,
    rimOpacity: 0.9,
    rimWidth: 0.08,
  },
  pointLight: { enabled: true, color: 0xffc27a, intensity: 6, distanceFactor: 0.6, decay: 2 },
  sky: {
    moonColor: 0xf3ead2,
    radiusFraction: 0.035,
    // Keep the arc to the right of the centered dial and away from the heading.
    band: { minX: 0.3, maxX: 0.74, minY: 0.62, maxY: 0.86 },
    segments: 24,
  },
};
