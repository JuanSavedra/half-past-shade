import * as THREE from 'three';
import { ISLANDS as I } from '../config.js';
import { variation } from './castle-kit.js';

export function createFloatingIsland(island, { grass = false } = {}) {
  const { radiusX, radiusY, depth, seed } = island;
  const positions = [],
    colors = [];
  const segments = 28;
  function triangle(a, b, c, tint) {
    const color = new THREE.Color(tint);
    for (const p of [a, b, c]) {
      positions.push(...p);
      colors.push(color.r, color.g, color.b);
    }
  }
  const rings = [
    { y: -0.06, radius: 1 },
    { y: -0.65, radius: 1.01 },
    { y: -depth * 0.62, radius: 0.7 },
    { y: -depth, radius: 0.12 },
  ].map((ring, band) =>
    Array.from({ length: segments }, (_, index) => {
      const angle = (index / segments) * Math.PI * 2;
      const scale = ring.radius * (band < 2 ? 1 : 0.83 + variation(index + seed) * 0.3);
      return [
        Math.cos(angle) * radiusX * scale + (band === 3 ? radiusX * 0.12 : 0),
        ring.y + (band < 2 ? 0 : (variation(index * 3 + seed) - 0.5) * 1.6),
        Math.sin(angle) * radiusY * scale,
      ];
    }),
  );
  for (let band = 0; band < rings.length - 1; band++)
    for (let index = 0; index < segments; index++) {
      const next = (index + 1) % segments;
      const palette = band === 0 ? I.grass : band === 1 ? I.cliff : I.underside;
      triangle(rings[band][index], rings[band][next], rings[band + 1][index], palette[(index + seed) % palette.length]);
      triangle(
        rings[band][next],
        rings[band + 1][next],
        rings[band + 1][index],
        palette[(index + seed + 1) % palette.length],
      );
    }
  for (let index = 0; index < segments; index++) {
    const next = (index + 1) % segments;
    triangle(
      [radiusX * 0.12, -depth - 0.5, 0],
      rings.at(-1)[index],
      rings.at(-1)[next],
      I.underside[index % I.underside.length],
    );
    if (grass)
      triangle(
        [0, -0.015, 0],
        [rings[0][next][0], -0.015, rings[0][next][2]],
        [rings[0][index][0], -0.015, rings[0][index][2]],
        I.grass[Math.floor(index / 3) % I.grass.length],
      );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }),
  );
}
