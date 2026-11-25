// Awning view: striped faceted fabric drawn from awningSlab (the same rectangle that casts the analytical shadow),
// a thin cosmetic roll along the anchor edge, and wooden posts. Nothing hangs below z0, and the roll never shades.
// The fabric fades while it hides the creature from the camera; the analytical slab alone casts the shadow.
import * as THREE from 'three';
import { AWNING_VIEW, CASTLE } from '../../config.js';
import { AWNING_POST_ROLE, awningSlab, resolveAwning } from '../../mechanisms/awning.js';
import { createSightline } from '../sightline.js';

export function createAwningView(spec, context) {
  const root = new THREE.Group();
  const fabric = new THREE.Group();
  root.add(fabric);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const stripeMaterials = AWNING_VIEW.stripeColors.map(
    (color) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, transparent: true }),
  );
  const hemMaterial = new THREE.MeshStandardMaterial({
    color: AWNING_VIEW.hemColor,
    flatShading: true,
    roughness: 0.9,
    transparent: true,
  });
  const fabricMaterials = [...stripeMaterials, hemMaterial];
  const sightline = createSightline(context?.level);
  const slabBox = new THREE.Box3();
  const woodMaterial = new THREE.MeshStandardMaterial({ color: CASTLE.wood, flatShading: true, roughness: 0.85 });
  const rollGeometry = new THREE.CylinderGeometry(AWNING_VIEW.rollDiameter / 2, AWNING_VIEW.rollDiameter / 2, 1, 7);

  // Stripes run perpendicular to the anchor edge, so they lengthen as the fabric unrolls.
  const alongX = spec.anchor === 'north' || spec.anchor === 'south';
  const edgeLength = alongX ? spec.w : spec.d;
  const stripeCount = Math.max(1, Math.round(edgeLength / AWNING_VIEW.stripeWidth));
  const stripeSize = edgeLength / stripeCount;
  const thickness = spec.z1 - spec.z0;
  const stripes = Array.from({ length: stripeCount }, (_, index) => {
    const mesh = new THREE.Mesh(box, stripeMaterials[index % stripeMaterials.length]);
    fabric.add(mesh);
    return { mesh, offset: -edgeLength / 2 + stripeSize * (index + 0.5) };
  });
  const hem = new THREE.Mesh(box, hemMaterial);
  fabric.add(hem);

  for (const part of resolveAwning(spec, spec.openFrom).parts) {
    if (part.role !== AWNING_POST_ROLE) continue;
    const post = new THREE.Mesh(box, woodMaterial);
    post.scale.set(part.w, part.z1 - part.z0, part.d);
    post.position.set(part.x, (part.z0 + part.z1) / 2, part.y);
    root.add(post);
  }

  const roll = new THREE.Mesh(rollGeometry, stripeMaterials[0]);
  const rollY = spec.z0 + AWNING_VIEW.rollDiameter / 2;
  const edgeOffset = alongX ? spec.d / 2 : spec.w / 2;
  const edgeSign = spec.anchor === 'south' || spec.anchor === 'east' ? 1 : -1;
  roll.scale.y = edgeLength;
  if (alongX) {
    roll.rotation.z = Math.PI / 2;
    roll.position.set(spec.x, rollY, spec.y + edgeSign * edgeOffset);
  } else {
    roll.rotation.x = Math.PI / 2;
    roll.position.set(spec.x + edgeSign * edgeOffset, rollY, spec.y);
  }
  root.add(roll);

  let previousState;
  let slab = null;

  return {
    root,
    update(state, _frame, view) {
      if (state !== previousState) {
        previousState = state;
        slab = state ? awningSlab(spec, state.extent) : null;
        fabric.visible = slab !== null;
        if (slab) {
          slabBox.min.set(slab.x - slab.w / 2, spec.z0, slab.y - slab.d / 2);
          slabBox.max.set(slab.x + slab.w / 2, spec.z1, slab.y + slab.d / 2);
          layout(slab);
        }
      }
      if (!view?.player) return;
      const target = slab && sightline.hidesPlayer([slabBox], view.player) ? CASTLE.occluderCutawayOpacity : 1;
      for (const material of fabricMaterials) sightline.fade(material, target, view.deltaSeconds, view.instant);
    },
    dispose() {
      box.dispose();
      rollGeometry.dispose();
      for (const material of [...stripeMaterials, hemMaterial, woodMaterial]) material.dispose();
      root.removeFromParent();
    },
  };

  /** @param {{ x: number, y: number, w: number, d: number }} slab */
  function layout(slab) {
    const length = alongX ? slab.d : slab.w;
    const centerY = spec.z0 + thickness / 2;
    // A darker hem fills the free end of the slab; the stripes fill the rest, so nothing overlaps or leaves z0..z1.
    const hemDepth = Math.min(AWNING_VIEW.hemDepth, length / 2);
    const stripeLength = length - hemDepth;
    const stripeShift = edgeSign * (hemDepth / 2);
    const hemShift = -edgeSign * (length / 2 - hemDepth / 2);
    for (const { mesh, offset } of stripes) {
      if (alongX) {
        mesh.scale.set(stripeSize, thickness, stripeLength);
        mesh.position.set(slab.x + offset, centerY, slab.y + stripeShift);
      } else {
        mesh.scale.set(stripeLength, thickness, stripeSize);
        mesh.position.set(slab.x + stripeShift, centerY, slab.y + offset);
      }
    }
    if (alongX) {
      hem.scale.set(slab.w, thickness, hemDepth);
      hem.position.set(slab.x, centerY, slab.y + hemShift);
    } else {
      hem.scale.set(hemDepth, thickness, slab.d);
      hem.position.set(slab.x + hemShift, centerY, slab.y);
    }
  }
}

export default { type: 'awning', create: createAwningView };
