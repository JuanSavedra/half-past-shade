// @ts-check
// Castle kit palette and modeling parameters.
export const CASTLE = {
  stone: [0xbfa18a, 0xc8ab90, 0xd6b89b, 0xb99a84, 0xdcc1a3, 0xc5a48d],
  mortar: 0x8b756d,
  paving: [0xc8ad99, 0xd2b69e, 0xc1a28e, 0xd9bca0, 0xcbb09a, 0xbda18e],
  pavingJoint: 0x9c837b,
  trim: 0xe6c6a1,
  roof: [0x98494d, 0xac5351, 0xbd6659, 0xa1474d],
  wood: 0x76503c,
  woodLight: 0xa2744d,
  metal: 0x3b353b,
  gold: 0xd1a155,
  cloth: 0x7e3043,
  cream: 0xf4dcb8,
  leaves: [0x657345, 0x7c884a, 0x99964d, 0x4a6140, 0xadb45d],
  flowers: [0xe4a3bb, 0xf2d1c0, 0xc2a2d2, 0xd18fa9, 0xeedabb],
  lantern: 0xffce79,
  archSegments: 13,
  roofPitch: 1.1,
  masonryRowHeight: 0.56,
  masonryBlockWidth: 1.05,
  paverDepth: 0.8,
  stoneGap: 0.035,
  coveredRoofOpacity: 0.18,
  occlusionFadeRate: 10,
  occluderMinHeight: 2.5,
  occluderCutawayOpacity: 0.22,
  occluderSightHeights: [0.4, 1.2],
};

// Chasm presentation: a stepped stone pit below the ground opening (prototype values).
export const CHASM_VIEW = {
  depth: 4.5,
  wallBands: 4,
  wallShade: [0x8b756d, 0x6a5a5e, 0x4b4150, 0x332c3d],
  floor: 0x231e2c,
  lipHeight: 0.12,
  lipWidth: 0.22,
};

// Presentation of the market roof, trellis and well pieces (prototype values).
export const KIT_VIEW = {
  plankWidth: 0.42,
  wellWallThickness: 0.28,
  wellWaterDepth: 0.22,
  wellWater: 0x3c5560,
  wellShaft: 0x3a3238,
  trellisLeafSpacing: 0.55,
};

// Presentation of the window wall and its shutters (prototype values; cosmetic only, never occluders).
export const WINDOW_VIEW = {
  frameColor: 0xe6c6a1, // light stone lining the opening reveals; same as CASTLE.trim
  frameThickness: 0.05, // lining depth inside the opening, so nothing leaves the wall footprint
  shutterColors: [0x8a5a3c, 0xa2744d], // alternating planks
  shutterBraceColor: 0x5e3d2c, // horizontal braces across each leaf
  shutterPlanks: 3, // planks per leaf; a closed shutter has two leaves
  shutterThickness: 0.12, // panel thickness, centered in the wall thickness
  shutterGap: 0.03, // gap between planks and between the two leaves
  // Leaf swing, driven by the stage hour (src/world/shutter-swing.js). Each swing lasts swingHours game hours (the
  // clock runs 1 hour per second), clamped to half the closed interval; it ends exactly at closeFrom/closeTo.
  shutterSwingHours: 0.45,
  shutterSettleFraction: 0.2, // last part of the opening swing: the leaf knocks against the wall and rebounds
  shutterSettleAmplitude: 0.035, // rebound, as a fraction of the 180-degree swing
  shutterCatchUpPerSecond: 8, // max closure change per real second when the pose jumps (debug hour, rewinds)
  shutterPintleColor: 0x3a3236, // iron pins fixed on the jamb where the straps turn
  glassColor: 0xcfe6ee, // glazed pane filling each opening (light passes through it, the creature does not)
  glassOpacity: 0.28,
  glassThickness: 0.03,
  glassInset: 0.08, // distance from the indoor wall face to the pane, clear of a closed shutter
  leadColor: 0x5b5560, // slim came frame and transom around the pane
  leadWidth: 0.05,
};

// Tower dressing (presentation only): the plank door at the foot of every round tower.
export const TOWER_VIEW = {
  doorAngle: 1.12, // radians around the tower from +x, toward the camera side between the two lit windows
  doorHeight: 1.9,
  doorWidth: 1.1,
  roofTierLift: 0.06, // each roof tier sits this much above the one below so the tiers never coincide
};

// Wall paintings from level `murals` and castle garden beds (prototype palette; presentation only).
export const MURAL = {
  slab: [0xd8c3a0, 0xcdb592, 0xe2cfae],
  shadow: 0x2c2633,
  eye: 0xf4dcb8,
  sun: 0xe9a93c,
  ray: 0xd98a32,
  ochre: 0xb4553a,
  ink: 0x5a3a2e,
};
export const GARDEN_VIEW = {
  soil: [0x6b4f3a, 0x7a5a40],
  rim: 0xd6b89b, // stone curb around a rectangular bed
  curb: 0.22,
  lawn: [0x8c9656, 0x939c5b, 0x87915a, 0x99a15f],
  lawnTile: 2,
  lawnTop: 0.003, // below SHADOW_VIEW.groundHeight so analytical shade still draws over the grass
  plantSpacing: 2.2,
};
