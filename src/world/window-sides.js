// Which face of a window wall is outdoors, and where a hinged shutter's leaves fold when open. Presentation only:
// read by the window glass and shutter views from the raw level, never by the simulation or the shadow queries.
import { openingBox, wallAxis } from '../level/kit/window-wall.js';

/** Plan rectangle of a structure that can block a folded leaf, or null when it cannot (a chasm is a hole). */
function footprint(structure) {
  if (structure.type === 'chasm') return null;
  if (structure.type === 'tower') {
    const r = structure.radius;
    return { x0: structure.x - r, x1: structure.x + r, y0: structure.y - r, y1: structure.y + r };
  }
  if (![structure.w, structure.d].every(Number.isFinite)) return null;
  return {
    x0: structure.x - structure.w / 2,
    x1: structure.x + structure.w / 2,
    y0: structure.y - structure.d / 2,
    y1: structure.y + structure.d / 2,
  };
}

const inside = (rect, x, y) => x > rect.x0 && x < rect.x1 && y > rect.y0 && y < rect.y1;
const overlaps = (a, b) =>
  Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1e-6 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1e-6;

/**
 * Leaf and glass placement for one opening of a window wall.
 * The indoor face is the one whose side lies under a roof; the other face is outdoors (+normal when neither or both
 * sides are roofed). The shutter's two leaves hinge on the outdoor face at the jambs and swing out of the opening to
 * fold flat against the wall, one beside each jamb; a leaf that would run past the wall end, or whose swing would
 * meet another structure, hinges on the indoor face instead, and `fold` is null when neither face has room. The glazed
 * pane sits near the face opposite the leaves, so a swinging leaf never meets the glass.
 * @param {{ structures?: readonly any[] }} level
 * @param {any} wall Window-wall structure.
 * @param {number} index Opening index.
 * @param {number} leafThickness
 */
export function windowSides(level, wall, index, leafThickness) {
  const box = openingBox(wall, index);
  const alongX = wallAxis(wall) === 'x';
  const half = (alongX ? wall.d : wall.w) / 2;
  const length = alongX ? box.w : box.d;
  const center = alongX ? box.x : box.y;
  const wallCenter = alongX ? wall.x : wall.y;
  const wallHalfLength = (alongX ? wall.w : wall.d) / 2;
  const structures = (level.structures ?? []).filter((s) => s.id !== wall.id);
  const roofs = structures.filter((s) => s.type === 'roof').map(footprint);
  /** Point `distance` off the wall plane on side `sign`, at the opening center. */
  const probe = (sign, distance) =>
    alongX ? { x: box.x, y: wall.y + sign * (half + distance) } : { x: wall.x + sign * (half + distance), y: box.y };
  const roofed = (sign) => roofs.some((rect) => rect && inside(rect, probe(sign, 0.75).x, probe(sign, 0.75).y));
  const outdoor = roofed(1) && !roofed(-1) ? -1 : 1;

  const leaf = length / 2;
  /**
   * Plan rectangle a leaf pair needs on face `sign`: each leaf turns about its jamb from the opening to flat against
   * the wall, sweeping a half disc of radius `leaf` (plus its thickness) off the face, which contains the folded leaf.
   */
  const sweepRect = (sign) => {
    const n0 = (alongX ? wall.y : wall.x) + sign * half;
    const n1 = n0 + sign * (leaf + leafThickness);
    const [b0, b1] = [Math.min(n0, n1), Math.max(n0, n1)];
    const [a0, a1] = [center - length / 2 - leaf, center + length / 2 + leaf];
    return alongX ? { x0: a0, x1: a1, y0: b0, y1: b1 } : { x0: b0, x1: b1, y0: a0, y1: a1 };
  };
  const fits = (sign) => {
    // A folded leaf must stay on the wall face, inside the wall's length.
    if (length / 2 + leaf + Math.abs(center - wallCenter) > wallHalfLength + 1e-6) return false;
    const rect = sweepRect(sign);
    // Roofs and floating blocks above the opening's head never meet a leaf.
    return structures.every((s) => {
      if ((s.z0 ?? 0) >= box.z1) return true;
      const other = footprint(s);
      return !other || !overlaps(rect, other);
    });
  };
  const fold = fits(outdoor) ? outdoor : fits(-outdoor) ? -outdoor : null;
  return { box, alongX, outdoor, half, leaf, fold };
}
