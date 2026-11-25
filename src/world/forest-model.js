import * as THREE from 'three';
import { CASTLE as C, CUTAWAY, FOREST as F, PLAYER, VIEW } from '../config.js';
import { createCastleModels } from './castle-model.js';
import { createCastleKit, variation } from './castle-kit.js';
import { createNaturalMeshes } from './natural-meshes.js';

const CAVE_COVER = 'cover:cave';
const CUTAWAY_COVER = 'cover:cutaway:';

/**
 * Faceted boulders along a cave wall box and a ragged, mossy crest, so a straight analytical wall reads as rock.
 * The lumps hug the box (a few centimeters past its faces, never past its ends) and change no shadow or collider.
 */
function dressRock(kit, part, key) {
  const height = part.z1 - part.z0;
  const alongX = part.w >= part.d;
  const length = alongX ? part.w : part.d;
  const thickness = alongX ? part.d : part.w;
  const count = Math.max(1, Math.round(length / 1.3));
  const step = length / count;
  const seed = Math.abs(Math.round(part.x * 7 + part.y * 13));
  const rows = Math.max(1, Math.round(height / 1.4));
  const rock = (index) => F.rock[Math.floor(variation(index) * F.rock.length)];
  // Places one lump centered `at` along the wall; `size` is its half extent along the wall and up.
  const lump = (at, z, size, rise, deep, tint, rotation) => {
    const reach = Math.min(size, length / 2 - Math.abs(at) + 0.05);
    kit.place(
      'leaf',
      tint,
      [part.x + (alongX ? at : 0), z, part.y + (alongX ? 0 : at)],
      alongX ? [reach, rise, deep] : [deep, rise, reach],
      rotation,
      key,
    );
  };
  for (let index = 0; index < count; index++) {
    const along = (index + 0.5) * step - length / 2;
    for (let row = 0; row < rows; row++) {
      const v = variation(seed + index * 5 + row * 31);
      const size = Math.min(step, height / rows) * (0.78 + v * 0.32);
      const z = part.z0 + ((row + 0.5 + (v - 0.5) * 0.3) * height) / rows;
      // Alternate rows shift by half a boulder so the face reads as stacked rock, not a grid.
      const shift = row % 2 === 0 ? 0 : step * ((v - 0.5) * 0.3 - 0.5 * Math.sign(along || 1));
      const at = Math.max(-length / 2, Math.min(length / 2, along + shift));
      const tilt = v * 0.6 - 0.3;
      const deep = thickness / 2 + 0.16 + v * 0.08;
      lump(at, z, size, size, deep, rock(seed + index * 3 + row * 11), alongX ? [0, 0, tilt] : [tilt, 0, 0]);
    }
    // A ragged crest where the analytical wall carries its merlons, with moss on some of it.
    const v = variation(seed + index * 7 + 3);
    lump(along, part.z1 + 0.05, step * (0.45 + v * 0.2), 0.35 + v * 0.3, thickness / 2 + 0.1, rock(seed + index), [
      0,
      (v - 0.5) * 0.5,
      0,
    ]);
    if (variation(seed + index * 3) > 0.35)
      lump(along, part.z1 + 0.4, 0.45, 0.16, 0.4, F.foliage[(index + seed) % F.foliage.length], [0, index, 0]);
  }
}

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
  // Cutaway structures stay translucent; a cave wall keeps its rock look while the camera sees past it.
  const cutaways = new Set(layout.level.structures.filter((s) => s.cutaway === true).map((s) => s.id));
  for (const part of layout.parts) {
    if (part.appearance !== 'cave-wall' && part.appearance !== 'cave-roof' && part.appearance !== 'forest-vault')
      continue;
    if (part.role === 'merlon' && isCave(part)) continue;
    const cover =
      part.appearance === 'cave-roof'
        ? CAVE_COVER
        : cutaways.has(part.structureId)
          ? `${CUTAWAY_COVER}${part.structureId}`
          : 'stone';
    if (part.appearance === 'cave-wall') dressRock(kit, part, cover);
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
  for (const garden of layout.level.gardens)
    shrub(garden.x, garden.y, garden.radius ?? Math.min(garden.w, garden.d) / 2, garden.seed, garden.flowers);
  for (const rock of layout.level.rocks) {
    if (rock.cutaway) continue;
    const key = rock.appearance === 'cave' ? `cover:${rock.id}` : 'stone';
    shrub(rock.x - 0.1, rock.y + 0.1, rock.rx * 0.55, rock.seed, false, rock.z + rock.rz * 0.65, key);
    if (!rock.floating) shrub(rock.x - rock.rx * 0.6, rock.y + rock.ry * 0.7, 0.7, rock.seed, true, 0, key);
  }
  const materialMap = kit.finish();
  for (const [key, material] of materialMap)
    if (key.startsWith(CUTAWAY_COVER)) {
      material.opacity = CUTAWAY.opacity;
      material.depthWrite = false;
    }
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
