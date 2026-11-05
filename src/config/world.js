// @ts-check
// World dimensions and the shared structure kit.
export const WORLD = {
  size: 36,
  tileSize: 1.15,
};

export const STRUCTURES = {
  postWidth: 0.65,
  wallThickness: 0.6,
  roofThickness: 0.4,
};

// Defaults and tolerances for the parapet, market-roof, trellis and well pieces and for structure rotation.
export const KIT_DEFAULTS = {
  trellis: { slatThickness: 0.12, postWidth: 0.3 },
  well: { sides: 12 },
  rotation: { rightAngleEpsilonDegrees: 1e-9 },
};
