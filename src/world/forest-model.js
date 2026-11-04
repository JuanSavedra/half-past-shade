import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CASTLE as C, FOREST as F, PLAYER } from '../config.js';
import { createCastleModels } from './castle-model.js';
import { createCastleKit, variation } from './castle-kit.js';

export function createForestModels(layout) {
  const root = new THREE.Group();
  const isCaveArch = (part) => part.structureId === 'cave-mouth' && part.appearance === 'arch';
  const stonework = createCastleModels({ ...layout, parts: layout.parts.filter((part) => !isCaveArch(part)) });
  root.add(stonework.root);
  const kit = createCastleKit(root);
  const batches = new Map();
  const naturalMaterials = new Map();

  for (const part of layout.parts) {
    if (part.appearance === 'cave-wall' || part.appearance === 'cave-roof' || part.appearance === 'forest-vault') {
      if (part.role === 'merlon' && part.structureId.startsWith('cave')) continue;
      const cover = part.appearance === 'cave-roof' ? 'cover:cave-shelter' : 'stone';
      kit.box(part.x, (part.z0 + part.z1) / 2, part.y, part.w, part.z1 - part.z0, part.d,
        part.appearance === 'cave-wall' ? F.rock[0] : F.rock[2], cover);
      continue;
    }
    if (!['bark', 'foliage', 'rock'].includes(part.appearance) && !isCaveArch(part)) continue;
    const palette = part.appearance === 'bark' ? F.bark : part.appearance === 'foliage' ? F.foliage
      : isCaveArch(part) ? C.stone : F.rock;
    const tint = palette[Math.abs(part.seed ?? batches.size) % palette.length];
    const key = `${part.appearance}:${part.structureId}:${tint}`;
    if (!batches.has(key)) batches.set(key, { geometries: [], tint, part });
    batches.get(key).geometries.push(new ConvexGeometry(part.vertices.map((p) => new THREE.Vector3(p.x, p.z, p.y))));
  }
  for (const [key, batch] of batches) {
    const material = new THREE.MeshStandardMaterial({
      color: batch.tint, roughness: 1, flatShading: true,
      transparent: batch.part.appearance === 'foliage' || batch.part.structureId.startsWith('cave'),
    });
    const geometry = mergeGeometries(batch.geometries);
    for (const source of batch.geometries) source.dispose();
    const mesh = new THREE.Mesh(geometry, material);
    root.add(mesh);
    naturalMaterials.set(key, { material, part: batch.part });
  }

  // The dark back wall gives the opening depth without substituting a flat image for the cave.
  const cave = layout.level.structures.find((structure) => structure.id === 'cave-shelter');
  const back = layout.level.structures.find((structure) => structure.id === 'cave-back');
  const gate = layout.level.structures.find((structure) => structure.id === 'gate-back');
  kit.box(back.x, 2.2, back.y + back.d / 2 + 0.08, back.w - 1, 4.4, 0.05, F.cave);
  kit.box(gate.x + gate.w / 2 + 0.08, 2.2, gate.y, 0.05, 4.4, gate.d - 1.3, F.cave);
  for (const tree of layout.level.trees) {
    for (let rootIndex = 0; rootIndex < 5; rootIndex++) {
      const angle = rootIndex / 5 * Math.PI * 2 + tree.seed;
      kit.segment([tree.x, 0.34, tree.y], [tree.x + Math.cos(angle) * 0.95, 0.06, tree.y + Math.sin(angle) * 0.95],
        0.15, F.bark[rootIndex % F.bark.length]);
    }
  }
  function shrub(x, y, radius, seed, flowers = false, height = 0, key = 'stone') {
    for (let index = 0; index < 8; index++) {
      const angle = index * 2.399963;
      const px = x + Math.cos(angle) * radius * Math.sqrt(variation(index + seed));
      const py = y + Math.sin(angle) * radius * 0.6;
      const h = height + 0.25 + variation(index * 4 + seed) * 0.5;
      kit.place('leaf', F.foliage[(index + seed) % F.foliage.length], [px, h, py], [0.5, 0.36, 0.45], [0, 0, 0], key);
      if (flowers && index % 2 === 0) for (let petal = 0; petal < 5; petal++) {
        const a = petal / 5 * Math.PI * 2;
        kit.place('bloom', C.flowers[(seed + index) % C.flowers.length],
          [px + Math.cos(a) * 0.11, h + 0.3, py + Math.sin(a) * 0.11], [0.14, 0.1, 0.14], [0, 0, 0], key);
      }
    }
  }
  for (let index = 0; index < 25; index++) {
    const x = -16 + variation(index + 6) * 32;
    const y = index % 2 ? -10.5 + variation(index * 4) * 2 : 10.5 + variation(index * 3) * 2;
    shrub(x, y, 0.8 + variation(index) * 0.6, index, index % 3 === 0);
  }
  for (const rock of layout.level.rocks) {
    if (rock.cutaway) continue;
    const key = rock.id.startsWith('cave') ? 'cover:cave-shelter' : 'stone';
    shrub(rock.x - 0.1, rock.y + 0.1, rock.rx * 0.55, rock.seed, false, rock.z + rock.rz * 0.65, key);
    if (!rock.floating) shrub(rock.x - rock.rx * 0.6, rock.y + rock.ry * 0.7, 0.7, rock.seed, true, 0, key);
  }
  const materialMap = kit.finish();
  return {
    root,
    update(player, deltaSeconds, instant = false) {
      stonework.update(player, deltaSeconds, instant);
      const insideCave = Math.abs(player.x - cave.x) < cave.w / 2 + PLAYER.radius
        && Math.abs(player.y - cave.y) < cave.d / 2 + PLAYER.radius;
      const caveRoof = materialMap.get('cover:cave-shelter');
      if (caveRoof) {
        const target = insideCave ? F.caveCutawayOpacity : 1;
        caveRoof.opacity = instant ? target : THREE.MathUtils.damp(caveRoof.opacity, target, C.occlusionFadeRate, deltaSeconds);
        caveRoof.depthWrite = caveRoof.opacity > 0.99;
      }
      for (const { material, part } of naturalMaterials.values()) {
        let target = 1;
        if (part.structureId.startsWith('cave') && insideCave) target = F.caveCutawayOpacity;
        if (part.appearance === 'foliage') {
          const tree = layout.level.trees.find((item) => item.id === part.structureId);
          if (Math.hypot(player.x - tree.x, player.y - tree.y) < tree.radius * 0.87) target = F.canopyCutawayOpacity;
        }
        material.opacity = instant ? target : THREE.MathUtils.damp(material.opacity, target, C.occlusionFadeRate, deltaSeconds);
        material.depthWrite = material.opacity > 0.99;
      }
    },
  };
}
