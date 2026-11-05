import { CASTLE as C } from '../../config.js';

export const types = ['barrel'];

export function build(s, ctx) {
  const { kit } = ctx;
  kit.place('cylinder', C.woodLight, [s.x, s.h / 2, s.y], [s.radius * 0.89, s.h, s.radius * 0.89]);
  for (let index = 0; index < 12; index++) {
    const angle = (index / 12) * Math.PI * 2;
    kit.place(
      'box',
      index % 3 === 0 ? C.wood : C.woodLight,
      [s.x + Math.cos(angle) * s.radius * 0.83, s.h / 2, s.y + Math.sin(angle) * s.radius * 0.83],
      [s.radius * 0.36, s.h * 0.94, 0.16],
      [0, -angle + Math.PI / 2, 0],
    );
  }
  for (const fraction of [0.12, 0.5, 0.87])
    kit.place('cylinder', C.metal, [s.x, s.h * fraction, s.y], [s.radius * 1.01, 0.1, s.radius * 1.01]);
  kit.place('cylinder', C.wood, [s.x, s.h + 0.015, s.y], [s.radius * 0.88, 0.045, s.radius * 0.88]);
}
