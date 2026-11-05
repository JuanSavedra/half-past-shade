// Where lit lamps light the ground, drawn from the session's analytical light field. Presentation only: each lit
// lamp gets a warm pool over its reach disk with the lamp's own shadow polygons cut out of it (the same clipped
// polygons the death rule reads), plus a THREE.PointLight without shadow maps that only warms nearby models.
// Inside the pool the creature is exposed to that lamp; in the cut-out shadows only the moon (or sun) still decides.
import * as THREE from 'three';
import { LAMP_LIGHT_VIEW, SHADOW_VIEW } from '../config.js';

/** First stencil value used by lamp shadows; below it are the ground shadows (1) and earlier islands (2+). */
const STENCIL_BASE = 128;
/** Ground shadows use renderOrder -1; lamp masks and pools draw after them, one lamp at a time. */
const RENDER_ORDER_BASE = 10;

/**
 * Keeps the part of a convex polygon where a*x + b*y <= c (Sutherland-Hodgman against one half-plane).
 * @param {Array<{ x: number, y: number }>} polygon @param {number} a @param {number} b @param {number} c
 */
function clipHalfPlane(polygon, a, b, c) {
  const out = [];
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    const dp = a * p.x + b * p.y - c;
    const dq = a * q.x + b * q.y - c;
    if (dp <= 0) out.push(p);
    if (dp * dq < 0) {
      const t = dp / (dp - dq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return out;
}

/**
 * The pool disk as convex pieces with the chasm voids cut out, so no light floats over a drop.
 * @param {{ x: number, y: number, radius: number }} lamp @param {readonly { x: number, y: number, w: number, d: number }[]} voids
 */
function poolPieces(lamp, voids) {
  const disk = Array.from({ length: LAMP_LIGHT_VIEW.poolSegments }, (_, i) => {
    const angle = (i / LAMP_LIGHT_VIEW.poolSegments) * Math.PI * 2;
    return { x: lamp.x + Math.cos(angle) * lamp.radius, y: lamp.y + Math.sin(angle) * lamp.radius };
  });
  let pieces = [disk];
  for (const v of voids) {
    const [x0, x1, y0, y1] = [v.x - v.w / 2, v.x + v.w / 2, v.y - v.d / 2, v.y + v.d / 2];
    pieces = pieces.flatMap((piece) => [
      clipHalfPlane(piece, 1, 0, x0),
      clipHalfPlane(piece, -1, 0, -x1),
      clipHalfPlane(clipHalfPlane(clipHalfPlane(piece, -1, 0, -x0), 1, 0, x1), 0, 1, y0),
      clipHalfPlane(clipHalfPlane(clipHalfPlane(piece, -1, 0, -x0), 1, 0, x1), 0, -1, -y1),
    ]);
    pieces = pieces.filter((piece) => piece.length >= 3);
  }
  return pieces;
}

/** @param {number} capacity */
function dynamicGeometry(capacity) {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
  position.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  return geometry;
}

/**
 * @param {readonly import('../types.js').Lamp[]} lamps
 * @param {readonly { x: number, y: number, w: number, d: number }[]} [voids] Chasm rectangles to leave unlit.
 * @returns {{ root: THREE.Group, update(session: import('../types.js').Session): void } | null}
 */
export function createLampLightView(lamps, voids = []) {
  if (lamps.length === 0) return null;
  const root = new THREE.Group();
  const height = SHADOW_VIEW.groundHeight + LAMP_LIGHT_VIEW.poolLift;

  const views = lamps.map((lamp, index) => {
    const stencilRef = STENCIL_BASE + index;
    // Lamp shadows only mark the stencil; the pool skips marked pixels, so shadows read as holes in the light.
    let maskGeometry = dynamicGeometry(0);
    // Transparent, so it sorts after the ground shadows (which would otherwise overwrite its stencil marks).
    const maskMaterial = new THREE.MeshBasicMaterial({
      transparent: true,
      colorWrite: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      stencilWrite: true,
      stencilRef,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilZPass: THREE.ReplaceStencilOp,
    });
    const mask = new THREE.Mesh(maskGeometry, maskMaterial);
    mask.renderOrder = RENDER_ORDER_BASE + index * 2;
    mask.frustumCulled = false;

    const poolVertices = [];
    for (const piece of poolPieces(lamp, voids)) {
      for (let triangle = 1; triangle < piece.length - 1; triangle++) {
        for (const point of [piece[0], piece[triangle], piece[triangle + 1]]) poolVertices.push(point.x, 0, point.y);
      }
    }
    const poolGeometry = new THREE.BufferGeometry();
    poolGeometry.setAttribute('position', new THREE.Float32BufferAttribute(poolVertices, 3));
    const poolMaterial = new THREE.MeshBasicMaterial({
      color: LAMP_LIGHT_VIEW.poolColor,
      transparent: true,
      opacity: LAMP_LIGHT_VIEW.poolOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      stencilWrite: true,
      stencilRef,
      stencilFunc: THREE.NotEqualStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.KeepStencilOp,
      stencilZPass: THREE.KeepStencilOp,
    });
    const pool = new THREE.Mesh(poolGeometry, poolMaterial);
    pool.position.y = height;
    pool.renderOrder = RENDER_ORDER_BASE + index * 2 + 1;

    const light = new THREE.PointLight(
      LAMP_LIGHT_VIEW.pointLightColor,
      LAMP_LIGHT_VIEW.pointLightIntensity,
      lamp.radius * LAMP_LIGHT_VIEW.pointLightDistanceScale,
      LAMP_LIGHT_VIEW.pointLightDecay,
    );
    light.position.set(lamp.x, lamp.h, lamp.y);
    light.castShadow = false;
    // Unlit lamps keep their light at zero intensity: hiding it would change the light count and recompile materials.

    root.add(mask, pool, light);
    return {
      id: lamp.id,
      mask,
      pool,
      light,
      /** @type {readonly import('../types.js').ShadowPolygon[] | null} */
      shadows: null,
      /** @param {readonly import('../types.js').ShadowPolygon[] | null} shadows */
      show(shadows) {
        const lit = shadows !== null;
        pool.visible = lit;
        light.intensity = lit ? LAMP_LIGHT_VIEW.pointLightIntensity : 0;
        mask.visible = lit && shadows.length > 0;
        if (shadows === this.shadows || !lit) {
          this.shadows = shadows;
          return;
        }
        this.shadows = shadows;
        const vertexCount = shadows.reduce((sum, { polygon }) => sum + Math.max(0, polygon.length - 2) * 3, 0);
        let position = /** @type {THREE.BufferAttribute} */ (maskGeometry.getAttribute('position'));
        if (position.count < vertexCount) {
          maskGeometry.dispose();
          maskGeometry = dynamicGeometry(vertexCount * 2);
          mask.geometry = maskGeometry;
          position = /** @type {THREE.BufferAttribute} */ (maskGeometry.getAttribute('position'));
        }
        let vertex = 0;
        for (const { polygon } of shadows) {
          for (let triangle = 1; triangle < polygon.length - 1; triangle++) {
            for (const point of [polygon[0], polygon[triangle], polygon[triangle + 1]]) {
              position.setXYZ(vertex++, point.x, height, point.y);
            }
          }
        }
        position.needsUpdate = true;
        maskGeometry.setDrawRange(0, vertexCount);
      },
    };
  });
  for (const view of views) view.show(null);

  let previousField = null;
  return {
    root,
    update(session) {
      const { field } = session;
      if (field === previousField) return;
      previousField = field;
      for (const view of views) {
        const region = field.lights.find((light) => light.kind === 'lamp' && light.id === view.id);
        view.show(region ? region.shadows : null);
      }
    },
  };
}
