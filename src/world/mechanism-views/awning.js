// Awning view: striped faceted fabric drawn from awningSlab (the same rectangle that casts the analytical shadow),
// a roll in a hooded cassette bolted to the facade along the anchor edge, a rigid front bar along the free edge, and
// folding lateral arms that carry it: each arm is hinged at the facade just under the fabric, bends at an elbow,
// and holds the front bar, so the fabric is a real retractable awning instead of an unsupported sheet. The arms
// fold flat along the facade as the fabric rolls up (their elbows cross for awnings deeper than they are wide, like
// a cross-arm awning). Arms and bar stay within the fabric's own plan and a hand's breadth under it, and the hood
// hugs the facade at the anchor edge, so none of them changes the shade the slab casts; the analytical slab alone
// casts the shadow. Optional wooden posts come from the resolved parts. The fabric fades while it hides the creature.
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

  // Hood over the roll, against the facade on the fabric side of the anchor edge.
  const hood = new THREE.Mesh(box, woodMaterial);
  const hoodDepth = AWNING_VIEW.rollDiameter + AWNING_VIEW.hoodOverhang;
  const hoodLow = spec.z0 + AWNING_VIEW.rollDiameter / 2;
  const hoodHigh = spec.z0 + AWNING_VIEW.rollDiameter + AWNING_VIEW.hoodRise;
  placeBox(hood, 0, edgeLength, hoodDepth / 2, hoodDepth, hoodLow, hoodHigh);
  root.add(hood);

  // Front bar and folding arms, laid out per resolved extent.
  const ironMaterial = new THREE.MeshStandardMaterial({ color: CASTLE.metal, flatShading: true, roughness: 0.6 });
  const frontBar = new THREE.Mesh(box, ironMaterial);
  root.add(frontBar);
  const depth = alongX ? spec.d : spec.w;
  const armReach = depth / 2 + AWNING_VIEW.armSlack;
  const armZ = spec.z0 - AWNING_VIEW.armDrop;
  const armCount = Math.max(2, 2 * Math.round(edgeLength / (2 * AWNING_VIEW.armSpacing)));
  const margin = Math.min(AWNING_VIEW.armMargin, edgeLength / 4);
  const arms = Array.from({ length: armCount }, (_, index) => {
    const shoulder = -edgeLength / 2 + margin + (index * (edgeLength - 2 * margin)) / (armCount - 1);
    // Arms in the lower half fold toward +u and the rest toward -u, so every elbow stays over the fabric.
    const direction = index < armCount / 2 ? 1 : -1;
    // How far the elbow may swing sideways before it would leave the fabric's side edge.
    const limit = edgeLength / 2 - 0.05 - direction * shoulder;
    const upper = new THREE.Mesh(box, ironMaterial);
    const lower = new THREE.Mesh(box, ironMaterial);
    const joint = new THREE.Mesh(box, ironMaterial);
    root.add(upper, lower, joint);
    return { shoulder, direction, limit, upper, lower, joint };
  });

  /** Positions `mesh` as an axis-aligned box: u along the anchor edge, v outward from it, z up. */
  function placeBox(mesh, u, sizeU, v, sizeV, z0, z1) {
    const outward = -edgeSign;
    if (alongX) {
      mesh.scale.set(sizeU, z1 - z0, sizeV);
      mesh.position.set(spec.x + u, (z0 + z1) / 2, spec.y + edgeSign * edgeOffset + outward * v);
    } else {
      mesh.scale.set(sizeV, z1 - z0, sizeU);
      mesh.position.set(spec.x + edgeSign * edgeOffset + outward * v, (z0 + z1) / 2, spec.y + u);
    }
  }

  /** Thin horizontal rod from (u0, v0) to (u1, v1) at the arm height. */
  function placeRod(mesh, u0, v0, u1, v1) {
    const outward = -edgeSign;
    const length = Math.max(Math.hypot(u1 - u0, v1 - v0), 0.001);
    const angle = Math.atan2(v1 - v0, u1 - u0);
    const thickness = AWNING_VIEW.armThickness;
    mesh.scale.set(length, thickness, thickness);
    const mu = (u0 + u1) / 2;
    const mv = (v0 + v1) / 2;
    if (alongX) {
      mesh.position.set(spec.x + mu, armZ, spec.y + edgeSign * edgeOffset + outward * mv);
      mesh.rotation.set(0, -angle * outward, 0);
    } else {
      mesh.position.set(spec.x + edgeSign * edgeOffset + outward * mv, armZ, spec.y + mu);
      mesh.rotation.set(0, -(Math.PI / 2 - angle * outward), 0);
    }
  }

  /** Lays out the bar and arms for a fabric projecting `length` from the anchor edge (0 when rolled up). */
  function layoutFrame(length) {
    const bar = AWNING_VIEW.barSize;
    frontBar.visible = length > 0;
    if (length > 0) placeBox(frontBar, 0, edgeLength, length - bar / 2, bar, spec.z0 - bar, spec.z0);
    for (const arm of arms) {
      const half = Math.min(length, 2 * armReach) / 2;
      const bend = Math.min(Math.sqrt(Math.max(armReach * armReach - half * half, 0)), arm.limit);
      const elbowU = arm.shoulder + arm.direction * bend;
      placeRod(arm.upper, arm.shoulder, 0.05, elbowU, half);
      placeRod(arm.lower, elbowU, half, arm.shoulder, Math.max(length - bar / 2, 0.05));
      placeBox(arm.joint, elbowU, 0.14, half, 0.14, armZ - 0.07, armZ + 0.07);
    }
  }
  layoutFrame(0);

  let previousState;
  let slab = null;

  return {
    root,
    update(state, _frame, view) {
      if (state !== previousState) {
        previousState = state;
        slab = state ? awningSlab(spec, state.extent) : null;
        fabric.visible = slab !== null;
        layoutFrame(slab ? (alongX ? slab.d : slab.w) : 0);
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
      for (const material of [...stripeMaterials, hemMaterial, woodMaterial, ironMaterial]) material.dispose();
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
