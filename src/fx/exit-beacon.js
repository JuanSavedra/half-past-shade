import * as THREE from 'three';
import { EXIT_BEACON as FX } from '../config.js';

function ringGeometry(exit) {
  if (exit.kind === 'flag') {
    const width = Math.min(FX.ringWidth, exit.radius / 2);
    return new THREE.RingGeometry(Math.max(0, exit.radius - width), exit.radius, FX.circleSegments).rotateX(
      -Math.PI / 2,
    );
  }
  const width = Math.min(FX.ringWidth, exit.w / 4, exit.d / 4);
  const rect = (w, d) => [
    new THREE.Vector2(-w / 2, -d / 2),
    new THREE.Vector2(w / 2, -d / 2),
    new THREE.Vector2(w / 2, d / 2),
    new THREE.Vector2(-w / 2, d / 2),
  ];
  const shape = new THREE.Shape(rect(exit.w, exit.d));
  shape.holes.push(new THREE.Path(rect(exit.w - width * 2, exit.d - width * 2).reverse()));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

/** UI geometry only: no gameplay light, collision, or occlusion. @param {import('../types.js').LevelExit} exit */
export function createExitBeacon(exit, { reducedMotion = false } = {}) {
  const root = new THREE.Group();
  root.name = 'exit-beacon';
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: FX.color,
    transparent: true,
    opacity: FX.ringOpacity,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const ring = new THREE.Mesh(ringGeometry(exit), ringMaterial);
  ring.position.y = FX.ringHeight;
  const markerMaterial = ringMaterial.clone();
  markerMaterial.depthTest = false;
  markerMaterial.opacity = 1;
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(FX.markerSize, 0), markerMaterial);
  marker.renderOrder = FX.renderOrder;
  const beamMaterial = ringMaterial.clone();
  beamMaterial.opacity = FX.beamOpacity;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(FX.beamRadius, FX.beamRadius * 0.6, FX.beamHeight, 6, 1, true).translate(
      0,
      FX.beamHeight / 2,
      0,
    ),
    beamMaterial,
  );
  root.add(ring, marker, beam);
  root.position.set(exit.x, 0, exit.y);
  let time = 0,
    reachedElapsed = 0,
    previousPhase = 'alive';
  function paint(phase) {
    const reached = phase === 'complete';
    const progress = Math.min(1, reachedElapsed / FX.reachedSeconds),
      k = 1 - (1 - progress) ** 2;
    ringMaterial.opacity = reached
      ? FX.ringOpacity + (1 - FX.ringOpacity) * k
      : FX.ringOpacity +
        (reducedMotion ? 0 : FX.ringPulseAmplitude * Math.sin((time * Math.PI * 2) / FX.ringPulseSeconds));
    marker.position.y =
      FX.markerHeight +
      (reducedMotion
        ? 0
        : reached
          ? FX.reachedRiseHeight * k
          : FX.bobAmplitude * Math.sin((time * Math.PI * 2) / FX.bobSeconds));
    marker.rotation.y = reducedMotion || reached ? 0 : time * FX.spinRadiansPerSecond;
    marker.scale.setScalar(reached && !reducedMotion ? 1 + FX.reachedScale * k : 1);
    beamMaterial.opacity = FX.beamOpacity * (reached ? 1 - k : 1);
  }
  function reset() {
    time = 0;
    reachedElapsed = 0;
    previousPhase = 'alive';
    paint('alive');
  }
  reset();
  return {
    root,
    reset,
    setExit(next) {
      root.visible = Boolean(next);
      if (!next) return;
      root.position.set(next.x, 0, next.y);
      ring.geometry.dispose();
      ring.geometry = ringGeometry(next);
      reset();
    },
    update({ phase, deltaSeconds, instant = false }) {
      if (instant) reset();
      const seconds = instant ? 0 : Math.max(0, deltaSeconds);
      time += seconds;
      if (phase === 'complete') reachedElapsed = previousPhase === 'complete' ? reachedElapsed + seconds : 0;
      else reachedElapsed = 0;
      paint(phase);
      previousPhase = phase;
    },
  };
}
