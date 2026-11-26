// Windmill view: canvas sails rewritten from the resolved sail vertices on every hour change (so what is drawn is
// exactly what casts the analytical shadow), a wooden spar along each sail, the hub box, and the plastered body.
// Nothing turns by real time: with the clock frozen the sails stand still. The whole mill fades when it hides the
// creature from the fixed camera, like tall castle stonework.
import * as THREE from 'three';
import { CASTLE, WINDMILL_VIEW as V } from '../../config.js';
import { WINDMILL_BLADE_ROLE, WINDMILL_HUB_ROLE, resolveWindmill } from '../../mechanisms/windmill.js';
import { createSightline } from '../sightline.js';

// Quads of the eight-vertex slab layout (index = 4·r + 2·s + a), corners in cyclic order.
const SLAB_QUADS = [
  [0, 1, 3, 2],
  [4, 5, 7, 6],
  [0, 1, 5, 4],
  [2, 3, 7, 6],
  [0, 2, 6, 4],
  [1, 3, 7, 5],
];
const TRIANGLE_COUNT = SLAB_QUADS.length * 2;

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const center = new THREE.Vector3();
const normal = new THREE.Vector3();
const edge = new THREE.Vector3();

/** Simulation (x, y, z-up) to Three.js (x, y-up, z). */
const toView = (target, vertex) => target.set(vertex.x, vertex.z, vertex.y);

/** Writes the slab's twelve triangles into `positions`, each wound to face away from the slab center. */
function writeSlab(positions, vertices) {
  center.set(0, 0, 0);
  for (const vertex of vertices) center.add(toView(a, vertex));
  center.divideScalar(vertices.length);
  let offset = 0;
  for (const quad of SLAB_QUADS) {
    for (const [i, j, k] of [
      [quad[0], quad[1], quad[2]],
      [quad[0], quad[2], quad[3]],
    ]) {
      toView(a, vertices[i]);
      toView(b, vertices[j]);
      toView(c, vertices[k]);
      normal.subVectors(b, a).cross(edge.subVectors(c, a));
      const outward = normal.dot(edge.subVectors(a, center)) >= 0;
      for (const point of outward ? [a, b, c] : [a, c, b]) {
        positions[offset++] = point.x;
        positions[offset++] = point.y;
        positions[offset++] = point.z;
      }
    }
  }
}

function slabMesh(material) {
  const positions = new Float32Array(TRIANGLE_COUNT * 9);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return {
    mesh,
    geometry,
    set(vertices) {
      writeSlab(positions, vertices);
      geometry.attributes.position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    },
  };
}

const material = (color, roughness) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, roughness, transparent: true });

export function createWindmillView(spec, context = {}) {
  const root = new THREE.Group();
  const materials = {
    sail: material(V.sailColor, 0.95),
    frame: material(V.frameColor, 0.85),
    body: material(V.bodyColor, 0.95),
    trim: material(V.trimColor, 0.9),
  };
  const box = new THREE.BoxGeometry(1, 1, 1);
  const geometries = [box];

  if (spec.body) {
    const { x, y, w, d, h, z0 = 0, post } = spec.body;
    const bottom = z0 > 0 && post !== undefined ? z0 : 0;
    if (bottom > 0) {
      // A post mill: the wooden post carries the raised buck.
      const mast = new THREE.Mesh(box, materials.frame);
      mast.scale.set(post, bottom, post);
      mast.position.set(x, bottom / 2, y);
      root.add(mast);
    }
    const body = new THREE.Mesh(box, materials.body);
    body.scale.set(w, h - bottom, d);
    body.position.set(x, (h + bottom) / 2, y);
    const trim = new THREE.Mesh(box, materials.trim);
    trim.scale.set(w + 0.08, V.trimHeight, d + 0.08);
    trim.position.set(x, h - V.trimHeight / 2 + 0.04, y);
    root.add(body, trim);
  }

  // The hub never moves; build it once from the resolved part.
  const hubPart = resolveWindmill(spec, 0).parts.find((part) => part.role === WINDMILL_HUB_ROLE);
  const hub = slabMesh(materials.frame);
  hub.set(hubPart.vertices);
  geometries.push(hub.geometry);
  root.add(hub.mesh);

  const hubCenter = new THREE.Vector3(spec.hub.x, spec.hub.z, spec.hub.y);
  const up = new THREE.Vector3(0, 1, 0);
  const tip = new THREE.Vector3();
  const sails = Array.from({ length: spec.blades.count }, () => {
    const sail = slabMesh(materials.sail);
    const spar = new THREE.Mesh(box, materials.frame);
    geometries.push(sail.geometry);
    root.add(sail.mesh, spar);
    return { sail, spar };
  });

  const sightline = createSightline(context.level);
  let boxes = [];
  let previousHour;

  return {
    root,
    update(state, frame, view) {
      if (frame.hour !== previousHour) {
        previousHour = frame.hour;
        const parts = frame.parts.filter((part) => part.structureId === spec.id);
        for (const part of parts) {
          if (part.role !== WINDMILL_BLADE_ROLE) continue;
          const { sail, spar } = sails[part.index];
          sail.set(part.vertices);
          // The spar runs from the hub center to the middle of the sail tip (vertices 4–7).
          tip.set(0, 0, 0);
          for (const vertex of part.vertices.slice(4)) tip.add(toView(a, vertex));
          tip.divideScalar(4);
          const length = tip.distanceTo(hubCenter);
          spar.scale.set(V.sparWidth, length, V.sparWidth);
          spar.position.addVectors(hubCenter, tip).multiplyScalar(0.5);
          spar.quaternion.setFromUnitVectors(up, edge.subVectors(tip, hubCenter).normalize());
        }
        boxes = parts.map(
          (part) =>
            new THREE.Box3(
              new THREE.Vector3(part.x - part.w / 2, part.z0, part.y - part.d / 2),
              new THREE.Vector3(part.x + part.w / 2, part.z1, part.y + part.d / 2),
            ),
        );
      }
      if (!view?.player) return;
      const target = sightline.hidesPlayer(boxes, view.player) ? CASTLE.occluderCutawayOpacity : 1;
      for (const entry of Object.values(materials)) sightline.fade(entry, target, view.deltaSeconds, view.instant);
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const entry of Object.values(materials)) entry.dispose();
      root.removeFromParent();
    },
  };
}

export default { type: 'windmill', create: createWindmillView };
