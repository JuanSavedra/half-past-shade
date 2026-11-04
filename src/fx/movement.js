import * as THREE from 'three';
import { MOVEMENT_FX as FX, VIEW } from '../config.js';

export function createMovementEffects() {
  const root = new THREE.Group();
  const droplets = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshStandardMaterial({ color: VIEW.body, roughness: 0.7, flatShading: true }),
    FX.dropletCapacity,
  );
  droplets.frustumCulled = false;
  droplets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(droplets);

  const trailGeometry = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
  const positions = trailGeometry.attributes.position;
  for (let index = 1; index < positions.count; index++) {
    const angle = Math.atan2(positions.getZ(index), positions.getX(index));
    const radius = 0.93 + Math.sin(angle * 3) * 0.07 + Math.cos(angle * 5) * 0.04;
    positions.setXYZ(index, positions.getX(index) * radius, 0, positions.getZ(index) * radius);
  }
  const opacity = new THREE.InstancedBufferAttribute(new Float32Array(FX.trailCapacity), 1);
  opacity.setUsage(THREE.DynamicDrawUsage);
  trailGeometry.setAttribute('instanceOpacity', opacity);
  const trail = new THREE.InstancedMesh(trailGeometry, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float instanceOpacity;
      varying float vOpacity;
      varying vec2 vUv;
      void main() {
        vOpacity = instanceOpacity;
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying float vOpacity;
      varying vec2 vUv;
      void main() {
        float edge = 1.0 - smoothstep(0.65, 1.0, length(vUv - 0.5) * 2.0);
        float alpha = vOpacity * edge;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
      }
    `,
  }), FX.trailCapacity);
  trail.frustumCulled = false;
  trail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  trail.renderOrder = 1;
  root.add(trail);

  const particleSlots = Array(FX.dropletCapacity).fill(null);
  const trailSlots = Array(FX.trailCapacity).fill(null);
  const transform = new THREE.Object3D();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  let particleCursor = 0;
  let trailCursor = 0;
  let emissionIndex = 0;
  let previousPosition = null;
  let trailElapsed = 0;
  let dropletElapsed = 0;

  function reset() {
    particleSlots.fill(null);
    trailSlots.fill(null);
    for (let index = 0; index < FX.dropletCapacity; index++) droplets.setMatrixAt(index, hidden);
    for (let index = 0; index < FX.trailCapacity; index++) trail.setMatrixAt(index, hidden);
    opacity.array.fill(0);
    opacity.needsUpdate = true;
    droplets.instanceMatrix.needsUpdate = true;
    trail.instanceMatrix.needsUpdate = true;
    particleCursor = 0;
    trailCursor = 0;
    emissionIndex = 0;
    previousPosition = null;
    trailElapsed = 0;
    dropletElapsed = 0;
  }

  function emitDroplet(x, y, velocityX, velocityY) {
    const phase = emissionIndex++ * 2.399963;
    const radialX = Math.sin(phase);
    const radialY = Math.cos(phase);
    const speed = Math.hypot(velocityX, velocityY);
    const directionX = speed > 0 ? -velocityX / speed : radialX;
    const directionY = speed > 0 ? -velocityY / speed : radialY;
    const lateral = Math.sin(phase) * FX.dropletSidewaysSpeed;
    const upwardSpeed = FX.dropletUpwardSpeed * (0.85 + Math.cos(phase) * 0.15);
    particleSlots[particleCursor] = {
      x: x + directionX * FX.dropletSpawnRadius,
      y: y + directionY * FX.dropletSpawnRadius,
      velocityX: directionX * FX.dropletHorizontalSpeed + directionY * lateral,
      velocityY: directionY * FX.dropletHorizontalSpeed - directionX * lateral,
      upwardSpeed,
      radius: THREE.MathUtils.lerp(FX.dropletMinRadius, FX.dropletMaxRadius, (Math.cos(phase) + 1) / 2),
      flightTime: (upwardSpeed + Math.sqrt(upwardSpeed ** 2 + 2 * FX.dropletGravity * FX.dropletHeight))
        / FX.dropletGravity,
      age: 0,
    };
    particleCursor = (particleCursor + 1) % FX.dropletCapacity;
  }

  function emitTrail(x, y, forwardX, forwardY) {
    const slot = trailCursor;
    trailSlots[slot] = { age: 0 };
    transform.position.set(x, FX.trailHeight, y);
    transform.rotation.set(0, Math.atan2(forwardX, forwardY) + Math.sin(slot * 2.4) * 0.2, 0);
    transform.scale.set(FX.trailRadius, 1, FX.trailRadius * (1.2 + Math.cos(slot) * 0.12));
    transform.updateMatrix();
    trail.setMatrixAt(slot, transform.matrix);
    opacity.setX(slot, FX.trailOpacity);
    trailCursor = (trailCursor + 1) % FX.trailCapacity;
  }

  function updateDroplets(deltaSeconds) {
    for (let index = 0; index < particleSlots.length; index++) {
      const particle = particleSlots[index];
      if (!particle) continue;
      particle.age += deltaSeconds;
      const landedAge = particle.age - particle.flightTime;
      if (landedAge >= FX.dropletGroundLifetime) {
        particleSlots[index] = null;
        droplets.setMatrixAt(index, hidden);
        continue;
      }
      const flightAge = Math.min(particle.age, particle.flightTime);
      const x = particle.x + particle.velocityX * flightAge;
      const y = particle.y + particle.velocityY * flightAge;
      const height = Math.max(0, FX.dropletHeight + particle.upwardSpeed * flightAge
        - 0.5 * FX.dropletGravity * flightAge ** 2);
      transform.rotation.set(0, 0, 0);
      if (landedAge < 0) {
        transform.scale.set(particle.radius, particle.radius * 1.35, particle.radius);
      } else {
        const size = particle.radius * (1 - landedAge / FX.dropletGroundLifetime);
        transform.scale.set(size * 1.8, size * 0.28, size * 1.8);
      }
      transform.position.set(
        x,
        height + transform.scale.y + FX.trailHeight,
        y,
      );
      transform.updateMatrix();
      droplets.setMatrixAt(index, transform.matrix);
    }
    droplets.instanceMatrix.needsUpdate = true;
  }

  function updateTrail(deltaSeconds) {
    for (let index = 0; index < trailSlots.length; index++) {
      const mark = trailSlots[index];
      if (!mark) continue;
      mark.age += deltaSeconds;
      if (mark.age >= FX.trailLifetime) {
        trailSlots[index] = null;
        opacity.setX(index, 0);
      } else {
        opacity.setX(index, FX.trailOpacity * (1 - mark.age / FX.trailLifetime) ** 1.3);
      }
    }
  }

  reset();

  return {
    root,
    reset,
    update(state, deltaSeconds) {
      updateDroplets(deltaSeconds);
      updateTrail(deltaSeconds);
      const forwardX = Math.sin(state.heading);
      const forwardY = Math.cos(state.heading);
      if (!previousPosition) {
        emitTrail(state.x, state.y, forwardX, forwardY);
        emitDroplet(state.x, state.y, 0, 0);
        previousPosition = { x: state.x, y: state.y };
      }
      const velocityX = deltaSeconds > 0 ? (state.x - previousPosition.x) / deltaSeconds : 0;
      const velocityY = deltaSeconds > 0 ? (state.y - previousPosition.y) / deltaSeconds : 0;
      trailElapsed += deltaSeconds;
      dropletElapsed += deltaSeconds;
      while (trailElapsed >= FX.trailInterval) {
        trailElapsed -= FX.trailInterval;
        const fraction = THREE.MathUtils.clamp(1 - trailElapsed / deltaSeconds, 0, 1);
        emitTrail(
          THREE.MathUtils.lerp(previousPosition.x, state.x, fraction),
          THREE.MathUtils.lerp(previousPosition.y, state.y, fraction),
          forwardX, forwardY,
        );
      }
      while (dropletElapsed >= FX.dropletInterval) {
        dropletElapsed -= FX.dropletInterval;
        const fraction = THREE.MathUtils.clamp(1 - dropletElapsed / deltaSeconds, 0, 1);
        emitDroplet(
          THREE.MathUtils.lerp(previousPosition.x, state.x, fraction),
          THREE.MathUtils.lerp(previousPosition.y, state.y, fraction),
          velocityX, velocityY,
        );
      }
      previousPosition = { x: state.x, y: state.y };
      opacity.needsUpdate = true;
      trail.instanceMatrix.needsUpdate = true;
    },
  };
}
