import { test } from 'node:test';
import assert from 'node:assert';
import { captionPages, captionTail } from '../../src/shared/captions.ts';

const long = 'Achei o filme De Volta para o Futuro, de 1985, dublado, e ele já está tocando na aba. Falta mais ou menos uma hora e cinquenta. Quer que eu procure uma cópia melhor?';
test('nenhuma palavra se perde, e cada uma aparece depois da anterior, dentro da fala', () => {
  const pages = captionPages(long, 9000), all = pages.flat();
  assert.equal(all.map(w => w.text).join(' '), long);
  assert.equal(all[0].at, 0);
  for (let i = 1; i < all.length; i++) assert.ok(all[i].at > all[i - 1].at);
  assert.ok(all[all.length - 1].at < 9000);
});
test('as páginas cabem na tela e não terminam com uma palavra perdida', () => {
  const pages = captionPages(long, 9000);
  assert.ok(pages.length > 1);
  for (const p of pages) assert.ok(p.map(w => w.text).join(' ').length <= 85, p.map(w => w.text).join(' '));
  assert.ok(pages[pages.length - 1].length > 1);
  assert.equal(captionPages('Tá na mão.', 900).length, 1);
  assert.deepEqual(captionPages('', 900), []);
});
test('da fala comprida da pessoa, fica o fim', () => {
  assert.equal(captionTail('abre o site'), 'abre o site');
  const t = captionTail(long, 60);
  assert.ok(t.startsWith('… ') && long.endsWith(t.slice(2)) && t.length <= 62);
});
