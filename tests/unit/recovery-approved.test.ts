import { test } from 'node:test';
import assert from 'node:assert';
import { AgentRecoveryManager } from '../../src/renderer/agent-recovery.ts';

// Página com conteúdo de sobra: com pouco texto a recuperação acha que ela travou e responde outra coisa.
const full = { textSample: 'File Edit Add View Render Help Scene Camera Position Rotation Scale '.repeat(12), elements: Array.from({ length: 30 }, (_, id) => ({ id, tag: 'button', text: `Item ${id}` })) };

const after = (target: string, more: object = {}) => new AgentRecoveryManager().evaluate({
  goal: 'x', url: 'https://threejs.org/editor/', title: 'editor', ...full, lastActionType: 'click_text',
  lastActionTargetText: target, lastResult: { success: true }, stepsOnSameUrl: 1, noEffectCount: 0, step: 3, ...more,
} as any);

test('apagar já autorizado não encerra a tarefa no meio', () => {
  assert.notStrictEqual(after('Delete DEL', { personApproved: true }).blocker, 'sensitive_action');
  assert.notStrictEqual(after('Delete DEL').blocker, 'sensitive_action');
  assert.notStrictEqual(after('Remove filter').blocker, 'sensitive_action');
});
test('a pessoa cancelou: a tarefa para', () => {
  assert.strictEqual(after('Delete DEL', { lastResult: { success: false, reason: 'user_cancelled' } }).blocker, 'sensitive_action');
});
test('compra e publicação continuam parando; autorizadas, seguem', () => {
  for (const b of ['Comprar', 'Publicar', 'Checkout']) {
    assert.strictEqual(after(b).blocker, 'sensitive_action', b);
    assert.notStrictEqual(after(b, { personApproved: true }).blocker, 'sensitive_action', b);
  }
});
