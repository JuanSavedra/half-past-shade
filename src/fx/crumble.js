import * as THREE from 'three';
import { CRUMBLE_FX as FX, DEATH, VIEW } from '../config.js';

export function createCrumbleEffects() {
  const root = new THREE.Group();
  const fragments = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: VIEW.body, roughness: 0.9, flatShading: true }),
    FX.fragmentCount,
  );
  fragments.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fragments.frustumCulled = false;
  root.add(fragments);
  root.visible = false;
  const transform = new THREE.Object3D();
  const pieces = Array.from({ length: FX.fragmentCount }, (_, index) => {
    const fraction = (index + 0.5) / FX.fragmentCount;
    const angle = index * 2.399963;
    const radius = Math.sin(fraction * Math.PI) ** 0.55 * FX.bodyRadius;
    const spread = FX.spreadSpeed * (0.6 + (Math.sin(angle * 3) + 1) * 0.2);
    return {
      x: Math.cos(angle) * radius,
      y: fraction * FX.bodyHeight,
      z: Math.sin(angle) * radius * 0.85,
      velocityX: Math.cos(angle) * spread,
      velocityZ: Math.sin(angle) * spread,
      velocityY: FX.upwardSpeed * (0.5 + fraction),
      size: THREE.MathUtils.lerp(FX.minSize, FX.maxSize, (Math.cos(angle) + 1) / 2),
      angle,
    };
  });

  function update(elapsedSeconds) {
    if (!root.visible) return;
    const progress = THREE.MathUtils.clamp(elapsedSeconds / DEATH.durationSeconds, 0, 1);
    const motionSeconds = progress * FX.trajectorySeconds;
    for (let index = 0; index < pieces.length; index++) {
      const piece = pieces[index];
      const size = piece.size * (1 - progress) ** 0.7;
      transform.position.set(
        piece.x + piece.velocityX * motionSeconds,
        Math.max(
          size / 2 + FX.groundHeight,
          piece.y + piece.velocityY * motionSeconds - (FX.gravity * motionSeconds ** 2) / 2,
        ),
        piece.z + piece.velocityZ * motionSeconds,
      );
      transform.rotation.set(piece.angle + motionSeconds * FX.spinSpeed, piece.angle, motionSeconds * FX.spinSpeed);
      transform.scale.setScalar(size);
      transform.updateMatrix();
      fragments.setMatrixAt(index, transform.matrix);
    }
    fragments.instanceMatrix.needsUpdate = true;
  }

  return {
    root,
    start(state) {
      root.position.set(state.x, 0, state.y);
      root.rotation.y = state.heading;
      root.visible = true;
      update(0);
    },
    update,
    reset() {
      root.visible = false;
    },
  };
}
