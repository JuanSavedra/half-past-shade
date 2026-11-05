import * as THREE from 'three';
import { createFloatingIsland } from './floating-island.js';
import { createMeadowModels } from './meadow-model.js';
import { createForestGround } from './forest-ground.js';
import { createForestModels } from './forest-model.js';
import { createGround } from './ground.js';
import { createCastleModels } from './castle-model.js';
import { createBackdrop } from './backdrop.js';
import { createLampViews } from './lamp-views.js';

// The only place that maps a level theme to its ground, models, and optional standalone backdrop.
const THEMES = {
  meadow: {
    ground: (level) => [createFloatingIsland(level.island, { grass: true })],
    models: createMeadowModels,
  },
  forest: {
    ground: (level) => [createFloatingIsland(level.island), createForestGround(level)],
    models: createForestModels,
  },
  castle: {
    ground: (level, world) => [createGround(level.bounds, { voids: world.voids })],
    models: createCastleModels,
    standaloneBackdrop: createBackdrop,
  },
};

function themeOf(name) {
  const theme = THEMES[name];
  if (!theme) throw new Error(`Unknown level theme: ${name}`);
  return theme;
}

/** Scenery shared by the active stage and the earlier-island copies. */
export function createStageScenery(world) {
  const { level } = world;
  const theme = themeOf(level.theme);
  const root = new THREE.Group();
  root.add(...theme.ground(level, world));
  const models = theme.models(world);
  root.add(models.root);
  const lamps = createLampViews(world.lamps ?? []);
  if (!lamps) return { root, update: models.update, views: models.views };
  root.add(lamps.root);
  return { root, update: models.update, views: [...models.views, lamps] };
}

/** Distant scenery for a stage shown outside the campaign, or null when the theme has none. */
export function getStandaloneBackdrop(theme) {
  return themeOf(theme).standaloneBackdrop ?? null;
}
