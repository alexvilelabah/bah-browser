import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatParts } from '../../src/shared/chat-text.ts';
import { startsByOpening } from '../../src/shared/site-order.ts';
import { clearLangName } from '../../src/shared/spoken-text.ts';

test('negrito, itens e títulos viram texto limpo', () => {
  assert.deepEqual(chatParts('- **Black hole** (Wikipedia)'), [{ text: '• ' }, { text: 'Black hole', bold: true }, { text: ' (Wikipedia)' }]);
  assert.deepEqual(chatParts('## Resumo\nok'), [{ text: 'Resumo', bold: true }, { text: '\nok' }]);
});

test('asterisco que faz parte do nome', () => {
  assert.deepEqual(chatParts('**Sagittarius A\\***: perto'), [{ text: 'Sagittarius A*', bold: true }, { text: ': perto' }]);
  assert.deepEqual(chatParts('**Sagittarius A***: perto'), [{ text: 'Sagittarius A*', bold: true }, { text: ': perto' }]);
  assert.deepEqual(chatParts('M87\\* e **M87** e **Cygnus X-1**').map(p => p.text), ['M87* e ', 'M87', ' e ', 'Cygnus X-1']);
});

test('o que não é marcação fica igual', () => {
  for (const s of ['2**3**4', 'a * b * c', '**ainda escrevendo', '```\n**x**\n- y\n```', '-5 graus', '']) assert.equal(chatParts(s).map(p => (p.bold ? '!' : '') + p.text).join(''), s);
});

test('pedido que começa abrindo um site conhecido vai para o navegador', () => {
  const known = (n: string) => ['wikipedia', 'youtube', 'mercado livre', 'google'].includes(n.toLowerCase());
  for (const m of ['open wikipedia in english and search for black holes', 'Go to YouTube and find a guitar lesson', 'please open the wikipedia website and look up Mars', 'abre o mercado livre e procura tênis', 'can you open youtube, then search for jazz']) assert.ok(startsByOpening(m, known), m);
  for (const m of ['search for black holes', 'what is wikipedia', 'can you open youtube?', 'who made youtube', 'vai chover amanhã', 'open source wikipedia clones', 'find the best open wikipedia articles']) assert.ok(!startsByOpening(m, known), m);
});

test('idioma do pedido', () => {
  assert.equal(clearLangName('open wikipedia in english and search for black holes'), 'English');
  assert.equal(clearLangName('iphone 17'), '');
});
