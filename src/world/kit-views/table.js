import { CASTLE as C } from '../../config.js';

export const types = ['table', 'round-table'];

export function build(s, ctx) {
  const { kit, chair, flowers } = ctx;
  const round = s.type === 'round-table';
  const w = s.w ?? s.radius * 2;
  const d = s.d ?? s.radius * 2;
  if (round) kit.place('cylinder', C.woodLight, [s.x, s.h - 0.1, s.y], [s.radius, 0.2, s.radius]);
  else
    for (let index = 0; index < 5; index++)
      kit.box(s.x, s.h - 0.09, s.y + ((index - 2) * d) / 5, w, 0.18, d / 5 - 0.025, index % 2 ? C.wood : C.woodLight);
  for (const dx of [-w * 0.34, w * 0.34])
    for (const dy of [-d * 0.3, d * 0.3]) kit.box(s.x + dx, s.h / 2, s.y + dy, 0.18, s.h, 0.18, C.wood);
  kit.box(s.x, s.h + 0.025, s.y, w * 0.85, 0.035, 0.56, C.cloth);
  for (const sign of [-1, 1]) {
    kit.box(s.x + sign * w * 0.43, s.h - 0.3, s.y, 0.035, 0.66, 0.56, C.cloth);
    kit.box(s.x + sign * w * 0.43, s.h - 0.57, s.y, 0.06, 0.055, 0.6, C.gold);
  }
  if (round) {
    chair(s.x - 2.2, s.y, Math.PI / 2);
    chair(s.x + 2.2, s.y, -Math.PI / 2);
  } else {
    for (const sign of [-1, 1]) {
      kit.box(s.x, 0.75, s.y + sign * 1.65, w + 0.2, 0.18, 0.65, C.wood);
      for (const dx of [-1.5, 1.5]) kit.box(s.x + dx, 0.37, s.y + sign * 1.65, 0.18, 0.74, 0.5, C.wood);
    }
    kit.place('cylinder', C.cream, [s.x + 1.3, s.h + 0.04, s.y + 0.2], [0.35, 0.06, 0.35]);
    kit.place('cylinder', 0x9a6a77, [s.x + 0.5, s.h + 0.35, s.y], [0.25, 0.65, 0.25]);
    flowers(s.x + 0.5, s.y, s.h + 0.6, 0.8, 0.7, 1, 6);
  }
}
