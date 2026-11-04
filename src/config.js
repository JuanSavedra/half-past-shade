export const WORLD = {
  size: 120,
  tileSize: 2,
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
  color: 0x514958,
  groundHeight: 0.006,
  debugHeight: 0.04,
  debugPolygonColor: 0xf5b74f,
  debugInsideColor: 0x65d5ab,
  debugOutsideColor: 0xf25429,
  debugInactiveColor: 0x9999ad,
};

export const STRUCTURES = {
  postWidth: 0.35,
  wallThickness: 0.45,
  roofThickness: 0.35,
};

export const STRUCTURE_VIEW = {
  colors: { block: 0xb7a18b, column: 0xb89876, roof: 0xb96d56, wall: 0xc7b695 },
  roughness: 0.9,
  coveredRoofOpacity: 0.18,
  coveredWallOpacity: 0.4,
  fadeRate: 12,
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

// Temporary lighting palette for the test yard; final visual tuning is pending.
export const DAYLIGHT = {
  sunDistance: 100,
  keyframes: [
    { hour: 0, sky: 0x202336, ambientSky: 0x8293bf, ambientGround: 0x393248, ambientIntensity: 0.55, sunColor: 0xffb36b, sunIntensity: 0 },
    { hour: 5, sky: 0x343047, ambientSky: 0x9d8eac, ambientGround: 0x514052, ambientIntensity: 0.65, sunColor: 0xffb36b, sunIntensity: 0 },
    { hour: 6, sky: 0xe1a17e, ambientSky: 0xffceab, ambientGround: 0x986b68, ambientIntensity: 1.25, sunColor: 0xffb36b, sunIntensity: 0 },
    { hour: 8, sky: 0xe7cda7, ambientSky: 0xffe5c0, ambientGround: 0x85708a, ambientIntensity: 2.4, sunColor: 0xffebca, sunIntensity: 3 },
    { hour: 12, sky: 0xf0dabb, ambientSky: 0xffedd4, ambientGround: 0x85708a, ambientIntensity: 2.4, sunColor: 0xfff1dc, sunIntensity: 3 },
    { hour: 16, sky: 0xe7bd91, ambientSky: 0xffdbad, ambientGround: 0x926c77, ambientIntensity: 2, sunColor: 0xffcd8f, sunIntensity: 2.5 },
    { hour: 18, sky: 0xc37e79, ambientSky: 0xe9ad9c, ambientGround: 0x65516e, ambientIntensity: 1.1, sunColor: 0xffaa63, sunIntensity: 0 },
    { hour: 20, sky: 0x202336, ambientSky: 0x8293bf, ambientGround: 0x393248, ambientIntensity: 0.55, sunColor: 0xffb36b, sunIntensity: 0 },
    { hour: 24, sky: 0x202336, ambientSky: 0x8293bf, ambientGround: 0x393248, ambientIntensity: 0.55, sunColor: 0xffb36b, sunIntensity: 0 },
  ],
};

export const VIEW = {
  cameraOffset: { x: 7, y: 11, z: 12 },
  cameraSpan: 12,
  minCameraSpan: 7,
  maxCameraSpan: 26,
  cameraFollowRate: 8,
  maxPixelRatio: 2,
  maxFrameDelta: 0.05,
  tiles: [0xecd8b6, 0xd5af86],
  grout: 0xc99e78,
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
