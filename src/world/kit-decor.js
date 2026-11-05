import { CASTLE as C } from '../config.js';
import { variation } from './castle-kit.js';

/**
 * Flower clumps and chairs shared by castle props, drawn into the given castle kit.
 * @param {ReturnType<typeof import('./castle-kit.js').createCastleKit>} kit
 */
export function createKitDecor(kit) {
  function flowers(x, y, z, width, depth, flowerIndex, seed) {
    for (let index = 0; index < 28; index++) {
      const angle = index * 2.399963;
      const radius = Math.sqrt(variation(index + seed));
      const px = x + Math.cos(angle) * width * 0.52 * radius;
      const py = y + Math.sin(angle) * depth * 0.6 * radius;
      const h = z + 0.25 + variation(index * 3 + seed) * 0.6;
      kit.place('leaf', C.leaves[index % C.leaves.length], [px, h, py], [0.38, 0.15, 0.25], [angle * 0.25, angle, 0.6]);
      if (index % 2 === 0) {
        for (let petal = 0; petal < 5; petal++) {
          const a = (petal / 5) * Math.PI * 2;
          kit.place(
            'bloom',
            C.flowers[(flowerIndex + (index % 3)) % C.flowers.length],
            [px + Math.cos(a) * 0.12, h + 0.2, py + Math.sin(a) * 0.12],
            [0.17, 0.12, 0.17],
          );
        }
        kit.place('bloom', C.cream, [px, h + 0.27, py], [0.065, 0.07, 0.065]);
      }
    }
  }

  function chair(x, y, rotation) {
    const c = Math.cos(rotation);
    const s = Math.sin(rotation);
    const box = (dx, h, dy, w, height, d, color) =>
      kit.place('box', color, [x + dx * c + dy * s, h, y + dy * c - dx * s], [w, height, d], [0, rotation, 0]);
    box(0, 0.75, 0, 0.95, 0.15, 0.9, C.wood);
    for (const dx of [-0.34, 0.34]) for (const dy of [-0.3, 0.3]) box(dx, 0.35, dy, 0.13, 0.7, 0.13, C.wood);
    for (const dx of [-0.38, 0.38]) box(dx, 1.3, -0.38, 0.15, 1.4, 0.15, C.wood);
    for (const h of [1.1, 1.75]) box(0, h, -0.38, 0.9, 0.18, 0.12, C.woodLight);
  }

  return { flowers, chair };
}
