// Convex low-poly volumes shared by tree/rock models and analytical shadows.
const length = (p) => Math.hypot(p.x, p.y, p.z);
const unit = (p) => {
  const n = length(p);
  return { x: p.x / n, y: p.y / n, z: p.z / n };
};
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

export function ellipsoidVertices(center, radii, seed = 0) {
  const phi = (1 + Math.sqrt(5)) / 2;
  const raw = [];
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      raw.push({ x: 0, y: a, z: b * phi }, { x: a, y: b * phi, z: 0 }, { x: a * phi, y: 0, z: b });
  const angle = seed * 0.71;
  return raw.map((vertex) => {
    const p = unit(vertex);
    return {
      x: center.x + (p.x * Math.cos(angle) - p.y * Math.sin(angle)) * radii.x,
      y: center.y + (p.x * Math.sin(angle) + p.y * Math.cos(angle)) * radii.y,
      z: Math.max(0, center.z + p.z * radii.z),
    };
  });
}

export function branchVertices(start, end, baseRadius, topRadius, sides = 7) {
  const axis = unit({ x: end.x - start.x, y: end.y - start.y, z: end.z - start.z });
  const u = unit(cross(axis, Math.abs(axis.z) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 }));
  const v = cross(axis, u);
  return [start, end].flatMap((center, ring) =>
    Array.from({ length: sides }, (_, index) => {
      const angle = (index / sides) * Math.PI * 2;
      const radius = ring === 0 ? baseRadius : topRadius;
      return {
        x: center.x + (u.x * Math.cos(angle) + v.x * Math.sin(angle)) * radius,
        y: center.y + (u.y * Math.cos(angle) + v.y * Math.sin(angle)) * radius,
        z: Math.max(0, center.z + (u.z * Math.cos(angle) + v.z * Math.sin(angle)) * radius),
      };
    }),
  );
}
