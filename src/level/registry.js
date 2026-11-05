// @ts-check
import campaignJson from '../../levels/campaign.json';
import courtyardJson from '../../levels/castle-courtyard.json';

/** @import { Level, LevelEntry, LevelRegistry } from '../types.js' */

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const FILE_PATTERN = /^(\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.json$/;

/**
 * @param {unknown} campaign
 * @returns {string[]}
 */
function readCampaignOrder(campaign) {
  if (!campaign || typeof campaign !== 'object' || Array.isArray(campaign)) {
    throw new Error('campaign.json: expected an object with an "order" array');
  }
  const extra = Object.keys(campaign).filter((key) => key !== 'order');
  if (extra.length > 0) throw new Error(`campaign.json: unexpected key "${extra[0]}"`);
  const { order } = /** @type {{ order?: unknown }} */ (campaign);
  if (!Array.isArray(order) || order.length === 0) {
    throw new Error('campaign.json: "order" must be a nonempty array');
  }
  const seen = new Set();
  for (const id of order) {
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
      throw new Error(`campaign.json: invalid id ${JSON.stringify(id)} in order`);
    }
    if (seen.has(id)) throw new Error(`campaign.json: duplicate id "${id}" in order`);
    seen.add(id);
  }
  return /** @type {string[]} */ (order);
}

/**
 * @param {unknown} level
 * @returns {string | undefined}
 */
function levelId(level) {
  if (!level || typeof level !== 'object') return undefined;
  const { id } = /** @type {{ id?: unknown }} */ (level);
  return typeof id === 'string' ? id : undefined;
}

/**
 * Crosses the discovered NN-id.json level files with the campaign order. Pure: no import.meta, console or window.
 * @param {{ modules: Record<string, unknown>, campaign: unknown, extras?: unknown[] }} input
 *   modules maps glob keys (paths) to level JSON; extras are levels reachable outside the campaign.
 * @returns {LevelRegistry}
 */
export function createLevelRegistry({ modules, campaign, extras = [] }) {
  const plannedOrder = readCampaignOrder(campaign);
  /** @type {Map<string, LevelEntry>} */
  const entries = new Map();

  for (const [key, level] of Object.entries(modules).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const base = key.slice(key.lastIndexOf('/') + 1);
    const match = FILE_PATTERN.exec(base);
    if (!match) throw new Error(`Invalid level file name: ${base}`);
    const [, prefix, id] = match;
    const jsonId = levelId(level);
    if (jsonId !== id) throw new Error(`${base}: JSON id "${jsonId}" does not match file id "${id}"`);
    if (entries.has(id)) throw new Error(`${base}: duplicate level id "${id}"`);
    const position = plannedOrder.indexOf(id);
    if (position < 0) throw new Error(`${base}: id "${id}" is not listed in levels/campaign.json`);
    if (Number(prefix) !== position) {
      throw new Error(`${base}: prefix ${prefix} does not match campaign position ${position}`);
    }
    entries.set(id, { id, number: position, inCampaign: true, level: /** @type {Level} */ (level) });
  }

  /** @type {string[]} */
  const extraIds = [];
  for (const level of extras) {
    const id = levelId(level);
    if (id === undefined || !ID_PATTERN.test(id)) throw new Error(`Invalid extra level id: ${JSON.stringify(id)}`);
    if (plannedOrder.includes(id)) throw new Error(`Extra level "${id}" is part of the campaign`);
    if (entries.has(id)) throw new Error(`Duplicate extra level id "${id}"`);
    entries.set(id, { id, number: null, inCampaign: false, level: /** @type {Level} */ (level) });
    extraIds.push(id);
  }

  const order = Object.freeze(plannedOrder.filter((id) => entries.has(id)));
  const pending = Object.freeze(plannedOrder.filter((id) => !entries.has(id)));
  if (order.length === 0) throw new Error('No campaign level files found');
  const allIds = Object.freeze([...order, ...extraIds.sort()]);
  const pendingSet = new Set(pending);

  return {
    plannedOrder: Object.freeze([...plannedOrder]),
    order,
    pending,
    allIds,
    defaultLevelId: order[0],
    has: (id) => entries.has(id),
    isPending: (id) => pendingSet.has(id),
    getEntry: (id) => entries.get(id),
    getLevel(id) {
      const entry = entries.get(id);
      if (!entry) throw new Error(`Unknown level: ${id}`);
      return entry.level;
    },
  };
}

/** The real registry, built once from levels/NN-id.json files and levels/campaign.json. */
export const levelRegistry = createLevelRegistry({
  modules: import.meta.glob('../../levels/[0-9][0-9]-*.json', { eager: true, import: 'default' }),
  campaign: campaignJson,
  extras: [courtyardJson],
});
