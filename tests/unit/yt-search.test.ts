import { test } from 'node:test';
import assert from 'node:assert';
import { parseSearchLine, titleMatches } from '../../src/shared/yt-search.ts';

test('vídeo normal passa, com casas decimais ou não', () => {
  assert.deepStrictEqual(parseSearchLine('xFYQQPAOz7Y\t328\tEminem - Lose Yourself\r'), { id: 'xFYQQPAOz7Y', title: 'Eminem - Lose Yourself' });
  assert.deepStrictEqual(parseSearchLine('_CL6n0FJZpk\t290.0\tStill'), { id: '_CL6n0FJZpk', title: 'Still' });
});
test('Short, mix longo, live e canal ficam de fora', () => {
  for (const l of ['xFYQQPAOz7Y\t31\tShort', 'xFYQQPAOz7Y\t7200\tMix', 'xFYQQPAOz7Y\tNA\tLive', 'UCfM3zsQsOnfWNUppiycmBuw\t100\tCanal', '']) assert.strictEqual(parseSearchLine(l), null);
});
test('resultado sem relação com a música não é aceito de primeira', () => {
  assert.ok(!titleMatches('Titãs - Homem Primata', 'ABANDONED by the TITANS... (Cartoon Animation)'));
  assert.ok(titleMatches('Titãs - Homem Primata', 'Titãs - Homem Primata (Ao Vivo)'));
  assert.ok(titleMatches('Legião Urbana - Tempo Perdido', 'Tempo Perdido'));
  assert.ok(titleMatches('Barão Vermelho - Pro Dia Nascer Feliz', 'PRO DIA NASCER FELIZ'));
  assert.ok(titleMatches('video de gato', 'Gato engraçado'));
  assert.ok(titleMatches('U2 - 40', 'qualquer'));
});
