// Clock hand view: a gilded faceted slab whose positions are rewritten from the resolved part vertices every hour
// change, so what is drawn is exactly what casts the analytical shadow. The optional minute hand is cosmetic: off by
// default, it stays below the hour hand and inside the tower's hour-mark ring and never becomes a simulation part.
// The hour marks and the omitted finial live in the tower kit view, which shares the tower's cutaway material.
import * as THREE from 'three';
import { CLOCK_HAND_VIEW as V } from '../../config.js';
import { CLOCK_HAND_ROLE } from '../../mechanisms/clock-hand.js';

// Same ring layout as the castle wedge geometry: 0–3 bottom, 4–7 top.
const SLAB_INDICES = [
  0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5,
];

export function createClockHandView(spec, context = {}) {
  const root = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: V.color, flatShading: true, roughness: 0.55 });
  const positions = new Float32Array(SLAB_INDICES.length * 3);
  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(positions, 3);
  geometry.setAttribute('position', attribute);
  const slab = new THREE.Mesh(geometry, material);
  slab.frustumCulled = false;
  slab.visible = false;
  root.add(slab);

  const tower = (context.level?.structures ?? []).find((s) => s.id === spec.towerId && s.type === 'tower');
  // A gilded spindle rises from the spire apex to the hand's underside and a boss caps the pivot, so the hand visibly
  // turns on its tower however far above the apex it floats. Cosmetic: thin enough that no analytical part is needed.
  const spindleGeometries = [];
  if (tower) {
    const apex = tower.h + tower.roofHeight;
    const pieces = [
      [V.spindleRadius, apex, spec.z0],
      [V.bossRadius, spec.z1, spec.z1 + V.bossHeight],
    ];
    for (const [radius, z0, z1] of pieces) {
      if (!(z1 > z0)) continue;
      const geometry = new THREE.CylinderGeometry(radius, radius, z1 - z0, 8);
      spindleGeometries.push(geometry);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(spec.pivot.x, (z0 + z1) / 2, spec.pivot.y);
      root.add(mesh);
    }
  }
  let minute;
  let minuteGeometry;
  if (spec.cosmeticMinuteHand === true && tower) {
    const length = tower.radius * V.minuteHandLengthFraction;
    minuteGeometry = new THREE.BoxGeometry(length, V.minuteHandThickness, V.minuteHandWidth);
    minuteGeometry.translate(length / 2, 0, 0);
    minute = new THREE.Mesh(minuteGeometry, material);
    minute.position.set(spec.pivot.x, spec.z0 - V.minuteHandGap - V.minuteHandThickness / 2, spec.pivot.y);
    root.add(minute);
  }

  let previousHour;

  return {
    root,
    update(state, frame) {
      if (frame.hour === previousHour) return;
      previousHour = frame.hour;
      const part = frame.parts.find((p) => p.structureId === spec.id && p.role === CLOCK_HAND_ROLE);
      slab.visible = Boolean(part);
      if (!part) return;
      // Reversed winding per triangle, as in the castle wedge geometry, so faces point outward in y-up space.
      let offset = 0;
      for (let triangle = 0; triangle < SLAB_INDICES.length; triangle += 3) {
        for (const index of [SLAB_INDICES[triangle], SLAB_INDICES[triangle + 2], SLAB_INDICES[triangle + 1]]) {
          const vertex = part.vertices[index];
          positions[offset++] = vertex.x;
          positions[offset++] = vertex.z;
          positions[offset++] = vertex.y;
        }
      }
      attribute.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      // Minute hand: 360°/h from the resolved hour, never real time.
      if (minute && state)
        minute.rotation.y = -(((spec.angleAtMidnightDegrees + 360 * state.hour) % 360) * Math.PI) / 180;
    },
    dispose() {
      geometry.dispose();
      minuteGeometry?.dispose();
      for (const geometry of spindleGeometries) geometry.dispose();
      material.dispose();
      root.removeFromParent();
    },
  };
}

export default { type: 'clock-hand', create: createClockHandView };
