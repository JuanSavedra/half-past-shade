import { describe, expect, it } from 'vitest';
import { compileLevel } from '../src/level/compile.js';
import { levelRegistry } from '../src/level/registry.js';
import { awningSlab, resolveAwning } from '../src/mechanisms/awning.js';
import { resolveGate } from '../src/mechanisms/gate.js';
import { CLOCK_HAND, PLAYER, ROTOR } from '../src/config.js';
import { resolveClockHand } from '../src/mechanisms/clock-hand.js';
import { resolveWindmill, windmillReach, WINDMILL_BLADE_ROLE } from '../src/mechanisms/windmill.js';
import { mechanismRegistry, prepareMechanisms } from '../src/mechanisms/registry.js';
import { resolveTimeWindow } from '../src/time/clock.js';
import { findHeadroomViolations } from './helpers/headroom.js';

// Physical coherence of the official stages' compiled geometry: an awning hangs from a facade and no solid passes
// through its fabric, a closed portcullis never rises through the slab over its gateway and always has a head (a
// lintel, roof, or vault over its whole gateway) to rise into, neither a clock hand nor a windmill sail ever sweeps
// through masonry or another mechanism at any hour of its stage, a wall under a pitched roof carries no battlements, a floating block rests
// on masonry, and nothing overhead comes down into the creature's headroom anywhere it can stand. These read only level data and compiled parts (no rendering), so a level edit that makes a mechanism
// or a block float or cut through masonry fails here instead of in play.

const EPS = 0.02;
const stages = levelRegistry.order.map((id) => ({ id, level: levelRegistry.getEntry(id).level }));
const awnings = stages.flatMap(({ id, level }) =>
  (level.mechanisms ?? []).filter((spec) => spec.type === 'awning').map((spec) => ({ id, level, spec })),
);
const gates = stages.flatMap(({ id, level }) =>
  (level.mechanisms ?? []).filter((spec) => spec.type === 'gate').map((spec) => ({ id, level, spec })),
);

const hands = stages.flatMap(({ id, level }) =>
  (level.mechanisms ?? []).filter((spec) => spec.type === 'clock-hand').map((spec) => ({ id, level, spec })),
);

const mills = stages.flatMap(({ id, level }) =>
  (level.mechanisms ?? []).filter((spec) => spec.type === 'windmill').map((spec) => ({ id, level, spec })),
);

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
/** Every compiled part but chasms, with pitched roofs and other convex volumes by their x/y/w/d/z0/z1 box. */
const masses = (level) => compileLevel(level).parts.filter((part) => part.role !== 'chasm');

/**
 * Ground-plan polygon of the part of a solid between heights low and high, or null when it lies outside that layer.
 * Boxes give their rectangle; convex volumes (arch wedges, pitched roofs, spires, other mechanisms' slabs) give the
 * hull of their vertices inside the layer plus every vertex-to-vertex segment cut at its two planes, which is exactly
 * the layer's slice of a convex solid.
 */
function sliceOf(part, low, high) {
  if (Math.min(part.z1, high) - Math.max(part.z0, low) <= EPS) return null;
  if (!part.vertices) {
    const box = boxOf(part);
    return [
      { x: box.x0, y: box.y0 },
      { x: box.x1, y: box.y0 },
      { x: box.x1, y: box.y1 },
      { x: box.x0, y: box.y1 },
    ];
  }
  const points = part.vertices.filter((v) => v.z >= low - 1e-9 && v.z <= high + 1e-9);
  for (const a of part.vertices)
    for (const b of part.vertices)
      for (const plane of [low, high])
        if ((a.z - plane) * (b.z - plane) < 0) {
          const t = (plane - a.z) / (b.z - a.z);
          points.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
        }
  return points.length >= 3 ? points : null;
}

/** Whether two convex plan point sets overlap by more than EPS, with a cheap bounding-box rejection first. */
function plansOverlap(a, b) {
  const range = (points, key) => [Math.min(...points.map((p) => p[key])), Math.max(...points.map((p) => p[key]))];
  for (const key of ['x', 'y']) {
    const [a0, a1] = range(a, key);
    const [b0, b1] = range(b, key);
    if (Math.min(a1, b1) - Math.max(a0, b0) <= EPS) return false;
  }
  return overlapDepth(a, b) > EPS;
}

/** Separating-axis depth of two convex point sets in the plane: > 0 when they overlap by that much on every axis. */
function overlapDepth(a, b) {
  let depth = Infinity;
  for (const polygon of [a, b]) {
    // Hull edges are among all point pairs; testing every pair's normal is a superset of the hull's edge normals.
    for (let i = 0; i < polygon.length; i++)
      for (let j = i + 1; j < polygon.length; j++) {
        const nx = polygon[i].y - polygon[j].y;
        const ny = polygon[j].x - polygon[i].x;
        const length = Math.hypot(nx, ny);
        if (length < 1e-9) continue;
        const project = (points) => points.map((p) => (p.x * nx + p.y * ny) / length);
        const pa = project(a);
        const pb = project(b);
        const overlap = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
        // Only a separating axis can make the depth negative; non-hull pair normals never separate convex sets
        // that overlap, so the minimum over all normals is still a lower bound of the true penetration.
        depth = Math.min(depth, overlap);
      }
  }
  return depth;
}

/**
 * Hours to check for one clock hand: every quarter hour of the stage window plus each hour at which the hand's
 * centerline, either long edge, or its tip edge passes a vertex of a nearby solid (where contact can start or end).
 */
function handHours(spec, window, polygons) {
  const rate = spec.degreesPerHour ?? CLOCK_HAND.defaultDegreesPerHour;
  const hours = new Set();
  for (let hour = window.min; hour <= window.max + 1e-9; hour += 0.25) hours.add(Number(hour.toFixed(6)));
  const addAngle = (degrees) => {
    const base = (degrees - spec.angleAtMidnightDegrees) / rate;
    const period = 360 / Math.abs(rate);
    for (let k = Math.ceil((window.min - base) / period); base + k * period <= window.max; k++) {
      for (const nudge of [-1e-4, 0, 1e-4]) {
        const hour = base + k * period + nudge;
        if (hour >= window.min && hour <= window.max) hours.add(hour);
      }
    }
  };
  for (const polygon of polygons)
    for (const { x, y } of polygon) {
      const dx = x - spec.pivot.x;
      const dy = y - spec.pivot.y;
      const r = Math.hypot(dx, dy);
      if (r > Math.hypot(spec.length, spec.width / 2) + 1 || r < 1e-9) continue;
      const bearing = (Math.atan2(dy, dx) * 180) / Math.PI;
      addAngle(bearing);
      if (r > spec.width / 2) {
        const side = (Math.asin(spec.width / 2 / r) * 180) / Math.PI;
        addAngle(bearing + side);
        addAngle(bearing - side);
      }
      if (r > spec.length) {
        const tip = (Math.acos(spec.length / r) * 180) / Math.PI;
        addAngle(bearing + tip);
        addAngle(bearing - tip);
      }
    }
  return [...hours].sort((a, b) => a - b);
}

/**
 * Floating blocks held from the side instead of resting on masonry. The Court of Two Hours' stone hood is
 * cantilevered from the tall buttress beside it (see the documented buttress exception in docs/stages.md).
 */
const SIDE_HELD_BLOCKS = new Set(['court-of-two-hours/buttress-hood']);

/** Largest gap between a closed portcullis top and the underside of the head it rises into. */
const MAX_HEAD_GAP = 0.5;

/** The eight corners of a compiled part: its vertices, or the corners of its box. */
function cornersOf(part) {
  if (part.vertices) return part.vertices;
  const box = boxOf(part);
  const corners = [];
  for (const x of [box.x0, box.x1])
    for (const y of [box.y0, box.y1]) for (const z of [box.z0, box.z1]) corners.push({ x, y, z });
  return corners;
}

/**
 * Slice of a convex solid between two vertical planes perpendicular to a windmill's horizontal axis (offsets low and
 * high along the axis from the hub), as (u, v) points in the sail plane: u along `across`, v the height above the
 * hub. Like sliceOf, the kept corners plus every corner-to-corner segment cut at the two planes span the slice.
 */
function sailPlaneSlice(corners, frame, low, high) {
  const local = corners.map((p) => {
    const dx = p.x - frame.hub.x;
    const dy = p.y - frame.hub.y;
    return {
      a: dx * frame.axis.x + dy * frame.axis.y,
      u: dx * frame.across.x + dy * frame.across.y,
      v: p.z - frame.hub.z,
    };
  });
  const points = local.filter((p) => p.a >= low - 1e-9 && p.a <= high + 1e-9).map(({ u, v }) => ({ x: u, y: v }));
  for (const a of local)
    for (const b of local)
      for (const plane of [low, high])
        if ((a.a - plane) * (b.a - plane) < 0) {
          const t = (plane - a.a) / (b.a - a.a);
          points.push({ x: a.u + t * (b.u - a.u), y: a.v + t * (b.v - a.v) });
        }
  return points.length >= 3 ? points : null;
}

/**
 * Hours to check for one windmill: every quarter hour of the stage window plus each hour at which any sail's
 * centerline, either long edge, its tip edge, or its inner edge passes a vertex of a nearby slice.
 */
function millHours(spec, window, polygons) {
  const hours = new Set();
  for (let hour = window.min; hour <= window.max + 1e-9; hour += 0.25) hours.add(Number(hour.toFixed(6)));
  const { count, innerRadius, length, width } = spec.blades;
  const addAngle = (degrees) => {
    for (let blade = 0; blade < count; blade++) {
      const base = (degrees - spec.phase0 - (blade * 360) / count) / spec.rate;
      const period = 360 / Math.abs(spec.rate);
      for (let k = Math.ceil((window.min - base) / period); base + k * period <= window.max; k++) {
        for (const nudge of [-1e-4, 0, 1e-4]) {
          const hour = base + k * period + nudge;
          if (hour >= window.min && hour <= window.max) hours.add(hour);
        }
      }
    }
  };
  for (const polygon of polygons)
    for (const { x, y } of polygon) {
      const r = Math.hypot(x, y);
      if (r > windmillReach(spec) + 1 || r < 1e-9) continue;
      const bearing = (Math.atan2(y, x) * 180) / Math.PI;
      addAngle(bearing);
      if (r > width / 2) {
        const side = (Math.asin(width / 2 / r) * 180) / Math.PI;
        addAngle(bearing + side);
        addAngle(bearing - side);
      }
      for (const edge of [innerRadius, innerRadius + length]) {
        if (r > edge) {
          const corner = (Math.acos(edge / r) * 180) / Math.PI;
          addAngle(bearing + corner);
          addAngle(bearing - corner);
        }
      }
    }
  return [...hours].sort((a, b) => a - b);
}

/**
 * Stages whose overhead parts still come down into the creature's headroom, with the parts at fault, while a fix is in
 * progress. Every official stage is clear, so the set is empty; every stage not listed must stay clear.
 * @type {Readonly<Record<string, readonly string[]>>}
 */
const HEADROOM_PENDING = Object.freeze({});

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
      const fabric = sliceOf({ ...slab, z0: spec.z0, z1: spec.z1 }, spec.z0, spec.z1);
      // Boxes and convex volumes alike (pitched roofs, arch wedges, spires): the solid's slice through the fabric's
      // height must not overlap the fabric's plan.
      const through = masses(level)
        .filter((part) => {
          const polygon = sliceOf(part, spec.z0, spec.z1);
          return polygon && plansOverlap(fabric, polygon);
        })
        .map((part) => part.structureId);
      expect(through, name).toEqual([]);
    },
  );

  it.each(hands.map((item) => [`${item.id}/${item.spec.id}`, item]))(
    'keeps %s clear of every other solid at every sampled hour of its window',
    (_name, { level, spec }) => {
      const window = resolveTimeWindow(level.time);
      const reach = Math.hypot(spec.length, spec.width / 2);
      // Prefilter: the polygon's bounding box comes within the hand's reach of the pivot.
      const near = (polygon) => {
        const xs = polygon.map((p) => p.x);
        const ys = polygon.map((p) => p.y);
        const dx = Math.max(Math.min(...xs) - spec.pivot.x, 0, spec.pivot.x - Math.max(...xs));
        const dy = Math.max(Math.min(...ys) - spec.pivot.y, 0, spec.pivot.y - Math.max(...ys));
        return Math.hypot(dx, dy) <= reach;
      };
      const staticSlices = compileLevel(level)
        .parts.filter((part) => part.role !== 'chasm')
        .map((part) => ({ id: part.structureId, polygon: sliceOf(part, spec.z0, spec.z1) }))
        .filter(({ polygon }) => polygon && near(polygon));
      const others = prepareMechanisms(
        (level.mechanisms ?? []).filter((other) => other.id !== spec.id),
        level,
      );
      const movingAt = (hour) =>
        others
          .flatMap((other) => mechanismRegistry.get(other.type).evaluate(other, hour).parts)
          .map((part) => ({ id: part.structureId, polygon: sliceOf(part, spec.z0, spec.z1) }))
          .filter(({ polygon }) => polygon && near(polygon));
      /** @type {Map<string, number[]>} Hours at which the hand cuts into each structure. */
      const hits = new Map();
      for (const hour of handHours(
        spec,
        window,
        staticSlices.map(({ polygon }) => polygon),
      )) {
        const hand = resolveClockHand(spec, hour).parts[0].vertices.slice(0, 4);
        for (const { id, polygon } of [...staticSlices, ...movingAt(hour)]) {
          if (overlapDepth(hand, polygon) > EPS) hits.set(id, [...(hits.get(id) ?? []), hour]);
        }
      }
      const report = [...hits].map(
        ([id, hours]) => `${id} ${Math.min(...hours).toFixed(2)}..${Math.max(...hours).toFixed(2)} h`,
      );
      expect(report, report.join('; ')).toEqual([]);
    },
  );

  it.each(mills.map((item) => [`${item.id}/${item.spec.id}`, item]))(
    'keeps the sails of %s clear of every other solid and its own body at every sampled hour of its window',
    (_name, { level, spec }) => {
      const window = resolveTimeWindow(level.time);
      const alpha = (spec.axisDegrees * Math.PI) / 180;
      const frame = {
        hub: spec.hub,
        axis: { x: Math.cos(alpha), y: Math.sin(alpha) },
        across: { x: Math.sin(alpha), y: -Math.cos(alpha) },
      };
      // The sails' slab around the hub plane, with a small allowance so a solid merely touching them also fails.
      const half = spec.blades.thickness / 2 + EPS;
      const reach = windmillReach(spec);
      // Prefilter: the slice's bounding box comes within the sails' reach of the hub.
      const near = (polygon) => {
        const us = polygon.map((p) => p.x);
        const vs = polygon.map((p) => p.y);
        return (
          Math.hypot(Math.max(Math.min(...us), 0, -Math.max(...us)), Math.max(Math.min(...vs), 0, -Math.max(...vs))) <=
          reach
        );
      };
      const slice = (part) => {
        const polygon = sailPlaneSlice(cornersOf(part), frame, -half, half);
        return polygon && near(polygon) ? polygon : null;
      };
      // Every static solid, including this windmill's own body; the hub carries the sails and is excluded.
      const staticSlices = [
        ...compileLevel(level).parts.filter((part) => part.role !== 'chasm'),
        ...resolveWindmill(spec, window.min).parts.filter((part) => part.role === 'windmill-body'),
      ]
        .map((part) => ({ id: part.structureId, polygon: slice(part) }))
        .filter(({ polygon }) => polygon);
      const others = prepareMechanisms(
        (level.mechanisms ?? []).filter((other) => other.id !== spec.id),
        level,
      );
      const movingAt = (hour) =>
        others
          .flatMap((other) => mechanismRegistry.get(other.type).evaluate(other, hour).parts)
          .map((part) => ({ id: part.structureId, polygon: slice(part) }))
          .filter(({ polygon }) => polygon);
      /** @type {Map<string, number[]>} Hours at which a sail cuts into each structure. */
      const hits = new Map();
      for (const hour of millHours(
        spec,
        window,
        staticSlices.map(({ polygon }) => polygon),
      )) {
        const sails = resolveWindmill(spec, hour)
          .parts.filter((part) => part.role === WINDMILL_BLADE_ROLE)
          .map((part) => sailPlaneSlice(part.vertices, frame, -half, half));
        for (const { id, polygon } of [...staticSlices, ...movingAt(hour)]) {
          if (sails.some((sail) => overlapDepth(sail, polygon) > EPS)) hits.set(id, [...(hits.get(id) ?? []), hour]);
        }
      }
      const report = [...hits].map(
        ([id, hours]) => `${id} ${Math.min(...hours).toFixed(2)}..${Math.max(...hours).toFixed(2)} h`,
      );
      expect(report, report.join('; ')).toEqual([]);
      // The rotor clears the ground, and a body carries the hub on (or just behind) the sails' plane.
      expect(spec.hub.z - reach).toBeGreaterThanOrEqual(ROTOR.minClearance - 1e-9);
      expect(spec.body, 'a mill body carries the hub').toBeDefined();
      expect(spec.body.h).toBeGreaterThan(spec.hub.z);
    },
  );

  it.each(gates.map((item) => [`${item.id}/${item.spec.id}`, item]))(
    'keeps the closed bars of %s under every slab above its gateway',
    (_name, { level, spec }) => {
      const bars = resolveGate(spec, spec.openFrom - 1).parts;
      // Boxes and convex volumes alike: any raised solid whose slice through a bar's height overlaps the bar's plan.
      const slabs = masses(level).filter((part) => part.z0 > 0);
      for (const bar of bars) {
        const plan = sliceOf(bar, bar.z0, bar.z1);
        for (const slab of slabs) {
          const polygon = sliceOf(slab, bar.z0, bar.z1);
          if (polygon && plansOverlap(plan, polygon))
            expect(bar.z1, `${bar.structureId} under ${slab.structureId}`).toBeLessThanOrEqual(slab.z1 + 1e-9);
        }
      }
    },
  );

  it.each(gates.map((item) => [`${item.id}/${item.spec.id}`, item]))(
    'gives %s a head over its whole gateway to rise into',
    (name, { level, spec }) => {
      const alongY = spec.d >= spec.w;
      const [from, to] = alongY
        ? [spec.y - spec.d / 2, spec.y + spec.d / 2]
        : [spec.x - spec.w / 2, spec.x + spec.w / 2];
      const gateway = boxOf({ x: spec.x, y: spec.y, w: spec.w, d: spec.d, z0: 0, z1: spec.h });
      // Heads: raised slabs over the gateway whose top reaches the bar top and whose underside sits at most
      // MAX_HEAD_GAP above it.
      const spans = masses(level)
        .filter((part) => part.z0 > 0 && part.z1 >= spec.h - 1e-9 && part.z0 <= spec.h + MAX_HEAD_GAP)
        .map(boxOf)
        .filter((box) => overlapping({ ...box, z0: 0, z1: 1 }, { ...gateway, z0: 0, z1: 1 }))
        .map((box) => (alongY ? [box.y0, box.y1] : [box.x0, box.x1]))
        .sort((a, b) => a[0] - b[0]);
      let reached = from;
      for (const [low, high] of spans) if (low <= reached + 1e-9) reached = Math.max(reached, high);
      expect(reached, `${name} head reaches`).toBeGreaterThanOrEqual(to - 1e-9);
    },
  );

  it.each(stages.map(({ id, level }) => [id, level]))(
    'keeps battlements off the walls under the pitched roofs of %s',
    (_id, level) => {
      const parts = compileLevel(level).parts;
      const roofs = parts.filter((part) => part.role === 'roof' && part.vertices).map(boxOf);
      const under = parts
        .filter((part) => part.role === 'merlon')
        .filter((merlon) =>
          roofs.some(
            (roof) =>
              merlon.z0 >= roof.z0 - 1e-9 && overlapping({ ...boxOf(merlon), z0: 0, z1: 1 }, { ...roof, z0: 0, z1: 1 }),
          ),
        )
        .map((merlon) => merlon.structureId);
      expect(under).toEqual([]);
    },
  );

  it.each(stages.map(({ id, level }) => [id, level]))('rests every floating block of %s on masonry', (id, level) => {
    const parts = masses(level);
    const unsupported = level.structures
      .filter((s) => s.type === 'block' && (s.z0 ?? 0) > 0 && !SIDE_HELD_BLOCKS.has(`${id}/${s.id}`))
      .filter((s) => {
        const block = boxOf(parts.find((part) => part.structureId === s.id));
        // A support is another solid below the block's underside that reaches it and shares a real plan area.
        return !parts.some(
          (part) =>
            part.structureId !== s.id &&
            part.role !== 'merlon' &&
            part.z0 < block.z0 - EPS &&
            part.z1 >= block.z0 - EPS &&
            overlapping({ ...boxOf(part), z0: 0, z1: 1 }, { ...block, z0: 0, z1: 1 }),
        );
      })
      .map((s) => s.id);
    expect(unsupported).toEqual([]);
  });

  it('keeps the creature headroom above its visual height', () => {
    // The 2.3-high body stretches about 7% and hops 0.22 while walking.
    expect(PLAYER.headroom).toBeGreaterThanOrEqual(2.3 * 1.07 + 0.22 - 1e-9);
  });

  it.each(stages.map(({ id, level }) => [id, level]))(
    'keeps every overhead part of %s at or above the creature headroom over every reachable center',
    (id, level) => {
      // Every center reachable from the start past the static colliders (closed gates and the clock ignored), and,
      // for mechanism parts, every quarter hour of the window: roofs, slabs, lintels, awning fabric at any extent,
      // sails, and bars must leave PLAYER.headroom clear over the creature's whole footprint.
      const report = findHeadroomViolations(level)
        .map(({ id: part, role, underside, at }) => ({
          key: `${part}/${role}`,
          text: `${part}/${role} underside ${underside.toFixed(2)} over (${at.x}, ${at.y})`,
        }))
        .filter(({ key }) => !(HEADROOM_PENDING[id] ?? []).includes(key))
        .map(({ text }) => text);
      expect(report, report.join('; ')).toEqual([]);
    },
  );

  it.each(Object.entries(HEADROOM_PENDING))('still lists only real headroom findings for %s', (id, keys) => {
    // A pending entry that no longer fails must leave the set, so the exception never outlives its fix.
    const found = findHeadroomViolations(levelRegistry.getEntry(id).level).map(
      ({ id: part, role }) => `${part}/${role}`,
    );
    for (const key of keys) expect(found, key).toContain(key);
  });
});
