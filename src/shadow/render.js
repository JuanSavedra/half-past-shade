import * as THREE from 'three';
import { SHADOW_VIEW, NIGHT_VIEW } from '../config.js';
import { buildReachPolygon, clipGroundPolygons, getRenderLayers } from './night-layers.js';
import { clipHullToBounds } from './geometry.js';
import { resolveShadowStyle } from './style.js';
import { disposeObject3D } from '../app/dispose.js';

/**
 * Stencil layout. The active island draws first (negative render orders) and owns the low bits: directional shade
 * and outlines in bit 0, a lamp's own shadow mask in bit 1, and lit pools in bit 2 so overlapping pools never add
 * brightness. Earlier islands draw afterwards and replace whole values from BACKDROP_STENCIL_BASE upward, which can
 * never equal an active-island value.
 */
const STENCIL_SHADE = 1;
const STENCIL_LAMP_SHADOW = 2;
const STENCIL_POOL = 4;
export const BACKDROP_STENCIL_BASE = 8;

/** @param {readonly (readonly {x:number,y:number}[])[]} polygons */
function triangleVertexCount(polygons) {
  let count = 0;
  for (const polygon of polygons) count += Math.max(0, polygon.length - 2) * 3;
  return count;
}

/** Fan-triangulates convex ground polygons into `position`, from vertex 0. */
function fillTriangles(position, polygons, height) {
  let index = 0;
  for (const polygon of polygons) {
    const first = polygon[0];
    for (let i = 1; i < polygon.length - 1; i++) {
      const b = polygon[i],
        c = polygon[i + 1];
      position.setXYZ(index++, first.x, height, first.y);
      position.setXYZ(index++, b.x, height, b.y);
      position.setXYZ(index++, c.x, height, c.y);
    }
  }
}

/** Rewrites a dynamic geometry in place, growing its buffer with headroom only when needed. @returns {number} vertices */
function writePolygons(geometry, polygons, height) {
  const count = triangleVertexCount(polygons);
  let position = geometry.getAttribute('position');
  if (!position || position.count < count) {
    // Dispose the old GPU buffer before increasing capacity.
    geometry.dispose();
    position = new THREE.BufferAttribute(new Float32Array(Math.max(1, count) * 6), 3);
    position.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', position);
  }
  fillTriangles(position, polygons, height);
  position.needsUpdate = true;
  geometry.setDrawRange(0, count);
  return count;
}

function polygonGeometry(polygons, height) {
  const position = new THREE.BufferAttribute(new Float32Array(triangleVertexCount(polygons) * 3), 3);
  fillTriangles(position, polygons, height);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  return geometry;
}

export function createShadowRenderer({ stencilRef = STENCIL_SHADE } = {}) {
  const geometry = new THREE.BufferGeometry();
  const material = new THREE.MeshBasicMaterial({
    color: resolveShadowStyle(false).sun.fillColor,
    side: THREE.DoubleSide,
    depthWrite: false,
    transparent: true,
    opacity: resolveShadowStyle(false).sun.fillOpacity,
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

  /** @returns {boolean} Whether any triangle remains to draw. */
  function updatePolygons(polygons) {
    root.visible = writePolygons(geometry, polygons, SHADOW_VIEW.groundHeight) > 0;
    return root.visible;
  }

  return {
    root,
    updatePolygons,
    /** @returns {boolean} Whether any triangle remains to draw. */
    update(shadows) {
      if (shadows === previousShadows) return root.visible;
      previousShadows = shadows;
      return updatePolygons(shadows.map((shadow) => shadow.polygon));
    },
  };
}

// Presentation strips only. The analytical field remains the source of safety.
function outlinePolygons(shadows, width, bounds) {
  const strips = [];
  for (const { polygon } of shadows) {
    const area = polygon.reduce((sum, a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      return sum + a.x * b.y - b.x * a.y;
    }, 0);
    if (Math.abs(area) < 1e-9) continue;
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i],
        b = polygon[(i + 1) % polygon.length];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length < 1e-6) continue;
      if (
        [
          ['x', bounds.minX],
          ['x', bounds.maxX],
          ['y', bounds.minY],
          ['y', bounds.maxY],
        ].some(([axis, limit]) => Math.abs(a[axis] - limit) <= 1e-6 && Math.abs(b[axis] - limit) <= 1e-6)
      )
        continue;
      const tx = (b.x - a.x) / length,
        ty = (b.y - a.y) / length;
      const nx = Math.sign(area) * ty,
        ny = -Math.sign(area) * tx;
      const start = { x: a.x - tx * width, y: a.y - ty * width };
      const end = { x: b.x + tx * width, y: b.y + ty * width };
      strips.push(
        clipHullToBounds(
          [
            start,
            end,
            { x: end.x + nx * width, y: end.y + ny * width },
            { x: start.x + nx * width, y: start.y + ny * width },
          ],
          bounds,
        ),
      );
    }
  }
  return strips;
}

/** The playable island reads the complete field. Earlier islands keep the lightweight shadow-only renderer above. */
export function createLightFieldRenderer({ bounds, lamps = [], voids = [] }) {
  const root = new THREE.Group();
  let style = resolveShadowStyle(false),
    disposed = false;
  const directional = createShadowRenderer();
  Object.assign(directional.root.material, { stencilFuncMask: STENCIL_SHADE, stencilWriteMask: STENCIL_SHADE });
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
      stencilFuncMask: STENCIL_SHADE,
      stencilWriteMask: 0,
    }),
  );
  // After the outline, which marks its strips as shade so the overlay never covers them.
  overlay.renderOrder = -28;
  overlay.visible = false;
  overlay.frustumCulled = false;
  const outline = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      stencilWrite: true,
      stencilFunc: THREE.EqualStencilFunc,
      stencilRef: 0,
      stencilFuncMask: STENCIL_SHADE,
      stencilWriteMask: STENCIL_SHADE,
      stencilZPass: THREE.IncrementStencilOp,
    }),
  );
  outline.renderOrder = -29;
  outline.frustumCulled = false;
  outline.visible = false;
  root.add(directional.root, outline, overlay);
  const pools = lamps.map((lamp, index) => {
    const config = NIGHT_VIEW.pool;
    const mask = createShadowRenderer({ stencilRef: STENCIL_LAMP_SHADOW });
    mask.root.position.y = config.height - SHADOW_VIEW.groundHeight;
    mask.root.renderOrder = -26 + index * 5;
    Object.assign(mask.root.material, {
      colorWrite: false,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilWriteMask: STENCIL_LAMP_SHADOW,
    });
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
        stencilFuncMask: STENCIL_LAMP_SHADOW | STENCIL_POOL,
        stencilWriteMask: STENCIL_POOL,
        stencilZPass: THREE.InvertStencilOp,
      }),
    );
    pool.renderOrder = mask.root.renderOrder + 1;
    const radius = lamp.radius / Math.cos(Math.PI / config.segments);
    const at = (i, r) => ({
      x: lamp.x + r * Math.cos((i * 2 * Math.PI) / config.segments),
      y: lamp.y + r * Math.sin((i * 2 * Math.PI) / config.segments),
    });
    const ring = (inner, outer) =>
      clipGroundPolygons(
        Array.from({ length: config.segments }, (_, i) =>
          clipHullToBounds([at(i, inner), at(i, outer), at(i + 1, outer), at(i + 1, inner)], bounds),
        ),
        voids,
      );
    const rim = new THREE.Mesh(
      polygonGeometry(ring(radius, radius + config.rimWidth), config.height),
      pool.material.clone(),
    );
    rim.material.color.set(config.rimColor);
    rim.material.opacity = config.rimOpacity;
    Object.assign(rim.material, {
      stencilFuncMask: STENCIL_LAMP_SHADOW,
      stencilWriteMask: 0,
      stencilZPass: THREE.KeepStencilOp,
    });
    rim.renderOrder = mask.root.renderOrder + 2;
    const reachRing = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    reachRing.renderOrder = mask.root.renderOrder + 3;
    const clearMaterial = mask.root.material.clone();
    clearMaterial.stencilRef = 0;
    clearMaterial.stencilZPass = THREE.ZeroStencilOp;
    const unmask = new THREE.Mesh(mask.root.geometry, clearMaterial);
    unmask.position.copy(mask.root.position);
    unmask.renderOrder = mask.root.renderOrder + 4;
    for (const mesh of [pool, rim, reachRing, unmask]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
    }
    root.add(mask.root, pool, rim, reachRing, unmask);
    return { id: lamp.id, mask, pool, rim, reachRing, unmask, ring, radius, shadows: null, masked: false };
  });
  let previousField, previousDirectional, previousKind, outlineShadows, outlineWidth;
  let warned = false;
  /** Ground polygons of the shadows, minus chasm voids: no layer is drawn over a drop. */
  const clippedPolygons = (shadows) => {
    const polygons = shadows.map((shadow) => shadow.polygon);
    return voids.length ? clipGroundPolygons(polygons, voids) : polygons;
  };
  return {
    root,
    setStyle(next) {
      if (disposed || style === next) return;
      style = next;
      previousField = null;
      for (const view of pools) {
        const poolStyle = style.lampPool,
          normal = NIGHT_VIEW.pool;
        view.pool.material.color.set(poolStyle?.fillColor ?? normal.color);
        view.pool.material.opacity = poolStyle?.fillOpacity ?? normal.opacity;
        view.rim.material.color.set(poolStyle?.rimColor ?? normal.rimColor);
        view.rim.material.opacity = poolStyle?.rimOpacity ?? normal.rimOpacity;
        const inner = poolStyle ? Math.max(0, view.radius - poolStyle.rimWidth) : view.radius;
        const outer = poolStyle ? view.radius : view.radius + normal.rimWidth;
        writePolygons(view.rim.geometry, view.ring(inner, outer), normal.height);
        if (poolStyle) {
          view.reachRing.material.color.set(poolStyle.reachRingColor);
          view.reachRing.material.opacity = poolStyle.reachRingOpacity;
          writePolygons(
            view.reachRing.geometry,
            view.ring(view.radius, view.radius + poolStyle.reachRingWidth),
            normal.height,
          );
        }
      }
    },
    update(field, activeDirectional) {
      if (disposed || field === previousField) return;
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
        directional.updatePolygons(clippedPolygons(previousDirectional));
      }
      previousKind = activeDirectional === undefined ? layers.directional.kind : activeDirectional;
      const fill = previousKind === 'moon' ? style.moon : style.sun;
      directional.root.material.color.set(fill.fillColor);
      directional.root.material.opacity = fill.fillOpacity;
      outline.visible = Boolean(style.outline && previousKind && previousDirectional.length);
      if (outline.visible) {
        outline.material.color.set(style.outline.color);
        outline.material.opacity = style.outline.opacity;
        if (outlineShadows !== previousDirectional || outlineWidth !== style.outline.width) {
          outlineShadows = previousDirectional;
          outlineWidth = style.outline.width;
          writePolygons(
            outline.geometry,
            clipGroundPolygons(outlinePolygons(previousDirectional, outlineWidth, bounds), voids),
            SHADOW_VIEW.groundHeight,
          );
        }
      }
      overlay.material.color.set(style.litGround?.color ?? NIGHT_VIEW.moonLitOverlay.color);
      overlay.material.opacity = style.litGround?.opacity ?? NIGHT_VIEW.moonLitOverlay.opacity;
      overlay.visible = style.litGround ? previousKind !== null : layers.moonLit;
      for (const view of pools) {
        const source = layers.pools.find((pool) => pool.id === view.id);
        if (source && source.shadows !== view.shadows) {
          view.shadows = source.shadows;
          // Clipping can empty a non-empty shadow list (every shadow over a chasm): never redraw stale triangles.
          view.masked = view.mask.updatePolygons(clippedPolygons(source.shadows));
        }
        view.pool.visible = view.rim.visible = Boolean(source);
        view.reachRing.visible = Boolean(source && style.lampPool);
        view.mask.root.visible = view.unmask.visible = Boolean(source) && view.masked;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeObject3D(root);
    },
  };
}
