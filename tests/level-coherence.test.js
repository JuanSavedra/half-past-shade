import { describe, expect, it } from 'vitest';
import { compileLevel } from '../src/level/compile.js';
import { levelRegistry } from '../src/level/registry.js';
import { awningSlab, resolveAwning } from '../src/mechanisms/awning.js';
import { resolveGate } from '../src/mechanisms/gate.js';

// Physical coherence of the official stages' compiled geometry: an awning hangs from a facade and no solid passes
// through its fabric, and a closed portcullis never rises through the slab over its gateway. These read only level
// data and compiled parts (no rendering), so a level edit that makes a mechanism float or cut through masonry fails
// here instead of in play.

const EPS = 0.02;
const stages = levelRegistry.order.map((id) => ({ id, level: levelRegistry.getEntry(id).level }));
const awnings = stages.flatMap(({ id, level }) =>
  (level.mechanisms ?? []).filter((spec) => spec.type === 'awning').map((spec) => ({ id, level, spec })),
);
const gates = stages.flatMap(({ id, level }) =>
  (level.mechanisms ?? []).filter((spec) => spec.type === 'gate').map((spec) => ({ id, level, spec })),
);

// The Court of Two Hours buttress: the 8-unit block whose east end sits under the second awning's west strip. Both
// shadows are essential to the second crossing (removing either strip breaks the stage's measured bands), so this is
// the only solid allowed through a fabric; the part inside the buttress casts no shade beyond the buttress itself.
const ALLOWED_THROUGH_FABRIC = new Set(['court-of-two-hours/second-awning/buttress']);

/** Axis-aligned box of a compiled part (the stages' structures are all axis-aligned). */
const boxOf = (part) => ({
  x0: part.x - part.w / 2,
  x1: part.x + part.w / 2,
  y0: part.y - part.d / 2,
  y1: part.y + part.d / 2,
  z0: part.z0,
  z1: part.z1,
});
const overlapping = (a, b) =>
  Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > EPS &&
  Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > EPS &&
  Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > EPS;
const solids = (level) => compileLevel(level).parts.filter((part) => part.role !== 'chasm' && !part.vertices);

describe('official stage coherence', () => {
  it('has awnings and gates to check', () => {
    expect(awnings.length).toBeGreaterThan(10);
    expect(gates.length).toBeGreaterThan(10);
  });

  it.each(awnings.map((item) => [`${item.id}/${item.spec.id}`, item]))(
    'hangs %s from a facade along its whole anchor edge',
    (_name, { level, spec }) => {
      const alongX = spec.anchor === 'north' || spec.anchor === 'south';
      const sign = spec.anchor === 'south' || spec.anchor === 'east' ? 1 : -1;
      const edge = alongX ? spec.y + (sign * spec.d) / 2 : spec.x + (sign * spec.w) / 2;
      const [from, to] = alongX
        ? [spec.x - spec.w / 2, spec.x + spec.w / 2]
        : [spec.y - spec.d / 2, spec.y + spec.d / 2];
      // Holders: solid masonry (no merlons) that meets the anchor edge and spans the fabric's height.
      const spans = solids(level)
        .filter((part) => part.role !== 'merlon' && part.z0 <= spec.z0 && part.z1 >= spec.z1 - 1e-9)
        .map(boxOf)
        .filter((box) => {
          const [low, high] = alongX ? [box.y0, box.y1] : [box.x0, box.x1];
          return low <= edge + 0.35 && high >= edge - 0.35;
        })
        .map((box) => (alongX ? [box.x0, box.x1] : [box.y0, box.y1]))
        .sort((a, b) => a[0] - b[0]);
      let reached = from;
      for (const [low, high] of spans) if (low <= reached + 1e-9) reached = Math.max(reached, high);
      expect(reached, 'anchor edge held up to').toBeGreaterThanOrEqual(to - 1e-9);
      expect(resolveAwning(spec, spec.openFrom).colliders).toHaveLength(0);
    },
  );

  it.each(awnings.map((item) => [`${item.id}/${item.spec.id}`, item]))(
    'keeps merlons, walls, and roofs out of the fully extended fabric of %s',
    (name, { level, spec }) => {
      const slab = awningSlab(spec, 1);
      const fabric = { ...boxOf({ ...slab, z0: spec.z0, z1: spec.z1 }) };
      const through = solids(level)
        .filter((part) => overlapping(fabric, boxOf(part)))
        .map((part) => part.structureId)
        .filter((structureId) => !ALLOWED_THROUGH_FABRIC.has(`${name}/${structureId}`));
      expect(through).toEqual([]);
    },
  );

  it.each(gates.map((item) => [`${item.id}/${item.spec.id}`, item]))(
    'keeps the closed bars of %s under every slab above its gateway',
    (_name, { level, spec }) => {
      const bars = resolveGate(spec, spec.openFrom - 1).parts.map(boxOf);
      const slabs = solids(level)
        .filter((part) => part.z0 > 0)
        .map(boxOf);
      for (const bar of bars)
        for (const slab of slabs) if (overlapping(bar, slab)) expect(bar.z1).toBeLessThanOrEqual(slab.z1 + 1e-9);
    },
  );
});
