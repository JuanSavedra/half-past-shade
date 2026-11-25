import { MURAL as M } from '../config.js';
import { variation } from './castle-kit.js';

/**
 * Wall paintings from level `murals` data, modeled in code as thin faceted pieces on a pale slab that faces +y.
 * Presentation only: murals never reach compileLevel, so they cast no shadow and never collide.
 * @param {ReturnType<typeof import('./castle-kit.js').createCastleKit>} kit
 * @param {{ x: number, y: number, z: number, w: number, h: number, motif: string }[]} murals
 */
export function drawMurals(kit, murals = []) {
  for (const [index, mural] of murals.entries()) {
    if (mural.motif === 'shadow-and-sun') shadowAndSun(kit, mural, index);
  }
}

/** The ancestral drawing: a little shadow holding hands with a little sun, under a row of ochre dots. */
function shadowAndSun(kit, { x, y, z, w, h }, seed) {
  // Front faces of the layers, stepped toward the viewer so they never z-fight.
  const slab = y + 0.03;
  const paint = slab + 0.05;
  const detail = paint + 0.03;
  // Uneven pale slab: a few overlapping stones rather than one clean rectangle.
  for (let index = 0; index < 5; index++) {
    const jitterX = (variation(seed * 11 + index) - 0.5) * w * 0.12;
    const jitterZ = (variation(seed * 17 + index) - 0.5) * h * 0.12;
    const sx = w * (index === 0 ? 1 : 0.55 + variation(seed + index * 3) * 0.2);
    const sz = h * (index === 0 ? 1 : 0.55 + variation(seed + index * 5) * 0.2);
    const cx = x + (index === 0 ? 0 : ((index % 2) - 0.5) * w * 0.4 + jitterX);
    const cz = z + (index === 0 ? 0 : (index < 3 ? 0.22 : -0.22) * h + jitterZ);
    kit.box(cx, cz, slab - 0.02 * index, sx, sz, 0.06, M.slab[index % M.slab.length]);
  }
  const u = Math.min(w / 4, h / 2.4);
  const ground = z - h / 2 + h * 0.18;
  // Shadow: a rounded body with a head, two pale eyes, and stubby feet.
  const sx = x - u * 0.85;
  kit.place('leaf', M.shadow, [sx, ground + u * 0.62, paint], [u * 0.48, u * 0.6, 0.03]);
  kit.place('leaf', M.shadow, [sx, ground + u * 1.32, paint], [u * 0.36, u * 0.34, 0.03]);
  for (const side of [-1, 1]) {
    kit.place('leaf', M.eye, [sx + side * u * 0.13, ground + u * 1.36, detail], [u * 0.06, u * 0.08, 0.02]);
    kit.box(sx + side * u * 0.22, ground + u * 0.05, paint, u * 0.2, u * 0.1, 0.03, M.shadow);
  }
  // Sun: an ochre disc with eight rays, a smile, and short legs.
  const ux = x + u * 0.95;
  const uz = ground + u * 0.95;
  kit.place('cylinder', M.sun, [ux, uz, paint], [u * 0.42, 0.04, u * 0.42], [Math.PI / 2, 0, 0]);
  for (let ray = 0; ray < 8; ray++) {
    const angle = (ray / 8) * Math.PI * 2 + 0.2;
    // Each ray points away from the disc center.
    kit.place(
      'box',
      M.ray,
      [ux + Math.cos(angle) * u * 0.62, uz + Math.sin(angle) * u * 0.62, paint],
      [u * 0.07, u * 0.22, 0.03],
      [0, 0, angle - Math.PI / 2],
    );
  }
  for (const side of [-1, 1]) {
    kit.place('leaf', M.ink, [ux + side * u * 0.14, uz + u * 0.1, detail], [u * 0.05, u * 0.06, 0.02]);
    kit.segment([ux + side * u * 0.12, uz - u * 0.6, paint], [ux + side * u * 0.16, ground, paint], u * 0.05, M.ray);
  }
  kit.segment([ux - u * 0.12, uz - u * 0.14, detail], [ux + u * 0.12, uz - u * 0.14, detail], u * 0.03, M.ink);
  // Joined hands: one arm from each figure meeting at a single dot between them.
  const hand = [x + u * 0.05, ground + u * 0.72, paint];
  kit.segment([sx + u * 0.4, ground + u * 0.68, paint], hand, u * 0.06, M.shadow);
  kit.segment([ux - u * 0.38, uz - u * 0.12, paint], hand, u * 0.06, M.ray);
  kit.place('leaf', M.sun, [hand[0], hand[1], detail], [u * 0.1, u * 0.1, 0.02]);
  // Ground line and the ochre dots of an old wall painting.
  kit.box(x, ground - u * 0.04, paint, u * 3.1, u * 0.05, 0.02, M.ink);
  for (let dot = 0; dot < 7; dot++) {
    const dx = x + (dot - 3) * u * 0.42;
    const dz = z + h / 2 - h * 0.12 - variation(seed + dot) * h * 0.05;
    kit.place('leaf', dot % 2 ? M.ray : M.ochre, [dx, dz, paint], [u * 0.07, u * 0.07, 0.02]);
  }
}
