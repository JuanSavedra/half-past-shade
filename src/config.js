// @ts-check
export const WORLD = {
  size: 36,
  tileSize: 1.15,
};

export const PLAYER = {
  speed: 5,
  radius: 0.7,
  sampleRadiusFactor: 0.6,
  start: { x: 0, y: 0 },
  initialHeading: 0.35,
};

export const DEATH = {
  durationSeconds: 0.28,
};

export const FOREST = {
  cameraFocus: { x: -1, y: -3, z: 1 },
  verticalSpan: 39,
  horizontalSpan: 62,
  grass: [0x7c8753, 0x92935c, 0xa29c64, 0x677846],
  foliage: [0x64733c, 0x819044, 0x9ba14c, 0xb7ac50, 0x526438],
  rock: [0x9b9080, 0xb3a18c, 0xc3ad93, 0xa99785],
  bark: [0x805137, 0x996346, 0x6e4936],
  dirt: 0x928564,
  cave: 0x3c3941,
  canopyCutawayOpacity: 0.22,
  caveCutawayOpacity: 0.12,
};

export const ISLANDS = {
  meadowCamera: {
    cameraFocus: { x: -3, y: -2, z: 0 },
    cameraOffset: { x: 24, y: 26, z: 36 },
    verticalSpan: 40,
    horizontalSpan: 68,
  },
  transitionSeconds: 0.6,
  historyOffset: { x: -40, y: -18, z: -13 },
  historyScale: 0.38,
  grass: [0x8c9e61, 0x91a366, 0x97a96b, 0x87995c],
  cliff: [0x9d7d69, 0xb18b71, 0x8d7168, 0xbb987a, 0x80666a],
  underside: [0x76616b, 0x8a6b70, 0x675969],
};

export const CRUMBLE_FX = {
  fragmentCount: 72,
  minSize: 0.08,
  maxSize: 0.2,
  bodyHeight: 2.3,
  bodyRadius: 0.8,
  spreadSpeed: 3.2,
  upwardSpeed: 1.4,
  gravity: 18,
  spinSpeed: 9,
  groundHeight: 0.025,
};

export const SHADOW_GEOMETRY = {
  epsilon: 1e-9,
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
};

export const STRUCTURES = {
  postWidth: 0.65,
  wallThickness: 0.6,
  roofThickness: 0.4,
};

export const CLOCK = {
  startHour: 6,
  hoursPerSecond: 1,
  hoursPerDay: 24,
};

export const SUN = {
  sunriseHour: 6,
  sunsetHour: 18,
  maxElevationDegrees: 65,
  minElevationDegrees: 8,
  azimuthOffsetDegrees: 0,
};

// Castle lighting prototype; final visual tuning remains configurable.
export const DAYLIGHT = {
  sunDistance: 100,
  keyframes: [
    {
      hour: 0,
      sky: 0x202336,
      ambientSky: 0x8293bf,
      ambientGround: 0x393248,
      ambientIntensity: 0.55,
      sunColor: 0xffb36b,
      sunIntensity: 0,
    },
    {
      hour: 5,
      sky: 0x343047,
      ambientSky: 0x9d8eac,
      ambientGround: 0x514052,
      ambientIntensity: 0.65,
      sunColor: 0xffb36b,
      sunIntensity: 0,
    },
    {
      hour: 6,
      sky: 0xd9bcaa,
      ambientSky: 0xffdfbc,
      ambientGround: 0x9a7890,
      ambientIntensity: 1.9,
      sunColor: 0xffb36b,
      sunIntensity: 0,
    },
    {
      hour: 8,
      sky: 0xe7cda7,
      ambientSky: 0xffe5c0,
      ambientGround: 0x85708a,
      ambientIntensity: 2.4,
      sunColor: 0xffebca,
      sunIntensity: 3,
    },
    {
      hour: 12,
      sky: 0xbcd2d9,
      ambientSky: 0xffedd4,
      ambientGround: 0x85708a,
      ambientIntensity: 2.1,
      sunColor: 0xfff1dc,
      sunIntensity: 3,
    },
    {
      hour: 16,
      sky: 0xe7bd91,
      ambientSky: 0xffdbad,
      ambientGround: 0x926c77,
      ambientIntensity: 2,
      sunColor: 0xffcd8f,
      sunIntensity: 2.5,
    },
    {
      hour: 18,
      sky: 0xc37e79,
      ambientSky: 0xe9ad9c,
      ambientGround: 0x65516e,
      ambientIntensity: 1.1,
      sunColor: 0xffaa63,
      sunIntensity: 0,
    },
    {
      hour: 20,
      sky: 0x202336,
      ambientSky: 0x8293bf,
      ambientGround: 0x393248,
      ambientIntensity: 0.55,
      sunColor: 0xffb36b,
      sunIntensity: 0,
    },
    {
      hour: 24,
      sky: 0x202336,
      ambientSky: 0x8293bf,
      ambientGround: 0x393248,
      ambientIntensity: 0.55,
      sunColor: 0xffb36b,
      sunIntensity: 0,
    },
  ],
};

export const VIEW = {
  cameraOffset: { x: 24, y: 34, z: 36 },
  cameraSpan: 27,
  minCameraSpan: 17,
  maxCameraSpan: 40,
  cameraFocus: { x: 0, y: 0.7, z: 0 },
  cameraFollowInfluence: 0.12,
  cameraFollowRate: 8,
  maxPixelRatio: 2,
  maxFrameDelta: 0.05,
  body: 0x25232b,
  eyes: 0xfff5df,
  pupils: 0x17151c,
  walkFrequency: 11,
  hopHeight: 0.22,
  turnRate: 12,
  armRestAngle: 0.16,
  armRaisedAngle: 2.45,
  armRaiseRate: 12,
  armLowerRate: 7,
  armSwingAmplitude: 0.16,
  contactShadowColor: 0x493b3e,
  contactShadowOpacity: 0.2,
  contactShadowRadius: 1.03,
  contactShadowDepth: 0.8,
  contactShadowHeight: 0.012,
};

export const SPLASH_FX = {
  dropletCapacity: 32,
  dropletInterval: 0.09,
  dropletMinRadius: 0.065,
  dropletMaxRadius: 0.13,
  dropletHeight: 0.45,
  dropletUpwardSpeed: 2.1,
  dropletSpawnRadius: 0.72,
  dropletHorizontalSpeed: 1.7,
  dropletSidewaysSpeed: 1.15,
  dropletGravity: 10,
  dropletGroundLifetime: 0.3,
  groundOffset: 0.018,
};
