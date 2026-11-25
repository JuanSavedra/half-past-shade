// @ts-check
// Presentation data and navigation only. Campaign availability and progress are injected by the caller.

/** @type {Readonly<Record<string, Readonly<{ x: number, y: number }>>>} */
export const CASTLE_MAP_NODES = Object.freeze({
  'leaving-the-cave': Object.freeze({ x: 14, y: 131 }),
  'crossing-the-forest': Object.freeze({ x: 29, y: 122 }),
  'reaching-the-castle': Object.freeze({ x: 43, y: 130 }),
  'service-courtyard': Object.freeze({ x: 54, y: 118 }),
  'two-gate-gallery': Object.freeze({ x: 69, y: 120 }),
  'awning-terrace': Object.freeze({ x: 82, y: 106 }),
  'court-of-two-hours': Object.freeze({ x: 64, y: 110 }),
  'three-window-gallery': Object.freeze({ x: 48, y: 104 }),
  'two-window-hall': Object.freeze({ x: 27, y: 99 }),
  'clockwork-keep': Object.freeze({ x: 52, y: 92 }),
  'moonlit-terrace': Object.freeze({ x: 21, y: 83 }),
  'court-of-sun-and-moon': Object.freeze({ x: 42, y: 80 }),
  'lamplit-court': Object.freeze({ x: 58, y: 74 }),
  'moonlit-awning-walk': Object.freeze({ x: 75, y: 67 }),
  'night-market-gates': Object.freeze({ x: 87, y: 60 }),
  'hall-of-sun-and-moon': Object.freeze({ x: 70, y: 48 }),
  'upper-service-rooms': Object.freeze({ x: 55, y: 55 }),
  'royal-service-suite': Object.freeze({ x: 37, y: 53 }),
  'royal-observatory': Object.freeze({ x: 50, y: 35 }),
  'crown-keep': Object.freeze({ x: 50, y: 17 }),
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
