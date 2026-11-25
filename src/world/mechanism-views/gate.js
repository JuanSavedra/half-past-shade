// Portcullis view: faceted iron bars and rails built from the closed analytical parts, so what is drawn closed is
// exactly what casts shadow and collides. The lattice rises by the cosmetic lift of the resolved hour, never real time,
// and slides into the head of its opening: nothing is drawn above the closed bar top `h`, so a rising portcullis never
// pokes through the roof, lintel, or wall top above its gateway.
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
  const pieces = resolveGate(spec, spec.openFrom - 1).parts.map((part) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(part.w, part.z1 - part.z0, part.d);
    mesh.position.set(part.x, (part.z0 + part.z1) / 2, part.y);
    lattice.add(mesh);
    return { mesh, part };
  });
  let previousHour;

  return {
    root,
    update(_state, frame) {
      if (frame.hour === previousHour) return;
      previousHour = frame.hour;
      const lift = gateLift(spec, frame.hour);
      const rise = lift * spec.h;
      lattice.visible = lift < 1;
      // Every piece moves up by `rise` and is clipped at the closed top h, as if drawn up into the gateway head.
      for (const { mesh, part } of pieces) {
        const z0 = Math.min(part.z0 + rise, spec.h);
        const z1 = Math.min(part.z1 + rise, spec.h);
        mesh.visible = z1 - z0 > 0.001;
        mesh.scale.y = Math.max(z1 - z0, 0.001);
        mesh.position.y = (z0 + z1) / 2;
      }
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      root.removeFromParent();
    },
  };
}

export default { type: 'gate', create: createGateView };
