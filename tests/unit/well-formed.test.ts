import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { wellFormed } from '../../src/shared/well-formed.ts';

test('meio emoji não sai no pedido; emoji inteiro fica', () => {
  const out = JSON.stringify({ messages: [{ content: 'rock \u{1F600}'.slice(0, 6) }, { content: 'ok \u{1F600}' }] }, wellFormed);
  assert.ok(!/\\ud[89a-f]/i.test(out));
  assert.ok(out.includes('ok \u{1F600}'));
});
test('todo pedido do motor de IA passa pela limpeza', () => {
  assert.ok(!readFileSync('src/main/ai-engine.ts', 'utf8').includes('JSON.stringify(body)'));
});
