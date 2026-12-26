import { test } from 'node:test';
import assert from 'node:assert';
import { dropOldPages, PAGE_MARK } from '../../src/shared/chat-memory.ts';

const ask = (q: string, page?: string) => ({ role: 'user', content: q + (page ? PAGE_MARK + page : '') });
const say = (content: string) => ({ role: 'assistant', content });

test('várias perguntas na mesma página: o texto dela não se repete', () => {
  const h = [ask('a', 'PAGINA'), say('1'), ask('b', 'PAGINA'), say('2')];
  assert.deepStrictEqual(dropOldPages(h, 'PAGINA').map(t => t.content), ['a', '1', 'b', '2']);
});
test('fica só a última página diferente da de agora', () => {
  const h = [ask('a', 'VELHA'), say('1'), ask('b', 'ANTERIOR'), say('2'), ask('c', 'AGORA'), say('3')];
  assert.deepStrictEqual(dropOldPages(h, 'AGORA').map(t => t.content), ['a', '1', 'b' + PAGE_MARK + 'ANTERIOR', '2', 'c', '3']);
});
test('sem página agora, a última continua valendo para a pergunta seguinte', () => {
  const h = [ask('a', 'VELHA'), say('1'), ask('b', 'ULTIMA'), say('2')];
  assert.deepStrictEqual(dropOldPages(h, '').map(t => t.content), ['a', '1', 'b' + PAGE_MARK + 'ULTIMA', '2']);
});
test('perguntas, respostas e documentos ficam, e os turnos recebidos não mudam', () => {
  const doc = { role: 'user', content: 'resuma\n\n[Attached document]\ntexto' };
  const h = [doc, say('ok'), ask('b', 'P'), say('2')], before = JSON.stringify(h);
  assert.strictEqual(dropOldPages(h, 'P')[0].content, doc.content);
  assert.strictEqual(JSON.stringify(h), before);
});
