import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutAt } from '../../src/shared/dictation.ts';

const talk = (n: number, v = 0.1) => Array.from({ length: n }, () => v);
const hush = (n: number) => talk(n, 0.002);

test('a short dictation is never cut, even with a pause', () => {
  assert.equal(cutAt([...talk(60), ...hush(10)], 120), 0);
});
test('past 12 s it is cut inside the pause, not on a word', () => {
  assert.equal(cutAt(talk(140), 120), 0);
  assert.equal(cutAt([...talk(130), ...hush(5)], 120), 0);
  assert.equal(cutAt([...talk(130), ...hush(6)], 120), 133);
});
test('25 s without a pause is cut at the quietest point', () => {
  const l = talk(250); l[179] = l[180] = l[181] = 0.03;
  assert.equal(cutAt(l, 120), 180);
});
