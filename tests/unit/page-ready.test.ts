import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NetTracker, readiness } from '../../src/shared/net-tracker.ts';

const ask = (id: string, type = 'XHR', url = 'https://shop.com/api', frameId = 'main') => ({ requestId: id, type, frameId, request: { url } });
test('only answers to this action are waited for', () => {
  const t = new NetTracker('main');
  t.on('Network.requestWillBeSent', ask('chat'), 1000);
  assert.equal(t.since(2000, 2100).pending, 0);
  t.on('Network.requestWillBeSent', ask('order'), 2050);
  assert.equal(t.since(2000, 2100).pending, 1);
  t.on('Network.loadingFinished', { requestId: 'order' }, 2500);
  assert.deepEqual(t.since(2000, 2600), { pending: 0, quiet: 100 });
});
test('pictures and visitor counters are not waited for, and an endless answer is given up on', () => {
  const t = new NetTracker('main');
  t.on('Network.requestWillBeSent', ask('a', 'Image'), 10);
  t.on('Network.requestWillBeSent', ask('b', 'Fetch', 'https://www.google-analytics.com/g'), 10);
  assert.equal(t.since(0, 20).pending, 0);
  t.on('Network.requestWillBeSent', ask('c', 'Fetch'), 10);
  assert.equal(t.since(0, 5000).pending, 1);
  assert.equal(t.since(0, 7000).pending, 0);
});
test('a new page forgets what the old one was waiting for; a frame does not', () => {
  const t = new NetTracker('main');
  t.on('Network.requestWillBeSent', ask('old'), 10);
  t.on('Network.requestWillBeSent', ask('ad', 'Document', 'https://x.com', 'frame'), 15);
  assert.equal(t.since(0, 20).pending, 2);
  t.on('Network.requestWillBeSent', ask('new', 'Document', 'https://y.com'), 30);
  assert.equal(t.since(0, 40).pending, 1);
});
const calm = { ready: 'interactive', quiet: 400, busy: 0 }, net = { pending: 0, quiet: 400 };
test('a calm page is ready at once; a pending answer or a new "Checking…" is waited for', () => {
  assert.equal(readiness({ beat: calm, net, waited: 300, busyBefore: 0 }), 'ready');
  assert.equal(readiness({ beat: calm, net: { pending: 1, quiet: 400 }, waited: 3000, busyBefore: 0 }), 'wait');
  assert.equal(readiness({ beat: { ...calm, busy: 1 }, net, waited: 300, busyBefore: 0 }), 'wait');
  assert.equal(readiness({ beat: { ...calm, busy: 1 }, net, waited: 300, busyBefore: 1 }), 'ready');
  assert.equal(readiness({ beat: null, net, waited: 300, busyBefore: 0 }), 'wait');
});
test('a ticking clock does not hold the page forever', () => {
  assert.equal(readiness({ beat: { ...calm, quiet: 10 }, net, waited: 300, busyBefore: 0 }), 'wait');
  assert.equal(readiness({ beat: { ...calm, quiet: 10 }, net, waited: 1300, busyBefore: 0 }), 'ready');
});
