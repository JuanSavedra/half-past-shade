// Minimal clock-driven door used only by tests: a solid prism while the hour is in [closed.from, closed.to).
const KEYS = ['id', 'type', 'x', 'y', 'w', 'd', 'h', 'closed', 'pushTo'];
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isClosed = (spec, hour) => hour >= spec.closed.from && hour < spec.closed.to;

export default {
  type: 'test-door',
  validate(spec) {
    const messages = [];
    for (const key of Object.keys(spec)) if (!KEYS.includes(key)) messages.push(`unknown key "${key}"`);
    for (const key of ['x', 'y']) if (!isFiniteNumber(spec[key])) messages.push(`${key} must be a finite number`);
    for (const key of ['w', 'd', 'h'])
      if (!(isFiniteNumber(spec[key]) && spec[key] > 0)) messages.push(`${key} must be > 0`);
    const { from, to } = spec.closed ?? {};
    if (!isFiniteNumber(from) || !isFiniteNumber(to) || from >= to) messages.push('closed must be { from < to }');
    if (spec.pushTo !== 'east' && spec.pushTo !== 'west') messages.push('pushTo must be "east" or "west"');
    return messages;
  },
  evaluate(spec, hour) {
    if (!isClosed(spec, hour)) return { parts: [], colliders: [], state: { closed: false } };
    const { id, x, y, w, d, h } = spec;
    return {
      parts: [{ structureId: id, role: 'door', x, y, w, d, z0: 0, z1: h }],
      colliders: [{ x, y, w, d }],
      state: { closed: true },
    };
  },
  resolvePlayer(spec, player, _prevHour, hour, context) {
    if (!isClosed(spec, hour)) return null;
    const dx = Math.max(0, Math.abs(player.x - spec.x) - spec.w / 2);
    const dy = Math.max(0, Math.abs(player.y - spec.y) - spec.d / 2);
    if (Math.hypot(dx, dy) >= context.playerRadius) return null;
    const side = spec.pushTo === 'east' ? 1 : -1;
    return { x: spec.x + side * (spec.w / 2 + context.playerRadius + 1e-6), y: player.y };
  },
  marks(spec) {
    return [
      { hour: spec.closed.from, kind: 'close' },
      { hour: spec.closed.to, kind: 'open' },
    ];
  },
};
