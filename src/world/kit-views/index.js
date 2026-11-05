// Visual registry for level structure types: every other file in this folder exports
// `types` (structure types it renders) and `build(structure, ctx)`, which may return
// a { update?(frame), dispose?() } instance. Views are presentation only.
const modules = import.meta.glob(['./*.js', '!./index.js'], { eager: true });

const registry = new Map();
const owners = new Map();
for (const [file, module] of Object.entries(modules)) {
  for (const type of module.types) {
    if (registry.has(type))
      throw new Error(`Kit view type "${type}" is declared by both ${owners.get(type)} and ${file}`);
    registry.set(type, module);
    owners.set(type, file);
  }
}

/** @param {string} type */
export function getKitView(type) {
  return registry.get(type);
}
