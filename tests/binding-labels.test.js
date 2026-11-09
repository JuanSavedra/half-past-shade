import { expect, it } from 'vitest';
import { formatBinding } from '../src/input/binding-labels.js';
import { COPY } from '../src/ui/copy.js';

it('formats current pause bindings and keeps unfamiliar binding labels nonempty', () => {
  const label = (code) => formatBinding({ device: 'keyboard', code }, COPY.bindings);
  expect(['Escape', 'KeyP', 'KeyK', 'Digit2'].map(label)).toEqual(['Esc', 'P', 'K', '2']);
  expect(label('IntlRo')).toBe('Key (IntlRo)');
  expect(formatBinding({ device: 'keyboard', code: 'KeyQ' }, COPY.bindings, new Map([['KeyQ', 'a']]))).toBe('A');
  expect(formatBinding({ device: 'gamepad', button: 9 }, COPY.bindings)).toBe('Button 9');
  expect(formatBinding({ device: 'gamepad', axis: 1, direction: -1 }, COPY.bindings)).toBe('Axis 1-');
});
