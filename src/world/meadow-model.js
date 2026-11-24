import * as THREE from 'three';
import { CASTLE as C, FOREST as F, ISLANDS as I } from '../config.js';
import { createCastleKit, variation } from './castle-kit.js';
import { createNaturalMeshes } from './natural-meshes.js';

export function createMeadowModels(layout) {
  const root = new THREE.Group();
  const kit = createCastleKit(root);
  const nature = createNaturalMeshes(
    layout.parts,
    (part) => (part.appearance === 'bark' ? F.bark : part.appearance === 'foliage' ? F.foliage : null),
    (part) => part.appearance === 'foliage',
  );
  root.add(nature.root);
  for (const tree of layout.level.trees)
    for (let index = 0; index < 5; index++) {
      const angle = (index / 5) * Math.PI * 2 + tree.seed;
      kit.segment(
        [tree.x, 0.3, tree.y],
        [tree.x + Math.cos(angle) * 0.9, 0.03, tree.y + Math.sin(angle) * 0.9],
        0.14,
        F.bark[index % F.bark.length],
      );
    }
  // Sparse edge tufts leave the tree's analytical shadow easy to read.
  for (let index = 0; index < 105; index++) {
    const angle = variation(index + 31) * Math.PI * 2;
    const radius = 0.73 + variation(index + 9) * 0.23;
    const x = Math.cos(angle) * layout.level.island.radiusX * radius;
    const y = Math.sin(angle) * layout.level.island.radiusY * radius;
    for (let blade = 0; blade < 3; blade++)
      kit.place(
        'leaf',
        I.grass[(index + blade) % I.grass.length],
        [x + blade * 0.08, 0.11, y],
        [0.05, 0.2 + variation(index) * 0.1, 0.03],
        [0, angle, (blade - 1) * 0.3],
      );
    if (index % 8 === 0) kit.place('bloom', C.flowers[index % C.flowers.length], [x, 0.25, y], [0.11, 0.08, 0.11]);
  }

  const flag = new THREE.Group();
  const flagKit = createCastleKit(flag);
  flagKit.segment([-1, 0.1, 0.65], [1, 0.1, -0.65], 0.065, C.woodLight);
  flagKit.place('leaf', C.gold, [1.04, 0.1, -0.68], [0.12, 0.12, 0.12]);
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [-0.6, 0.09, 0.4, 0.8, 0.09, -0.51, 0.25, 0.16, 1.15, 0.8, 0.09, -0.51, 1.35, 0.07, 0.2, 0.25, 0.16, 1.15],
      3,
    ),
  );
  cloth.computeVertexNormals();
  flagKit.mesh(cloth, C.cloth).material.side = THREE.DoubleSide;
  for (const offset of [-0.18, 0.18]) flagKit.box(0.25 + offset, 0.18, 0.4, 0.12, 0.025, 0.52, C.gold);
  flagKit.box(0.25, 0.18, 0.5, 0.48, 0.025, 0.22, C.gold);
  flagKit.finish();
  flag.position.set(layout.level.exit.x, 0, layout.level.exit.y);
  flag.rotation.y = -0.35;
  root.add(flag);
  kit.finish();
  return {
    root,
    views: [],
    update(player, deltaSeconds, instant = false) {
      for (const { material, part } of nature.materials.values()) {
        if (part.appearance !== 'foliage') continue;
        const tree = layout.level.trees.find((item) => item.id === part.structureId);
        const target =
          tree && Math.hypot(player.x - tree.x, player.y - tree.y) < tree.radius * 0.87 ? F.canopyCutawayOpacity : 1;
        material.opacity = instant
          ? target
          : THREE.MathUtils.damp(material.opacity, target, C.occlusionFadeRate, deltaSeconds);
        material.depthWrite = material.opacity > 0.99;
      }
    },
  };
}
