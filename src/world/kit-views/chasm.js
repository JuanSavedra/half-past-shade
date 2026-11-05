import { CASTLE as C, CHASM_VIEW as V } from '../../config.js';

export const types = ['chasm'];

const inside = (rect, x, y) =>
  rect.x - rect.w / 2 < x && x < rect.x + rect.w / 2 && rect.y - rect.d / 2 < y && y < rect.y + rect.d / 2;

/**
 * Stone pit under a chasm opening: dark floor, inner walls banded darker toward the bottom, and a trim
 * lip on the edges that face walkable ground. Edges shared with a touching chasm get neither.
 */
export function build(s, ctx) {
  const { kit, tint, level, compiled } = ctx;
  // Only the castle ground is cut out around voids; elsewhere a chasm still collides but is not drawn.
  if (level.theme !== 'castle') return;
  const { bounds } = level;
  const others = compiled.voids.filter((rect) => rect.structureId !== s.id);
  const x0 = Math.max(s.x - s.w / 2, bounds.minX - 0.5);
  const x1 = Math.min(s.x + s.w / 2, bounds.maxX + 0.5);
  const y0 = Math.max(s.y - s.d / 2, bounds.minY - 0.5);
  const y1 = Math.min(s.y + s.d / 2, bounds.maxY + 0.5);
  if (x1 <= x0 || y1 <= y0) return;

  kit.box((x0 + x1) / 2, -V.depth, (y0 + y1) / 2, x1 - x0, 0.1, y1 - y0, V.floor);

  const bandHeight = V.depth / V.wallBands;
  // Each edge: fixed coordinate, span along the other axis, outward normal and whether it runs along x.
  const edges = [
    { along: 'x', at: y0, from: x0, to: x1, out: -1, onBounds: y0 <= bounds.minY },
    { along: 'x', at: y1, from: x0, to: x1, out: 1, onBounds: y1 >= bounds.maxY },
    { along: 'y', at: x0, from: y0, to: y1, out: -1, onBounds: x0 <= bounds.minX },
    { along: 'y', at: x1, from: y0, to: y1, out: 1, onBounds: x1 >= bounds.maxX },
  ];
  for (const edge of edges) {
    const horizontal = edge.along === 'x';
    const cuts = new Set([edge.from, edge.to]);
    for (const rect of others) {
      for (const value of horizontal
        ? [rect.x - rect.w / 2, rect.x + rect.w / 2]
        : [rect.y - rect.d / 2, rect.y + rect.d / 2])
        if (value > edge.from && value < edge.to) cuts.add(value);
    }
    const stops = [...cuts].sort((a, b) => a - b);
    for (let index = 0; index + 1 < stops.length; index++) {
      const start = stops[index];
      const end = stops[index + 1];
      const middle = (start + end) / 2;
      const probe = edge.at + edge.out * 0.05;
      if (others.some((rect) => (horizontal ? inside(rect, middle, probe) : inside(rect, probe, middle)))) continue;
      const length = end - start;
      // place(along, across, height, alongSize, acrossSize, heightSize, color): across is measured inward.
      const place = (along, across, height, alongSize, acrossSize, heightSize, color) => {
        const offset = edge.at - edge.out * across;
        if (horizontal) kit.box(along, height, offset, alongSize, heightSize, acrossSize, color);
        else kit.box(offset, height, along, acrossSize, heightSize, alongSize, color);
      };
      for (let band = 0; band < V.wallBands; band++) {
        place(
          middle,
          0.06,
          -(band + 0.5) * bandHeight,
          length,
          0.12,
          bandHeight,
          V.wallShade[band % V.wallShade.length],
        );
      }
      const count = Math.max(1, Math.round(length / C.masonryBlockWidth));
      for (let stone = 0; stone < count; stone++) {
        const size = length / count;
        place(
          start + (stone + 0.5) * size,
          0.14,
          -bandHeight / 2,
          size - C.stoneGap,
          0.08,
          bandHeight - C.stoneGap,
          tint(),
        );
      }
      if (edge.onBounds) continue;
      // The lip stays inside bounds and wraps the outer corners unless a touching chasm lies there.
      const [low, high] = horizontal ? [bounds.minX, bounds.maxX] : [bounds.minY, bounds.maxY];
      const covered = (along) =>
        others.some((rect) => (horizontal ? inside(rect, along, probe) : inside(rect, probe, along)));
      const grow = V.lipWidth;
      const lipStart = Math.max(low, start === edge.from && !covered(start - grow / 2) ? start - grow : start);
      const lipEnd = Math.min(high, end === edge.to && !covered(end + grow / 2) ? end + grow : end);
      if (lipEnd > lipStart)
        place((lipStart + lipEnd) / 2, 0.04 - grow / 2, V.lipHeight / 2, lipEnd - lipStart, grow, V.lipHeight, C.trim);
    }
  }
}
