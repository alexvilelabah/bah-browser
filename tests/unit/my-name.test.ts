import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asksMyName } from '../../src/shared/spoken-text.ts';

test('"tu sabe qual é meu nome?" é com o Bah, não com a IA', () => {
  for (const m of ['Tu sabe qual é meu nome?', 'tu sabe qual é o meu nome', 'Qual é o meu nome?', 'como eu me chamo?', 'você sabe meu nome?', 'sabe quem eu sou?', 'do you know my name?', "what's my name", 'cómo me llamo?', 'sabes mi nombre?'])
    assert.equal(asksMyName(m), true, m);
  for (const m of ['qual é o seu nome?', 'muda meu nome no perfil', 'meu nome é João', 'qual é o meu nome de usuário no GitHub?', 'escreve meu nome aqui', 'quem é o presidente?', 'my name is Ana'])
    assert.equal(asksMyName(m), false, m);
});
