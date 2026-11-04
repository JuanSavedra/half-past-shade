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
  cameraOffset: { x: 7, y: 21, z: 12 },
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
};
