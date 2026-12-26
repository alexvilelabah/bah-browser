import { test } from 'node:test';
import assert from 'node:assert';
import { RepeatGuard, MAX_USEFUL_REPEATS } from '../../src/renderer/repeat-guard.ts';

const press = (g: RepeatGuard, states: string[], label: string | null = 'Refresh status') => states.map(s => g.check('click_ref(@0)', s, label));

test('mesmo clique com a página andando não é estar preso', () => {
  const g = new RepeatGuard();
  assert.deepStrictEqual(press(g, ['0', '1', '2', '3', '4', '5', '6', '7']), Array(8).fill(0));
  assert.ok(g.progressing);
});
test('mesmo clique e nada muda: preso na terceira vez', () => {
  assert.deepStrictEqual(press(new RepeatGuard(), ['0', '0', '0']), [0, 0, 3]);
});
test('menu que abre e fecha é estar preso, embora a página mude', () => {
  assert.deepStrictEqual(press(new RepeatGuard(), ['fechado', 'aberto', 'fechado', 'aberto']), [0, 0, 3, 4]);
});
test('comprar, enviar e apagar não ganham repetição', () => {
  for (const label of ['Add to cart', 'Enviar', 'Delete DEL', 'Adicionar ao carrinho', 'Confirmar', 'Donate now', 'Transferir']) assert.strictEqual(press(new RepeatGuard(), ['0', '1', '2'], label)[2], 3, label);
});
test('página com relógio não deixa repetir para sempre', () => {
  const r = press(new RepeatGuard(), Array.from({ length: MAX_USEFUL_REPEATS + 1 }, (_, i) => `12:00:${i}`));
  assert.strictEqual(r[MAX_USEFUL_REPEATS - 1], 0);
  assert.ok(r[MAX_USEFUL_REPEATS] > 0);
});
test('o que não é clique segue a regra antiga', () => {
  assert.strictEqual(press(new RepeatGuard(), ['0', '1', '2'], null)[2], 3);
});
