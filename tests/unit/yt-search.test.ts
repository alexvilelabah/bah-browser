import { test } from 'node:test';
import assert from 'node:assert';
import { matchesSong, parseSearchLine } from '../../src/shared/yt-search.ts';

test('vídeo normal passa, com casas decimais ou não', () => {
  assert.deepStrictEqual(parseSearchLine('xFYQQPAOz7Y\t328\tEminemMusic\tEminem - Lose Yourself\r'), { id: 'xFYQQPAOz7Y', title: 'Eminem - Lose Yourself', channel: 'EminemMusic' });
  assert.strictEqual(parseSearchLine('_CL6n0FJZpk\t290.0\tDr. Dre\tStill')?.title, 'Still');
});
test('Short, mix longo, live e canal ficam de fora', () => {
  for (const l of ['xFYQQPAOz7Y\t31\tc\tShort', 'xFYQQPAOz7Y\t7200\tc\tMix', 'xFYQQPAOz7Y\tNA\tc\tLive', 'UCfM3zsQsOnfWNUppiycmBuw\t100\tc\tCanal', '']) assert.strictEqual(parseSearchLine(l), null);
});
test('música que a IA inventou não casa com vídeo qualquer', () => {
  assert.ok(!matchesSong('Titãs Metrópole', { title: 'Teen Titans Gqom Quantum Sound[Full Song]', channel: 'Skhothane Lifestyle' }));
  assert.ok(!matchesSong('Blitz Conexão Palácio', { title: 'Como Automatizar um Grupo de Sinais do Telegram na Blitz', channel: 'Blaze Machine Oficial' }));
  assert.ok(!matchesSong('Titãs Metrópole', { title: 'Titãs - Epitáfio', channel: 'Titãs' }));
});
test('música real casa: acento, artista só no canal, formato com traço', () => {
  assert.ok(matchesSong('Paralamas do Sucesso Meu Erro', { title: 'Meu Erro', channel: 'Os Paralamas do Sucesso' }));
  assert.ok(matchesSong('Titãs - Homem Primata', { title: 'TITAS HOMEM PRIMATA 1985', channel: 'x' }));
  assert.ok(matchesSong('2Pac - California Love', { title: 'California Love (Original Version)', channel: '2Pac' }));
  assert.ok(matchesSong('Dr. Dre - Still D.R.E.', { title: 'Dr. Dre - Still D.R.E. ft. Snoop Dogg', channel: 'Dr. Dre' }));
  assert.ok(matchesSong('Eminem Lose Yourself', { title: 'Lose Yourself', channel: 'Eminem - Topic' }));
});
