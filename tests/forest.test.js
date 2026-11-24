import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config.js';
import { createWorld } from '../src/level/world.js';
import { moveCircle } from '../src/player/collision.js';
import level from './fixtures/levels/02-forest-entrance.json';

const forestWorld = () => createWorld(level);

describe('forest entrance mechanics', () => {
  it('blocks tree trunks while keeping elevated canopies out of the movement colliders', () => {
    const world = forestWorld();
    expect(world.parts.some((part) => part.role === 'canopy' && part.z0 > 0)).toBe(true);
    expect(world.colliders.some((part) => part.role === 'canopy')).toBe(false);
    const trunk = world.colliders.find((part) => part.role === 'trunk');
    const result = moveCircle({ x: trunk.x - 2, y: trunk.y }, { x: 4, y: 0 }, [trunk], PLAYER.radius);
    expect(result.x).toBeLessThan(trunk.x - trunk.w / 2);
  });

  it('keeps the castle gate opening clear between its solid piers', () => {
    const world = forestWorld();
    const arch = level.structures.find((part) => part.id === 'castle-path-arch');
    const piers = world.colliders.filter((part) => part.structureId === 'castle-path-arch');
    expect(moveCircle({ x: arch.x, y: arch.y + 3 }, { x: 0, y: -6 }, piers, PLAYER.radius).y).toBe(arch.y - 3);
    const pier = piers.find((part) => part.role === 'pier');
    expect(moveCircle({ x: pier.x, y: arch.y + 3 }, { x: 0, y: -6 }, piers, PLAYER.radius).y).toBeGreaterThan(arch.y);
  });

  it('prevents entering the castle around the sides or rear when the gate opening is blocked', () => {
    const world = forestWorld();
    const arch = level.structures.find((part) => part.id === 'castle-path-arch');
    const colliders = [...world.colliders, { x: arch.x, y: arch.y, w: arch.radius * 2, d: arch.d }];
    const interior = { x: arch.x, y: arch.y - arch.d / 2 - PLAYER.radius * 3 };
    const spacing = 0.5;
    const queue = [level.start];
    const visited = new Set(['0,0']);
    let reachedInterior = false;
    for (let head = 0; head < queue.length; head++) {
      const position = queue[head];
      if (Math.hypot(position.x - interior.x, position.y - interior.y) < spacing) {
        reachedInterior = true;
        break;
      }
      for (const [x, y] of [
        [spacing, 0],
        [-spacing, 0],
        [0, spacing],
        [0, -spacing],
      ]) {
        const target = { x: position.x + x, y: position.y + y };
        if (
          target.x < level.bounds.minX + PLAYER.radius ||
          target.x > level.bounds.maxX - PLAYER.radius ||
          target.y < level.bounds.minY + PLAYER.radius ||
          target.y > level.bounds.maxY - PLAYER.radius
        )
          continue;
        const key = `${Math.round((target.x - level.start.x) / spacing)},${Math.round((target.y - level.start.y) / spacing)}`;
        if (visited.has(key)) continue;
        const moved = moveCircle(position, { x, y }, colliders, PLAYER.radius);
        if (Math.hypot(moved.x - target.x, moved.y - target.y) > 1e-7) continue;
        visited.add(key);
        queue.push(target);
      }
    }
    expect(reachedInterior).toBe(false);
  });
});
