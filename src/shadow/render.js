import * as THREE from 'three';
import { SHADOW_VIEW, NIGHT_VIEW } from '../config.js';
import { buildReachPolygon, clipGroundPolygons, getRenderLayers } from './night-layers.js';
import { clipHullToBounds } from './geometry.js';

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

function polygonGeometry(polygons, height) {
  const vertices = [];
  for (const polygon of polygons)
    for (let i = 1; i < polygon.length - 1; i++)
      for (const point of [polygon[0], polygon[i], polygon[i + 1]]) vertices.push(point.x, height, point.y);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  return geometry;
}

/** The playable island reads the complete field. Earlier islands keep the lightweight shadow-only renderer above. */
export function createLightFieldRenderer({ bounds, lamps = [], voids = [] }) {
  const root = new THREE.Group();
  const directional = createShadowRenderer();
  Object.assign(directional.root.material, { stencilFuncMask: 1, stencilWriteMask: 1 });
  directional.root.renderOrder = -30;
  const rectangle = [
    { x: bounds.minX, y: bounds.minY },
    { x: bounds.maxX, y: bounds.minY },
    { x: bounds.maxX, y: bounds.maxY },
    { x: bounds.minX, y: bounds.maxY },
  ];
  const overlay = new THREE.Mesh(
    polygonGeometry(clipGroundPolygons([rectangle], voids), NIGHT_VIEW.moonLitOverlay.height),
    new THREE.MeshBasicMaterial({
      color: NIGHT_VIEW.moonLitOverlay.color,
      opacity: NIGHT_VIEW.moonLitOverlay.opacity,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      stencilWrite: true,
      stencilRef: 0,
      stencilFunc: THREE.EqualStencilFunc,
      stencilFuncMask: 1,
      stencilWriteMask: 0,
    }),
  );
  overlay.renderOrder = -29;
  overlay.visible = false;
  overlay.frustumCulled = false;
  root.add(directional.root, overlay);
  const pools = lamps.map((lamp, index) => {
    const config = NIGHT_VIEW.pool;
    const mask = createShadowRenderer({ stencilRef: 2 });
    mask.root.position.y = config.height - SHADOW_VIEW.groundHeight;
    mask.root.renderOrder = -28 + index * 4;
    Object.assign(mask.root.material, { colorWrite: false, stencilFunc: THREE.AlwaysStencilFunc, stencilWriteMask: 2 });
    const pool = new THREE.Mesh(
      polygonGeometry(clipGroundPolygons([buildReachPolygon(lamp, bounds)], voids), config.height),
      new THREE.MeshBasicMaterial({
        color: config.color,
        opacity: config.opacity,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        stencilWrite: true,
        stencilRef: 0,
        stencilFunc: THREE.EqualStencilFunc,
        stencilFuncMask: 6,
        stencilWriteMask: 4,
        stencilZPass: THREE.InvertStencilOp,
      }),
    );
    pool.renderOrder = mask.root.renderOrder + 1;
    const radius = lamp.radius / Math.cos(Math.PI / config.segments);
    const at = (i, r) => ({
      x: lamp.x + r * Math.cos((i * 2 * Math.PI) / config.segments),
      y: lamp.y + r * Math.sin((i * 2 * Math.PI) / config.segments),
    });
    const ring = Array.from({ length: config.segments }, (_, i) => [
      at(i, radius),
      at(i, radius + config.rimWidth),
      at(i + 1, radius + config.rimWidth),
      at(i + 1, radius),
    ]);
    const rim = new THREE.Mesh(
      polygonGeometry(
        clipGroundPolygons(
          ring.map((polygon) => clipHullToBounds(polygon, bounds)),
          voids,
        ),
        config.height,
      ),
      pool.material.clone(),
    );
    rim.material.color.set(config.rimColor);
    rim.material.opacity = config.rimOpacity;
    Object.assign(rim.material, { stencilFuncMask: 2, stencilWriteMask: 0, stencilZPass: THREE.KeepStencilOp });
    rim.renderOrder = mask.root.renderOrder + 2;
    const clearMaterial = mask.root.material.clone();
    clearMaterial.stencilRef = 0;
    clearMaterial.stencilZPass = THREE.ZeroStencilOp;
    const unmask = new THREE.Mesh(mask.root.geometry, clearMaterial);
    unmask.position.copy(mask.root.position);
    unmask.renderOrder = mask.root.renderOrder + 3;
    for (const mesh of [pool, rim, unmask]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
    }
    root.add(mask.root, pool, rim, unmask);
    return { id: lamp.id, mask, pool, rim, unmask, shadows: null };
  });
  let previousField, previousDirectional, previousKind;
  let warned = false;
  const clipped = (shadows) =>
    voids.length
      ? shadows.flatMap((shadow) =>
          clipGroundPolygons([shadow.polygon], voids).map((polygon) => ({ ...shadow, polygon })),
        )
      : shadows;
  return {
    root,
    update(field) {
      if (field === previousField) return;
      previousField = field;
      const layers = getRenderLayers(field);
      if (
        import.meta.env.DEV &&
        !warned &&
        field.lights.some((light) => light.kind === 'sun') &&
        field.lights.some((light) => light.kind === 'moon')
      ) {
        console.warn('Sun and moon are both active; presenting the combined directional shadows.');
        warned = true;
      }
      if (layers.directional.shadows !== previousDirectional) {
        previousDirectional = layers.directional.shadows;
        directional.update(clipped(previousDirectional));
      }
      if (layers.directional.kind !== previousKind) {
        previousKind = layers.directional.kind;
        const style = previousKind === 'moon' ? NIGHT_VIEW.moonShadow : SHADOW_VIEW;
        directional.root.material.color.set(style.color);
        directional.root.material.opacity = style.opacity;
      }
      overlay.visible = layers.moonLit;
      for (const view of pools) {
        const source = layers.pools.find((pool) => pool.id === view.id);
        view.pool.visible = view.rim.visible = Boolean(source);
        view.mask.root.visible = view.unmask.visible = Boolean(source?.shadows.length);
        if (source && source.shadows !== view.shadows) {
          view.shadows = source.shadows;
          view.mask.update(clipped(source.shadows));
          view.unmask.visible = view.mask.root.visible;
        }
      }
    },
  };
}
