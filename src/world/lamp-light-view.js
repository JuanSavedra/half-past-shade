// Where lit lamps light the ground, drawn from the session's analytical light field. Presentation only: each lit
// lamp gets a warm pool over its reach disk with the lamp's own shadow polygons cut out of it (the same clipped
// polygons the death rule reads), plus a THREE.PointLight without shadow maps that only warms nearby models.
// Inside the pool the creature is exposed to that lamp; in the cut-out shadows only the moon (or sun) still decides.
import * as THREE from 'three';
import { LAMP_LIGHT_VIEW, SHADOW_VIEW } from '../config.js';
import { buildReachPolygon, cutRectangles } from '../shadow/night-layers.js';
import { GROUND_ORDER, STENCIL } from '../shadow/render.js';

/** @param {THREE.Material} material @param {object} stencil */
const withStencil = (material, stencil) => Object.assign(material, { stencilWrite: true, ...stencil });

/** @param {readonly { x: number, y: number }[][]} pieces Convex polygons. @returns {THREE.BufferGeometry} */
function fanGeometry(pieces) {
  const vertices = [];
  for (const piece of pieces) {
    for (let triangle = 1; triangle < piece.length - 1; triangle++) {
      for (const point of [piece[0], piece[triangle], piece[triangle + 1]]) vertices.push(point.x, 0, point.y);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  return geometry;
}

/**
 * The rim: one quad per pool edge, from the drawn (circumscribed) pool outward by rimWidth, without chasm voids.
 * @param {{ x: number, y: number, radius: number }} lamp @param {readonly { x: number, y: number, w: number, d: number }[]} voids
 */
function rimPieces(lamp, voids) {
  const count = Math.max(8, Math.floor(LAMP_LIGHT_VIEW.poolSegments));
  const inner = lamp.radius / Math.cos(Math.PI / count);
  const outer = inner + LAMP_LIGHT_VIEW.rimWidth;
  const at = (/** @type {number} */ k, /** @type {number} */ r) => {
    const angle = (2 * Math.PI * k) / count;
    return { x: lamp.x + r * Math.cos(angle), y: lamp.y + r * Math.sin(angle) };
  };
  const pieces = [];
  for (let k = 0; k < count; k++) {
    pieces.push(...cutRectangles([at(k, inner), at(k, outer), at(k + 1, outer), at(k + 1, inner)], voids));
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
 * One stencil pass per lit lamp, in lamp order: mask (the lamp's own shadows), pool (outside them and outside any
 * earlier pool, so overlaps never add brightness), rim (the lethal reach edge, outside the lamp's own shadows), and
 * unmask. Unlit lamps hide all four meshes and keep their point light at zero intensity.
 * @param {readonly import('../types.js').Lamp[]} lamps
 * @param {import('../types.js').Bounds} bounds
 * @param {readonly { x: number, y: number, w: number, d: number }[]} [voids] Chasm rectangles to leave unlit.
 * @returns {{ root: THREE.Group, update(session: import('../types.js').Session): void } | null}
 */
export function createLampLightView(lamps, bounds, voids = []) {
  if (lamps.length === 0) return null;
  const root = new THREE.Group();
  const height = SHADOW_VIEW.groundHeight + LAMP_LIGHT_VIEW.poolLift;
  const basic = (/** @type {THREE.MeshBasicMaterialParameters} */ parameters) =>
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...parameters });
  // Shared by every lamp: the stencil state does not depend on the lamp.
  const maskMaterial = withStencil(basic({ colorWrite: false }), {
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilRef: STENCIL.lampMask,
    stencilWriteMask: STENCIL.lampMask,
    stencilZPass: THREE.ReplaceStencilOp,
  });
  const unmaskMaterial = withStencil(basic({ colorWrite: false }), {
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilRef: 0,
    stencilWriteMask: STENCIL.lampMask,
    stencilZPass: THREE.ZeroStencilOp,
  });
  const poolMaterial = withStencil(basic({ color: LAMP_LIGHT_VIEW.poolColor, opacity: LAMP_LIGHT_VIEW.poolOpacity }), {
    stencilFunc: THREE.EqualStencilFunc,
    stencilRef: 0,
    stencilFuncMask: STENCIL.lampMask | STENCIL.poolLit,
    stencilWriteMask: STENCIL.poolLit,
    stencilZPass: THREE.InvertStencilOp,
  });
  const rimMaterial = withStencil(basic({ color: LAMP_LIGHT_VIEW.rimColor, opacity: LAMP_LIGHT_VIEW.rimOpacity }), {
    stencilFunc: THREE.EqualStencilFunc,
    stencilRef: 0,
    stencilFuncMask: STENCIL.lampMask,
    stencilWriteMask: 0,
  });

  const views = lamps.map((lamp, index) => {
    const order = GROUND_ORDER.firstLamp + index * 4;
    let maskGeometry = dynamicGeometry(0);
    const mask = new THREE.Mesh(maskGeometry, maskMaterial);
    const unmask = new THREE.Mesh(maskGeometry, unmaskMaterial);
    const pool = new THREE.Mesh(fanGeometry(cutRectangles(buildReachPolygon(lamp, bounds), voids)), poolMaterial);
    const rim = new THREE.Mesh(fanGeometry(rimPieces(lamp, voids)), rimMaterial);
    for (const [step, mesh] of [mask, pool, rim, unmask].entries()) {
      mesh.renderOrder = order + step;
      mesh.frustumCulled = false;
    }
    pool.position.y = height;
    rim.position.y = height;

    const light = new THREE.PointLight(
      LAMP_LIGHT_VIEW.pointLightColor,
      LAMP_LIGHT_VIEW.pointLightIntensity,
      lamp.radius * LAMP_LIGHT_VIEW.pointLightDistanceScale,
      LAMP_LIGHT_VIEW.pointLightDecay,
    );
    light.position.set(lamp.x, lamp.h, lamp.y);
    light.castShadow = false;
    // Unlit lamps keep their light at zero intensity: hiding it would change the light count and recompile materials.

    root.add(mask, pool, rim, unmask, light);
    return {
      id: lamp.id,
      /** @type {readonly import('../types.js').ShadowPolygon[] | null} */
      shadows: null,
      /** @param {readonly import('../types.js').ShadowPolygon[] | null} shadows */
      show(shadows) {
        const lit = shadows !== null;
        pool.visible = lit;
        rim.visible = lit;
        light.intensity = lit ? LAMP_LIGHT_VIEW.pointLightIntensity : 0;
        mask.visible = unmask.visible = lit && shadows.length > 0;
        if (shadows === this.shadows || !lit) {
          this.shadows = shadows;
          return;
        }
        this.shadows = shadows;
        let vertexCount = 0;
        for (const { polygon } of shadows) vertexCount += Math.max(0, polygon.length - 2) * 3;
        let position = /** @type {THREE.BufferAttribute} */ (maskGeometry.getAttribute('position'));
        if (position.count < vertexCount) {
          maskGeometry.dispose();
          maskGeometry = dynamicGeometry(vertexCount * 2);
          mask.geometry = maskGeometry;
          unmask.geometry = maskGeometry;
          position = /** @type {THREE.BufferAttribute} */ (maskGeometry.getAttribute('position'));
        }
        let vertex = 0;
        for (const { polygon } of shadows) {
          for (let triangle = 1; triangle < polygon.length - 1; triangle++) {
            const a = polygon[0];
            const b = polygon[triangle];
            const c = polygon[triangle + 1];
            position.setXYZ(vertex++, a.x, height, a.y);
            position.setXYZ(vertex++, b.x, height, b.y);
            position.setXYZ(vertex++, c.x, height, c.y);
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
        let shadows = null;
        for (const light of field.lights) if (light.kind === 'lamp' && light.id === view.id) shadows = light.shadows;
        view.show(shadows);
      }
    },
  };
}
