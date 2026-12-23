import { test } from 'node:test';
import assert from 'node:assert';
import { AgentRecoveryManager, recoveryInstruction } from '../../src/renderer/agent-recovery.ts';

const page = (url: string, textSample: string, title = '') =>
  ({ goal: 'x', url, title, textSample, elements: [], lastActionType: null, lastResult: null, stepsOnSameUrl: 0, noEffectCount: 0 }) as any;

test('404 não bloqueia o site inteiro nem manda abandonar', () => {
  const m = new AgentRecoveryManager();
  const v = m.evaluate(page('https://pt.wikipedia.org/w/index.php?title=X&action=raw', '404 Not Found', 'Erro 404'));
  assert.strictEqual(v.blocker, 'not_found');
  assert.strictEqual(m.blockedDomains.size, 0);
  assert.ok(!/ABANDON/.test(recoveryInstruction(v)));
});
