import * as THREE from 'three';
import { SHADOW_VIEW } from '../config.js';

export function createShadowRenderer({ stencilRef = 1 } = {}) {
  const geometry = new THREE.BufferGeometry();
  const material = new THREE.MeshBasicMaterial({
    color: SHADOW_VIEW.color,
    side: THREE.DoubleSide,
    depthWrite: false,
    transparent: true,
    opacity: SHADOW_VIEW.opacity,
    stencilWrite: true,
    stencilFunc: THREE.NotEqualStencilFunc,
    stencilRef,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.ReplaceStencilOp,
  });
  // Shade each ground pixel once, preserving paving detail at shadow overlaps.
  const root = new THREE.Mesh(geometry, material);
  root.renderOrder = -1;
  root.frustumCulled = false;
  root.visible = false;
  let previousShadows;

  return {
    root,
    update(shadows) {
      if (shadows === previousShadows) return;
      previousShadows = shadows;
      const vertexCount = shadows.reduce((sum, { polygon }) => sum + (polygon.length - 2) * 3, 0);
      root.visible = vertexCount > 0;
      if (!root.visible) return;

      let position = geometry.getAttribute('position');
      if (!position || position.count < vertexCount) {
        // Dispose the old GPU buffer before increasing capacity.
        geometry.dispose();
        position = new THREE.BufferAttribute(new Float32Array(vertexCount * 3 * 2), 3);
        position.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute('position', position);
      }
      let index = 0;
      for (const { polygon } of shadows) {
        for (let triangle = 1; triangle < polygon.length - 1; triangle++) {
          for (const point of [polygon[0], polygon[triangle], polygon[triangle + 1]]) {
            position.setXYZ(index++, point.x, SHADOW_VIEW.groundHeight, point.y);
          }
        }
      }
      position.needsUpdate = true;
      geometry.setDrawRange(0, vertexCount);
    },
  };
}
