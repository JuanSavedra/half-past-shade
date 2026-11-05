import { CASTLE as C, KIT_VIEW as V } from '../../config.js';
import { variation } from '../castle-kit.js';
import { createPartFrame, partsOf } from '../part-frame.js';

export const types = ['trellis'];

/** Wooden slats and posts with a few vine leaves resting on the slats (inside the occluder band). */
export function build(s, ctx) {
  const { kit } = ctx;
  let slatIndex = 0;
  for (const part of partsOf(ctx, s)) {
    const frame = createPartFrame(kit, part);
    const height = part.z1 - part.z0;
    const middle = (part.z0 + part.z1) / 2;
    if (part.role === 'post') {
      frame.box(0, middle, 0, part.w, height, part.d, C.wood);
      continue;
    }
    if (part.role !== 'trellis-slat') continue;
    frame.box(0, middle, 0, part.w, height, part.d, slatIndex % 2 ? C.wood : C.woodLight);
    const alongX = part.w >= part.d;
    const length = alongX ? part.w : part.d;
    const leaves = Math.floor(length / V.trellisLeafSpacing);
    for (let index = 0; index < leaves; index++) {
      const seed = index * 13 + slatIndex * 71;
      if (variation(seed) < 0.45) continue;
      const along = -length / 2 + (index + 0.5) * (length / leaves);
      const across = (variation(seed + 1) - 0.5) * (alongX ? part.d : part.w) * 0.6;
      const [x, y] = frame.toWorld(alongX ? along : across, alongX ? across : along);
      kit.place(
        'leaf',
        C.leaves[(index + slatIndex) % C.leaves.length],
        [x, part.z1 + 0.05, y],
        [0.2, 0.05, 0.13],
        [0, variation(seed + 2) * Math.PI * 2, 0],
      );
    }
    slatIndex++;
  }
}
