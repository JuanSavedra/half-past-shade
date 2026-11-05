import * as THREE from 'three';
import { CASTLE as C, PLAYER } from '../config.js';
import { createCastleKit, variation } from './castle-kit.js';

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

  function masonry(part) {
    const height = part.z1 - part.z0;
    kit.box(part.x, (part.z0 + part.z1) / 2, part.y, part.w, height, part.d, C.mortar);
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
          kit.box(
            part.x + (horizontal ? offset : side * (part.w / 2 + 0.012)),
            part.z0 + (row + 0.5) * h,
            part.y + (horizontal ? side * (part.d / 2 + 0.012) : offset),
            horizontal ? end - start - C.stoneGap : 0.12,
            h - C.stoneGap,
            horizontal ? 0.12 : end - start - C.stoneGap,
            tint(),
          );
        }
      }
    }
    kit.box(part.x, part.z1 + 0.04, part.y, part.w + 0.08, 0.14, part.d + 0.08, C.trim);
  }

  for (const part of layout.parts) {
    if (part.appearance === 'masonry') masonry(part);
    else if (part.appearance === 'trim')
      kit.box(part.x, (part.z0 + part.z1) / 2, part.y, part.w, part.z1 - part.z0, part.d, C.trim);
    else if (part.appearance === 'roof') {
      const key = `cover:${part.structureId}`;
      kit.box(
        part.x,
        (part.z0 + part.z1) / 2,
        part.y,
        part.w + 0.15,
        part.z1 - part.z0,
        part.d + 0.15,
        C.stone[2],
        key,
      );
      kit.box(part.x, part.z1 + 0.04, part.y, part.w + 0.4, 0.14, part.d + 0.4, C.trim, key);
      const count = Math.ceil(part.w / 0.8);
      const rows = Math.ceil(part.d / 0.85);
      for (let row = 0; row < rows; row++)
        for (let index = 0; index < count; index++) {
          const offset = -part.d / 2 + ((row + 0.5) * part.d) / rows;
          const angle = Math.atan2(C.roofPitch, part.d / 2);
          kit.place(
            'box',
            C.roof[(index + row) % C.roof.length],
            [
              part.x - part.w / 2 + ((index + 0.5) * part.w) / count,
              part.z1 + 0.1 + (1 - Math.abs(offset) / (part.d / 2)) * C.roofPitch,
              part.y + offset,
            ],
            [part.w / count - 0.025, 0.16, part.d / rows / Math.cos(angle) - 0.015],
            [Math.sign(offset) * angle, 0, 0],
            key,
          );
        }
      kit.box(part.x, part.z1 + C.roofPitch + 0.14, part.y, part.w + 0.1, 0.18, 0.24, C.roof[0], key);
    } else if (part.appearance === 'arch') kit.mesh(wedgeGeometry(part.vertices), tint());
  }

  function flowers(x, y, z, width, depth, flowerIndex, seed) {
    for (let index = 0; index < 28; index++) {
      const angle = index * 2.399963;
      const radius = Math.sqrt(variation(index + seed));
      const px = x + Math.cos(angle) * width * 0.52 * radius;
      const py = y + Math.sin(angle) * depth * 0.6 * radius;
      const h = z + 0.25 + variation(index * 3 + seed) * 0.6;
      kit.place('leaf', C.leaves[index % C.leaves.length], [px, h, py], [0.38, 0.15, 0.25], [angle * 0.25, angle, 0.6]);
      if (index % 2 === 0) {
        for (let petal = 0; petal < 5; petal++) {
          const a = (petal / 5) * Math.PI * 2;
          kit.place(
            'bloom',
            C.flowers[(flowerIndex + (index % 3)) % C.flowers.length],
            [px + Math.cos(a) * 0.12, h + 0.2, py + Math.sin(a) * 0.12],
            [0.17, 0.12, 0.17],
          );
        }
        kit.place('bloom', C.cream, [px, h + 0.27, py], [0.065, 0.07, 0.065]);
      }
    }
  }

  function chair(x, y, rotation) {
    const c = Math.cos(rotation);
    const s = Math.sin(rotation);
    const box = (dx, h, dy, w, height, d, color) =>
      kit.place('box', color, [x + dx * c + dy * s, h, y + dy * c - dx * s], [w, height, d], [0, rotation, 0]);
    box(0, 0.75, 0, 0.95, 0.15, 0.9, C.wood);
    for (const dx of [-0.34, 0.34]) for (const dy of [-0.3, 0.3]) box(dx, 0.35, dy, 0.13, 0.7, 0.13, C.wood);
    for (const dx of [-0.38, 0.38]) box(dx, 1.3, -0.38, 0.15, 1.4, 0.15, C.wood);
    for (const h of [1.1, 1.75]) box(0, h, -0.38, 0.9, 0.18, 0.12, C.woodLight);
  }

  function table(s) {
    const round = s.type === 'round-table';
    const w = s.w ?? s.radius * 2;
    const d = s.d ?? s.radius * 2;
    if (round) kit.place('cylinder', C.woodLight, [s.x, s.h - 0.1, s.y], [s.radius, 0.2, s.radius]);
    else
      for (let index = 0; index < 5; index++)
        kit.box(s.x, s.h - 0.09, s.y + ((index - 2) * d) / 5, w, 0.18, d / 5 - 0.025, index % 2 ? C.wood : C.woodLight);
    for (const dx of [-w * 0.34, w * 0.34])
      for (const dy of [-d * 0.3, d * 0.3]) kit.box(s.x + dx, s.h / 2, s.y + dy, 0.18, s.h, 0.18, C.wood);
    kit.box(s.x, s.h + 0.025, s.y, w * 0.85, 0.035, 0.56, C.cloth);
    for (const sign of [-1, 1]) {
      kit.box(s.x + sign * w * 0.43, s.h - 0.3, s.y, 0.035, 0.66, 0.56, C.cloth);
      kit.box(s.x + sign * w * 0.43, s.h - 0.57, s.y, 0.06, 0.055, 0.6, C.gold);
    }
    if (round) {
      chair(s.x - 2.2, s.y, Math.PI / 2);
      chair(s.x + 2.2, s.y, -Math.PI / 2);
    } else {
      for (const sign of [-1, 1]) {
        kit.box(s.x, 0.75, s.y + sign * 1.65, w + 0.2, 0.18, 0.65, C.wood);
        for (const dx of [-1.5, 1.5]) kit.box(s.x + dx, 0.37, s.y + sign * 1.65, 0.18, 0.74, 0.5, C.wood);
      }
      kit.place('cylinder', C.cream, [s.x + 1.3, s.h + 0.04, s.y + 0.2], [0.35, 0.06, 0.35]);
      kit.place('cylinder', 0x9a6a77, [s.x + 0.5, s.h + 0.35, s.y], [0.25, 0.65, 0.25]);
      flowers(s.x + 0.5, s.y, s.h + 0.6, 0.8, 0.7, 1, 6);
    }
  }

  function tower(s) {
    kit.place('cylinder', C.stone[1], [s.x, s.h / 2, s.y], [s.radius, s.h, s.radius]);
    for (let row = 0; row < Math.ceil(s.h / 0.65); row++)
      for (let index = 0; index < 12; index++) {
        const angle = ((index + (row % 2) * 0.5) / 12) * Math.PI * 2;
        kit.place(
          'box',
          tint(),
          [s.x + Math.cos(angle) * s.radius * 0.97, row * 0.65 + 0.32, s.y + Math.sin(angle) * s.radius * 0.97],
          [1.15, 0.6, 0.27],
          [0, -angle + Math.PI / 2, 0],
        );
      }
    for (let tier = 0; tier < 5; tier++) {
      const fraction = tier / 5;
      kit.place(
        'cone',
        C.roof[tier % C.roof.length],
        [s.x, s.h + fraction * s.roofHeight + (s.roofHeight * (1 - fraction)) / 2, s.y],
        [s.radius * 1.23 * (1 - fraction), s.roofHeight * (1 - fraction), s.radius * 1.23 * (1 - fraction)],
      );
    }
    kit.place('cone', C.gold, [s.x, s.h + s.roofHeight + 0.4, s.y], [0.13, 0.9, 0.13]);
    kit.place('leaf', C.gold, [s.x, s.h + s.roofHeight + 0.83, s.y], [0.16, 0.25, 0.16]);
    for (const angle of [0.7, 1.6]) {
      const x = s.x + Math.cos(angle) * (s.radius + 0.08);
      const y = s.y + Math.sin(angle) * (s.radius + 0.08);
      kit.place('box', C.metal, [x, 3.2, y], [0.95, 1.6, 0.16], [0, Math.PI / 2 - angle, 0]);
      kit.place(
        'box',
        C.lantern,
        [x + Math.cos(angle) * 0.05, 3.2, y + Math.sin(angle) * 0.05],
        [0.65, 1.25, 0.17],
        [0, Math.PI / 2 - angle, 0],
        'glow',
      );
      kit.place(
        'box',
        C.stone[3],
        [x + Math.cos(angle) * 0.15, 3.2, y + Math.sin(angle) * 0.15],
        [0.11, 1.4, 0.16],
        [0, Math.PI / 2 - angle, 0],
      );
    }
  }

  function barrel(s) {
    kit.place('cylinder', C.woodLight, [s.x, s.h / 2, s.y], [s.radius * 0.89, s.h, s.radius * 0.89]);
    for (let index = 0; index < 12; index++) {
      const angle = (index / 12) * Math.PI * 2;
      kit.place(
        'box',
        index % 3 === 0 ? C.wood : C.woodLight,
        [s.x + Math.cos(angle) * s.radius * 0.83, s.h / 2, s.y + Math.sin(angle) * s.radius * 0.83],
        [s.radius * 0.36, s.h * 0.94, 0.16],
        [0, -angle + Math.PI / 2, 0],
      );
    }
    for (const fraction of [0.12, 0.5, 0.87])
      kit.place('cylinder', C.metal, [s.x, s.h * fraction, s.y], [s.radius * 1.01, 0.1, s.radius * 1.01]);
    kit.place('cylinder', C.wood, [s.x, s.h + 0.015, s.y], [s.radius * 0.88, 0.045, s.radius * 0.88]);
  }

  for (const s of layout.level.structures) {
    if (s.type === 'tower') tower(s);
    if (s.type === 'barrel') barrel(s);
    if (s.type === 'table' || s.type === 'round-table') table(s);
    if (s.type === 'planter') {
      masonry({ ...s, z0: 0, z1: s.h });
      kit.box(s.x, s.h, s.y, s.w + 0.2, 0.18, s.d + 0.2, C.trim);
      kit.box(s.x, s.h + 0.1, s.y, s.w * 0.88, 0.06, s.d * 0.8, 0x594c3b);
      flowers(s.x, s.y, s.h, s.w, s.d, s.flowerColor, s.x * 7);
    }
  }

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
    kit.place('leaf', index % 3 ? C.leaves[2] : C.flowers[0], [x, 0.018, y], [0.1, 0.015, 0.17], [0, index, 0]);
  }

  const materials = kit.finish();
  return {
    root,
    update(player, deltaSeconds, instant = false) {
      for (const cover of layout.covers) {
        const material = materials.get(`cover:${cover.structureId}`);
        if (!material) continue;
        const underneath =
          Math.abs(player.x - cover.x) < cover.w / 2 + PLAYER.radius &&
          Math.abs(player.y - cover.y) < cover.d / 2 + PLAYER.radius;
        const target = underneath ? C.coveredRoofOpacity : 1;
        material.opacity = instant
          ? target
          : THREE.MathUtils.damp(material.opacity, target, C.occlusionFadeRate, deltaSeconds);
        material.depthWrite = material.opacity > 0.99;
      }
    },
  };
}
