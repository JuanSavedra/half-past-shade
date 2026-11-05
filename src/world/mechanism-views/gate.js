// Portcullis view: faceted iron bars and rails built from the closed analytical parts, so what is drawn closed is
// exactly what casts shadow and collides. The bars rise by the cosmetic lift of the resolved hour, never real time.
import * as THREE from 'three';
import { CASTLE } from '../../config.js';
import { gateLift, resolveGate } from '../../mechanisms/gate.js';

export function createGateView(spec) {
  const root = new THREE.Group();
  const lattice = new THREE.Group();
  root.add(lattice);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({ color: CASTLE.metal, flatShading: true, roughness: 0.6 });
  // Any closed hour yields the full lattice; openFrom - 1 is closed for every valid gate.
  for (const part of resolveGate(spec, spec.openFrom - 1).parts) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(part.w, part.z1 - part.z0, part.d);
    mesh.position.set(part.x, (part.z0 + part.z1) / 2, part.y);
    lattice.add(mesh);
  }
  let previousHour;

  return {
    root,
    update(_state, frame) {
      if (frame.hour === previousHour) return;
      previousHour = frame.hour;
      const lift = gateLift(spec, frame.hour);
      lattice.position.y = lift * spec.h;
      lattice.visible = lift < 1;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      root.removeFromParent();
    },
  };
}

export default { type: 'gate', create: createGateView };
