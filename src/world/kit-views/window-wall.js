import * as THREE from 'three';
import { WINDOW_VIEW as V } from '../../config.js';
import { openingBox, wallAxis } from '../../level/kit/window-wall.js';
import { windowSides } from '../window-sides.js';

export const types = ['window-wall'];

/**
 * Light stone lining inside each opening's reveal (jambs, head and sill board), across the whole thickness and inside
 * the wall footprint, and a clear glazed pane near the face away from the shutter leaves (the indoor face unless they fold indoors): the opening is a glazed window, which is why light
 * passes through it while the creature cannot (one collider covers the whole wall). The pane is presentation only
 * and transparent to the analytical light, exactly like the opening it fills. The piers, sills and lintels are drawn
 * by the castle model from their masonry/trim appearance.
 */
export function build(s, ctx) {
  const { kit } = ctx;
  const key = ctx.occluderKey(s.id);
  const t = V.frameThickness;
  const alongX = wallAxis(s) === 'x';
  const panes = [];
  s.openings.forEach((opening, index) => {
    const box = openingBox(s, index);
    const length = alongX ? box.w : box.d;
    const height = box.z1 - box.z0;
    /** Lining box at along-axis offset `u` from the opening center, `size` long, from z0 to z1. */
    const line = (u, size, z0, z1) =>
      kit.box(
        box.x + (alongX ? u : 0),
        (z0 + z1) / 2,
        box.y + (alongX ? 0 : u),
        alongX ? size : box.w,
        z1 - z0,
        alongX ? box.d : size,
        V.frameColor,
        key,
      );
    if (length <= 2 * t || height <= 2 * t) return;
    for (const side of [-1, 1]) line(side * (length / 2 - t / 2), t, box.z0, box.z1);
    if (box.z0 > 0) line(0, length - 2 * t, box.z0, box.z0 + t);
    if (box.z1 < s.h) line(0, length - 2 * t, box.z1 - t, box.z1);
    // The pane sits near the face opposite a shutter's hinged leaves (the indoor face unless the leaves fold indoors),
    // so a swinging leaf never meets the glass.
    const sides = windowSides(ctx.level, s, index, V.shutterThickness);
    panes.push({ box, alongX, length, height, n: -(sides.fold ?? sides.outdoor) });
  });
  if (panes.length === 0) return;
  const group = new THREE.Group();
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const glass = new THREE.MeshStandardMaterial({
    color: V.glassColor,
    transparent: true,
    opacity: V.glassOpacity,
    roughness: 0.15,
    metalness: 0.1,
    depthWrite: false,
  });
  const lead = new THREE.MeshStandardMaterial({ color: V.leadColor, flatShading: true, roughness: 0.6 });
  const half = (alongX ? s.d : s.w) / 2;
  for (const pane of panes) {
    // Normal offset from the wall's center plane toward the indoor face, clear of a closed shutter's leaves.
    const n = pane.n * (half - V.glassInset);
    const add = (mat, u, size, z0, z1, depth) => {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.scale.set(pane.alongX ? size : depth, z1 - z0, pane.alongX ? depth : size);
      mesh.position.set(pane.box.x + (pane.alongX ? u : n), (z0 + z1) / 2, pane.box.y + (pane.alongX ? n : u));
      group.add(mesh);
    };
    add(glass, 0, pane.length - 2 * t, pane.box.z0 + t, pane.box.z1 - t, V.glassThickness);
    // A slim lead frame around the pane and one transom; thinner than any creature, so it casts no gameplay shade.
    const z0 = pane.box.z0 + t;
    const z1 = pane.box.z1 - t;
    const inner = pane.length / 2 - t;
    for (const side of [-1, 1])
      add(lead, side * (inner - V.leadWidth / 2), V.leadWidth, z0, z1, V.glassThickness + 0.02);
    for (const z of [z0 + V.leadWidth / 2, (z0 + z1) / 2, z1 - V.leadWidth / 2])
      add(lead, 0, 2 * inner, z - V.leadWidth / 2, z + V.leadWidth / 2, V.glassThickness + 0.02);
  }
  ctx.root.add(group);
  return {
    dispose() {
      geometry.dispose();
      glass.dispose();
      lead.dispose();
      group.removeFromParent();
    },
  };
}
