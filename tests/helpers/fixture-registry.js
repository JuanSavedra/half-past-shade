import { createLevelRegistry } from '../../src/level/registry.js';
import campaign from '../fixtures/levels/campaign.json';
import courtyard from '../fixtures/levels/castle-courtyard.json';

/** A small multi-stage campaign for tests of generic flow and mechanics, independent of the real stages. */
export const levelRegistry = createLevelRegistry({
  modules: import.meta.glob('../fixtures/levels/[0-9][0-9]-*.json', { eager: true, import: 'default' }),
  campaign,
  extras: [courtyard],
});
