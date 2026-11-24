import * as THREE from 'three';
import { CASTLE as C, FOREST as F, PLAYER, VIEW } from '../config.js';
import { createCastleModels } from './castle-model.js';
import { createCastleKit, variation } from './castle-kit.js';
import { createNaturalMeshes } from './natural-meshes.js';

const CAVE_COVER = 'cover:cave';

export function createForestModels(layout) {
  const root = new THREE.Group();
  const caveIds = new Set(
    [...layout.level.structures, ...layout.level.rocks]
      .filter((item) => item.appearance === 'cave')
      .map((item) => item.id),
  );
  const isCave = (part) => caveIds.has(part.structureId);
  const caveCovers = layout.covers.filter((cover) => caveIds.has(cover.structureId));
  const isCaveArch = (part) => isCave(part) && part.appearance === 'arch';
  const stonework = createCastleModels({ ...layout, parts: layout.parts.filter((part) => !isCaveArch(part)) });
  root.add(stonework.root);
  const kit = createCastleKit(root);
  for (const part of layout.parts) {
    if (part.appearance !== 'cave-wall' && part.appearance !== 'cave-roof' && part.appearance !== 'forest-vault')
      continue;
    if (part.role === 'merlon' && isCave(part)) continue;
    const cover = part.appearance === 'cave-roof' ? CAVE_COVER : 'stone';
    kit.box(
      part.x,
      (part.z0 + part.z1) / 2,
      part.y,
      part.w,
      part.z1 - part.z0,
      part.d,
      part.appearance === 'cave-wall' ? F.rock[0] : F.rock[2],
      cover,
    );
  }
  const nature = createNaturalMeshes(
    layout.parts,
    (part) => {
      if (part.appearance === 'bark') return F.bark;
      if (part.appearance === 'foliage') return F.foliage;
      if (part.appearance === 'rock') return F.rock;
      return isCaveArch(part) ? C.stone : null;
    },
    (part) => part.appearance === 'foliage' || isCave(part),
    (part, index) => (isCaveArch(part) ? `${part.structureId}:${index}` : part.structureId),
  );
  root.add(nature.root);
  const naturalMaterials = nature.materials;

  // The dark back wall gives the opening depth without substituting a flat image for the cave.
  const back = layout.level.structures.find((structure) => structure.id === 'cave-back');
  if (back) kit.box(back.x, 2.2, back.y + back.d / 2 + 0.08, back.w - 1, 4.4, 0.05, F.cave);
  for (const tree of layout.level.trees) {
    for (let rootIndex = 0; rootIndex < 5; rootIndex++) {
      const angle = (rootIndex / 5) * Math.PI * 2 + tree.seed;
      kit.segment(
        [tree.x, 0.34, tree.y],
        [tree.x + Math.cos(angle) * 0.95, 0.06, tree.y + Math.sin(angle) * 0.95],
        0.15,
        F.bark[rootIndex % F.bark.length],
      );
    }
  }
  function shrub(x, y, radius, seed, flowers = false, height = 0, key = 'stone') {
    for (let index = 0; index < 8; index++) {
      const angle = index * 2.399963;
      const px = x + Math.cos(angle) * radius * Math.sqrt(variation(index + seed));
      const py = y + Math.sin(angle) * radius * 0.6;
      const h = height + 0.25 + variation(index * 4 + seed) * 0.5;
      kit.place('leaf', F.foliage[(index + seed) % F.foliage.length], [px, h, py], [0.5, 0.36, 0.45], [0, 0, 0], key);
      if (flowers && index % 2 === 0)
        for (let petal = 0; petal < 5; petal++) {
          const a = (petal / 5) * Math.PI * 2;
          kit.place(
            'bloom',
            C.flowers[(seed + index) % C.flowers.length],
            [px + Math.cos(a) * 0.11, h + 0.3, py + Math.sin(a) * 0.11],
            [0.14, 0.1, 0.14],
            [0, 0, 0],
            key,
          );
        }
    }
  }
  for (const garden of layout.level.gardens) shrub(garden.x, garden.y, garden.radius, garden.seed, garden.flowers);
  for (const rock of layout.level.rocks) {
    if (rock.cutaway) continue;
    const key = rock.appearance === 'cave' ? `cover:${rock.id}` : 'stone';
    shrub(rock.x - 0.1, rock.y + 0.1, rock.rx * 0.55, rock.seed, false, rock.z + rock.rz * 0.65, key);
    if (!rock.floating) shrub(rock.x - rock.rx * 0.6, rock.y + rock.ry * 0.7, 0.7, rock.seed, true, 0, key);
  }
  const materialMap = kit.finish();
  const rockCovers = [...naturalMaterials.values()]
    .filter(({ part }) => part.appearance === 'rock')
    .map(({ material, part }) => ({ material, cover: materialMap.get(`cover:${part.structureId}`) }))
    .filter(({ cover }) => cover);
  const sightline = new THREE.Ray(
    new THREE.Vector3(),
    new THREE.Vector3(VIEW.cameraOffset.x, VIEW.cameraOffset.y, VIEW.cameraOffset.z).normalize(),
  );
  const hit = new THREE.Vector3();
  // Cut away only the visible volumes between the creature and the fixed camera.
  // These bounds affect presentation alone; analytical shade remains unchanged.
  function hidesPlayer(bounds, player) {
    if (!Number.isFinite(player.x) || !Number.isFinite(player.y)) return false;
    for (const height of [0.4, 1.2, 2]) {
      sightline.origin.set(player.x, height, player.y);
      if (sightline.intersectBox(bounds, hit)) return true;
    }
    return false;
  }
  return {
    root,
    views: stonework.views,
    update(player, deltaSeconds, instant = false) {
      stonework.update(player, deltaSeconds, instant);
      const insideCave = caveCovers.some(
        (cover) =>
          Math.abs(player.x - cover.x) < cover.w / 2 + PLAYER.radius &&
          Math.abs(player.y - cover.y) < cover.d / 2 + PLAYER.radius,
      );
      const caveRoof = materialMap.get(CAVE_COVER);
      if (caveRoof) {
        const target = insideCave ? F.caveCutawayOpacity : 1;
        caveRoof.opacity = instant
          ? target
          : THREE.MathUtils.damp(caveRoof.opacity, target, C.occlusionFadeRate, deltaSeconds);
        caveRoof.depthWrite = caveRoof.opacity > 0.99;
      }
      for (const { material, part, bounds } of naturalMaterials.values()) {
        let target = 1;
        if (isCave(part) && insideCave && hidesPlayer(bounds, player)) target = F.caveCutawayOpacity;
        if (part.appearance === 'foliage') {
          const tree = layout.level.trees.find((item) => item.id === part.structureId);
          const underCanopy = tree && Math.hypot(player.x - tree.x, player.y - tree.y) < tree.radius * 0.87;
          if (underCanopy || hidesPlayer(bounds, player)) {
            target = F.canopyCutawayOpacity;
          }
        }
        material.opacity = instant
          ? target
          : THREE.MathUtils.damp(material.opacity, target, C.occlusionFadeRate, deltaSeconds);
        material.depthWrite = material.opacity > 0.99;
      }
      for (const { material, cover } of rockCovers) {
        cover.opacity = material.opacity;
        cover.depthWrite = material.depthWrite;
      }
    },
  };
}
