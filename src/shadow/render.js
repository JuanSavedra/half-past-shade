// Ground layers drawn from the session's analytical light field: the directional shadows (sun or moon palette)
// and, while the moon is the active light, a silver wash over the ground it lights. Presentation only; the
// drawn polygons are the same clipped polygons the death rule reads, and the GPU shadow map is never used.
import * as THREE from 'three';
import { NIGHT_VIEW, SHADOW_VIEW } from '../config.js';
import { cutRectangles, getRenderLayers } from './night-layers.js';

/**
 * Stencil layout shared by the ground layers. The low bits hold the directional-shadow mark of each island
 * (1 for the current stage, 2+ for the earlier islands below it); lamp pools use the high bits.
 */
export const STENCIL = Object.freeze({
  islandMask: 0x1f,
  lampMask: 0x20, // pixel inside the shadows of the lamp being drawn (cleared after each lamp)
  poolLit: 0x40, // pixel already lit by a pool (overlapping pools never add brightness)
});

/** Transparent render orders: directional shadows, then the moonlight wash, then lamp pools (lamp-light-view). */
export const GROUND_ORDER = Object.freeze({ directional: -30, moonLit: -29, firstLamp: -28 });

/**
 * @param {{
 *   stencilRef?: number,
 *   bounds?: import('../types.js').Bounds,
 *   voids?: readonly { x: number, y: number, w: number, d: number }[],
 * }} [options] Without `bounds` no moonlight wash is drawn (the earlier islands of the backdrop).
 */
export function createShadowRenderer({ stencilRef = 1, bounds, voids = [] } = {}) {
  const root = new THREE.Group();
  const geometry = new THREE.BufferGeometry();
  const sunColor = new THREE.Color(SHADOW_VIEW.color);
  const moonColor = new THREE.Color(NIGHT_VIEW.moonShadow.color);
  const material = new THREE.MeshBasicMaterial({
    color: SHADOW_VIEW.color,
    side: THREE.DoubleSide,
    depthWrite: false,
    transparent: true,
    opacity: SHADOW_VIEW.opacity,
    stencilWrite: true,
    stencilFunc: THREE.NotEqualStencilFunc,
    stencilRef,
    stencilFuncMask: STENCIL.islandMask,
    stencilWriteMask: STENCIL.islandMask,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.ReplaceStencilOp,
  });
  // Shade each ground pixel once, preserving paving detail at shadow overlaps.
  const shade = new THREE.Mesh(geometry, material);
  shade.renderOrder = GROUND_ORDER.directional;
  shade.frustumCulled = false;
  shade.visible = false;
  root.add(shade);

  /** @type {THREE.Mesh | null} */
  let moonLit = null;
  if (bounds) {
    const { minX, maxX, minY, maxY } = bounds;
    const rectangle = [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
    ];
    const vertices = [];
    for (const piece of cutRectangles(rectangle, voids)) {
      for (let triangle = 1; triangle < piece.length - 1; triangle++) {
        for (const point of [piece[0], piece[triangle], piece[triangle + 1]]) vertices.push(point.x, 0, point.y);
      }
    }
    const washGeometry = new THREE.BufferGeometry();
    washGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    // Paints only where this island's directional shadows did not mark the stencil: the moonlit, lethal ground.
    const washMaterial = new THREE.MeshBasicMaterial({
      color: NIGHT_VIEW.moonLitOverlay.color,
      transparent: true,
      opacity: NIGHT_VIEW.moonLitOverlay.opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      stencilWrite: true,
      stencilFunc: THREE.NotEqualStencilFunc,
      stencilRef,
      stencilFuncMask: STENCIL.islandMask,
      stencilWriteMask: 0,
    });
    moonLit = new THREE.Mesh(washGeometry, washMaterial);
    moonLit.position.y = SHADOW_VIEW.groundHeight + NIGHT_VIEW.moonLitOverlay.lift;
    moonLit.renderOrder = GROUND_ORDER.moonLit;
    moonLit.frustumCulled = false;
    moonLit.visible = false;
    root.add(moonLit);
  }

  /** @type {import('../types.js').LightField | undefined} */
  let previousField;
  /** @type {readonly import('../types.js').ShadowPolygon[] | undefined} */
  let previousShadows;
  /** @type {'sun' | 'moon' | null} */
  let previousKind = null;
  let warned = false;

  /** @param {readonly import('../types.js').ShadowPolygon[]} shadows */
  function rebuild(shadows) {
    let vertexCount = 0;
    for (const { polygon } of shadows) vertexCount += Math.max(0, polygon.length - 2) * 3;
    shade.visible = vertexCount > 0;
    if (!shade.visible) return;
    let position = /** @type {THREE.BufferAttribute | undefined} */ (geometry.getAttribute('position'));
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
        const a = polygon[0];
        const b = polygon[triangle];
        const c = polygon[triangle + 1];
        position.setXYZ(index++, a.x, SHADOW_VIEW.groundHeight, a.y);
        position.setXYZ(index++, b.x, SHADOW_VIEW.groundHeight, b.y);
        position.setXYZ(index++, c.x, SHADOW_VIEW.groundHeight, c.y);
      }
    }
    position.needsUpdate = true;
    geometry.setDrawRange(0, vertexCount);
  }

  return {
    root,
    /** @param {import('../types.js').LightField} field */
    update(field) {
      if (field === previousField) return;
      previousField = field;
      const layers = getRenderLayers(field);
      const { kind, shadows } = layers.directional;
      if (kind !== previousKind) {
        previousKind = kind;
        const night = kind === 'moon';
        material.color.copy(night ? moonColor : sunColor);
        material.opacity = night ? NIGHT_VIEW.moonShadow.opacity : SHADOW_VIEW.opacity;
      }
      if (shadows !== previousShadows) {
        previousShadows = shadows;
        rebuild(shadows);
      }
      if (moonLit) moonLit.visible = layers.moonLit;
      if (import.meta.env.DEV && !warned && kind === 'sun' && field.lights.some((light) => light.kind === 'moon')) {
        warned = true;
        console.warn('Sun and moon are both active; drawing both shadows with the sun palette');
      }
    },
  };
}
