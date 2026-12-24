import test from 'node:test';
import assert from 'node:assert/strict';
import { detectManualHelpNeed } from '../../src/renderer/agent-login-policy.ts';

const page = (labels: string[], text = '', url = 'https://loja.example/pedido') =>
  ({ url, title: 'Loja', text_sample: text, interactive_elements: labels.map((t, id) => ({ id, tag: 'input', text: t, x: 0, y: 0, w: 9, h: 9 })) }) as any;

test('formulário comum com telefone e e-mail não é tela de login', () => {
  assert.equal(detectManualHelpNeed('arrasta o cartão A para Feito', page(['Telefone', 'E-mail', 'Cidade']), 3, 2), null);
});

test('tela de login de verdade continua pedindo a pessoa', () => {
  assert.equal(detectManualHelpNeed('vê meus pedidos na minha conta', page(['E-mail', 'Senha']), 3, 0)?.kind, 'login');
  assert.equal(detectManualHelpNeed('vê os pedidos da minha conta', page(['E-mail'], '', 'https://loja.example/login'), 3, 0)?.kind, 'login');
  assert.equal(detectManualHelpNeed('vê os pedidos da minha conta', page(['Telefone'], 'Entrar ou criar conta'), 3, 0)?.kind, 'login');
});
