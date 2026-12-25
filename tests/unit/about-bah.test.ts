import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asksWhatItDoes } from '../../src/shared/about-bah.ts';

test('"o que você faz?" nos três idiomas', () => {
  for (const m of ['Can you tell me what you can do?', 'What can you do?', 'So, what can you do for me?', 'what do you do', 'What are your features?', 'Você pode me dizer o que você faz?',
    'o que você consegue fazer?', 'O que tu sabe fazer', 'o que vc faz?', 'Quais são suas funções?', '¿Qué puedes hacer?', 'what can you help me with?']) assert.equal(asksWhatItDoes(m), true, m);
});
test('perguntas sobre outra coisa ficam como estão', () => {
  for (const m of ['What can you do with an old laptop?', 'o que você faz quando chove muito em São Paulo e a rua alaga?', 'what do you do if the site asks for a password', 'O que fazer em Paris?', 'What does this project do?', 'o que ele faz?',
    'open YouTube', 'what are the features of the new iPhone?']) assert.equal(asksWhatItDoes(m), false, m);
});
