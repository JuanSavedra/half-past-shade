// @ts-check
// Analytical shadow geometry and shadow presentation.
export const SHADOW_GEOMETRY = {
  epsilon: 1e-9,
  /** World units beyond a point light's reach radius where tall occluders are truncated before projection. */
  pointLightReachMargin: 0.5,
};

export const SHADOW_VIEW = {
  color: 0x382c46,
  opacity: 0.46,
  groundHeight: 0.006,
  debugHeight: 0.04,
  debugPolygonColor: 0xf5b74f,
  debugInsideColor: 0x65d5ab,
  debugOutsideColor: 0xf25429,
  debugInactiveColor: 0x9999ad,
};
