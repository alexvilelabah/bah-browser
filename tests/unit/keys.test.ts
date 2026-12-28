import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseKey } from '../../src/shared/keys.ts';

test('arrows and other command keys never write letters into the field', () => {
  for (const [k, code] of [['ArrowDown', 'Down'], ['arrow_up', 'Up'], ['Escape', 'Escape'], ['Esc', 'Escape'], ['Tab', 'Tab'], ['PageDown', 'PageDown'], ['Backspace', 'Backspace'], ['f5', 'F5']])
    assert.deepEqual(parseKey(k), { keyCode: code, modifiers: [] }, k);
});
test('Enter, space and letters still write', () => {
  assert.equal(parseKey('Enter')?.char, 'Enter');
  assert.equal(parseKey('Space')?.char, ' ');
  assert.equal(parseKey(' ')?.char, ' ');
  assert.deepEqual(parseKey('a'), { keyCode: 'a', modifiers: [], char: 'a' });
  assert.deepEqual(parseKey('+'), { keyCode: '+', modifiers: [], char: '+' });
});
test('shortcuts carry their modifiers and write nothing', () => {
  assert.deepEqual(parseKey('Ctrl+A'), { keyCode: 'A', modifiers: ['control'] });
  assert.deepEqual(parseKey('Control + Shift + ArrowLeft'), { keyCode: 'Left', modifiers: ['control', 'shift'] });
  assert.deepEqual(parseKey('Shift+Tab'), { keyCode: 'Tab', modifiers: ['shift'] });
});
test('an unknown key is refused instead of typed', () => {
  assert.equal(parseKey('Porto Alegre'), null);
  assert.equal(parseKey('Foo+A'), null);
  assert.equal(parseKey(''), null);
});
