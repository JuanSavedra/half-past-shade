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
  // F1 overlay (development only): debugPolygonColor outlines sun shadows; the keys below color the other layers.
  debugMoonPolygonColor: 0x9fb8ff,
  debugLampPolygonColor: 0xffd27a,
  debugLampReachOnColor: 0xffb347,
  debugLampReachOffColor: 0x7d7590,
  debugInteractColor: 0x8be3ff,
  debugRayColor: 0xffffff,
  debugExitColor: 0x65d5ab,
  debugSolutionColor: 0xe87bff,
  debugRayLength: 3, // world units
  debugLayerStep: 0.004, // height offset between segment kinds, avoids z-fighting
  debugEventHistory: 8, // readout entries
};
