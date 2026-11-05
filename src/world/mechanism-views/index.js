// Visual registry for mechanism types: every other file in this folder default-exports
// { type, create(spec, context) } whose `type` equals its file name; context is { level } (the raw level,
// for views that dress a referenced structure); create returns
// { root, update(state, frame, view), dispose() }, where view is { player, deltaSeconds, instant } for occlusion
// cutaways. Types without a view use the fallback.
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
 * @param {{ level?: any, views?: Map<string, { create(spec: any, context: any): any }> }} [options]
 */
export function createMechanismViews(specs, { level, views = defaultViews } = {}) {
  const root = new THREE.Group();
  const context = { level };
  const instances = specs.map((spec) => {
    const instance = (views.get(spec.type) ?? fallbackView).create(spec, context);
    root.add(instance.root);
    return { id: spec.id, instance };
  });
  return {
    root,
    update(session, deltaSeconds = 0, instant = false) {
      const frame = session.mechanisms;
      const view = { player: session.player, deltaSeconds, instant };
      for (const { id, instance } of instances) instance.update(frame.states[id], frame, view);
    },
    dispose() {
      for (const { instance } of instances) instance.dispose();
      root.removeFromParent();
    },
  };
}
