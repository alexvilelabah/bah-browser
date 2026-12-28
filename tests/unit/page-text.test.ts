import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_TEXT, actionOutcome, controlsKey, newLines } from '../../src/shared/page-text.ts';

test('the page script is valid JavaScript', () => { assert.doesNotThrow(() => new Function('return ' + PAGE_TEXT)); });
test('only lines that were not there before are new, repeated ones included', () => {
  assert.deepEqual(newLines(['Cart', 'Added'], ['Cart', 'Added', 'Added', 'Total 5']), ['Added', 'Total 5']);
  assert.deepEqual(newLines(['a', 'b'], ['b', 'a']), []);
});
test('a ticked box changes the controls key', () => {
  assert.notEqual(controlsKey([{ role: 'checkbox', text: 'News', checked: true }]), controlsKey([{ role: 'checkbox', text: 'News', checked: false }]));
});
test('an animation is not reported as success', () => {
  const o = { newPage: false as const, added: [], controls: false, moved: true };
  assert.match(actionOutcome(o), /may have done nothing/);
  assert.match(actionOutcome({ ...o, added: ['Order 7'] }), /new text.*Order 7/);
  assert.match(actionOutcome({ ...o, newPage: 'Shop' }), /new page opened: Shop/);
  assert.equal(actionOutcome({ ...o, moved: false }), 'page did not change');
});
