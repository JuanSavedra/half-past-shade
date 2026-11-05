import { CASTLE as C, KIT_VIEW as V } from '../../config.js';
import { createPartFrame, partsOf } from '../part-frame.js';

export const types = ['market-roof'];

/** Flat plank slab (fades through the cover cutaway) on wooden posts. */
export function build(s, ctx) {
  for (const part of partsOf(ctx, s)) {
    const frame = createPartFrame(ctx.kit, part);
    const height = part.z1 - part.z0;
    const middle = (part.z0 + part.z1) / 2;
    if (part.role === 'market-roof') {
      const key = `cover:${s.id}`;
      const alongX = part.w >= part.d;
      const across = alongX ? part.d : part.w;
      const length = alongX ? part.w : part.d;
      const count = Math.max(1, Math.round(across / V.plankWidth));
      const plank = across / count;
      for (let index = 0; index < count; index++) {
        const offset = -across / 2 + (index + 0.5) * plank;
        const tint = index % 2 ? C.wood : C.woodLight;
        const lip = index === 0 || index === count - 1 ? 0.06 : 0;
        if (alongX) frame.box(0, middle, offset, length + 0.1, height + lip, plank - 0.03, tint, key);
        else frame.box(offset, middle, 0, plank - 0.03, height + lip, length + 0.1, tint, key);
      }
    } else if (part.role === 'post') {
      frame.box(0, middle, 0, part.w * 0.8, height, part.d * 0.8, C.wood);
      frame.box(0, part.z1 - 0.12, 0, part.w, 0.24, part.d, C.woodLight);
    }
  }
}
