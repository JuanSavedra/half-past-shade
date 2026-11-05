import { CASTLE as C, KIT_DEFAULTS, KIT_VIEW as V } from '../../config.js';

export const types = ['well'];

/** Polygonal stone rim matching the occluder silhouette, a recessed water disk and a trim cap. */
export function build(s, ctx) {
  const { kit, tint } = ctx;
  const sides = KIT_DEFAULTS.well.sides;
  const step = (Math.PI * 2) / sides;
  const rim = ctx.compiled.parts.find((part) => part.structureId === s.id && part.role === 'well-rim');
  if (!rim) return;
  const radius = rim.w / 2;
  const height = rim.z1 - rim.z0;
  const thickness = Math.min(V.wellWallThickness, radius * 0.5);
  const apothem = radius * Math.cos(step / 2);
  const chord = 2 * radius * Math.sin(step / 2);
  for (let index = 0; index < sides; index++) {
    const angle = (index + 0.5) * step;
    const facing = [0, -angle + Math.PI / 2, 0];
    const x = rim.x + Math.cos(angle) * (apothem - thickness / 2);
    const y = rim.y + Math.sin(angle) * (apothem - thickness / 2);
    kit.place('box', tint(), [x, height / 2, y], [chord, height, thickness], facing);
    kit.place('box', C.trim, [x, height + 0.04, y], [chord + 0.04, 0.08, thickness + 0.06], facing);
  }
  const inner = apothem - thickness + 0.02;
  const water = Math.max(0.05, height - V.wellWaterDepth);
  kit.place('cylinder', V.wellShaft, [rim.x, water / 2 - 0.01, rim.y], [inner, water - 0.02, inner]);
  kit.place('cylinder', V.wellWater, [rim.x, water, rim.y], [inner, 0.02, inner]);
}
