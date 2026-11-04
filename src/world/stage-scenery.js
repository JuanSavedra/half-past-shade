import * as THREE from 'three';
import { createFloatingIsland } from './floating-island.js';
import { createMeadowModels } from './meadow-model.js';
import { createForestGround } from './forest-ground.js';
import { createForestModels } from './forest-model.js';
import { createGround } from './ground.js';
import { createCastleModels } from './castle-model.js';

export function createStageScenery(world) {
  const root = new THREE.Group();
  const { level } = world;
  let models;
  if (level.id === 'first-shade') {
    root.add(createFloatingIsland(level.island, { grass: true }));
    models = createMeadowModels(world);
  } else if (level.id === 'forest-entrance') {
    root.add(createFloatingIsland(level.island), createForestGround(level));
    models = createForestModels(world);
  } else {
    root.add(createGround(level.bounds));
    models = createCastleModels(world);
  }
  root.add(models.root);
  return { root, update: models.update };
}
