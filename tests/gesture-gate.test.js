import { describe, expect, it, vi } from 'vitest';
import { createGestureGate } from '../src/app/gesture.js';

describe('gesture gate', () => {
  it('fires each listener once, synchronously and in subscription order', () => {
    const gate = createGestureGate();
    const log = [];
    gate.subscribe(() => log.push('first'));
    const off = gate.subscribe(() => log.push('removed'));
    gate.subscribe(() => log.push('second'));
    off();
    gate.fire();
    gate.fire();
    expect(log).toEqual(['first', 'second']);
    expect(gate.fired).toBe(true);
  });
  it('calls a late subscriber immediately', () => {
    const gate = createGestureGate();
    gate.fire();
    const listener = vi.fn();
    gate.subscribe(listener);
    expect(listener).toHaveBeenCalledOnce();
    gate.fire();
    expect(listener).toHaveBeenCalledOnce();
  });
  it('reports a throwing listener without blocking the others', () => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const gate = createGestureGate();
      const listener = vi.fn();
      gate.subscribe(() => {
        throw new Error('listener');
      });
      gate.subscribe(listener);
      gate.fire();
      expect(listener).toHaveBeenCalledOnce();
      expect(report).toHaveBeenCalledOnce();
    } finally {
      report.mockRestore();
    }
  });
});
