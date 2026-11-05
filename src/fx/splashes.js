import * as THREE from 'three';
import { SPLASH_FX as FX, VIEW } from '../config.js';

export function createSplashEffects() {
  const root = new THREE.Group();
  const droplets = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshStandardMaterial({ color: VIEW.body, roughness: 0.7, flatShading: true }),
    FX.dropletCapacity,
  );
  droplets.frustumCulled = false;
  droplets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(droplets);

  const particles = Array(FX.dropletCapacity).fill(null);
  const transform = new THREE.Object3D();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  let cursor = 0;
  let emissionIndex = 0;
  let previousPosition = null;
  let emissionElapsed = 0;

  function reset() {
    particles.fill(null);
    for (let index = 0; index < FX.dropletCapacity; index++) droplets.setMatrixAt(index, hidden);
    droplets.instanceMatrix.needsUpdate = true;
    cursor = 0;
    emissionIndex = 0;
    previousPosition = null;
    emissionElapsed = 0;
  }

  function emit(x, y, velocityX, velocityY) {
    const phase = emissionIndex++ * 2.399963;
    const speed = Math.hypot(velocityX, velocityY);
    const directionX = speed > 0 ? -velocityX / speed : Math.sin(phase);
    const directionY = speed > 0 ? -velocityY / speed : Math.cos(phase);
    const lateral = Math.sin(phase) * FX.dropletSidewaysSpeed;
    const upwardSpeed = FX.dropletUpwardSpeed * (0.85 + Math.cos(phase) * 0.15);
    particles[cursor] = {
      x: x + directionX * FX.dropletSpawnRadius,
      y: y + directionY * FX.dropletSpawnRadius,
      velocityX: directionX * FX.dropletHorizontalSpeed + directionY * lateral,
      velocityY: directionY * FX.dropletHorizontalSpeed - directionX * lateral,
      upwardSpeed,
      radius: THREE.MathUtils.lerp(FX.dropletMinRadius, FX.dropletMaxRadius, (Math.cos(phase) + 1) / 2),
      flightTime:
        (upwardSpeed + Math.sqrt(upwardSpeed ** 2 + 2 * FX.dropletGravity * FX.dropletHeight)) / FX.dropletGravity,
      age: 0,
    };
    cursor = (cursor + 1) % FX.dropletCapacity;
  }

  function updateParticles(deltaSeconds) {
    for (let index = 0; index < particles.length; index++) {
      const particle = particles[index];
      if (!particle) continue;
      particle.age += deltaSeconds;
      const landedAge = particle.age - particle.flightTime;
      if (landedAge >= FX.dropletGroundLifetime) {
        particles[index] = null;
        droplets.setMatrixAt(index, hidden);
        continue;
      }
      const flightAge = Math.min(particle.age, particle.flightTime);
      const height = Math.max(
        0,
        FX.dropletHeight + particle.upwardSpeed * flightAge - 0.5 * FX.dropletGravity * flightAge ** 2,
      );
      transform.rotation.set(0, 0, 0);
      if (landedAge < 0) {
        transform.scale.set(particle.radius, particle.radius * 1.35, particle.radius);
      } else {
        const size = particle.radius * (1 - landedAge / FX.dropletGroundLifetime);
        transform.scale.set(size * 1.8, size * 0.28, size * 1.8);
      }
      transform.position.set(
        particle.x + particle.velocityX * flightAge,
        height + transform.scale.y + FX.groundOffset,
        particle.y + particle.velocityY * flightAge,
      );
      transform.updateMatrix();
      droplets.setMatrixAt(index, transform.matrix);
    }
    droplets.instanceMatrix.needsUpdate = true;
  }

  reset();

  return {
    root,
    reset,
    update(state, deltaSeconds, emitting = true) {
      updateParticles(deltaSeconds);
      if (!emitting) {
        previousPosition = null;
        emissionElapsed = 0;
        return;
      }
      if (!previousPosition) {
        emit(state.x, state.y, 0, 0);
        previousPosition = { x: state.x, y: state.y };
      }
      const velocityX = deltaSeconds > 0 ? (state.x - previousPosition.x) / deltaSeconds : 0;
      const velocityY = deltaSeconds > 0 ? (state.y - previousPosition.y) / deltaSeconds : 0;
      emissionElapsed += deltaSeconds;
      while (emissionElapsed >= FX.dropletInterval) {
        emissionElapsed -= FX.dropletInterval;
        const fraction = THREE.MathUtils.clamp(1 - emissionElapsed / deltaSeconds, 0, 1);
        emit(
          THREE.MathUtils.lerp(previousPosition.x, state.x, fraction),
          THREE.MathUtils.lerp(previousPosition.y, state.y, fraction),
          velocityX,
          velocityY,
        );
      }
      previousPosition = { x: state.x, y: state.y };
    },
  };
}
