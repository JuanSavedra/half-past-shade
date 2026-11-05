// @ts-check
// Floating islands: fixed opening camera, ascent transition, and island palettes.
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
