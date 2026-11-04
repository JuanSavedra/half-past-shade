export const WORLD = {
  size: 120,
  tileSize: 2,
};

export const PLAYER = {
  speed: 5,
  radius: 0.7,
  start: { x: 0, y: 0 },
  initialHeading: 0.35,
};

export const VIEW = {
  cameraOffset: { x: 7, y: 11, z: 12 },
  cameraSpan: 12,
  minCameraSpan: 7,
  maxCameraSpan: 26,
  cameraFollowRate: 8,
  maxPixelRatio: 2,
  maxFrameDelta: 0.05,
  background: 0xe7cda7,
  tiles: [0xecd8b6, 0xd5af86],
  grout: 0xc99e78,
  body: 0x25232b,
  eyes: 0xfff5df,
  pupils: 0x17151c,
  ambientColor: 0xffe5c0,
  ambientIntensity: 2.4,
  sunlightColor: 0xffebca,
  sunlightIntensity: 3,
  walkFrequency: 11,
  hopHeight: 0.22,
  turnRate: 12,
  armRestAngle: 0.16,
  armRaisedAngle: 2.45,
  armRaiseRate: 12,
  armLowerRate: 7,
  armSwingAmplitude: 0.16,
};

export const MOVEMENT_FX = {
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
  trailCapacity: 16,
  trailInterval: 0.04,
  trailLifetime: 0.2,
  trailRadius: 1.15,
  trailOpacity: 0.72,
  trailHeight: 0.018,
};
