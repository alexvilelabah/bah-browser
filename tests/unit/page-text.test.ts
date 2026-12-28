import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_TEXT, actionOutcome, controlsKey, fieldChanges, missedNotes, newLines } from '../../src/shared/page-text.ts';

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

test('a field that got its text from a suggestion is reported; one the person typed stays private', () => {
  const before = [{ backendNodeId: 7, value: 'Porto' }, { backendNodeId: 8 }], after = [{ backendNodeId: 7, aria: 'From', value: 'Porto Alegre (POA)' }, { backendNodeId: 8, aria: 'Code' }];
  assert.deepEqual(fieldChanges(before, after), ['"From" now has "Porto Alegre (POA)"']);
  assert.equal(actionOutcome({ newPage: false, added: [], fields: fieldChanges(before, after), controls: true, moved: true }), 'the field "From" now has "Porto Alegre (POA)"');
});

test('a message that came and went is told to the AI, one still on screen or a "Loading" is not', () => {
  assert.deepEqual(missedNotes(['Table booked. Reservation RZ-318', 'Saved', 'Loading results…'], ['Home', 'Saved']), ['Table booked. Reservation RZ-318']);
  assert.match(actionOutcome({ newPage: false, added: [], controls: true, moved: true, flashed: ['Table booked'] }), /showed a message for a moment: "Table booked"/);
});
