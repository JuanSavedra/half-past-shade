import * as THREE from 'three';
import { CASTLE as C, CUTAWAY, GARDEN_VIEW as G, PLAYER } from '../config.js';
import { createCastleKit, variation } from './castle-kit.js';
import { createKitDecor } from './kit-decor.js';
import { getKitView } from './kit-views/index.js';
import { createPartFrame } from './part-frame.js';
import { createSightline } from './sightline.js';
import { drawMurals } from './mural-view.js';

function wedgeGeometry(vertices) {
  const geometry = new THREE.BufferGeometry();
  const indices = [
    0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5,
  ];
  const positions = [];
  for (let triangle = 0; triangle < indices.length; triangle += 3) {
    for (const index of [indices[triangle], indices[triangle + 2], indices[triangle + 1]]) {
      const point = vertices[index];
      positions.push(point.x, point.z, point.y);
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createCastleModels(layout) {
  const root = new THREE.Group();
  const kit = createCastleKit(root);
  let stoneIndex = 0;
  const tint = () => C.stone[Math.floor(variation(stoneIndex++) * C.stone.length)];
  const occluders = new Map();
  const coverBoxes = new Map();
  // Structures drawn translucent at all times; read from the raw level, never from compiled parts.
  const cutaways = new Set(layout.level.structures.filter((s) => s.cutaway === true).map((s) => s.id));
  const tallStructures = new Set(
    layout.parts
      .filter((part) => part.structureId && part.z0 <= 0.01 && part.z1 - part.z0 >= C.occluderMinHeight)
      .map((part) => part.structureId),
  );

  // Sightline bounds of one structure's parts; pitched roofs reach above z1.
  function partBoxes(structureId) {
    return layout.parts
      .filter((part) => part.structureId === structureId)
      .map((part) => {
        const halfW = part.yaw === undefined ? part.w / 2 : Math.hypot(part.w, part.d) / 2;
        const halfD = part.yaw === undefined ? part.d / 2 : halfW;
        const top = part.z1 + (part.appearance === 'roof' ? C.roofPitch + 0.3 : 0);
        return new THREE.Box3(
          new THREE.Vector3(part.x - halfW, part.z0, part.y - halfD),
          new THREE.Vector3(part.x + halfW, top, part.y + halfD),
        );
      });
  }

  // Tall grounded structures get their own fading material so they can be cut away when they hide the creature;
  // cutaway structures get one whatever their height, so they can stay translucent.
  function occluderKey(structureId, glow = false) {
    if (!tallStructures.has(structureId) && !cutaways.has(structureId)) return glow ? 'glow' : 'stone';
    const key = `cover:occluder:${structureId}${glow ? ':glow' : ''}`;
    if (!occluders.has(key)) occluders.set(key, { structureId, boxes: partBoxes(structureId) });
    return key;
  }

  function masonry(part) {
    const frame = createPartFrame(kit, part);
    const height = part.z1 - part.z0;
    const key = occluderKey(part.structureId);
    frame.box(0, (part.z0 + part.z1) / 2, 0, part.w, height, part.d, C.mortar, key);
    const rows = Math.max(1, Math.ceil(height / C.masonryRowHeight));
    const horizontal = part.w >= part.d;
    const length = horizontal ? part.w : part.d;
    const count = Math.max(1, Math.round(length / C.masonryBlockWidth));
    const blockWidth = length / count;
    for (let row = 0; row < rows; row++) {
      const h = height / rows;
      for (let col = -1; col <= count; col++) {
        const start = Math.max(-length / 2, (col + (row % 2) * 0.5) * blockWidth - length / 2);
        const end = Math.min(length / 2, (col + 1 + (row % 2) * 0.5) * blockWidth - length / 2);
        if (end - start < 0.06) continue;
        for (const side of [-1, 1]) {
          const offset = (start + end) / 2;
          frame.box(
            horizontal ? offset : side * (part.w / 2 + 0.012),
            part.z0 + (row + 0.5) * h,
            horizontal ? side * (part.d / 2 + 0.012) : offset,
            horizontal ? end - start - C.stoneGap : 0.12,
            h - C.stoneGap,
            horizontal ? 0.12 : end - start - C.stoneGap,
            tint(),
            key,
          );
        }
      }
    }
    frame.box(0, part.z1 + 0.04, 0, part.w + 0.08, 0.14, part.d + 0.08, C.trim, key);
  }

  /** Pitched roof drawn along its ridge: the yaw when present, else the axis of its ridge vertices. */
  function roof(part) {
    const ridge = part.vertices?.slice(-2);
    const alongY =
      part.yaw === undefined && ridge && Math.abs(ridge[0].y - ridge[1].y) > Math.abs(ridge[0].x - ridge[1].x);
    const frame = createPartFrame(kit, part, alongY ? Math.PI / 2 : (part.yaw ?? 0));
    const w = alongY ? part.d : part.w;
    const d = alongY ? part.w : part.d;
    const key = `cover:${part.structureId}`;
    frame.box(0, (part.z0 + part.z1) / 2, 0, w + 0.15, part.z1 - part.z0, d + 0.15, C.stone[2], key);
    frame.box(0, part.z1 + 0.04, 0, w + 0.4, 0.14, d + 0.4, C.trim, key);
    const count = Math.ceil(w / 0.8);
    const rows = Math.ceil(d / 0.85);
    const angle = Math.atan2(C.roofPitch, d / 2);
    for (let row = 0; row < rows; row++)
      for (let index = 0; index < count; index++) {
        const offset = -d / 2 + ((row + 0.5) * d) / rows;
        frame.box(
          -w / 2 + ((index + 0.5) * w) / count,
          part.z1 + 0.1 + (1 - Math.abs(offset) / (d / 2)) * C.roofPitch,
          offset,
          w / count - 0.025,
          0.16,
          d / rows / Math.cos(angle) - 0.015,
          C.roof[(index + row) % C.roof.length],
          key,
          Math.sign(offset) * angle,
        );
      }
    frame.box(0, part.z1 + C.roofPitch + 0.14, 0, w + 0.1, 0.18, 0.24, C.roof[0], key);
  }

  for (const part of layout.parts) {
    if (part.appearance === 'masonry') masonry(part);
    else if (part.appearance === 'trim')
      createPartFrame(kit, part).box(
        0,
        (part.z0 + part.z1) / 2,
        0,
        part.w,
        part.z1 - part.z0,
        part.d,
        C.trim,
        occluderKey(part.structureId),
      );
    else if (part.appearance === 'roof') roof(part);
    else if (part.appearance === 'arch') kit.mesh(wedgeGeometry(part.vertices), tint());
  }

  const { flowers, chair } = createKitDecor(kit);
  const ctx = { kit, tint, masonry, occluderKey, flowers, chair, level: layout.level, compiled: layout, root };
  const views = [];
  for (const s of layout.level.structures) {
    const view = getKitView(s.type)?.build(s, ctx);
    if (view) views.push(view);
  }

  // Garden beds on castle paving: a soil patch with a shrub ring and flowers. The forest model draws its own.
  if (layout.level.theme === 'castle')
    for (const garden of layout.level.gardens ?? []) {
      const { x, y, radius, seed } = garden;
      for (let index = 0; index < 3; index++) {
        const angle = seed + index * 2.1;
        const offset = index === 0 ? 0 : radius * 0.35;
        kit.box(
          x + Math.cos(angle) * offset,
          0.02,
          y + Math.sin(angle) * offset,
          radius * (index === 0 ? 1.7 : 1.1),
          0.06,
          radius * (index === 0 ? 1.4 : 1),
          G.soil[index % G.soil.length],
        );
      }
      for (let index = 0; index < 7; index++) {
        const angle = (index / 7) * Math.PI * 2 + seed;
        kit.place(
          'leaf',
          C.leaves[(index + seed) % C.leaves.length],
          [x + Math.cos(angle) * radius * 0.75, 0.28, y + Math.sin(angle) * radius * 0.6],
          [0.45, 0.32 + variation(index + seed) * 0.15, 0.4],
          [0, angle, 0],
        );
      }
      if (garden.flowers !== false) flowers(x, y, 0, radius * 1.3, radius * 1.1, seed % C.flowers.length, seed * 7);
    }

  drawMurals(kit, layout.level.murals);

  for (const b of layout.level.banners) {
    const { x, y, z, w, h } = b;
    kit.box(x, z, y, w, h, 0.055, C.gold);
    kit.box(x, z + 0.04, y + 0.04, w - 0.15, h - 0.14, 0.06, C.cloth);
    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([x - w / 2, z - h / 2, y, x + w / 2, z - h / 2, y, x, z - h / 2 - 0.65, y], 3),
    );
    triangle.computeVertexNormals();
    kit.mesh(triangle, C.cloth).material.side = THREE.DoubleSide;
    kit.segment([x - w * 0.7, z + h / 2 + 0.1, y], [x + w * 0.7, z + h / 2 + 0.1, y], 0.065, C.gold);
    const scale = w * 0.55;
    kit.box(x, z, y + 0.09, scale, scale * 0.7, 0.025, C.gold);
    for (const side of [-1, 1])
      kit.box(x + side * scale * 0.37, z + scale * 0.2, y + 0.1, scale * 0.25, scale * 1.1, 0.035, C.gold);
    for (const offset of [-0.42, -0.2, 0, 0.2, 0.42])
      kit.box(x + offset * scale, z + 0.55 * scale, y + 0.1, scale * 0.13, scale * 0.2, 0.035, C.gold);
    kit.box(x, z - scale * 0.15, y + 0.13, scale * 0.2, scale * 0.4, 0.03, C.cloth);
  }

  for (const { x, y, z } of layout.level.lanterns) {
    kit.box(x, z, y, 0.8, 0.16, 0.8, C.metal);
    kit.box(x, z + 0.51, y, 0.56, 0.85, 0.56, C.lantern, 'glow');
    for (const dx of [-0.3, 0.3])
      for (const dy of [-0.3, 0.3]) kit.box(x + dx, z + 0.53, y + dy, 0.065, 0.9, 0.065, C.metal);
    kit.place('cone', C.metal, [x, z + 1.1, y], [0.6, 0.4, 0.6]);
    kit.place('leaf', C.metal, [x, z + 1.4, y], [0.12, 0.2, 0.12]);
  }

  // A castle stage's exit rectangle reads as a wooden trapdoor set into the paving.
  const exit = layout.level.exit;
  if (exit && exit.kind !== 'flag') {
    const size = Math.min(exit.w, exit.d) * C.hatchScale;
    kit.box(exit.x, 0.015, exit.y, size + 0.24, 0.05, size + 0.24, C.trim);
    const planks = 4;
    for (let index = 0; index < planks; index++)
      kit.box(
        exit.x - size / 2 + ((index + 0.5) * size) / planks,
        0.05,
        exit.y,
        size / planks - C.stoneGap,
        0.06,
        size,
        index % 2 ? C.wood : C.woodLight,
      );
    for (const offset of [-0.3, 0.3]) kit.box(exit.x, 0.09, exit.y + offset * size, size + 0.04, 0.03, 0.09, C.metal);
    kit.segment([exit.x - 0.14, 0.1, exit.y + 0.05], [exit.x + 0.14, 0.1, exit.y + 0.05], 0.035, C.gold);
  }

  for (const [vineIndex, vine] of layout.level.ivy.entries())
    for (let strand = 0; strand < 4; strand++) {
      const length = vine.length * (0.65 + variation(strand + vineIndex * 7) * 0.35);
      let previous;
      for (let step = 0; step < Math.ceil(length / 0.25); step++) {
        const height = vine.z - step * 0.25;
        const x = vine.x + (strand - 1.5) * 0.32 + Math.sin(step * 0.45 + strand) * 0.25;
        const point = [x, height, vine.y + 0.08 + Math.sin(step) * 0.05];
        if (previous) kit.segment(previous, point, 0.025, C.leaves[3]);
        previous = point;
        for (const side of [-1, 1])
          kit.place(
            'leaf',
            C.leaves[(step + strand) % C.leaves.length],
            [x + side * 0.15, height, vine.y + 0.16],
            [0.22, 0.29, 0.055],
            [0.1, side * 0.25, side * 0.55],
          );
      }
    }
  for (let index = 0; index < 32; index++) {
    const x = -15 + variation(index + 2) * 29;
    const y = -9 + variation(index * 9) * 21;
    const island = layout.level.island;
    if (island && Math.hypot(x / island.radiusX, y / island.radiusY) > 0.94) continue;
    if (layout.voids.some((v) => Math.abs(x - v.x) < v.w / 2 && Math.abs(y - v.y) < v.d / 2)) continue;
    kit.place('leaf', index % 3 ? C.leaves[2] : C.flowers[0], [x, 0.018, y], [0.1, 0.015, 0.17], [0, index, 0]);
  }

  const materials = kit.finish();
  const { hidesPlayer, fade } = createSightline(layout.level);
  return {
    root,
    views,
    update(player, deltaSeconds, instant = false) {
      for (const cover of layout.covers) {
        const material = materials.get(`cover:${cover.structureId}`);
        if (!material) continue;
        const underneath =
          Math.abs(player.x - cover.x) < cover.w / 2 + PLAYER.radius &&
          Math.abs(player.y - cover.y) < cover.d / 2 + PLAYER.radius;
        if (!coverBoxes.has(cover.structureId)) coverBoxes.set(cover.structureId, partBoxes(cover.structureId));
        const hidden = !underneath && hidesPlayer(coverBoxes.get(cover.structureId), player);
        const target = underneath ? C.coveredRoofOpacity : hidden ? C.occluderCutawayOpacity : 1;
        fade(
          material,
          cutaways.has(cover.structureId) ? Math.min(target, CUTAWAY.roofOpacity) : target,
          deltaSeconds,
          instant,
        );
      }
      for (const [key, { structureId, boxes }] of occluders) {
        const material = materials.get(key);
        if (!material) continue;
        const target = hidesPlayer(boxes, player) ? C.occluderCutawayOpacity : 1;
        fade(material, cutaways.has(structureId) ? Math.min(target, CUTAWAY.opacity) : target, deltaSeconds, instant);
      }
    },
  };
}
