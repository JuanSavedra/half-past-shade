// Lamp posts and heads drawn from the compiled lamps. Presentation only: each frame reads session.lamps and switches
// the head between lit (warm, brighter, emissive) and unlit (dark glass) without creating or disposing meshes.
import * as THREE from 'three';
import { LAMP, LAMP_VIEW } from '../config.js';

/**
 * @param {readonly import('../types.js').Lamp[]} lamps
 * @returns {{ root: THREE.Group, update(frame: { session: import('../types.js').Session }): void } | null}
 */
export function createLampViews(lamps) {
  if (lamps.length === 0) return null;
  const root = new THREE.Group();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cone = new THREE.ConeGeometry(1, 1, 4);
  const iron = new THREE.MeshStandardMaterial({ color: LAMP_VIEW.postColor, flatShading: true, roughness: 0.6 });
  const litColor = new THREE.Color(LAMP_VIEW.litColor);
  const unlitColor = new THREE.Color(LAMP_VIEW.unlitColor);
  const black = new THREE.Color(0x000000);
  const emissive = new THREE.Color(LAMP_VIEW.emissiveColor);
  const size = LAMP_VIEW.headSize;
  /** @param {THREE.BufferGeometry} geometry @param {THREE.Material} material @param {number[]} position @param {number[]} scale */
  const add = (geometry, material, position, scale) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    root.add(mesh);
    return mesh;
  };

  const heads = new Map();
  for (const lamp of lamps) {
    const width = LAMP.postWidth;
    // The analytical post ends at the light point; the head sits around it and never casts gameplay shadow.
    add(box, iron, [lamp.x, lamp.h / 2, lamp.y], [width, lamp.h, width]);
    add(box, iron, [lamp.x, 0.08, lamp.y], [width * 2, 0.16, width * 2]);
    const glass = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.4 });
    add(box, glass, [lamp.x, lamp.h, lamp.y], [size, size, size]);
    for (const dx of [-1, 1])
      for (const dy of [-1, 1])
        add(box, iron, [lamp.x + (dx * size) / 2, lamp.h, lamp.y + (dy * size) / 2], [0.05, size + 0.04, 0.05]);
    add(box, iron, [lamp.x, lamp.h - size / 2 - 0.03, lamp.y], [size + 0.1, 0.06, size + 0.1]);
    add(
      cone,
      iron,
      [lamp.x, lamp.h + size / 2 + LAMP_VIEW.capHeight / 2, lamp.y],
      [size * 0.85, LAMP_VIEW.capHeight, size * 0.85],
    ).rotation.y = Math.PI / 4;
    heads.set(lamp.id, { glass, active: /** @type {boolean | null} */ (null) });
  }

  /** @param {{ glass: THREE.MeshStandardMaterial, active: boolean | null }} head @param {boolean} active */
  function paint(head, active) {
    if (head.active === active) return;
    head.active = active;
    head.glass.color.copy(active ? litColor : unlitColor);
    head.glass.emissive.copy(active ? emissive : black);
    head.glass.emissiveIntensity = active ? LAMP_VIEW.emissiveIntensity : 0;
  }
  for (const lamp of lamps) paint(heads.get(lamp.id), lamp.initiallyOn);

  return {
    root,
    update({ session }) {
      for (const state of session.lamps ?? []) {
        const head = heads.get(state.id);
        if (head) paint(head, state.active);
      }
    },
  };
}
