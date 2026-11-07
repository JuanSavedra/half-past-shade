// @ts-check
// Analytical shadow geometry and shadow presentation.
export const SHADOW_GEOMETRY = {
  epsilon: 1e-9,
  /** World units beyond a point light's reach radius where tall occluders are truncated before projection. */
  pointLightReachMargin: 0.5,
};

export const SHADOW_VIEW = {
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

/** Visual presets only. Normal preserves the existing daylight and night presentation. */
export const SHADOW_STYLE = {
  normal: {
    sun: { fillColor: 0x382c46, fillOpacity: 0.46 },
    moon: { fillColor: 0x1d1a2e, fillOpacity: 0.55 },
    outline: null,
    litGround: null,
    lampPool: null,
    danger: null,
  },
  highContrast: {
    sun: { fillColor: 0x120d1a, fillOpacity: 0.74 },
    moon: { fillColor: 0x0b0a16, fillOpacity: 0.78 },
    outline: { color: 0xfffbe8, opacity: 0.95, width: 0.09 },
    litGround: { color: 0xfff2cc, opacity: 0.14 },
    lampPool: {
      fillColor: 0xfff0b8,
      fillOpacity: 0.32,
      rimColor: 0xffffff,
      rimOpacity: 1,
      rimWidth: 0.1,
      reachRingColor: 0xffffff,
      reachRingOpacity: 0.55,
      reachRingWidth: 0.05,
    },
    danger: { litColor: 0xffffff, unlitColor: 0x000000, opacity: 1 },
  },
};
