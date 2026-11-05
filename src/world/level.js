import { buildCastleLayout } from './castle-layout.js';
import { buildForestLayout } from './forest-layout.js';
import { createShadowField } from '../shadow/query.js';

export function createLevelWorld(level) {
  const layout = level.id === 'castle-courtyard' ? buildCastleLayout(level) : buildForestLayout(level);
  return {
    ...layout,
    start: level.start,
    bounds: level.bounds,
    exit: level.exit,
    shadowField: createShadowField(layout.parts, level.bounds),
  };
}
