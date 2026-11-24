// @ts-check
// Presentation data and navigation only. Campaign availability and progress are injected by the caller.

/** @type {Readonly<Record<string, Readonly<{ x: number, y: number }>>>} */
export const CASTLE_MAP_NODES = Object.freeze({
  'leaving-the-cave': Object.freeze({ x: 25, y: 132 }),
  'crossing-the-forest': Object.freeze({ x: 46, y: 127 }),
  'reaching-the-castle': Object.freeze({ x: 60, y: 121 }),
  'service-courtyard': Object.freeze({ x: 74, y: 115 }),
  'two-gate-gallery': Object.freeze({ x: 55, y: 108 }),
  'awning-terrace': Object.freeze({ x: 36, y: 99 }),
  'court-of-two-hours': Object.freeze({ x: 14, y: 99 }),
  'three-window-gallery': Object.freeze({ x: 25, y: 83 }),
  'two-window-hall': Object.freeze({ x: 38, y: 80 }),
  'clockwork-keep': Object.freeze({ x: 50, y: 77 }),
  'moonlit-terrace': Object.freeze({ x: 68, y: 73 }),
  'court-of-sun-and-moon': Object.freeze({ x: 85, y: 69 }),
  'lamplit-court': Object.freeze({ x: 64, y: 63 }),
  'moonlit-awning-walk': Object.freeze({ x: 50, y: 60 }),
  'night-market-gates': Object.freeze({ x: 35, y: 56 }),
  'hall-of-sun-and-moon': Object.freeze({ x: 44, y: 42 }),
  'upper-service-rooms': Object.freeze({ x: 52, y: 36 }),
  'royal-service-suite': Object.freeze({ x: 61, y: 30 }),
  'royal-observatory': Object.freeze({ x: 56, y: 25 }),
  'crown-keep': Object.freeze({ x: 50, y: 21 }),
});

/** The summit node, drawn with the castle mark. */
export const CASTLE_MAP_FINAL_NODE = 'crown-keep';

/** @typedef {'locked' | 'open' | 'cleared'} MapNodeState */
/** @typedef {{ id: string, number: number, x: number, y: number, state: MapNodeState }} MapNode */
/** @typedef {{ nodes: MapNode[], initialFocusId: string }} CastleMapModel */

/**
 * @param {{ order: readonly string[], numberOf: (id: string) => number,
 *   isUnlocked: (id: string) => boolean, isCompleted: (id: string) => boolean,
 *   rememberedFocusId?: string | null,
 *   positions?: Readonly<Record<string, Readonly<{ x: number, y: number }>>> }} input
 * @returns {CastleMapModel}
 */
export function buildCastleMapModel({
  order,
  numberOf,
  isUnlocked,
  isCompleted,
  rememberedFocusId,
  positions = CASTLE_MAP_NODES,
}) {
  const nodes = order.map((id) => {
    if (!Object.hasOwn(positions, id)) throw new Error(`Castle map has no position for stage "${id}"`);
    /** @type {MapNodeState} */
    const state = !isUnlocked(id) ? 'locked' : isCompleted(id) ? 'cleared' : 'open';
    return { id, number: numberOf(id), ...positions[id], state };
  });
  const available = nodes.filter((node) => node.state !== 'locked');
  const initial =
    available.find((node) => node.id === rememberedFocusId) ??
    nodes.find((node) => node.state === 'open') ??
    available.at(-1) ??
    nodes[0];
  return { nodes, initialFocusId: initial.id };
}

/** @param {readonly MapNode[]} nodes @param {string} currentId @param {-1 | 0 | 1} delta @returns {string} */
export function stepMapFocus(nodes, currentId, delta) {
  const index = nodes.findIndex((node) => node.id === currentId);
  return nodes[index < 0 ? 0 : Math.max(0, Math.min(index + delta, nodes.length - 1))].id;
}

/** @param {{ vertical: -1 | 0 | 1, horizontal: -1 | 0 | 1 }} nav @returns {-1 | 0 | 1} */
export function mapNavDelta({ vertical, horizontal }) {
  return vertical === -1 ? 1 : vertical === 1 ? -1 : horizontal;
}
