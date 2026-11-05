import { CASTLE as C } from '../../config.js';

export const types = ['planter'];

export function build(s, ctx) {
  const { kit, masonry, flowers } = ctx;
  masonry({ ...s, z0: 0, z1: s.h });
  kit.box(s.x, s.h, s.y, s.w + 0.2, 0.18, s.d + 0.2, C.trim);
  kit.box(s.x, s.h + 0.1, s.y, s.w * 0.88, 0.06, s.d * 0.8, 0x594c3b);
  flowers(s.x, s.y, s.h, s.w, s.d, s.flowerColor, s.x * 7);
}
