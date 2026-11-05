import { describe, expect, it } from 'vitest';
import { PLAYER, SIM } from '../src/config.js';
import { createLevelWorld } from '../src/world/level.js';
import { clockHour, getClockMaxStep } from '../src/time/clock.js';
import { createSession, stepSession } from '../src/game/session.js';
import { isPointInShadow } from '../src/shadow/query.js';
import { moveCircle } from '../src/player/collision.js';
import level from '../levels/01-forest-entrance.json';

const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false };
const shift = { ...idle, movement: { x: 1, y: 0, timeMode: true }, timeDirection: 1 };
const rewind = { ...shift, timeDirection: -1 };
const forestWorld = () => createLevelWorld(level);

describe('forest entrance mechanics', () => {
  it('starts inside a roofed, collision-free cave and remains safe throughout its whole time window', () => {
    const world = forestWorld();
    let session = createSession(world);
    expect(
      world.parts.some(
        (part) =>
          part.role === 'roof' &&
          Math.abs(session.player.x - part.x) < part.w / 2 &&
          Math.abs(session.player.y - part.y) < part.d / 2,
      ),
    ).toBe(true);
    for (const collider of world.colliders) {
      const dx = Math.max(0, Math.abs(session.player.x - collider.x) - collider.w / 2);
      const dy = Math.max(0, Math.abs(session.player.y - collider.y) - collider.d / 2);
      expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(PLAYER.radius);
    }
    const maxStep = getClockMaxStep(world.time);
    for (const [input, bound] of [
      [shift, 'max'],
      [rewind, 'min'],
    ]) {
      let reached = null;
      for (let frame = 0; frame <= maxStep + 1 && !reached; frame++) {
        const result = stepSession(session, input, SIM.stepSeconds, world);
        session = result.session;
        reached = result.events.find((event) => event.type === 'timeLimitReached')?.edge ?? null;
        expect(session.phase, `hour ${clockHour(session.clock, world.time)}`).toBe('alive');
      }
      expect(reached).toBe(bound);
      expect(session.clock.step).toBe(bound === 'max' ? maxStep : 0);
      expect(clockHour(session.clock, world.time)).toBe(bound === 'max' ? world.time.max : world.time.min);
    }
    expect(maxStep).toBe(690);
  });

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

  it('provides a complete daylight shadow route from the cave to the gate with the central oak', () => {
    const world = forestWorld();
    let session = createSession(world);
    expect(clockHour(session.clock, world.time)).toBe(world.time.min);
    expect(session.sun.isDaytime).toBe(true);
    expect(session.phase).toBe('alive');
    const shadows = session.shadows;
    const spacing = 0.3;
    const bounds = level.bounds;
    const width = Math.floor((bounds.maxX - bounds.minX - PLAYER.radius * 2) / spacing) + 1;
    const height = Math.floor((bounds.maxY - bounds.minY - PLAYER.radius * 2) / spacing) + 1;
    const point = (x, y) => ({
      x: bounds.minX + PLAYER.radius + x * spacing,
      y: bounds.minY + PLAYER.radius + y * spacing,
    });
    const open = (p) =>
      [
        [0, 0],
        [0.04, 0],
        [-0.04, 0],
        [0, 0.04],
        [0, -0.04],
      ].every(([dx, dy]) => isPointInShadow({ x: p.x + dx, y: p.y + dy }, shadows)) &&
      world.colliders.every(
        (c) =>
          Math.hypot(Math.max(0, Math.abs(p.x - c.x) - c.w / 2), Math.max(0, Math.abs(p.y - c.y) - c.d / 2)) >=
          PLAYER.radius + 0.001,
      );
    const sx = Math.round((level.start.x - bounds.minX - PLAYER.radius) / spacing);
    const sy = Math.round((level.start.y - bounds.minY - PLAYER.radius) / spacing);
    const queue = [[sx, sy]],
      parents = new Map([[`${sx},${sy}`, null]]);
    let destination;
    for (let head = 0; head < queue.length; head++) {
      const [x, y] = queue[head],
        p = point(x, y);
      if (Math.abs(p.x - level.exit.x) <= level.exit.w / 2 && Math.abs(p.y - level.exit.y) <= level.exit.d / 2) {
        destination = [x, y];
        break;
      }
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx,
          ny = y + dy,
          key = `${nx},${ny}`;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height || parents.has(key)) continue;
        const neighbor = point(nx, ny);
        if (
          !Array.from({ length: 8 }, (_, index) => (index + 1) / 8).every((t) =>
            open({ x: p.x + (neighbor.x - p.x) * t, y: p.y + (neighbor.y - p.y) * t }),
          )
        )
          continue;
        parents.set(key, [x, y]);
        queue.push([nx, ny]);
      }
    }
    expect(destination).toBeDefined();
    const route = [];
    for (let node = destination; node; node = parents.get(node.join(','))) route.push(point(...node));
    route.reverse();
    for (const target of route) {
      for (let frame = 0; frame < 12 && session.phase === 'alive'; frame++) {
        const dx = target.x - session.player.x,
          dy = target.y - session.player.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 1e-7) break;
        session = stepSession(
          session,
          { ...idle, movement: { x: dx, y: dy, timeMode: false } },
          Math.min(0.025, distance / PLAYER.speed),
          world,
        ).session;
        expect(
          session.phase,
          JSON.stringify({ position: session.player, target, hour: clockHour(session.clock, world.time) }),
        ).not.toBe('dying');
      }
      if (session.phase === 'complete') break;
      expect(Math.hypot(session.player.x - target.x, session.player.y - target.y)).toBeLessThan(1e-5);
    }
    expect(session.phase).toBe('complete');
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
