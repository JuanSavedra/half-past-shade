import { buildCastleLayout } from './castle-layout.js';
import { ellipsoidVertices, branchVertices } from './natural-geometry.js';

export function buildForestLayout(level) {
  const layout = { parts: [], colliders: [], covers: [], bounds: level.bounds, level };
  for (const structure of level.structures) {
    const built = buildCastleLayout({ structures: [structure], bounds: level.bounds });
    if (structure.rotationDegrees) {
      const angle = (structure.rotationDegrees * Math.PI) / 180;
      const rotate = (point) => ({
        ...point,
        x: structure.x + (point.x - structure.x) * Math.cos(angle) - (point.y - structure.y) * Math.sin(angle),
        y: structure.y + (point.x - structure.x) * Math.sin(angle) + (point.y - structure.y) * Math.cos(angle),
      });
      for (const part of built.parts) {
        Object.assign(part, rotate(part), { w: part.d, d: part.w });
        if (part.vertices) part.vertices = part.vertices.map(rotate);
      }
    }
    for (const part of built.parts) {
      if (
        part.structureId.startsWith('cave') &&
        (part.role === 'wall' || part.role === 'roof' || part.role === 'merlon')
      ) {
        part.appearance = part.role === 'roof' ? 'cave-roof' : 'cave-wall';
        if (part.role === 'roof') delete part.vertices;
      }
      if (part.structureId === 'gate-vault') {
        part.appearance = 'forest-vault';
        delete part.vertices;
      }
    }
    layout.parts.push(...built.parts);
    layout.colliders.push(...built.colliders);
    layout.covers.push(...built.covers);
  }

  function addVolume(id, role, vertices, appearance, collidable, extras = {}) {
    const xs = vertices.map((p) => p.x),
      ys = vertices.map((p) => p.y),
      zs = vertices.map((p) => p.z);
    const minX = Math.min(...xs),
      maxX = Math.max(...xs),
      minY = Math.min(...ys),
      maxY = Math.max(...ys);
    const part = {
      structureId: id,
      role,
      vertices,
      appearance,
      x: (minX + maxX) / 2,
      y: (minY + maxY) / 2,
      w: maxX - minX,
      d: maxY - minY,
      z0: Math.min(...zs),
      z1: Math.max(...zs),
      ...extras,
    };
    layout.parts.push(part);
    if (collidable) layout.colliders.push(part);
  }

  for (const tree of level.trees) {
    const trunkTop = { x: tree.x + 0.18, y: tree.y + 0.12, z: tree.height * 0.61 };
    addVolume(tree.id, 'trunk', branchVertices({ x: tree.x, y: tree.y, z: 0 }, trunkTop, 0.48, 0.27), 'bark', true, {
      seed: tree.seed,
    });
    for (let index = 0; index < 4; index++) {
      const angle = (index * Math.PI) / 2 + tree.seed;
      const branchEnd = {
        x: tree.x + Math.cos(angle) * tree.radius * 0.53,
        y: tree.y + Math.sin(angle) * tree.radius * 0.53,
        z: tree.height * 0.83,
      };
      addVolume(
        tree.id,
        'branch',
        branchVertices({ ...trunkTop, z: tree.height * 0.48 }, branchEnd, 0.2, 0.09),
        'bark',
        false,
        { seed: tree.seed + index },
      );
    }
    for (let index = 0; index < 7; index++) {
      const angle = (index / 6) * Math.PI * 2 + tree.seed;
      const ring = index === 6 ? 0 : tree.radius * 0.43;
      const center = {
        x: tree.x + Math.cos(angle) * ring,
        y: tree.y + Math.sin(angle) * ring,
        z: tree.height * (index === 6 ? 0.94 : 0.78),
      };
      const radii = { x: tree.radius * 0.67, y: tree.radius * 0.65, z: tree.radius * 0.48 };
      addVolume(tree.id, 'canopy', ellipsoidVertices(center, radii, tree.seed + index), 'foliage', false, {
        seed: tree.seed + index,
      });
    }
  }
  for (const rock of level.rocks) {
    addVolume(
      rock.id,
      'rock',
      ellipsoidVertices({ x: rock.x, y: rock.y, z: rock.z }, { x: rock.rx, y: rock.ry, z: rock.rz }, rock.seed),
      'rock',
      !rock.floating,
      { seed: rock.seed, cutaway: Boolean(rock.cutaway) },
    );
  }
  return layout;
}
