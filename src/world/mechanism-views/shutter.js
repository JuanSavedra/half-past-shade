// Shutter view: a two-leaf plank panel inside the prepared opening box, centered in the wall thickness, shown while
// the resolved state is closed (an instant swap, never animated by real time). It fades when the panel itself hides
// the creature from the fixed camera. The analytical shutter prism alone casts the shadow.
import * as THREE from 'three';
import { CASTLE, WINDOW_VIEW as V } from '../../config.js';
import { createSightline } from '../sightline.js';

export function createShutterView(spec, context) {
  const root = new THREE.Group();
  const panel = new THREE.Group();
  root.add(panel);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = (color) =>
    new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, transparent: true });
  const plankMaterials = V.shutterColors.map(material);
  const braceMaterial = material(V.shutterBraceColor);
  const materials = [...plankMaterials, braceMaterial];

  const { box } = spec;
  const alongX = box.w > box.d;
  const length = alongX ? box.w : box.d;
  const height = box.z1 - box.z0;
  const thickness = Math.min(V.shutterThickness, alongX ? box.d : box.w);
  const gap = V.shutterGap;
  /** Adds a box at along-axis offset u from the opening center, size long, from z0 to z1, `depth` thick. */
  const add = (target, u, size, z0, z1, depth) => {
    const mesh = new THREE.Mesh(geometry, target);
    mesh.scale.set(alongX ? size : depth, z1 - z0, alongX ? depth : size);
    mesh.position.set(box.x + (alongX ? u : 0), (z0 + z1) / 2, box.y + (alongX ? 0 : u));
    panel.add(mesh);
  };
  const leaf = length / 2;
  const count = V.shutterPlanks;
  const plank = leaf / count;
  for (const side of [-1, 1]) {
    for (let index = 0; index < count; index++) {
      const u = side * (index + 0.5) * plank;
      add(
        plankMaterials[index % plankMaterials.length],
        u,
        Math.max(plank - gap, plank / 2),
        box.z0,
        box.z1,
        thickness,
      );
    }
    // Two braces per leaf, slightly proud of the planks on both faces.
    for (const fraction of [0.22, 0.78]) {
      const z = box.z0 + fraction * height;
      add(braceMaterial, (side * leaf) / 2, leaf - gap, z - 0.07, z + 0.07, thickness + 0.04);
    }
  }
  panel.visible = false;

  // The panel fades only while the panel itself hides the creature, so a closed shutter stays readable through a
  // translucent or faded wall.
  const wall = (context?.level?.structures ?? []).find((s) => s.id === spec.wallId);
  const sightline = createSightline(context?.level);
  const panelBox = new THREE.Box3(
    new THREE.Vector3(box.x - box.w / 2, box.z0, box.y - box.d / 2),
    new THREE.Vector3(box.x + box.w / 2, box.z1, box.y + box.d / 2),
  );
  const tall = Boolean(wall) && wall.h >= CASTLE.occluderMinHeight;

  return {
    root,
    update(state, _frame, view) {
      panel.visible = state?.closed === true;
      if (!tall || !view?.player) return;
      const target = sightline.hidesPlayer([panelBox], view.player) ? CASTLE.occluderCutawayOpacity : 1;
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
