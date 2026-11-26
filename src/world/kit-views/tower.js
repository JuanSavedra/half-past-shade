import { CASTLE as C, CLOCK_HAND_VIEW as V, TOWER_VIEW } from '../../config.js';

export const types = ['tower'];

export function build(s, ctx) {
  const { kit, tint } = ctx;
  const key = ctx.occluderKey(s.id);
  kit.place('cylinder', C.stone[1], [s.x, s.h / 2, s.y], [s.radius, s.h, s.radius], [0, 0, 0], key);
  for (let row = 0; row < Math.ceil(s.h / 0.65); row++)
    for (let index = 0; index < 12; index++) {
      const angle = ((index + (row % 2) * 0.5) / 12) * Math.PI * 2;
      kit.place(
        'box',
        tint(),
        [s.x + Math.cos(angle) * s.radius * 0.97, row * 0.65 + 0.32, s.y + Math.sin(angle) * s.radius * 0.97],
        [1.15, 0.6, 0.27],
        [0, -angle + Math.PI / 2, 0],
        key,
      );
    }
  // Every tier shares the roof's slope, so each one is lifted a little above the tier below. Without the lift, the
  // tiers' surfaces would coincide and flicker (z-fighting); with it, each tier lays a thin shingle lip on the next.
  for (let tier = 0; tier < 5; tier++) {
    const fraction = tier / 5;
    const lift = tier * TOWER_VIEW.roofTierLift;
    kit.place(
      'cone',
      C.roof[tier % C.roof.length],
      [s.x, s.h + lift + fraction * s.roofHeight + (s.roofHeight * (1 - fraction)) / 2, s.y],
      [s.radius * 1.23 * (1 - fraction), s.roofHeight * (1 - fraction), s.radius * 1.23 * (1 - fraction)],
      [0, 0, 0],
      key,
    );
  }
  towerDoor(s, ctx, key);
  // A clock tower carries the hour hand above its spire, so it has no finial and gets hour marks on the eave instead.
  const hand = (ctx.level.mechanisms ?? []).find((m) => m.type === 'clock-hand' && m.towerId === s.id);
  if (hand) clockMarks(s, hand, ctx, key);
  else {
    kit.place('cone', C.gold, [s.x, s.h + s.roofHeight + 0.4, s.y], [0.13, 0.9, 0.13], [0, 0, 0], key);
    kit.place('leaf', C.gold, [s.x, s.h + s.roofHeight + 0.83, s.y], [0.16, 0.25, 0.16], [0, 0, 0], key);
  }
  // Two lit windows sit on the masonry at 3.2; a tower too short to hold the 1.6-high frame below its spire (such as
  // a small clock tower) gets none, so no window floats above it or runs into its spire.
  const windowZ = 3.2;
  for (const angle of s.h >= windowZ + 1 ? [0.7, 1.6] : []) {
    const x = s.x + Math.cos(angle) * (s.radius + 0.08);
    const y = s.y + Math.sin(angle) * (s.radius + 0.08);
    kit.place('box', C.metal, [x, windowZ, y], [0.95, 1.6, 0.16], [0, Math.PI / 2 - angle, 0], key);
    kit.place(
      'box',
      C.lantern,
      [x + Math.cos(angle) * 0.05, windowZ, y + Math.sin(angle) * 0.05],
      [0.65, 1.25, 0.17],
      [0, Math.PI / 2 - angle, 0],
      ctx.occluderKey(s.id, true),
    );
    kit.place(
      'box',
      C.stone[3],
      [x + Math.cos(angle) * 0.15, windowZ, y + Math.sin(angle) * 0.15],
      [0.11, 1.4, 0.16],
      [0, Math.PI / 2 - angle, 0],
      key,
    );
  }
}

/**
 * Twelve radial marks on the spire eave at the hand's hour positions; the one at its midnight/noon position is wider.
 * They barely rise above the spire base, so the spire's analytical shadow already covers them.
 */
function clockMarks(s, hand, ctx, key) {
  const inner = s.radius * V.markInnerRadius;
  const outer = s.radius * V.markOuterRadius;
  const radius = (inner + outer) / 2;
  for (let index = 0; index < 12; index++) {
    const angle = ((hand.angleAtMidnightDegrees + 30 * index) * Math.PI) / 180;
    ctx.kit.place(
      'box',
      V.markColor,
      [s.x + Math.cos(angle) * radius, s.h + V.markHeight / 2, s.y + Math.sin(angle) * radius],
      [outer - inner, V.markHeight, index === 0 ? V.markNoonWidth : V.markWidth],
      [0, -angle, 0],
      key,
    );
  }
}

/**
 * A plank door with a stone surround at the foot of the tower, facing the camera side, so the tower has a way in.
 * It sits flush on the masonry (a few centimeters proud) and inside the tower's own analytical shadow footprint's
 * edge, so it adds no gameplay shade.
 */
function towerDoor(s, ctx, key) {
  const angle = TOWER_VIEW.doorAngle;
  const height = Math.min(TOWER_VIEW.doorHeight, s.h * 0.6);
  const width = Math.min(TOWER_VIEW.doorWidth, s.radius);
  const facing = [0, Math.PI / 2 - angle, 0];
  const at = (out) => [s.x + Math.cos(angle) * (s.radius + out), s.y + Math.sin(angle) * (s.radius + out)];
  const [fx, fy] = at(0.04);
  ctx.kit.place('box', C.trim, [fx, height / 2 + 0.05, fy], [width + 0.3, height + 0.1, 0.12], facing, key);
  const [dx, dy] = at(0.09);
  ctx.kit.place('box', C.wood, [dx, height / 2, dy], [width, height, 0.1], facing, key);
  const [hx, hy] = at(0.15);
  for (const fraction of [0.25, 0.75])
    ctx.kit.place('box', C.metal, [hx, height * fraction, hy], [width * 0.9, 0.08, 0.04], facing, key);
}
