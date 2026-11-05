import * as THREE from 'three';

const euler = new THREE.Euler();
const quaternion = new THREE.Quaternion();

/**
 * Drawing frame for one compiled part: offsets are given along the part's own axes and turned by `angle`
 * (its yaw by default) around (part.x, part.y). Map (x, y) becomes Three.js (x, z), so the mesh turns by -angle.
 */
export function createPartFrame(kit, part, angle = part.yaw ?? 0) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const toWorld = (lx, ly) =>
    angle === 0 ? [part.x + lx, part.y + ly] : [part.x + lx * cos - ly * sin, part.y + lx * sin + ly * cos];
  return {
    angle,
    toWorld,
    /** Box centered at local (lx, ly) and height z; `tilt` turns it about its local x axis first. */
    box(lx, z, ly, w, h, d, tint, key = 'stone', tilt = 0) {
      const [x, y] = toWorld(lx, ly);
      if (angle === 0) {
        kit.place('box', tint, [x, z, y], [w, h, d], [tilt, 0, 0], key);
        return;
      }
      quaternion.setFromEuler(euler.set(tilt, -angle, 0, 'YXZ'));
      kit.place('box', tint, [x, z, y], [w, h, d], [0, 0, 0], key, quaternion);
    },
  };
}

/** Parts of one structure, in compile order. */
export function partsOf(ctx, structure) {
  return ctx.compiled.parts.filter((part) => part.structureId === structure.id);
}
