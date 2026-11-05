// Visual registry for mechanism types: every other file in this folder default-exports
// { type, create(spec) } whose `type` equals its file name; create returns
// { root, update(state, frame), dispose() }. Types without a view use the fallback.
// Views draw the resolved frame only and never interpolate by real time.
import * as THREE from 'three';
import fallbackView from './fallback.js';

/** @param {Record<string, any>} modules */
function viewsFromGlob(modules) {
  const views = new Map();
  for (const [path, module] of Object.entries(modules)) {
    const stem = path.slice(path.lastIndexOf('/') + 1).replace(/\.js$/, '');
    const view = module.default;
    if (!view || view.type !== stem) throw new Error(`Mechanism view ${path} must default-export type "${stem}"`);
    views.set(stem, view);
  }
  return views;
}

const defaultViews = viewsFromGlob(import.meta.glob(['./*.js', '!./index.js', '!./fallback.js'], { eager: true }));

/**
 * @param {readonly { id: string, type: string }[]} specs
 * @param {Map<string, { create(spec: any): any }>} [views]
 */
export function createMechanismViews(specs, views = defaultViews) {
  const root = new THREE.Group();
  const instances = specs.map((spec) => {
    const instance = (views.get(spec.type) ?? fallbackView).create(spec);
    root.add(instance.root);
    return { id: spec.id, instance };
  });
  return {
    root,
    update(session) {
      const frame = session.mechanisms;
      for (const { id, instance } of instances) instance.update(frame.states[id], frame);
    },
    dispose() {
      for (const { instance } of instances) instance.dispose();
      root.removeFromParent();
    },
  };
}
