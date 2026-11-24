// @ts-check
import { ellipsoidVertices, branchVertices } from './natural-geometry.js';

/** @import { Part, Point3, Tree, Rock, Bush, PieceCheck } from '../types.js' */

/** Keys accepted on trees, rocks, and bushes besides id. */
export const TREE_KEYS = ['x', 'y', 'height', 'radius', 'seed'];
export const ROCK_KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 'seed', 'floating', 'cutaway', 'appearance'];
export const BUSH_KEYS = ['x', 'y', 'rx', 'ry', 'h', 'seed'];
export const ROCK_APPEARANCES = Object.freeze(['cave']);

/** @param {Tree} _tree @param {PieceCheck} check */
export function validateTree(_tree, check) {
  check.number('x');
  check.number('y');
  check.number('height', { gt: 0 });
  check.number('radius', { gt: 0 });
  check.number('seed');
}

/** @param {Rock} _rock @param {PieceCheck} check */
export function validateRock(_rock, check) {
  check.number('x');
  check.number('y');
  check.number('z', { gte: 0 });
  check.number('rx', { gt: 0 });
  check.number('ry', { gt: 0 });
  check.number('rz', { gt: 0 });
  check.number('seed');
  check.boolean('floating', { optional: true });
  check.boolean('cutaway', { optional: true });
  check.oneOf('appearance', ROCK_APPEARANCES, { optional: true });
}

/** @param {Bush} _bush @param {PieceCheck} check */
export function validateBush(_bush, check) {
  check.number('x');
  check.number('y');
  check.number('rx', { gt: 0 });
  check.number('ry', { gt: 0 });
  check.number('h', { gt: 0 });
  check.number('seed');
}

/**
 * @param {{ parts: Part[], colliders: Part[] }} out
 * @param {string} id @param {string} role @param {Point3[]} vertices @param {string} appearance
 * @param {boolean} collidable
 * @param {Partial<Part>} [extras]
 */
function addVolume(out, id, role, vertices, appearance, collidable, extras = {}) {
  const xs = vertices.map((p) => p.x),
    ys = vertices.map((p) => p.y),
    zs = vertices.map((p) => p.z);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minY = Math.min(...ys),
    maxY = Math.max(...ys);
  /** @type {Part} */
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
  out.parts.push(part);
  if (collidable) out.colliders.push(part);
}

/**
 * Trunks collide; branches and canopies are passable occluders.
 * @param {Tree[]} trees @param {{ parts: Part[], colliders: Part[] }} out
 */
export function compileTrees(trees, out) {
  for (const tree of trees) {
    const trunkTop = { x: tree.x + 0.18, y: tree.y + 0.12, z: tree.height * 0.61 };
    addVolume(
      out,
      tree.id,
      'trunk',
      branchVertices({ x: tree.x, y: tree.y, z: 0 }, trunkTop, 0.48, 0.27),
      'bark',
      true,
      { seed: tree.seed },
    );
    for (let index = 0; index < 4; index++) {
      const angle = (index * Math.PI) / 2 + tree.seed;
      const branchEnd = {
        x: tree.x + Math.cos(angle) * tree.radius * 0.53,
        y: tree.y + Math.sin(angle) * tree.radius * 0.53,
        z: tree.height * 0.83,
      };
      addVolume(
        out,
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
      addVolume(out, tree.id, 'canopy', ellipsoidVertices(center, radii, tree.seed + index), 'foliage', false, {
        seed: tree.seed + index,
      });
    }
  }
}

/**
 * Grounded rocks collide; floating rocks only cast shadows.
 * @param {Rock[]} rocks @param {{ parts: Part[], colliders: Part[] }} out
 */
export function compileRocks(rocks, out) {
  for (const rock of rocks) {
    addVolume(
      out,
      rock.id,
      'rock',
      ellipsoidVertices({ x: rock.x, y: rock.y, z: rock.z }, { x: rock.rx, y: rock.ry, z: rock.rz }, rock.seed),
      'rock',
      !rock.floating,
      { seed: rock.seed, cutaway: Boolean(rock.cutaway) },
    );
  }
}

/**
 * A bush is one dense grounded foliage volume: it blocks its footprint and casts a real shadow.
 * @param {Bush[]} bushes @param {{ parts: Part[], colliders: Part[] }} out
 */
export function compileBushes(bushes, out) {
  for (const bush of bushes) {
    const faceted = ellipsoidVertices(
      { x: bush.x, y: bush.y, z: bush.h / 2 },
      { x: bush.rx, y: bush.ry, z: bush.h / 2 },
      bush.seed,
    );
    // Faceting can lift the lowest vertex, so the volume is settled onto the ground.
    const lift = Math.min(...faceted.map((vertex) => vertex.z));
    const vertices = faceted.map((vertex) => ({ ...vertex, z: vertex.z - lift }));
    addVolume(out, bush.id, 'bush', vertices, 'foliage', true, { seed: bush.seed });
  }
}
