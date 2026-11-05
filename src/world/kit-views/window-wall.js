import { WINDOW_VIEW as V } from '../../config.js';
import { openingBox, wallAxis } from '../../level/kit/window-wall.js';

export const types = ['window-wall'];

/**
 * Light stone lining inside each opening's reveal (jambs, head and sill board), across the whole thickness and inside
 * the wall footprint. The piers, sills and lintels are drawn by the castle model from their masonry/trim appearance.
 */
export function build(s, ctx) {
  const { kit } = ctx;
  const key = ctx.occluderKey(s.id);
  const t = V.frameThickness;
  const alongX = wallAxis(s) === 'x';
  s.openings.forEach((opening, index) => {
    const box = openingBox(s, index);
    const length = alongX ? box.w : box.d;
    const height = box.z1 - box.z0;
    /** Lining box at along-axis offset `u` from the opening center, `size` long, from z0 to z1. */
    const line = (u, size, z0, z1) =>
      kit.box(
        box.x + (alongX ? u : 0),
        (z0 + z1) / 2,
        box.y + (alongX ? 0 : u),
        alongX ? size : box.w,
        z1 - z0,
        alongX ? box.d : size,
        V.frameColor,
        key,
      );
    if (length <= 2 * t || height <= 2 * t) return;
    for (const side of [-1, 1]) line(side * (length / 2 - t / 2), t, box.z0, box.z1);
    if (box.z0 > 0) line(0, length - 2 * t, box.z0, box.z0 + t);
    if (box.z1 < s.h) line(0, length - 2 * t, box.z1 - t, box.z1);
  });
}
