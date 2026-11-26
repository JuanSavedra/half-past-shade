// Shutter view: two hinged plank leaves. Closed, they fill the prepared opening box, centered in the wall thickness;
// open, each leaf hangs folded back flat against the wall face beside its jamb (the outdoor face when there is room,
// see windowSides), so an open shutter stays visible as a real pair of shutters instead of vanishing. The swap
// follows the resolved state only (never animated by real time), and the analytical shutter prism alone casts the
// shadow: folded leaves lie flat on the masonry and add no gameplay shade. A wall with no room on either face for
// the folded leaves shows them only when closed. The leaves fade when they hide the creature from the fixed camera.
import * as THREE from 'three';
import { CASTLE, WINDOW_VIEW as V } from '../../config.js';
import { createSightline } from '../sightline.js';
import { windowSides } from '../window-sides.js';

export function createShutterView(spec, context) {
  const root = new THREE.Group();
  const closedPanel = new THREE.Group();
  const openPanel = new THREE.Group();
  root.add(closedPanel, openPanel);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = (color) =>
    new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, transparent: true });
  const plankMaterials = V.shutterColors.map(material);
  const braceMaterial = material(V.shutterBraceColor);
  const hingeMaterial = material(CASTLE.metal);
  const materials = [...plankMaterials, braceMaterial, hingeMaterial];

  const { box } = spec;
  const alongX = box.w > box.d;
  const length = alongX ? box.w : box.d;
  const height = box.z1 - box.z0;
  const thickness = Math.min(V.shutterThickness, alongX ? box.d : box.w);
  const gap = V.shutterGap;
  const leaf = length / 2;
  const count = V.shutterPlanks;

  /**
   * One leaf in `target`: planks and braces spanning along-axis [u0, u1] (u from the opening center), centered at
   * normal offset `n` from the opening center, `depth` thick.
   */
  function addLeaf(target, u0, u1, n, depth) {
    const add = (mat, u, size, z0, z1, d) => {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.scale.set(alongX ? size : d, z1 - z0, alongX ? d : size);
      mesh.position.set(box.x + (alongX ? u : n), (z0 + z1) / 2, box.y + (alongX ? n : u));
      target.add(mesh);
    };
    const step = (u1 - u0) / count;
    for (let index = 0; index < count; index++) {
      add(
        plankMaterials[index % plankMaterials.length],
        u0 + (index + 0.5) * step,
        Math.max(Math.abs(step) - gap, Math.abs(step) / 2),
        box.z0,
        box.z1,
        depth,
      );
    }
    // Two braces per leaf, slightly proud of the planks on both faces.
    for (const fraction of [0.22, 0.78]) {
      const z = box.z0 + fraction * height;
      add(braceMaterial, (u0 + u1) / 2, Math.abs(u1 - u0) - gap, z - 0.07, z + 0.07, depth + 0.04);
    }
    return add;
  }

  for (const side of [-1, 1]) addLeaf(closedPanel, side * gap * 0.5, side * leaf, 0, thickness);
  closedPanel.visible = false;

  // Folded leaves: each hinged at its jamb on face `fold`, lying flat against the masonry beside the opening.
  const wall = (context?.level?.structures ?? []).find((s) => s.id === spec.wallId);
  const sides = wall?.openings?.[spec.opening] ? windowSides(context.level, wall, spec.opening, thickness) : null;
  const openBox = new THREE.Box3();
  if (sides?.fold) {
    // The opening box spans the full wall thickness, so its center lies on the wall's center plane.
    const n = sides.fold * (sides.half + thickness / 2 + 0.01);
    for (const side of [-1, 1]) {
      const add = addLeaf(openPanel, side * (length / 2 + gap), side * (length / 2 + leaf), n, thickness);
      // Iron hinge straps across the jamb, where the leaf turns.
      for (const fraction of [0.22, 0.78]) {
        const z = box.z0 + fraction * height;
        add(hingeMaterial, side * (length / 2), 0.28, z - 0.05, z + 0.05, thickness + 0.06);
      }
    }
    openBox.setFromObject(openPanel);
  }
  openPanel.visible = false;

  // The leaves fade only while they hide the creature, so a shutter stays readable through a translucent wall.
  const sightline = createSightline(context?.level);
  const closedBox = new THREE.Box3(
    new THREE.Vector3(box.x - box.w / 2, box.z0, box.y - box.d / 2),
    new THREE.Vector3(box.x + box.w / 2, box.z1, box.y + box.d / 2),
  );
  const tall = Boolean(wall) && wall.h >= CASTLE.occluderMinHeight;

  return {
    root,
    update(state, _frame, view) {
      const closed = state?.closed === true;
      closedPanel.visible = closed;
      openPanel.visible = !closed && Boolean(sides?.fold);
      if (!tall || !view?.player) return;
      const shown = closed ? closedBox : openPanel.visible ? openBox : null;
      const target = shown && sightline.hidesPlayer([shown], view.player) ? CASTLE.occluderCutawayOpacity : 1;
      for (const entry of materials) sightline.fade(entry, target, view.deltaSeconds, view.instant);
    },
    dispose() {
      geometry.dispose();
      for (const entry of materials) entry.dispose();
      root.removeFromParent();
    },
  };
}

export default { type: 'shutter', create: createShutterView };
