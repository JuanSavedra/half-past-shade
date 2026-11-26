// Shutter view: two hinged plank leaves that swing with the stage clock. Each leaf turns about a vertical hinge at its
// jamb on the face `windowSides` picks (the outdoor face when it has room for the whole swing, else the indoor face;
// the glazed pane sits near the other face): closed, the two leaves meet in the opening, flush with that face; open,
// each leaf has turned 180 degrees and lies folded flat against the wall beside its jamb, so an open shutter stays
// visible as a real pair of shutters. Iron straps turn with the leaves; small pintles stay on the jamb.
//
// The pose follows `shutterClosure` (src/world/shutter-swing.js), a pure function of the unwrapped stage hour: the
// closing swing ends exactly when the gameplay occluder appears and the opening swing ends exactly when it disappears,
// the same hour always shows the same pose, rewinding plays the swing backwards, and a frozen clock holds a partial
// pose. When the hour jumps (a debug hour, a large frame step), the drawn pose catches up at a bounded real-time rate;
// stage loads and resets (R, death) snap, and reduced motion always snaps, so the pose then follows the hour exactly.
// Only the analytical shutter prism casts gameplay shade; the leaves never feed the simulation. A wall with no room
// on either face for the swing keeps its leaves closed in the wall's center plane and fades them in and out with the
// same closure. The leaves fade further only while they hide the creature from the fixed camera.
import * as THREE from 'three';
import { CASTLE, WINDOW_VIEW as V } from '../../config.js';
import { createSightline } from '../sightline.js';
import { shutterClosure } from '../shutter-swing.js';
import { windowSides } from '../window-sides.js';

const SWING = {
  swingHours: V.shutterSwingHours,
  settleFraction: V.shutterSettleFraction,
  settleAmplitude: V.shutterSettleAmplitude,
};
/** Hinge clearance off the wall face, so a folded leaf never coincides with the masonry. */
const FACE_CLEARANCE = 0.01;

export function createShutterView(spec, context) {
  const root = new THREE.Group();
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = (color) =>
    new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, transparent: true });
  const plankMaterials = V.shutterColors.map(material);
  const braceMaterial = material(V.shutterBraceColor);
  const hingeMaterial = material(CASTLE.metal);
  const pintleMaterial = material(V.shutterPintleColor);
  const materials = [...plankMaterials, braceMaterial, hingeMaterial, pintleMaterial];

  const { box } = spec;
  const alongX = box.w > box.d;
  const length = alongX ? box.w : box.d;
  const center = alongX ? box.x : box.y;
  const thickness = Math.min(V.shutterThickness, alongX ? box.d : box.w);
  const gap = V.shutterGap;
  const count = V.shutterPlanks;

  const wall = (context?.level?.structures ?? []).find((s) => s.id === spec.wallId);
  const sides = wall?.openings?.[spec.opening] ? windowSides(context.level, wall, spec.opening, thickness) : null;
  const fold = sides?.fold ?? null;
  const wallCenter = alongX ? box.y : box.x;
  const half = sides?.half ?? (alongX ? box.d : box.w) / 2;
  // The reveal lining (window-wall kit view) covers the jambs, and the sill and head when they exist.
  const lining = V.frameThickness;
  const z0 = box.z0 + (box.z0 > 0 ? lining : 0.02);
  const z1 = box.z1 - (wall && box.z1 < wall.h ? lining : 0);
  const height = z1 - z0;

  /** Plan point at along-axis `u` and normal `n` (absolute level coordinates) as a Three.js position. */
  const place = (object, u, n, y = 0) => object.position.set(alongX ? u : n, y, alongX ? n : u);

  // One pivot per leaf at its hinge. In pivot space the leaf lies closed: from the hinge toward the opening center
  // (local u in [0, -side * leafLength]) and from the face into the reveal (local n in [-sign * thickness, 0]).
  const hingeU = length / 2 - (fold === null ? 0 : lining);
  const leafLength = hingeU - gap / 2;
  // With no fold face the closed leaves sit centered in the wall thickness, as before the swing existed.
  const sign = fold ?? 1;
  const hingeN = fold === null ? wallCenter + thickness / 2 : wallCenter + fold * (half + FACE_CLEARANCE);
  const pivots = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    place(pivot, center + side * hingeU, hingeN);
    const add = (mat, u, size, lo, hi, depth) => {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.scale.set(alongX ? size : depth, hi - lo, alongX ? depth : size);
      place(mesh, u, -sign * (thickness / 2), (lo + hi) / 2);
      pivot.add(mesh);
    };
    const step = leafLength / count;
    for (let index = 0; index < count; index++) {
      add(
        plankMaterials[index % plankMaterials.length],
        -side * (index + 0.5) * step,
        Math.max(step - gap, step / 2),
        z0,
        z1,
        thickness,
      );
    }
    // Two braces per leaf, slightly proud of the planks on both faces, and an iron strap over each at the hinge.
    for (const fraction of [0.22, 0.78]) {
      const z = z0 + fraction * height;
      add(braceMaterial, -side * (leafLength / 2), leafLength - gap, z - 0.07, z + 0.07, thickness + 0.04);
      if (fold !== null) add(hingeMaterial, -side * 0.2, 0.44, z - 0.05, z + 0.05, thickness + 0.06);
    }
    root.add(pivot);
    return { pivot, side };
  });
  // Pintles: fixed iron pins on the jamb, at each strap.
  if (fold !== null) {
    for (const side of [-1, 1]) {
      for (const fraction of [0.22, 0.78]) {
        const z = z0 + fraction * height;
        const pin = new THREE.Mesh(geometry, pintleMaterial);
        pin.scale.set(0.09, 0.2, 0.09);
        place(pin, center + side * hingeU, hingeN, z);
        root.add(pin);
      }
    }
  }

  /** Turns both leaves to `closure` (1 closed, 0 folded open); with no fold face, only their presence changes. */
  function pose(closure) {
    if (fold === null) return;
    const theta = Math.PI * (1 - closure);
    for (const { pivot, side } of pivots) pivot.rotation.y = (alongX ? 1 : -1) * side * fold * theta;
  }

  // Sightline boxes: closed, folded open, and the whole swing (whose widest pose is the leaves at 90 degrees).
  const boxAt = (closure) => {
    pose(closure);
    root.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(root);
  };
  const closedBox = boxAt(1);
  const openBox = boxAt(0);
  const swingBox = boxAt(0.5).union(closedBox).union(openBox);

  const sightline = createSightline(context?.level);
  const tall = Boolean(wall) && wall.h >= CASTLE.occluderMinHeight;
  const reducedMotion = context?.reducedMotion === true;
  const sight = { opacity: 1, depthWrite: true };
  let shown = Number.NaN;
  let presence = Number.NaN;
  let opacity = Number.NaN;

  return {
    root,
    update(_state, frame, view) {
      const hour = frame?.hour;
      if (!Number.isFinite(hour)) return;
      const target = shutterClosure(spec, hour, SWING);
      if (Number.isNaN(shown) || view?.instant || reducedMotion) shown = target;
      else {
        const limit = V.shutterCatchUpPerSecond * Math.max(0, view?.deltaSeconds ?? 0);
        shown += THREE.MathUtils.clamp(target - shown, -limit, limit);
      }
      if (shown !== presence) {
        presence = shown;
        pose(shown);
        root.visible = fold !== null || shown > 0;
      }
      if (tall && view?.player) {
        const swingBounds = shown >= 1 ? closedBox : shown <= 0 ? openBox : swingBox;
        const hidden = root.visible && sightline.hidesPlayer([swingBounds], view.player);
        sightline.fade(sight, hidden ? CASTLE.occluderCutawayOpacity : 1, view.deltaSeconds, view.instant);
      }
      const next = sight.opacity * (fold === null ? shown : 1);
      if (next !== opacity) {
        opacity = next;
        for (const entry of materials) {
          entry.opacity = next;
          entry.depthWrite = next > 0.99;
        }
      }
    },
    dispose() {
      geometry.dispose();
      for (const entry of materials) entry.dispose();
      root.removeFromParent();
    },
  };
}

export default { type: 'shutter', create: createShutterView };
